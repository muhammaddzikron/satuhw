import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Award, 
  BookOpen, 
  Calendar, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft,
  ClipboardList, 
  Clock, 
  Download, 
  ExternalLink, 
  FileText, 
  GraduationCap, 
  Loader2, 
  Lock, 
  Shield, 
  User, 
  Users, 
  X, 
  RefreshCw,
  Search,
  Check,
  AlertCircle,
  Info,
  Pencil,
  MapPin,
  FileCheck,
  ScrollText,
  ArrowLeft,
  Sparkles,
  CreditCard,
  MessageCircle,
  Share2,
  Upload,
  Trash2,
  Star,
  ClipboardCheck
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService } from '../services/sheetsService';
import { isOnlyTrainingActivity } from '../utils/activityUtils';
import { isAdminPortalUser, isSuperAdminUser } from '../utils/authRoles';
import { getCorsSafeUrl, getDriveDirectLink, cn } from '../lib/utils';
import { ParticipantTestModal } from '../components/training/ParticipantTestModal';
import { PenugasanWajib2Panel } from '../components/training/PenugasanWajib2Panel';
import { ParticipantTrainerEvaluationPanel } from '../components/training/ParticipantTrainerEvaluationPanel';
import { ParticipantTrainingEvaluationPanel } from '../components/training/ParticipantTrainingEvaluationPanel';
import { ParticipantPeerEvaluationPanel } from '../components/training/ParticipantPeerEvaluationPanel';
import { PelatihanPiagamView } from '../components/training/PelatihanPiagamView';
import { TrainerEvaluationRecord } from '../types/trainerEvaluation';
import {
  TrainingEvaluationRecord,
  computeTrainingEvaluationProgress,
  formatIndonesianPercent
} from '../types/trainingEvaluation';
import {
  PeerAggregatedStats,
  PeerEvaluationRecord,
  computeEvaluatorProgress,
  computePeerAggregatedStats,
  formatPeerPercent
} from '../types/peerEvaluation';
import {
  computeParticipantEvaluationProgress,
  getActiveTrainersForActivity,
  resolveCanonicalParticipantId,
  resolveCanonicalTrainingId,
  trainerEvaluationService
} from '../services/trainerEvaluationService';
import { trainingEvaluationService } from '../services/trainingEvaluationService';
import {
  peerEvaluationService,
  resolvePeersForTrainingProgram
} from '../services/peerEvaluationService';
import { buildDefaultPelatihanPiagamData } from '../utils/pelatihanPiagamGenerator';
import { 
  DEFAULT_PRE_TEST_SETTINGS, 
  DEFAULT_POST_TEST_SETTINGS, 
  DEFAULT_50_QUESTIONS,
  parseTestScheduleSettings,
  isTestCurrentlyOpen,
  getTestConfigForTarget,
  getQuestionsForTarget
} from '../data/trainingQuestions';
import { 
  normalizeTrainingKey, 
  isSameTrainingParticipant, 
  normalizeParticipantName,
  recordStructuredAttendance,
  extractAttendanceStatus,
  findAttendanceEntryForSession,
  extractPenugasanWajib2,
  computeConsolidatedEvaluation,
  EVALUATION_WEIGHTS,
  getAssignedTrainingActivitiesForUser,
  isLegacySoloOrPlainJayaMelati1Activity,
  buildTrainingShareWhatsAppUrl,
  getAppPreTestScore,
  getAppPostTestScore,
  getActivityTrainerRoles,
  resolveTrainingRoleFromApp,
  mergeMemberWithTrainingRoles,
  isActiveRegisteredTrainingApp
} from '../utils/trainingUtils';
import { 
  markNotificationAsRead, 
  markAllNotificationsAsRead, 
  buildAllNotifications 
} from '../utils/notificationUtils';
import {
  type TrainingProgram,
  type TrainingActivityItem,
  JATI1_36_SESSIONS,
  JATI1_36_ASSIGNMENTS,
  DEFAULT_JATI1_36_MATERI,
  DEFAULT_JENJANG_CONFIGS,
  TRAINING_PROGRAMS,
  DEFAULT_TRAINING_ACTIVITIES,
  resolveJenjangKey,
  resolveProgramAndCurriculum,
  hasCustomCurriculumForTarget
} from '../data/trainingData';

export default function PelatihanPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuthStore();
  const isSuperAdmin = isSuperAdminUser(user);
  const sharedTrainingId = React.useMemo(() => {
    const hashParams = new URLSearchParams(location.search || '');
    const winParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search || '') : new URLSearchParams();
    return (hashParams.get('id') || winParams.get('id') || '').trim();
  }, [location.search]);

  const previewAppId = React.useMemo(() => {
    const hashParams = new URLSearchParams(location.search || '');
    const winParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search || '') : new URLSearchParams();
    return (hashParams.get('previewAppId') || winParams.get('previewAppId') || '').trim();
  }, [location.search]);

  const isSuperAdminPreviewMode = Boolean(isSuperAdmin && previewAppId);

  const previewSnapshotApp = React.useMemo(() => {
    if (!isSuperAdminPreviewMode || typeof window === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem('hw_superadmin_preview_training_app');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && String(parsed.id || '') === previewAppId) {
        return parsed;
      }
    } catch {
      // ignore invalid JSON
    }
    return null;
  }, [isSuperAdminPreviewMode, previewAppId]);

  const resolveSuperAdminPreviewApp = React.useCallback(
    (appsList: any[]) => {
      if (!isSuperAdminPreviewMode) return null;
      const liveApp = (appsList || []).find((a: any) => String(a?.id || '') === previewAppId) || null;
      if (!liveApp) return previewSnapshotApp || null;
      if (!previewSnapshotApp) return liveApp;
      return {
        ...previewSnapshotApp,
        ...liveApp,
        nama: liveApp.nama || previewSnapshotApp.nama || '',
        namaLengkap: liveApp.namaLengkap || liveApp.nama || previewSnapshotApp.namaLengkap || previewSnapshotApp.nama || '',
        noKta: liveApp.noKta || liveApp.nomorKta || previewSnapshotApp.noKta || previewSnapshotApp.nomorKta || '',
        nomorKta: liveApp.nomorKta || liveApp.noKta || previewSnapshotApp.nomorKta || previewSnapshotApp.noKta || '',
        photo: liveApp.photo || (liveApp as any).foto || (liveApp as any).fotoUrl || previewSnapshotApp.photo || '',
        asalDaerah: liveApp.asalDaerah || previewSnapshotApp.asalDaerah || '',
        qabilah: liveApp.qabilah || previewSnapshotApp.qabilah || ''
      };
    },
    [isSuperAdminPreviewMode, previewAppId, previewSnapshotApp]
  );

  const exitSuperAdminPreview = () => {
    try {
      sessionStorage.removeItem('hw_superadmin_preview_training_app');
    } catch {
      // ignore storage error
    }
    navigate('/admin?tab=pelatihan&subtab=peserta');
  };
  
  const [trainingActivities, setTrainingActivities] = useState<TrainingActivityItem[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<TrainingActivityItem | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<string>('Jati 1');
  const [perspective, setPerspective] = useState<'peserta' | 'admin'>('peserta');
  const [viewOtherTrainings, setViewOtherTrainings] = useState<boolean>(() => Boolean(sharedTrainingId && !previewAppId));
  
  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<any[]>([]);
  const [userApp, setUserApp] = useState<any | null>(null);
  const previewTargetApp = React.useMemo(
    () => (isSuperAdminPreviewMode ? resolveSuperAdminPreviewApp(applications) : null),
    [isSuperAdminPreviewMode, resolveSuperAdminPreviewApp, applications]
  );
  const [portalBanner, setPortalBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; message: string; onConfirm: () => Promise<void> | void } | null>(null);

  const showPortalBanner = (type: 'success' | 'error' | 'info', message: string) => {
    setPortalBanner({ type, message });
    setTimeout(() => {
      setPortalBanner(prev => (prev?.message === message ? null : prev));
    }, 5500);
  };
  
  // Tab within verified participant portal
  const [activeTab, setActiveTab] = useState<'materi' | 'presensi' | 'tugas' | 'tugas2' | 'penilaian_pelatih' | 'penilaian_pelatihan' | 'penilaian_peserta' | 'piagam'>('materi');
  const [participantTrainerEvaluations, setParticipantTrainerEvaluations] = useState<TrainerEvaluationRecord[]>([]);
  const [participantTrainingEvaluation, setParticipantTrainingEvaluation] = useState<TrainingEvaluationRecord | null>(null);
  const [participantPeerGivenEvaluations, setParticipantPeerGivenEvaluations] = useState<PeerEvaluationRecord[]>([]);
  const [participantPeerReceivedSummary, setParticipantPeerReceivedSummary] = useState<PeerAggregatedStats>(() =>
    computePeerAggregatedStats([], 0)
  );
  const [allMateriRaw, setAllMateriRaw] = useState<any[]>([]);
  const [materiList, setMateriList] = useState<any[]>([]);
  const [loadingMateri, setLoadingMateri] = useState(false);

  const normalizeMateriTitleKey = (raw: any): string => {
    return String(raw || '')
      .toLowerCase()
      .replace(/^(materi|sesi)\s*\d+\s*[:.-]\s*/i, '')
      .replace(/\s*[–—-]\s*\d+\s*menit\s*$/i, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  };

  const resolveMateriLinkHref = (raw: any): string => {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return `https://${s}`;
  };

  const buildTrainingMateriList = React.useCallback(
    (allMats: any[], settingsObj: any, targetCurriculumKey: string, activeJenjangKey: string) => {
      const levelMats = (allMats || []).filter((m: any) => {
        if (!m || !m.judul) return false;
        if ((m.source === 'kwarda_ptma' || m.orgCode) && m.approvalStatus && m.approvalStatus !== 'approved') {
          return false;
        }
        const k = normalizeTrainingKey(m.kategori || '') || String(m.kategori || '').toLowerCase().trim();
        return k === activeJenjangKey;
      });

      const resolvedMeta = resolveProgramAndCurriculum(settingsObj, targetCurriculumKey);
      const hasCustomCurriculum = hasCustomCurriculumForTarget(settingsObj, targetCurriculumKey);

      if (levelMats.length > 0) {
        // Enrich any role material missing a link from matching custom curriculum sessions if available
        const enriched = levelMats.map((m: any) => {
          const existingHref = resolveMateriLinkHref(m.driveUrl || m.linkExternal || m.materiUrl || '');
          if (existingHref) {
            return { ...m, driveUrl: existingHref };
          }
          const mKey = normalizeMateriTitleKey(m.judul);
          const matchedSes = (resolvedMeta.sessions || []).find((ses: any) => {
            const sUrl = resolveMateriLinkHref(ses?.materiUrl);
            if (!sUrl) return false;
            const sKey = normalizeMateriTitleKey(ses?.title);
            return Boolean(mKey && sKey && (mKey === sKey || mKey.includes(sKey) || sKey.includes(mKey)));
          });
          return matchedSes?.materiUrl
            ? { ...m, driveUrl: resolveMateriLinkHref(matchedSes.materiUrl) }
            : m;
        });

        // Also include any custom curriculum session that explicitly defines a unique download URL
        if (hasCustomCurriculum && resolvedMeta.sessions.length > 0) {
          const existingUrls = new Set(
            enriched
              .map((m: any) => resolveMateriLinkHref(m.driveUrl || m.linkExternal || m.materiUrl || '').toLowerCase())
              .filter(Boolean)
          );
          const existingTitles = new Set(
            enriched.map((m: any) => normalizeMateriTitleKey(m.judul)).filter(Boolean)
          );
          resolvedMeta.sessions.forEach((ses: any, idx: number) => {
            const sesUrl = resolveMateriLinkHref(ses?.materiUrl);
            if (!sesUrl || existingUrls.has(sesUrl.toLowerCase())) return;
            const sesTitleKey = normalizeMateriTitleKey(ses?.title);
            if (sesTitleKey && existingTitles.has(sesTitleKey)) return;
            existingUrls.add(sesUrl.toLowerCase());
            enriched.push({
              id: `kurikulum-${activeJenjangKey}-${ses.id || idx + 1}`,
              judul: ses.title || `${ses.id || `Sesi ${idx + 1}`}`,
              kategori: activeJenjangKey,
              konten: ses.description || '',
              deskripsi: ses.description || '',
              tanggal: '',
              driveUrl: sesUrl
            });
          });
        }

        return enriched;
      }

      if (hasCustomCurriculum && resolvedMeta.sessions.length > 0) {
        return resolvedMeta.sessions.map((ses: any, idx: number) => ({
          id: `kurikulum-${activeJenjangKey}-${ses.id || idx + 1}`,
          judul: ses.title || `${ses.id || `Sesi ${idx + 1}`}`,
          kategori: activeJenjangKey,
          deskripsi: ses.description || '',
          tanggal: '',
          driveUrl: resolveMateriLinkHref(ses.materiUrl || '')
        }));
      }

      if (activeJenjangKey === 'jati1') {
        return DEFAULT_JATI1_36_MATERI;
      }

      return (resolvedMeta.sessions || []).map((ses: any, idx: number) => ({
        id: `kurikulum-${activeJenjangKey}-${ses.id || idx + 1}`,
        judul: `${ses.id || `Sesi ${idx + 1}`}: ${ses.title}`,
        kategori: activeJenjangKey,
        deskripsi: ses.description || '',
        tanggal: '',
        driveUrl: resolveMateriLinkHref(ses.materiUrl || '')
      }));
    },
    []
  );
  
  // Submit task state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskMateriId, setTaskMateriId] = useState('');
  const [taskLink, setTaskLink] = useState('');
  const [taskMessage, setTaskMessage] = useState('');
  const [submittingTask, setSubmittingTask] = useState(false);
  const [assignedTasks, setAssignedTasks] = useState<any[]>([]);
  
  // Admin interaction state
  const [searchQuery, setSearchQuery] = useState('');
  const [gradingApp, setGradingApp] = useState<any | null>(null);
  const [gradeInput, setGradeInput] = useState('');
  const [remarkInput, setRemarkInput] = useState('');
  const [passingStatus, setPassingStatus] = useState('Lulus');
  const [actionLoading, setActionLoading] = useState(false);
  
  // Attendance & Materi search states
  const [activeEditSession, setActiveEditSession] = useState<string | null>(null);
  const [savingAttendance, setSavingAttendance] = useState<Record<string, boolean>>({});
  const [presensiSearchQuery, setPresensiSearchQuery] = useState('');
  const [materiSearchQuery, setMateriSearchQuery] = useState('');

  // Pre Test & Post Test states
  const [activeTestModal, setActiveTestModal] = useState<{ type: 'pre_test' | 'post_test'; mode: 'take' | 'review' } | null>(null);
  const [trainingSettings, setTrainingSettings] = useState<any>(null);

  // Quick auto-filled registration modal for logged-in members
  const [registerModalActivity, setRegisterModalActivity] = useState<TrainingActivityItem | null>(null);
  const [regForm, setRegForm] = useState({
    namaLengkap: '',
    noKta: '',
    email: '',
    noWa: '',
    asalKwarda: '',
    qabilah: '',
    golongan: 'Dewasa',
    pelatihGolongan: 'Tunas Athfal',
    tempatLahir: '',
    tanggalLahir: '',
    jenisKelamin: 'L',
    sosmed: '',
    agreeChecked: true
  });
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccessApp, setRegSuccessApp] = useState<any | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const apps = await sheetsService.getTrainingApplications();
      setApplications(apps || []);

      let latestSettings: any = trainingSettings;
      let resolvedActList: any[] = trainingActivities;
      // Fetch dynamic training activities from Settings & Realtime Activities
      try {
        const [settingsData, generalActs] = await Promise.all([
          sheetsService.getSettings(),
          sheetsService.getActivities()
        ]);

        if (settingsData) {
          latestSettings = settingsData;
          setTrainingSettings(settingsData);
        }

        if (settingsData?.assignedTasks) {
          const parsed = Array.isArray(settingsData.assignedTasks) 
            ? settingsData.assignedTasks 
            : JSON.parse(settingsData.assignedTasks || '[]');
          setAssignedTasks(parsed);
        }

        const map = new Map<string, any>();
        if (settingsData && settingsData.trainingActivities !== undefined) {
          const acts = (Array.isArray(settingsData.trainingActivities)
            ? settingsData.trainingActivities
            : JSON.parse(settingsData.trainingActivities || '[]')).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            );
          acts.forEach((a: any) => { if (a && a.id) map.set(a.id, a); });
        }
        if (Array.isArray(generalActs)) {
          generalActs
            .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
            .forEach((a: any) => {
              if (a && a.id) {
                if (map.has(a.id)) {
                  const prev = map.get(a.id);
                  const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
                  const nextTs = a?.updatedAt ? new Date(a.updatedAt).getTime() : 0;
                  const merged = prevTs > nextTs ? { ...a, ...prev } : { ...prev, ...a };
                  if (prevTs === nextTs || (!prevTs && !nextTs)) {
                    merged.proposalUrl = String(a.proposalUrl || prev.proposalUrl || a.linkProposal || prev.linkProposal || a.proposal || prev.proposal || '').trim();
                    merged.jadwalUrl = String(a.jadwalUrl || prev.jadwalUrl || a.jadwalPelatihanUrl || prev.jadwalPelatihanUrl || a.linkJadwal || prev.linkJadwal || '').trim();
                  }
                  map.set(a.id, merged);
                } else {
                  map.set(a.id, a);
                }
              }
            });
        }
        resolvedActList = Array.from(map.values()).filter(
          (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
        );
        setTrainingActivities(resolvedActList);
      } catch (err) {
        console.error('Failed to fetch settings for activities:', err);
      }

      // Find user app for selected level or activity
      let resolvedAppForMateri: any = null;
      if (isSuperAdminPreviewMode) {
        const targetPreview = resolveSuperAdminPreviewApp(apps || []);
        resolvedAppForMateri = targetPreview;
        setUserApp(targetPreview || null);
      } else if (user) {
        const myApp = findUserAppForLevel(apps || [], user, selectedActivity?.jenisPelatihan || selectedLevel);
        resolvedAppForMateri = myApp;
        setUserApp(myApp || null);

        // Auto-sync matching training role(s) into session when user has any non-deleted, non-rejected training registration
        const deletedIds = getDeletedTrainingIdsSet();
        const myRegisteredApps = (apps || []).filter((a: any) => isUserAppMatch(a, user) && isActiveRegisteredTrainingApp(a, deletedIds));
        if (myRegisteredApps.length > 0) {
          const roleKeys = myRegisteredApps.map((a: any) => resolveTrainingRoleFromApp(a, resolvedActList).roleKey);
          const labels = myRegisteredApps.flatMap((a: any) => {
            const res = resolveTrainingRoleFromApp(a, resolvedActList);
            return [a?.pelatihanAkanDiikuti, res.shortLabel].filter(Boolean);
          });
          const merged = mergeMemberWithTrainingRoles(user, roleKeys, labels);
          if (merged.changed) {
            useAuthStore.getState().updateUser({
              role: merged.role as any,
              roles: merged.roles as any,
              activeRole: merged.activeRole as any,
              pelatihan: merged.pelatihan,
              statusAktivasi: merged.statusAktivasi as any,
              status: merged.status as any,
              isVerified: merged.isVerified
            });
          }
        } else if (!myApp && !isAdminPortalUser(user)) {
          setUserApp(null);
          setSelectedActivity(null);
          setActiveEditSession(null);
          setActiveTestModal(null);
          if ((user as any).trainingAppId) {
            useAuthStore.getState().updateUser({ trainingAppId: '' } as any);
          }
        }
      } else {
        setUserApp(null);
      }

      // Fetch materials dynamically matching the exact Materi page items for active training role (Jati 1, Jati 2, Jawi, Jari 1, Jari 2)
      const activeJenjangLabel = selectedActivity?.jenisPelatihan || resolvedAppForMateri?.pelatihanAkanDiikuti || selectedLevel;
      const activeJenjangKey = resolveJenjangKey(activeJenjangLabel);
      setLoadingMateri(true);
      try {
        const allMats = await sheetsService.getMateri('semua').catch(() => []);
        setAllMateriRaw(allMats || []);
        const targetCurriculumKey = selectedActivity?.id || activeJenjangLabel;
        const nextMateri = buildTrainingMateriList(allMats || [], latestSettings, targetCurriculumKey, activeJenjangKey);
        setMateriList(nextMateri);
      } catch (err) {
        console.error('Failed to load materials for training jenjang:', err);
      } finally {
        setLoadingMateri(false);
      }

    } catch (err) {
      console.error('Failed to load training data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Subscribe to Spreadsheet & local cache streams ONCE per mount with proper cleanup
  useEffect(() => {
    let isMounted = true;

    const unsubSettings = sheetsService.subscribeToSettings((settingsData: any) => {
      if (!isMounted || !settingsData) return;
      setTrainingSettings(settingsData);
      if (settingsData.trainingActivities !== undefined) {
        try {
          const acts = (Array.isArray(settingsData.trainingActivities)
            ? settingsData.trainingActivities
            : JSON.parse(settingsData.trainingActivities || '[]')).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            );
          setTrainingActivities(prev => {
            const map = new Map<string, any>();
            (prev || [])
              .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
              .forEach(a => { if (a && a.id) map.set(a.id, a); });
            acts.forEach((a: any) => {
              if (a && a.id) {
                map.set(a.id, map.has(a.id) ? { ...map.get(a.id), ...a } : a);
              }
            });
            return Array.from(map.values()).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            );
          });
        } catch (e) {}
      }
    });

    const unsubActivities = sheetsService.subscribeToActivities((acts: any[]) => {
      if (!isMounted || !acts || acts.length === 0) return;
      setTrainingActivities(prev => {
        const map = new Map<string, any>();
        (prev || [])
          .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
          .forEach(a => { if (a && a.id) map.set(a.id, a); });
        acts.forEach((a: any) => {
          if (a && a.id && isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)) {
            map.set(a.id, map.has(a.id) ? { ...(map.get(a.id) || {}), ...a } : a);
          }
        });
        return Array.from(map.values()).filter(
          (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
        );
      });
    });

    const unsubTrainingApps = sheetsService.subscribeToTrainingApplications((freshApps: any[]) => {
      if (!isMounted || !Array.isArray(freshApps)) return;
      setApplications(freshApps);
    });

    const unsubMateri = sheetsService.subscribeToMateri((freshMats: any[]) => {
      if (!isMounted || !Array.isArray(freshMats)) return;
      setAllMateriRaw(freshMats);
    });

    // Listen to real-time custom event when admin changes test settings
    const handleSettingsUpdated = (e: any) => {
      if (e?.detail) {
        setTrainingSettings(e.detail);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'hw_settings' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setTrainingSettings(parsed);
        } catch (err) {}
      }
    };

    window.addEventListener('hw_settings_updated', handleSettingsUpdated);
    window.addEventListener('storage', handleStorage);

    return () => {
      isMounted = false;
      unsubSettings();
      unsubActivities();
      unsubTrainingApps();
      unsubMateri();
      window.removeEventListener('hw_settings_updated', handleSettingsUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    loadData();
  }, [selectedLevel, selectedActivity?.id, selectedActivity?.jenisPelatihan, isAuthenticated, user?.id, user?.role, (user as any)?.adminType]);

  // Keep modul pembelajaran list in sync whenever raw Materi, active activity, or settings update
  useEffect(() => {
    if (!Array.isArray(allMateriRaw) || allMateriRaw.length === 0) return;
    const activeJenjangLabel = selectedActivity?.jenisPelatihan || userApp?.pelatihanAkanDiikuti || selectedLevel;
    const activeJenjangKey = resolveJenjangKey(activeJenjangLabel);
    const targetCurriculumKey = selectedActivity?.id || activeJenjangLabel;
    setMateriList(buildTrainingMateriList(allMateriRaw, trainingSettings, targetCurriculumKey, activeJenjangKey));
  }, [allMateriRaw, trainingSettings, selectedActivity?.id, selectedActivity?.jenisPelatihan, userApp?.pelatihanAkanDiikuti, selectedLevel, buildTrainingMateriList]);

  // Keep userApp reactive whenever applications list, user, or selected level/activity updates
  useEffect(() => {
    if (isSuperAdminPreviewMode) {
      setUserApp(previewTargetApp || null);
      return;
    }
    if (!user) {
      setUserApp(null);
      return;
    }
    const myApp = findUserAppForLevel(applications || [], user, selectedActivity?.jenisPelatihan || selectedLevel);
    setUserApp(myApp || null);

    const deletedIds = getDeletedTrainingIdsSet();
    const myRegisteredApps = (applications || []).filter((a: any) => isUserAppMatch(a, user) && isActiveRegisteredTrainingApp(a, deletedIds));
    if (myRegisteredApps.length > 0) {
      const roleKeys = myRegisteredApps.map((a: any) => resolveTrainingRoleFromApp(a, trainingActivities).roleKey);
      const labels = myRegisteredApps.flatMap((a: any) => {
        const res = resolveTrainingRoleFromApp(a, trainingActivities);
        return [a?.pelatihanAkanDiikuti, res.shortLabel].filter(Boolean);
      });
      const merged = mergeMemberWithTrainingRoles(user, roleKeys, labels);
      if (merged.changed) {
        useAuthStore.getState().updateUser({
          role: merged.role as any,
          roles: merged.roles as any,
          activeRole: merged.activeRole as any,
          pelatihan: merged.pelatihan,
          statusAktivasi: merged.statusAktivasi as any,
          status: merged.status as any,
          isVerified: merged.isVerified
        });
      }
    } else if (!isAdminPortalUser(user)) {
      // Participant was removed or has no active registered training — clear any open portal/session state
      setActiveEditSession(null);
      setActiveTestModal(null);
      if (!myApp) {
        setUserApp(null);
        setSelectedActivity(null);
        if ((user as any).trainingAppId) {
          useAuthStore.getState().updateUser({ trainingAppId: '' } as any);
        }
      }
    }
  }, [applications, user?.id, user?.email, (user as any)?.trainingAppId, selectedActivity?.jenisPelatihan, selectedLevel, isSuperAdminPreviewMode, previewTargetApp]);

  useEffect(() => {
    if (isSuperAdminPreviewMode) {
      setPerspective('peserta');
      return;
    }
    const isRealAdmin = isAdminPortalUser(user);
    if (isRealAdmin) {
      setPerspective('admin');
    } else {
      setPerspective('peserta');
    }
  }, [user?.role, user?.email, (user as any)?.adminType, isSuperAdminPreviewMode]);

  // Automatically mark training notifications as read once user opens the Pelatihan page
  useEffect(() => {
    if (user) {
      const userKey = (user.email || user.id || '').toLowerCase().trim();
      const allNotifs = buildAllNotifications({ user });
      const trainingNotifs = allNotifs.filter(n => 
        n.type === 'training' || 
        n.id.startsWith('user-training-') ||
        n.id.includes('training')
      );
      if (trainingNotifs.length > 0) {
        markAllNotificationsAsRead(trainingNotifs.map(n => n.id), userKey);
      }
      markNotificationAsRead(`user-training-${userKey}`, userKey);
      if (user.email) {
        markNotificationAsRead(`user-training-${user.email.toLowerCase().trim()}`, userKey);
      }
    }
  }, [user?.email, user?.id]);

  const activeTargetKey =
    perspective === 'peserta'
      ? (selectedActivity?.id || userApp?.activityId || userApp?.pelatihanAkanDiikuti || selectedActivity?.jenisPelatihan || selectedLevel)
      : (selectedActivity?.id || selectedLevel);
  const resolvedProgramMeta = resolveProgramAndCurriculum(trainingSettings, activeTargetKey);
  const baseProgram =
    TRAINING_PROGRAMS.find(p => resolveJenjangKey(p.id) === resolvedProgramMeta.jenjangKey) || TRAINING_PROGRAMS[0];
  const program: TrainingProgram = {
    ...baseProgram,
    id: resolvedProgramMeta.id || baseProgram.id,
    title: resolvedProgramMeta.subtitle || baseProgram.title,
    sessions: resolvedProgramMeta.sessions.length > 0 ? resolvedProgramMeta.sessions : baseProgram.sessions
  };

  const normalizeLevelCode = (str?: string): string => {
    if (!str) return 'jati1';
    return resolveJenjangKey(str) || 'jati1';
  };

  const normalizeEmailStrict = (val?: any): string => {
    const s = String(val || '').toLowerCase().trim();
    return s.includes('@') && s.length >= 5 ? s : '';
  };

  const normalizeKtaStrict = (val?: any): string => {
    const s = String(val || '').replace(/[^0-9a-zA-Z]/g, '').toLowerCase();
    return s.length >= 5 ? s : '';
  };

  const normalizePhoneStrict = (val?: any): string => {
    let digits = String(val || '').replace(/[^0-9]/g, '');
    if (digits.startsWith('0062')) digits = '62' + digits.slice(4);
    else if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    else if (digits.startsWith('8') && digits.length >= 9) digits = '62' + digits;
    return digits.length >= 9 ? digits : '';
  };

  const isRealAccountId = (val?: any): boolean => {
    const s = String(val || '').trim();
    if (!s || s === 'undefined' || s === 'null') return false;
    const lower = s.toLowerCase();
    return !(
      lower.startsWith('guest-') ||
      lower.startsWith('manual-') ||
      lower.startsWith('app-') ||
      lower.startsWith('local-')
    );
  };

  const getDeletedTrainingIdsSet = (): Set<string> => {
    try {
      const raw = JSON.parse(localStorage.getItem('hw_deleted_training_ids') || '[]');
      if (!Array.isArray(raw)) return new Set();
      return new Set(raw.map((v: any) => String(v || '').trim()).filter(Boolean));
    } catch {
      return new Set();
    }
  };

  const isUserAppMatch = (a: any, u: any): boolean => {
    if (!a || !u) return false;
    const statusLower = String(a.status || '').toLowerCase().trim();
    if (statusLower === 'deleted') return false;
    const deletedIds = getDeletedTrainingIdsSet();
    if (a.id && deletedIds.has(String(a.id).trim())) return false;

    const aUserId = isRealAccountId(a.userId) ? String(a.userId).trim() : '';
    const uIds = [u.id, u.uid, (u as any).userId]
      .filter(isRealAccountId)
      .map(v => String(v).trim());

    const aEmail = normalizeEmailStrict(a.email);
    const uEmail = normalizeEmailStrict(u.email);

    const aKta = normalizeKtaStrict(a.noKta || a.nomorKta || a.nbm);
    const uKta = normalizeKtaStrict(u.noKta || u.nomorKta || u.nbm);

    const aWa = normalizePhoneStrict(a.noWa || a.noHp);
    const uWa = normalizePhoneStrict(u.noHp || u.noWa);

    // 1. Direct strong identifier matches
    if (aUserId && uIds.includes(aUserId)) return true;
    if ((u as any).trainingAppId && a.id && String(a.id) === String((u as any).trainingAppId) && !deletedIds.has(String(a.id).trim())) return true;
    if (aEmail && uEmail && aEmail === uEmail) return true;
    if (aKta && uKta && aKta === uKta) return true;

    // 2. Explicit conflict guards: never cross-match two different accounts
    if (aEmail && uEmail && aEmail !== uEmail) return false;
    if (aKta && uKta && aKta !== uKta) return false;
    if (aUserId && uIds.length > 0 && !uIds.includes(aUserId)) return false;

    // 3. Exact normalized phone number match (only when strong IDs did not conflict)
    if (aWa && uWa) {
      return aWa === uWa;
    }

    // 4. Legacy fallback: exact full-name match ONLY if the training record has no email, no KTA, and no real userId
    if (!aEmail && !aKta && !aUserId) {
      const aName = normalizeParticipantName(a.nama || a.namaLengkap || '');
      const uName = normalizeParticipantName(u.namaLengkap || u.nama || '');
      if (aName.length >= 5 && uName.length >= 5 && aName === uName) return true;
    }

    return false;
  };

  const isAppApproved = (a: any): boolean => {
    if (!a) return false;
    if (a.id && getDeletedTrainingIdsSet().has(String(a.id).trim())) return false;
    const statusLower = String(a.status || '').toLowerCase().trim();
    if (statusLower === 'deleted' || statusLower === 'rejected' || statusLower === 'ditolak') return false;
    const payLower = String(a.statusPembayaran || '').toLowerCase().trim();
    const gradLower = String(a.statusKelulusan || '').toLowerCase().trim();
    return (
      statusLower === 'approved' ||
      statusLower === 'terverifikasi' ||
      statusLower === 'disetujui' ||
      payLower === 'lunas' ||
      gradLower === 'lulus'
    );
  };

  const isAppMatchingActivity = (app: any, act: TrainingActivityItem): boolean => {
    if (!app || !act) return false;
    const appActId = String(app.activityId || '').trim();
    const actId = String(act.id || '').trim();
    if (appActId && actId) {
      if (appActId === actId) return true;
      // If app explicitly belongs to another existing training activity, don't cross-match
      const belongsToAnotherKnownAct = trainingActivities.some(
        other => String(other.id || '').trim() === appActId && String(other.id || '').trim() !== actId
      );
      if (belongsToAnotherKnownAct) return false;
    }

    const appProg = String(app.pelatihanAkanDiikuti || app.namaKegiatan || '').toLowerCase().trim();
    const actName = String(act.namaKegiatan || '').toLowerCase().trim();
    if (appProg && actName && appProg === actName) return true;

    if (!appActId) {
      const appNorm = normalizeLevelCode(app.pelatihanAkanDiikuti || app.jenisPelatihan);
      const actNorm = normalizeLevelCode(act.jenisPelatihan || act.namaKegiatan);
      return Boolean(appNorm && actNorm && appNorm === actNorm);
    }

    return false;
  };

  const findUserAppForLevel = (appsList: any[], currentUser: any, targetLevelStr?: string) => {
    if (!currentUser || !Array.isArray(appsList) || appsList.length === 0) return null;
    const targetNorm = normalizeLevelCode(targetLevelStr || selectedActivity?.jenisPelatihan || selectedLevel);

    // 1. Exact matching selected activity or level
    const matchLevel = appsList.find((a: any) => {
      if (!isUserAppMatch(a, currentUser)) return false;
      const statusLower = String(a.status || '').toLowerCase().trim();
      if (statusLower === 'deleted' || statusLower === 'rejected' || statusLower === 'ditolak') return false;
      if (selectedActivity && isAppMatchingActivity(a, selectedActivity)) return true;
      const aNorm = normalizeLevelCode(a.pelatihanAkanDiikuti || a.jenisPelatihan || a.namaKegiatan);
      return aNorm === targetNorm;
    });
    if (matchLevel) return matchLevel;

    // 2. Any approved application belonging to this user
    const anyApproved = appsList.find((a: any) => isUserAppMatch(a, currentUser) && isAppApproved(a));
    if (anyApproved) return anyApproved;

    // 3. Any valid pending application belonging to this user
    return appsList.find((a: any) => {
      if (!isUserAppMatch(a, currentUser)) return false;
      const statusLower = String(a.status || '').toLowerCase().trim();
      return statusLower !== 'deleted' && statusLower !== 'rejected' && statusLower !== 'ditolak';
    }) || null;
  };

  const approvedUserApps = isSuperAdminPreviewMode
    ? previewTargetApp
      ? [previewTargetApp]
      : []
    : user
      ? applications.filter((a: any) => isUserAppMatch(a, user) && isActiveRegisteredTrainingApp(a, getDeletedTrainingIdsSet()))
      : [];

  const openApprovedPortal = (app: any, targetTab: 'materi' | 'presensi' | 'tugas' | 'tugas2' | 'penilaian_pelatih' | 'penilaian_pelatihan' | 'penilaian_peserta' | 'piagam' = 'materi') => {
    const resolved = resolveTrainingRoleFromApp(app, trainingActivities);
    const normLevel = resolved.roleKey;
    const matchedAct =
      trainingActivities.find(act => isAppMatchingActivity(app, act)) ||
      trainingActivities.find(act => normalizeLevelCode(act.jenisPelatihan || act.namaKegiatan) === normLevel) || {
        id: app?.activityId || app?.id || 'act-approved',
        namaKegiatan: app?.pelatihanAkanDiikuti || resolved.fullName || 'Pelatihan HW Jateng',
        jenisPelatihan: app?.jenisPelatihan || resolved.shortLabel || app?.pelatihanAkanDiikuti || 'Jati 1',
        status: 'Buka',
        deskripsi: 'Kegiatan Pelatihan HW Jateng Terdaftar',
        lokasiPelatihan: app?.lokasiPelatihan || 'Pusdiklat HW Jateng',
        tanggalPelatihan: app?.tanggalPelatihan || 'Sesuai Jadwal',
        biayaPelatihan: app?.biayaPelatihan || 'Rp 50.000',
        rekeningPembiayaan: app?.rekeningPembiayaan || 'Bank BSI 7307427448',
        noWhatsappPanitia: app?.noWhatsappPanitia || '089688754000'
      };

    setSelectedActivity(matchedAct);
    const resolvedJenjang = DEFAULT_JENJANG_CONFIGS.find(j => j.id === normLevel);
    if (resolvedJenjang) {
      setSelectedLevel(resolvedJenjang.code);
    }
    setUserApp(app);
    setActiveTab(targetTab);
  };

  // Realtime subscription to participant's own Penilaian Pelatih records
  const portalCanonicalTrainingId = selectedActivity
    ? resolveCanonicalTrainingId(selectedActivity, userApp)
    : '';
  const portalCanonicalParticipantId = userApp
    ? resolveCanonicalParticipantId(userApp, isSuperAdminPreviewMode ? null : user)
    : '';

  const activePeersForPortal = React.useMemo(() => {
    if (!portalCanonicalTrainingId || !portalCanonicalParticipantId) return [];
    const tName =
      selectedActivity?.namaKegiatan ||
      userApp?.pelatihanAkanDiikuti ||
      selectedActivity?.jenisPelatihan ||
      '';
    return resolvePeersForTrainingProgram({
      allTrainingApps: applications,
      activity: selectedActivity,
      trainingId: portalCanonicalTrainingId,
      trainingName: tName,
      excludeParticipantId: portalCanonicalParticipantId,
    });
  }, [applications, selectedActivity, userApp, portalCanonicalTrainingId, portalCanonicalParticipantId]);

  useEffect(() => {
    if (!portalCanonicalTrainingId || !portalCanonicalParticipantId) {
      setParticipantTrainerEvaluations([]);
      setParticipantTrainingEvaluation(null);
      setParticipantPeerGivenEvaluations([]);
      setParticipantPeerReceivedSummary(computePeerAggregatedStats([], 0));
      return;
    }
    const unsubTrainer = trainerEvaluationService.subscribeParticipantEvaluations(
      portalCanonicalTrainingId,
      portalCanonicalParticipantId,
      (records) => {
        setParticipantTrainerEvaluations(records);
      }
    );
    const unsubTraining = trainingEvaluationService.subscribeParticipantEvaluation(
      portalCanonicalTrainingId,
      portalCanonicalParticipantId,
      (record) => {
        setParticipantTrainingEvaluation(record);
      }
    );
    const tName =
      selectedActivity?.namaKegiatan ||
      userApp?.pelatihanAkanDiikuti ||
      selectedActivity?.jenisPelatihan ||
      '';
    const unsubPeer = peerEvaluationService.subscribeParticipantView({
      trainingId: portalCanonicalTrainingId,
      trainingName: tName,
      participantId: portalCanonicalParticipantId,
      expectedPeersCount: activePeersForPortal.length,
      onUpdate: ({ givenByMe, receivedSummary }) => {
        setParticipantPeerGivenEvaluations(givenByMe);
        setParticipantPeerReceivedSummary(receivedSummary);
      },
    });
    return () => {
      unsubTrainer();
      unsubTraining();
      unsubPeer();
    };
  }, [portalCanonicalTrainingId, portalCanonicalParticipantId, activePeersForPortal.length, selectedActivity?.namaKegiatan, userApp?.pelatihanAkanDiikuti]);

  // Check if user is verified for a specific activity or training level
  const isUserVerifiedForActivity = (
    activityOrJenis: TrainingActivityItem | string
  ): { isVerified: boolean; userApplication: any | null } => {
    if (isSuperAdminPreviewMode) {
      return { isVerified: Boolean(previewTargetApp), userApplication: previewTargetApp };
    }
    if (!user) return { isVerified: false, userApplication: null };

    const isAdmin = isAdminPortalUser(user);
    if (isAdmin && perspective === 'admin') {
      return { isVerified: true, userApplication: null };
    }

    const myMatchingApps = applications.filter((a: any) => {
      if (!isUserAppMatch(a, user)) return false;
      const statusLower = String(a.status || '').toLowerCase().trim();
      if (statusLower === 'deleted') return false;
      if (typeof activityOrJenis === 'string') {
        const targetKey = normalizeLevelCode(activityOrJenis);
        const appKey = normalizeLevelCode(a.pelatihanAkanDiikuti || a.jenisPelatihan);
        return appKey === targetKey;
      }
      return isAppMatchingActivity(a, activityOrJenis);
    });

    if (myMatchingApps.length === 0) {
      return { isVerified: false, userApplication: null };
    }

    // Prefer an approved application if multiple rows exist
    const approvedApp = myMatchingApps.find(isAppApproved);
    if (approvedApp) {
      return { isVerified: true, userApplication: approvedApp };
    }

    // Otherwise prefer non-rejected pending application
    const pendingApp = myMatchingApps.find((a: any) => {
      const s = String(a.status || '').toLowerCase().trim();
      return s !== 'rejected' && s !== 'ditolak';
    });

    if (pendingApp) {
      return { isVerified: false, userApplication: pendingApp };
    }

    return { isVerified: false, userApplication: null };
  };

  // Resolve effective payment config for an activity
  const resolveActivityPayment = (act: TrainingActivityItem) => {
    const payMap = trainingSettings?.trainingPaymentConfigs && typeof trainingSettings.trainingPaymentConfigs === 'object'
      ? trainingSettings.trainingPaymentConfigs
      : {};
    const jList = Array.isArray(trainingSettings?.trainingJenjangs) && trainingSettings.trainingJenjangs.length > 0
      ? trainingSettings.trainingJenjangs
      : DEFAULT_JENJANG_CONFIGS;
    const jKey = resolveJenjangKey(act.jenisPelatihan || act.namaKegiatan || '');
    const byId = act?.id ? payMap[act.id] : null;
    const byJenjang = payMap[jKey];
    const jMeta = jList.find((j: any) => (j.id || j.key) === jKey);
    return {
      biayaPelatihan: byId?.fee || act.biayaPelatihan || byJenjang?.fee || jMeta?.defaultFee || 'Rp 50.000',
      rekeningPembiayaan: byId?.accountInfo || act.rekeningPembiayaan || byJenjang?.accountInfo || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
      noWhatsappPanitia: byId?.whatsappPanitia || act.noWhatsappPanitia || byJenjang?.whatsappPanitia || '089688754000'
    };
  };

  const PELATIH_GOLONGAN_OPTIONS = ['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun'];

  const openRegisterModal = (act: TrainingActivityItem) => {
    if (!isAuthenticated || !user) {
      navigate('/daftar-pelatihan', { state: { activity: act } });
      return;
    }

    const existingGolPelatih = (user as any).pelatihGolongan || user.golonganPelatih || '';
    const resolvedPelatihGol = PELATIH_GOLONGAN_OPTIONS.includes(existingGolPelatih)
      ? existingGolPelatih
      : 'Tunas Athfal';

    setRegForm({
      namaLengkap: user.namaLengkap || user.nama || '',
      noKta: user.noKta || user.nomorKta || user.nbm || '',
      email: user.email || '',
      noWa: user.noHp || (user as any).noWa || '',
      asalKwarda: user.asalKwarda || '',
      qabilah: user.qabilah || user.asalQabilah || '',
      golongan: user.golongan === 'Pelatih' ? 'Dewasa' : (user.golongan || 'Dewasa'),
      pelatihGolongan: resolvedPelatihGol,
      tempatLahir: user.tempatLahir || '',
      tanggalLahir: user.tanggalLahir || '',
      jenisKelamin: user.jenisKelamin || 'L',
      sosmed: user.sosmed || '',
      agreeChecked: true
    });
    setRegError('');
    setRegSuccessApp(null);
    setRegisterModalActivity(act);

    // Enrich any missing KTA/profile fields from fresh member directory silently
    sheetsService.getMembers().then((members) => {
      if (!Array.isArray(members) || !user) return;
      const fresh = members.find((m: any) =>
        (m.id && user.id && String(m.id) === String(user.id)) ||
        (m.email && user.email && m.email.toLowerCase().trim() === user.email.toLowerCase().trim())
      );
      if (fresh) {
        setRegForm(prev => ({
          ...prev,
          namaLengkap: prev.namaLengkap || fresh.namaLengkap || '',
          noKta: prev.noKta || fresh.noKta || fresh.nomorKta || fresh.nbm || '',
          email: prev.email || fresh.email || '',
          noWa: prev.noWa || fresh.noHp || '',
          asalKwarda: prev.asalKwarda || fresh.asalKwarda || '',
          qabilah: prev.qabilah || fresh.qabilah || '',
          tempatLahir: prev.tempatLahir || fresh.tempatLahir || '',
          tanggalLahir: prev.tanggalLahir || fresh.tanggalLahir || '',
          sosmed: prev.sosmed || fresh.sosmed || ''
        }));
      }
    }).catch(() => {});
  };

  const handleSubmitQuickRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerModalActivity || !user) return;

    if (!regForm.namaLengkap.trim()) {
      setRegError('Nama Lengkap wajib diisi.');
      return;
    }
    if (!regForm.email.trim() || !regForm.email.includes('@')) {
      setRegError('Alamat Email yang valid wajib diisi.');
      return;
    }
    if (!regForm.noWa.trim()) {
      setRegError('Nomor WhatsApp wajib diisi.');
      return;
    }
    if (!regForm.agreeChecked) {
      setRegError('Centang pernyataan kesediaan terlebih dahulu sebelum mendaftar.');
      return;
    }

    setRegError('');
    setRegSubmitting(true);
    try {
      const pay = resolveActivityPayment(registerModalActivity);
      const programName = registerModalActivity.namaKegiatan || registerModalActivity.jenisPelatihan || 'Pelatihan HW Jateng';
      const trainingPayload = {
        userId: user.id,
        activityId: registerModalActivity.id,
        noKta: regForm.noKta.trim(),
        nomorKta: regForm.noKta.trim(),
        nama: regForm.namaLengkap.trim(),
        noWa: regForm.noWa.trim(),
        email: regForm.email.trim(),
        sosmed: regForm.sosmed.trim(),
        tingkatan: regForm.golongan || 'Dewasa',
        pelatihGolongan: regForm.pelatihGolongan || 'Tunas Athfal',
        asalDaerah: regForm.asalKwarda.trim(),
        qabilah: regForm.qabilah.trim(),
        pelatihanAkanDiikuti: programName,
        jenisPelatihan: registerModalActivity.jenisPelatihan || programName,
        lokasiPelatihan: registerModalActivity.lokasiPelatihan || 'Pusdiklat HW Jateng',
        tanggalPelatihan: registerModalActivity.tanggalPelatihan || 'Sesuai Jadwal',
        biayaPelatihan: pay.biayaPelatihan,
        rekeningPembiayaan: pay.rekeningPembiayaan,
        noWhatsappPanitia: pay.noWhatsappPanitia,
        tempatLahir: regForm.tempatLahir,
        tanggalLahir: regForm.tanggalLahir,
        jenisKelamin: regForm.jenisKelamin || 'L',
        photo: user.photo || ''
      };

      const savedApp = await sheetsService.applyTraining(trainingPayload);
      const freshApps = await sheetsService.getTrainingApplications(true).catch(() => null);
      if (Array.isArray(freshApps) && freshApps.length > 0) {
        setApplications(freshApps);
      } else if (savedApp) {
        setApplications(prev => [savedApp, ...prev.filter(a => a.id !== savedApp.id)]);
      }

      setRegSuccessApp({ ...trainingPayload, ...(savedApp || {}) });
      showPortalBanner('success', `Pendaftaran ${programName} berhasil dikirim dan menunggu verifikasi Admin.`);
    } catch (err: any) {
      setRegError(err?.message || 'Gagal mengirim pendaftaran pelatihan. Silakan coba lagi.');
    } finally {
      setRegSubmitting(false);
    }
  };

  // Auto-reset open portal dashboard if participant is not logged in, deleted, or rejected
  useEffect(() => {
    if (isSuperAdminPreviewMode) return;
    if (perspective === 'peserta') {
      if (!user || approvedUserApps.length === 0) {
        if (selectedActivity) {
          setSelectedActivity(null);
        }
        return;
      }
      if (selectedActivity) {
        const { isVerified, userApplication } = isUserVerifiedForActivity(selectedActivity);
        const isRegistered =
          isVerified ||
          Boolean(userApplication && isActiveRegisteredTrainingApp(userApplication, getDeletedTrainingIdsSet()));
        if (!isRegistered) {
          setSelectedActivity(null);
        }
      }
    }
  }, [selectedActivity, applications, perspective, user, approvedUserApps.length, isSuperAdminPreviewMode]);

  // Auto-open active participant dashboard ONLY if logged-in user is verified/approved (or Super Admin preview mode)
  useEffect(() => {
    if (isSuperAdminPreviewMode) {
      if (previewTargetApp && (!selectedActivity || String(userApp?.id || '') !== String(previewTargetApp.id || ''))) {
        setViewOtherTrainings(false);
        openApprovedPortal(previewTargetApp, 'materi');
      }
      return;
    }
    if (perspective === 'peserta' && user && approvedUserApps.length > 0 && !selectedActivity && !viewOtherTrainings) {
      openApprovedPortal(approvedUserApps[0], 'materi');
    }
  }, [approvedUserApps.length, selectedActivity, viewOtherTrainings, perspective, user?.id, isSuperAdminPreviewMode, previewTargetApp, trainingActivities.length]);

  // Keep selectedActivity synced with latest trainingActivities metadata (e.g. proposalUrl, jadwalUrl)
  useEffect(() => {
    if (!selectedActivity || !Array.isArray(trainingActivities) || trainingActivities.length === 0) return;
    const fresh = trainingActivities.find(
      (a) =>
        a &&
        (String(a.id) === String(selectedActivity.id) ||
          (a.namaKegiatan &&
            selectedActivity.namaKegiatan &&
            String(a.namaKegiatan).trim().toLowerCase() === String(selectedActivity.namaKegiatan).trim().toLowerCase()))
    );
    if (!fresh) return;
    const prevProp = String((selectedActivity as any).proposalUrl || (selectedActivity as any).linkProposal || '').trim();
    const nextProp = String((fresh as any).proposalUrl || (fresh as any).linkProposal || '').trim();
    const prevJadwal = String((selectedActivity as any).jadwalUrl || (selectedActivity as any).jadwalPelatihanUrl || (selectedActivity as any).linkJadwal || '').trim();
    const nextJadwal = String((fresh as any).jadwalUrl || (fresh as any).jadwalPelatihanUrl || (fresh as any).linkJadwal || '').trim();
    const prevNoPiagam = String((selectedActivity as any).nomorSuratPiagam || (selectedActivity as any).noSuratPiagam || '').trim();
    const nextNoPiagam = String((fresh as any).nomorSuratPiagam || (fresh as any).noSuratPiagam || '').trim();
    const prevPenyelenggara = String((selectedActivity as any).penyelenggaraPelatihan || (selectedActivity as any).penyelenggara || '').trim();
    const nextPenyelenggara = String((fresh as any).penyelenggaraPelatihan || (fresh as any).penyelenggara || '').trim();
    const prevTemplate = String((selectedActivity as any).piagamTemplateUrl || (selectedActivity as any).templatePiagamUrl || '').trim();
    const nextTemplate = String((fresh as any).piagamTemplateUrl || (fresh as any).templatePiagamUrl || '').trim();
    if (
      prevProp !== nextProp ||
      prevJadwal !== nextJadwal ||
      prevNoPiagam !== nextNoPiagam ||
      prevPenyelenggara !== nextPenyelenggara ||
      prevTemplate !== nextTemplate ||
      fresh.lokasiPelatihan !== selectedActivity.lokasiPelatihan ||
      fresh.tanggalPelatihan !== selectedActivity.tanggalPelatihan
    ) {
      setSelectedActivity((prev) => (prev ? { ...prev, ...fresh } : fresh));
    }
  }, [trainingActivities, selectedActivity?.id]);

  // Helper for attendance status (respects cancellation tombstones)
  const getAttendanceStatus = (attendanceMap: any, sesId: string): string => {
    if (!attendanceMap || typeof attendanceMap !== 'object') return 'belum';
    const item = findAttendanceEntryForSession(attendanceMap, sesId);
    const parsed = extractAttendanceStatus(item);
    return parsed || 'belum';
  };

  const formatAttendanceTimestamp = (rawTs: string): string => {
    const trimmed = String(rawTs || '').trim();
    if (!trimmed) return '';
    const d = new Date(trimmed);
    if (Number.isNaN(d.getTime())) return trimmed;
    try {
      return d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }) + ' WIB';
    } catch {
      return trimmed;
    }
  };

  const getAttendanceTimestamp = (attendanceMap: any, sesId: string): string | null => {
    if (!attendanceMap || typeof attendanceMap !== 'object') return null;
    const item = findAttendanceEntryForSession(attendanceMap, sesId);
    if (!extractAttendanceStatus(item)) return null;
    if (item && typeof item === 'object' && item !== null) {
      if (item.timestamp) return formatAttendanceTimestamp(item.timestamp);
      if (item.date) return [item.date, item.time].filter(Boolean).join(' • ');
    }
    return null;
  };

  // Participant attendance submission (supports recording, editing, and cancelling with realtime sync)
  const handleUserSubmitAttendance = async (sessionId: string, status: 'hadir' | 'izin' | 'absen' | null) => {
    try {
      setSavingAttendance(prev => ({ ...prev, [sessionId]: true }));

      // Prefer the approved participant application matching the active training so Admin & Peserta update the exact same record
      const targetProgramKey = normalizeLevelCode(selectedActivity?.jenisPelatihan || selectedActivity?.namaKegiatan || selectedLevel);
      const currentApp =
        approvedUserApps.find(a =>
          (selectedActivity && isAppMatchingActivity(a, selectedActivity)) ||
          normalizeLevelCode(a.pelatihanAkanDiikuti) === targetProgramKey
        ) ||
        approvedUserApps[0] ||
        null;

      if (!currentApp) {
        setUserApp(null);
        setSelectedActivity(null);
        showPortalBanner('error', 'Anda tidak lagi terdaftar sebagai peserta aktif pada pelatihan ini. Silakan mendaftar kembali.');
        return;
      }

      const nextStatus: 'hadir' | 'izin' | 'absen' | null =
        status === null ? null : (status === 'izin' || status === 'absen' ? status : 'hadir');

      const attResult = recordStructuredAttendance(
        currentApp.kehadiran,
        {
          memberId: String(currentApp.userId || (isSuperAdminPreviewMode ? '' : user?.id) || ''),
          registrationId: String(currentApp.id || ''),
          trainingId: String(selectedActivity?.id || currentApp.activityId || resolvedProgramMeta.jenjangKey || ''),
          curriculumId: resolvedProgramMeta.jenjangKey,
          sessionId,
          status: nextStatus
        },
        true
      );

      const updatedKehadiranStr = JSON.stringify(attResult.updatedMap);
      const updatedUserApp = {
        ...currentApp,
        email: currentApp.email || (isSuperAdminPreviewMode ? '' : user?.email) || '',
        noKta: currentApp.noKta || (isSuperAdminPreviewMode ? '' : ((user as any)?.noKta || (user as any)?.nomorKta)) || '',
        kehadiran: updatedKehadiranStr,
        updatedAt: new Date().toISOString()
      };

      // Instant optimistic state update across all matching rows for this participant
      setUserApp(updatedUserApp);
      setApplications(prev =>
        prev.map(app =>
          app.id === currentApp.id ||
          isSameTrainingParticipant(app, updatedUserApp) ||
          (!isSuperAdminPreviewMode && user && isUserAppMatch(app, user) && normalizeLevelCode(app.pelatihanAkanDiikuti) === normalizeLevelCode(currentApp.pelatihanAkanDiikuti))
            ? { ...app, kehadiran: updatedKehadiranStr, updatedAt: updatedUserApp.updatedAt }
            : app
        )
      );

      // Real-time persist to Firestore (awaited) + broadcast to Admin + sync to Google Spreadsheet
      await sheetsService.updateAttendance(currentApp.id, updatedKehadiranStr, updatedUserApp);

      const liveTotalSessions = resolvedProgramMeta.sessions.length || 1;
      const liveHadirCount = resolvedProgramMeta.sessions.filter(
        (s, idx) => extractAttendanceStatus(findAttendanceEntryForSession(attResult.updatedMap, s.id, idx)) === 'hadir'
      ).length;
      const livePct = Math.round((liveHadirCount / liveTotalSessions) * 100);

      setActiveEditSession(null);
      if (nextStatus === null) {
        showPortalBanner(
          'success',
          `Presensi ${sessionId} berhasil dibatalkan (Skor Kehadiran: ${livePct}%) dan langsung disinkronkan ke dasbor Admin.`
        );
      } else {
        showPortalBanner(
          'success',
          `Presensi ${nextStatus === 'hadir' ? 'Hadir' : nextStatus === 'izin' ? 'Izin' : 'Tidak Hadir'} tersimpan real-time (Skor Kehadiran: ${livePct}%) dan langsung terpantau oleh Admin.`
        );
      }
    } catch (err: any) {
      setActiveEditSession(null);
      showPortalBanner('error', err?.message || 'Gagal menyimpan presensi.');
    } finally {
      setSavingAttendance(prev => ({ ...prev, [sessionId]: false }));
    }
  };

  // Real-time Penugasan Wajib 2 (Syiar, Refleksi 1, Refleksi 2, RTL) persistence
  const handleSavePenugasanWajib2Section = async (sectionRecord: {
    id: string;
    type: 'penugasan_wajib_2';
    category: 'syiar' | 'refleksi1' | 'refleksi2' | 'rtl';
    title: string;
    score: number;
    nilai: number;
    data: Record<string, any>;
    submittedAt: string;
    updatedAt: string;
  }) => {
    const currentApp =
      approvedUserApps.find(
        (a) =>
          (selectedActivity && isAppMatchingActivity(a, selectedActivity)) ||
          normalizeLevelCode(a.pelatihanAkanDiikuti) === normalizeLevelCode(selectedActivity?.jenisPelatihan || selectedLevel)
      ) ||
      approvedUserApps[0] ||
      null;

    if (!currentApp) {
      setUserApp(null);
      setSelectedActivity(null);
      throw new Error('Anda tidak lagi terdaftar sebagai peserta aktif pada pelatihan ini.');
    }

    let currentTasks: any[] = [];
    try {
      currentTasks = currentApp.tugas
        ? typeof currentApp.tugas === 'string'
          ? JSON.parse(currentApp.tugas)
          : currentApp.tugas
        : [];
      if (!Array.isArray(currentTasks)) currentTasks = [];
    } catch {
      currentTasks = [];
    }

    const existingIdx = currentTasks.findIndex(
      (t: any) =>
        t &&
        (t.id === sectionRecord.id ||
          (t.type === 'penugasan_wajib_2' && t.category === sectionRecord.category))
    );

    const updatedTasks = [...currentTasks];
    if (existingIdx >= 0) {
      updatedTasks[existingIdx] = { ...updatedTasks[existingIdx], ...sectionRecord };
    } else {
      updatedTasks.push(sectionRecord);
    }

    const updatedTasksStr = JSON.stringify(updatedTasks);
    const updatedUserApp = { ...currentApp, tugas: updatedTasksStr };

    setUserApp(updatedUserApp);
    setApplications((prev) =>
      prev.map((app) =>
        app.id === currentApp.id || (!isSuperAdminPreviewMode && user && isUserAppMatch(app, user))
          ? { ...app, tugas: updatedTasksStr }
          : app
      )
    );

    await sheetsService.submitAssignment(currentApp.id, updatedTasksStr, updatedUserApp);
  };

  // Participant assignment submission
  const handleUserSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const matchedApproved =
      approvedUserApps.find(
        (a) =>
          (selectedActivity && isAppMatchingActivity(a, selectedActivity)) ||
          normalizeLevelCode(a.pelatihanAkanDiikuti) === normalizeLevelCode(selectedActivity?.jenisPelatihan || selectedLevel)
      ) || approvedUserApps[0];
    const currentApp = isSuperAdminPreviewMode
      ? (userApp || matchedApproved)
      : (userApp && isAppApproved(userApp) ? userApp : matchedApproved);
    if (!currentApp || (!isSuperAdminPreviewMode && !isAppApproved(currentApp))) {
      setUserApp(null);
      setSelectedActivity(null);
      showPortalBanner('error', 'Anda tidak lagi terdaftar sebagai peserta aktif pada pelatihan ini.');
      return;
    }
    if (!taskTitle || !taskLink) {
      showPortalBanner('error', 'Mohon lengkapi nama tugas dan tautan (link) tugas Anda.');
      return;
    }

    setSubmittingTask(true);
    try {
      let currentTasks: any[] = [];
      try {
        currentTasks = currentApp.tugas ? (typeof currentApp.tugas === 'string' ? JSON.parse(currentApp.tugas) : currentApp.tugas) : [];
        if (!Array.isArray(currentTasks)) currentTasks = [];
      } catch (err) {
        currentTasks = [];
      }

      // Try finding corresponding assigned task
      const matchedAssigned = assignedTasks.find(t => 
        (taskMateriId && String(t.materiId) === String(taskMateriId)) ||
        (t.materiJudul && (taskTitle.includes(t.materiJudul) || t.materiJudul.includes(taskTitle)))
      );

      const newTask = {
        id: matchedAssigned ? `task_${matchedAssigned.materiId}` : `task_${Date.now()}`,
        materiId: matchedAssigned ? matchedAssigned.materiId : (taskMateriId || ''),
        title: taskTitle,
        link: taskLink.trim(),
        pesan: taskMessage.trim(),
        submittedAt: new Date().toISOString()
      };

      // Check if task already exists -> update it (upsert)
      const existingIdx = currentTasks.findIndex((t: any) => 
        (newTask.materiId && String(t.materiId) === String(newTask.materiId)) ||
        (t.title && t.title.toLowerCase().trim() === newTask.title.toLowerCase().trim())
      );

      let updatedTasks: any[];
      if (existingIdx >= 0) {
        updatedTasks = [...currentTasks];
        updatedTasks[existingIdx] = { ...updatedTasks[existingIdx], ...newTask };
      } else {
        updatedTasks = [...currentTasks, newTask];
      }

      const updatedTasksStr = JSON.stringify(updatedTasks);
      const updatedUserApp = { ...currentApp, tugas: updatedTasksStr, updatedAt: new Date().toISOString() };
      await sheetsService.submitAssignment(currentApp.id, updatedTasksStr, updatedUserApp);
      setUserApp(updatedUserApp);
      setApplications(prev => prev.map(app => app.id === currentApp.id ? updatedUserApp : app));
      window.dispatchEvent(new Event('training_applications_updated'));
      showPortalBanner('success', 'Tugas berhasil dikumpulkan dan tersimpan realtime ke dasbor admin!');
      setTaskTitle('');
      setTaskMateriId('');
      setTaskLink('');
      setTaskMessage('');
      loadData();
    } catch (err: any) {
      showPortalBanner('error', 'Gagal mengumpulkan tugas: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleUserDeleteTask = (targetTask: any) => {
    const matchedApproved =
      approvedUserApps.find(
        (a) =>
          (selectedActivity && isAppMatchingActivity(a, selectedActivity)) ||
          normalizeLevelCode(a.pelatihanAkanDiikuti) === normalizeLevelCode(selectedActivity?.jenisPelatihan || selectedLevel)
      ) || approvedUserApps[0];
    const currentApp = isSuperAdminPreviewMode
      ? (userApp || matchedApproved)
      : (userApp && isAppApproved(userApp) ? userApp : matchedApproved);
    if (!currentApp || (!isSuperAdminPreviewMode && !isAppApproved(currentApp))) {
      setUserApp(null);
      setSelectedActivity(null);
      showPortalBanner('error', 'Anda tidak lagi terdaftar sebagai peserta aktif pada pelatihan ini.');
      return;
    }

    setConfirmDialog({
      title: 'Hapus Berkas Tugas?',
      message: 'Apakah Anda yakin ingin menghapus berkas pengumpulan tugas ini?',
      onConfirm: async () => {
        try {
          let currentTasks: any[] = [];
          try {
            currentTasks = currentApp.tugas ? (typeof currentApp.tugas === 'string' ? JSON.parse(currentApp.tugas) : currentApp.tugas) : [];
            if (!Array.isArray(currentTasks)) currentTasks = [];
          } catch (err) {
            currentTasks = [];
          }

          const updatedTasks = currentTasks.filter((t: any) => {
            if (!t) return false;
            if (t.type === 'penugasan_wajib_2') return true;
            if (targetTask?.id && t.id) return String(t.id) !== String(targetTask.id);
            return !(t.title === targetTask?.title && t.link === targetTask?.link && t.submittedAt === targetTask?.submittedAt);
          });
          const updatedTasksStr = JSON.stringify(updatedTasks);

          await sheetsService.submitAssignment(currentApp.id, updatedTasksStr, { ...currentApp, tugas: updatedTasksStr });
          const updatedUserApp = { ...currentApp, tugas: updatedTasksStr };
          setUserApp(updatedUserApp);
          setApplications(prev => prev.map(app => app.id === currentApp.id ? updatedUserApp : app));
          showPortalBanner('success', 'Pengumpulan tugas berhasil dihapus.');
        } catch (err: any) {
          showPortalBanner('error', 'Gagal menghapus tugas: ' + (err?.message || 'Terjadi kesalahan'));
        }
      }
    });
  };

  // Admin approval
  const handleUpdateStatus = (appId: string, status: 'approved' | 'rejected') => {
    setConfirmDialog({
      title: status === 'approved' ? 'Setujui Pendaftaran?' : 'Tolak Pendaftaran?',
      message: `Apakah Anda yakin ingin ${status === 'approved' ? 'menyetujui & memverifikasi' : 'menolak'} pendaftaran ini?`,
      onConfirm: async () => {
        try {
          setApplications(prev => prev.map(a => String(a.id) === String(appId) ? { ...a, status } : a));
          if (userApp && String(userApp.id) === String(appId)) {
            setUserApp((prev: any) => ({ ...prev, status }));
          }
          showPortalBanner('success', `Pendaftaran berhasil ${status === 'approved' ? 'disetujui' : 'ditolak'}!`);

          (async () => {
            await sheetsService.updateTrainingStatus(appId, status, status === 'approved' ? 'Pendaftaran disetujui oleh admin' : 'Pendaftaran ditolak');
            loadData();
          })().catch(err => console.warn('Background update training status warning:', err));
        } catch (err: any) {
          showPortalBanner('error', 'Gagal mengupdate status: ' + (err?.message || 'Terjadi kesalahan'));
        }
      }
    });
  };

  // Admin attendance control
  const handleToggleAttendance = async (app: any, sessionId: string, status: string) => {
    try {
      const normalizedStatus = (status === 'izin' || status === 'absen') ? status : 'hadir';
      const appLevelKey = normalizeLevelCode(app.pelatihanAkanDiikuti || app.jenisPelatihan);
      const attResult = recordStructuredAttendance(
        app.kehadiran,
        {
          memberId: String(app.userId || app.id || ''),
          registrationId: String(app.id || ''),
          trainingId: String(app.activityId || appLevelKey || ''),
          curriculumId: appLevelKey,
          sessionId,
          status: normalizedStatus,
          note: 'oleh Admin'
        },
        true
      );
      const attendanceStr = JSON.stringify(attResult.updatedMap);

      await sheetsService.updateAttendance(app.id, attendanceStr, app);
      loadData();
      showPortalBanner('success', `Kehadiran ${sessionId} diperbarui ke ${normalizedStatus.toUpperCase()}.`);
    } catch (err: any) {
      showPortalBanner('error', 'Gagal mengupdate kehadiran: ' + (err?.message || 'Terjadi kesalahan'));
    }
  };

  const openGradingDialog = (app: any) => {
    setGradingApp(app);
    setGradeInput(app.nilai || '');
    setRemarkInput(app.remark || '');
    setPassingStatus(app.statusKelulusan || 'Lulus');
  };

  const handleSaveGrade = async () => {
    if (!gradingApp) return;
    try {
      setActionLoading(true);
      await sheetsService.updateGrade(gradingApp.id, {
        grade: gradeInput,
        remark: remarkInput,
        statusKelulusan: passingStatus
      });
      showPortalBanner('success', 'Penilaian & Status Kelulusan berhasil disimpan!');
      setGradingApp(null);
      loadData();
    } catch (err: any) {
      showPortalBanner('error', 'Gagal menyimpan penilaian: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setActionLoading(false);
    }
  };

  const parseAttendance = (app: any): Record<string, any> => {
    if (!app || !app.kehadiran) return {};
    try {
      const res = typeof app.kehadiran === 'string' ? JSON.parse(app.kehadiran) : app.kehadiran;
      return typeof res === 'object' ? res : {};
    } catch (e) {
      return {};
    }
  };

  const parseTasks = (app: any): any[] => {
    if (!app || !app.tugas) return [];
    try {
      const res = typeof app.tugas === 'string' ? JSON.parse(app.tugas) : app.tugas;
      return Array.isArray(res) ? res : [];
    } catch (e) {
      return [];
    }
  };

  const filteredApps = applications.filter(app => {
    const matchesQuery = !searchQuery ? true : (
      (app.nama || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.asalDaerah || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.pelatihanAkanDiikuti || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
    return matchesQuery;
  }).sort((a, b) => {
    const nameA = String(a.nama || a.namaLengkap || '').trim();
    const nameB = String(b.nama || b.namaLengkap || '').trim();
    return nameA.localeCompare(nameB, 'id', { sensitivity: 'base' });
  });

  const isRealAdmin = isAdminPortalUser(user);

  const userRolesList = [
    ...(Array.isArray(user?.roles) ? user.roles : []),
    user?.role,
    ...(Array.isArray(user?.pelatihan) ? user.pelatihan : [user?.pelatihan]),
    (user as any)?.golonganPelatih,
    (user as any)?.tingkatan
  ].filter(Boolean).map(r => String(r).toLowerCase().trim());

  const jayaMatahariIdentifiers = [
    'jari1', 'jari2', 'jari 1', 'jari 2',
    'jaya_matahari_1', 'jaya_matahari_2', 'jaya matahari 1', 'jaya matahari 2', 'jaya matahari',
    'pelatih', 'pelatih_nasional', 'pelatih nasional'
  ];

  const isJayaMatahariRole = userRolesList.some(r => 
    jayaMatahariIdentifiers.some(tr => r.includes(tr) || tr.includes(r)) ||
    r.includes('matahari') || r.includes('jari')
  );

  const userEmailStr = (user?.email || '').toLowerCase().trim();
  const userNameStr = (user?.namaLengkap || user?.nama || (user as any)?.name || '').toLowerCase().trim();
  const userNbmStr = ((user as any)?.nbm || (user as any)?.noNbm || '').toLowerCase().trim();

  const isAssignedTrainerInAnyActivity = (Array.isArray(trainingActivities) ? trainingActivities : []).some((act: any) => {
    if (!act) return false;
    const parseList = (val: any) => {
      if (Array.isArray(val)) return val;
      if (typeof val === 'string' && val.trim()) return val.split(/[,;]/).map((s: string) => s.trim());
      return [];
    };
    const pelatihList = parseList(act.pelatih);
    const asistenList = parseList(act.asistenPelatih);
    const allTrainers = [...pelatihList, ...asistenList].map((s: string) => String(s).toLowerCase().trim());

    return allTrainers.some((t: string) => {
      if (!t) return false;
      if (userNameStr && (t.includes(userNameStr) || userNameStr.includes(t))) return true;
      if (userNbmStr && userNbmStr.length >= 4 && t.includes(userNbmStr)) return true;
      if (userEmailStr && userEmailStr.length >= 4 && t.includes(userEmailStr.split('@')[0])) return true;
      const nameWords = userNameStr.split(/\s+/).filter(w => w.length >= 3);
      if (nameWords.length > 0) {
        const matchingWords = nameWords.filter(w => t.includes(w) || w.includes(t));
        if (nameWords.length >= 2 && matchingWords.length >= 2) return true;
        if (nameWords.length === 1 && matchingWords.length === 1 && nameWords[0].length >= 4) return true;
      }
      return false;
    });
  });

  // Mode Anggota and Mode Pelatih switcher ONLY appears for Jaya Matahari members who are appointed as trainers in an activity (NOT admin, NOT regular members)
  const isAppointedJayaMatahariTrainer = !isRealAdmin && isJayaMatahariRole && isAssignedTrainerInAnyActivity;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header & Navigation */}
      <div className="flex items-center justify-between">
        <button 
          onClick={() => (isSuperAdminPreviewMode ? exitSuperAdminPreview() : navigate(-1))} 
          className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-gray-500 hover:text-hw-green transition-colors cursor-pointer"
        >
          <ChevronLeft size={16} />
          {isSuperAdminPreviewMode ? 'Kembali ke Data Peserta' : 'Kembali'}
        </button>

        {!isSuperAdminPreviewMode && isAppointedJayaMatahariTrainer && (
          <div className="bg-gray-100 p-1 rounded-2xl flex items-center border border-gray-200/60 shadow-xs">
            <button
              onClick={() => setPerspective('peserta')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                perspective === 'peserta' ? 'bg-white text-hw-green shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Mode Anggota
            </button>
            <button
              onClick={() => navigate('/admin?tab=pelatihan')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 bg-hw-green text-white shadow-xs hover:bg-emerald-700`}
            >
              <GraduationCap size={13} />
              Mode Pelatih
            </button>
          </div>
        )}
      </div>

      {/* Super Admin Participant Dashboard Preview Banner */}
      {isSuperAdminPreviewMode && (
        <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 text-white rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 border border-indigo-400/30 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0 mt-0.5">
              <Shield size={18} className="text-amber-300" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-300 text-indigo-950">
                  Akses Super Admin
                </span>
                <span className="text-[11px] font-semibold text-indigo-200">
                  Melihat Dasbor Pelatihan Peserta
                </span>
              </div>
              <p className="text-sm sm:text-base font-black text-white truncate">
                {previewTargetApp?.nama || previewTargetApp?.namaLengkap || 'Memuat data peserta...'}
              </p>
              <p className="text-[11px] text-indigo-100/90 truncate">
                {[
                  previewTargetApp?.noKta || previewTargetApp?.nomorKta ? `KTA: ${previewTargetApp.noKta || previewTargetApp.nomorKta}` : 'KTA: -',
                  previewTargetApp?.asalDaerah || '',
                  previewTargetApp?.pelatihanAkanDiikuti || ''
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={exitSuperAdminPreview}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-950 text-xs font-black transition-all shadow-xs cursor-pointer shrink-0 self-start sm:self-center"
          >
            <ArrowLeft size={14} />
            <span>Kembali ke Data Peserta</span>
          </button>
        </div>
      )}

      {portalBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-bold shadow-xs ${
            portalBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : portalBanner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {portalBanner.type === 'success' ? <CheckCircle2 size={16} className="shrink-0" /> : <AlertCircle size={16} className="shrink-0" />}
            <span>{portalBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setPortalBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Horizontal Hero Header Card */}
      <div className="bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-700 p-6 sm:p-7 rounded-3xl text-white shadow-lg relative overflow-hidden border border-emerald-600/30">
        <div className="absolute -right-6 -bottom-6 opacity-10 pointer-events-none">
          <GraduationCap size={180} />
        </div>
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <GraduationCap className="text-emerald-200" size={22} />
              <span className="text-[11px] font-black uppercase tracking-wider text-emerald-100 bg-white/15 px-3 py-1 rounded-full border border-white/20">
                Satu HW Training Portal
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white leading-tight font-display">
              Pelatihan Kepanduan HW Jawa Tengah
            </h2>
            <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
              Daftar kegiatan pelatihan resmi HW Jateng. Setelah terverifikasi sebagai peserta, Anda dapat mengakses materi, absensi per sesi, tugas tim pelatih, dan mengunduh piagam kelulusan.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">Program Resmi</p>
              <p className="text-sm font-black text-white mt-0.5">Jati · Jari · Jawi</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-sky-200 font-bold">Jadwal Dibuka</p>
              <p className="text-sm font-black text-white mt-0.5">{trainingActivities.filter(act => act.status !== 'Tutup').length} Pelatihan</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main View Switcher */}
      {perspective === 'peserta' ? (
        /* ========================================================================= */
        /* MODE ANGGOTA: DAFTAR KEGIATAN & PORTAL KEBUTUHAN PELATIHAN                */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* Pengelolaan Pelatihan Ditugaskan Card (Muncul untuk Pelatih & Asisten Pelatih yang ditugaskan di pelatihan) */}
          {!isSuperAdminPreviewMode && (() => {
            const assignedEntries = getAssignedTrainingActivitiesForUser(
              user,
              trainingSettings,
              trainingActivities
            );
            if (assignedEntries.length === 0) return null;

            const hasPelatihRole = assignedEntries.some((e) => e.isPelatih);
            const hasAsistenRole = assignedEntries.some((e) => e.isAsisten);
            const roleBadgeLabel =
              hasPelatihRole && hasAsistenRole
                ? 'Pelatih & Asisten Pelatih'
                : hasPelatihRole
                ? 'Pelatih Pelatihan'
                : 'Asisten Pelatih';

            return (
              <div className="bg-gradient-to-br from-amber-500 via-orange-600 to-amber-700 text-white rounded-[2rem] p-5 shadow-xl shadow-orange-500/20 border border-amber-300/40 relative overflow-hidden space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-amber-100 font-black text-2xl shadow-inner shrink-0">
                      🎓
                    </div>
                    <div>
                      <span className="px-2.5 py-0.5 bg-amber-300 text-amber-950 font-black text-[9px] uppercase tracking-wider rounded-md shadow-xs">
                        {roleBadgeLabel}
                      </span>
                      <h3 className="text-sm sm:text-base font-black tracking-tight font-display mt-0.5 leading-tight">
                        Dasbor Pengelolaan Pelatihan Ditugaskan
                      </h3>
                    </div>
                  </div>
                  <Link
                    to="/admin?tab=pelatihan"
                    className="px-3.5 py-2 bg-white text-amber-900 rounded-xl text-xs font-black hover:bg-amber-50 transition-all shadow-md active:scale-95 flex items-center gap-1 shrink-0"
                  >
                    Buka Dasbor <ChevronRight size={14} />
                  </Link>
                </div>

                <p className="text-xs text-amber-100 font-medium leading-relaxed">
                  Anda terdaftar sebagai tim pengelola pelatihan di bawah ini. Kelola aktivasi peserta, presensi, Penugasan Wajib 1, Penugasan Wajib 2, serta evaluasi &amp; piagam khusus pelatihan yang ditugaskan (pelatihan lain tidak ditampilkan, hapus peserta dinonaktifkan).
                </p>

                <div className="space-y-1.5 pt-2 border-t border-white/20">
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-amber-200">
                    Pelatihan yang Anda Kelola ({assignedEntries.length}):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {assignedEntries.map((entry, idx) => (
                      <span key={entry.activity?.id || idx} className="px-2.5 py-1 bg-white/20 backdrop-blur-sm rounded-xl text-[11px] font-bold border border-white/20 text-white flex items-center gap-1.5">
                        <span>📍 {entry.activity?.namaKegiatan || entry.activity?.jenisPelatihan}</span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-300/90 text-amber-950 text-[9px] font-black uppercase">
                          {entry.roleInTraining}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Quick Access Menu Grid */}
                {(() => {
                  const hasPelatihRole = assignedEntries.some((entry) => entry.isPelatih);
                  return (
                    <div className={cn('grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1', hasPelatihRole ? 'lg:grid-cols-7' : 'lg:grid-cols-6')}>
                      <Link
                        to="/admin?tab=pelatihan&subtab=peserta"
                        className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl backdrop-blur-xs border border-white/15 flex flex-col items-center text-center transition-all group"
                      >
                        <span className="text-lg group-hover:scale-110 transition-transform">👥</span>
                        <span className="text-[9px] font-black uppercase tracking-wider mt-1 text-amber-100">1. Aktivasi Peserta</span>
                      </Link>
                      <Link
                        to="/admin?tab=pelatihan&subtab=presensi"
                        className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl backdrop-blur-xs border border-white/15 flex flex-col items-center text-center transition-all group"
                      >
                        <span className="text-lg group-hover:scale-110 transition-transform">📝</span>
                        <span className="text-[9px] font-black uppercase tracking-wider mt-1 text-amber-100">2. Presensi</span>
                      </Link>
                      <Link
                        to="/admin?tab=pelatihan&subtab=ujian"
                        className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl backdrop-blur-xs border border-white/15 flex flex-col items-center text-center transition-all group"
                      >
                        <span className="text-lg group-hover:scale-110 transition-transform">📑</span>
                        <span className="text-[9px] font-black uppercase tracking-wider mt-1 text-amber-100">3. Penugasan Wajib 1</span>
                      </Link>
                      <Link
                        to="/admin?tab=pelatihan&subtab=tugas2"
                        className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl backdrop-blur-xs border border-white/15 flex flex-col items-center text-center transition-all group"
                      >
                        <span className="text-lg group-hover:scale-110 transition-transform">📋</span>
                        <span className="text-[9px] font-black uppercase tracking-wider mt-1 text-amber-100">4. Penugasan Wajib 2</span>
                      </Link>
                      {hasPelatihRole && (
                        <Link
                          to="/admin?tab=pelatihan&subtab=penilaian_pelatih"
                          className="p-2.5 bg-white/15 hover:bg-white/25 rounded-xl backdrop-blur-xs border border-amber-200/40 flex flex-col items-center text-center transition-all group"
                        >
                          <span className="text-lg group-hover:scale-110 transition-transform">🌟</span>
                          <span className="text-[9px] font-black uppercase tracking-wider mt-1 text-white">5. Penilaian Pelatih</span>
                        </Link>
                      )}
                      <Link
                        to="/admin?tab=pelatihan&subtab=evaluasi"
                        className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl backdrop-blur-xs border border-white/15 flex flex-col items-center text-center transition-all group"
                      >
                        <span className="text-lg group-hover:scale-110 transition-transform">⭐</span>
                        <span className="text-[9px] font-black uppercase tracking-wider mt-1 text-amber-100">
                          {hasPelatihRole ? '6. Evaluasi & Piagam' : '5. Evaluasi & Piagam'}
                        </span>
                      </Link>
                      <Link
                        to="/admin?tab=pelatihan&subtab=form_supervisor"
                        className="p-2.5 bg-white/15 hover:bg-white/25 rounded-xl backdrop-blur-xs border border-amber-200/40 flex flex-col items-center text-center transition-all group"
                      >
                        <span className="text-lg group-hover:scale-110 transition-transform">📑</span>
                        <span className="text-[9px] font-black uppercase tracking-wider mt-1 text-white">
                          8. Form Supervisor
                        </span>
                      </Link>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {(!selectedActivity || viewOtherTrainings || approvedUserApps.length === 0) ? (
            /* --------------------------------------------------------------------- */
            /* MODE A: DAFTAR KEGIATAN PELATIHAN YANG SEDANG BERLANGSUNG & DIBUKA    */
            /* --------------------------------------------------------------------- */
            <div className="space-y-5 animate-fade-in">
              {/* Back to Active Training Portal Banner (if registered participant is browsing other trainings) */}
              {approvedUserApps.length > 0 && (
                <div className="bg-gradient-to-r from-emerald-800 via-hw-green to-teal-800 text-white p-4 sm:p-5 rounded-[2rem] shadow-md border border-emerald-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white/20 backdrop-blur-md text-amber-300 rounded-full text-[10px] font-black uppercase tracking-wider">
                      <CheckCircle2 size={12} className="text-amber-300" /> PESERTA AKTIF TERDAFTAR
                    </span>
                    <h4 className="font-display font-black text-white text-sm sm:text-base">
                      Anda Terdaftar di: {approvedUserApps.map(a => a.pelatihanAkanDiikuti || 'Pelatihan HW').join(', ')}
                    </h4>
                    <p className="text-[11px] text-emerald-100 font-medium">
                      Akses seluruh panel presensi, materi modul, tugas mandiri, dan piagam kelulusan Anda di Dasbor Pelatihan.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setViewOtherTrainings(false);
                      openApprovedPortal(approvedUserApps[0], 'materi');
                    }}
                    className="px-4 py-2.5 bg-white hover:bg-emerald-50 text-emerald-950 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-md hover:scale-[1.02] cursor-pointer self-start sm:self-center shrink-0 flex items-center gap-1.5"
                  >
                    <span>Buka Dasbor Pelatihan Saya</span>
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}

              <div className="bg-white p-5 rounded-[2rem] border border-gray-100 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Calendar className="text-hw-green" size={20} />
                      <h3 className="font-display font-black text-gray-800 text-base uppercase tracking-wider">
                        {approvedUserApps.length > 0 ? 'JADWAL PELATIHAN LAIN YANG MASIH DIBUKA' : 'PELATIHAN YANG SEDANG BERLANGSUNG'}
                      </h3>
                    </div>
                    <p className="text-xs text-gray-500 mt-1 font-medium">
                      {approvedUserApps.length > 0 
                        ? 'Daftar jenis kegiatan pelatihan resmi HW Jawa Tengah yang saat ini membuka pendaftaran peserta baru.'
                        : 'Pilih kegiatan pelatihan HW Jawa Tengah yang sedang berlangsung di bawah ini dan klik Daftar. Jika Anda sudah login, data diri Anda akan terisi otomatis.'}
                    </p>
                  </div>
                  <span className="text-[10px] font-black bg-hw-green/10 text-hw-green px-3 py-1.5 rounded-full uppercase self-start sm:self-center">
                    {trainingActivities.filter(act => act.status !== 'Tutup').length} Pelatihan Dibuka
                  </span>
                </div>

                {/* List of Open Training Activities */}
                {loading ? (
                  <div className="flex flex-col items-center justify-center py-12 space-y-3">
                    <Loader2 className="animate-spin text-hw-green" size={28} />
                    <p className="text-xs text-gray-400 font-bold uppercase tracking-widest">Memuat kegiatan pelatihan...</p>
                  </div>
                ) : trainingActivities.filter(act => act.status !== 'Tutup').length > 0 ? (
                  <div className="space-y-4">
                    {[...trainingActivities]
                      .filter(act => act.status !== 'Tutup')
                      .sort((a, b) => {
                        if (!sharedTrainingId) return 0;
                        const aMatch = String(a.id || '').trim() === sharedTrainingId ? 1 : 0;
                        const bMatch = String(b.id || '').trim() === sharedTrainingId ? 1 : 0;
                        return bMatch - aMatch;
                      })
                      .map((act) => {
                        const isHighlightedShared = Boolean(sharedTrainingId && String(act.id || '').trim() === sharedTrainingId);
                        const { isVerified, userApplication } = isUserVerifiedForActivity(act);
                        const rawImg = act.gambarUrl || act.imageUrl || act.gambar || act.posterUrl || act.coverImage || act.thumbnailUrl;
                        const cleanRawImg = rawImg && !String(rawImg).includes('unsplash.com') ? rawImg : '';
                        const img = cleanRawImg ? (getDriveDirectLink(cleanRawImg) || cleanRawImg) : '';
                        const title = act.namaKegiatan || act.jenisPelatihan || 'Pelatihan HW Jawa Tengah';
                        const tingkatan = act.jenisPelatihan || 'Jaya Melati';
                        const loc = act.lokasiPelatihan || 'Pusdiklat HW Jateng';
                        const date = act.tanggalPelatihan || 'Jadwal Reguler Kwarwil HW';
                        const desc = act.deskripsi || 'Pelatihan Kepemimpinan & Penguatan Kompetensi Pembina Pandu Hizbul Wathan Jawa Tengah';

                        return (
                          <div
                            key={act.id}
                            className={cn(
                              "bg-white rounded-2xl border transition-colors overflow-hidden flex flex-col sm:flex-row",
                              isHighlightedShared
                                ? "border-emerald-500 ring-2 ring-emerald-500/20 shadow-md"
                                : isVerified
                                  ? "border-emerald-300 bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/30 shadow-xs"
                                  : "border-slate-200/80 hover:border-emerald-300 shadow-2xs"
                            )}
                          >
                            {/* Left Poster Image (matching Beranda card proportions) */}
                            {img ? (
                              <div className="aspect-[16/9] w-full sm:w-[43%] sm:aspect-auto sm:min-h-[240px] bg-slate-100 overflow-hidden shrink-0">
                                <img
                                  src={getCorsSafeUrl(img, act.id) || img}
                                  alt={title}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = 'none';
                                  }}
                                />
                              </div>
                            ) : (
                              <div className="aspect-[16/9] w-full sm:w-[43%] sm:aspect-auto sm:min-h-[240px] bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 flex flex-col items-center justify-center gap-2 p-6 shrink-0 text-white">
                                <GraduationCap size={38} className="text-amber-300" />
                                <span className="text-xs font-bold uppercase tracking-wider text-emerald-50/90 text-center">
                                  {tingkatan}
                                </span>
                              </div>
                            )}

                            {/* Right Content Panel */}
                            <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col justify-between gap-4 text-left">
                              <div className="space-y-2.5">
                                {/* Eyebrow: Jenjang · Status */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-[13px] text-slate-500">
                                    <span className="font-semibold text-amber-700">{tingkatan}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-slate-500">{act.status || 'Buka'}</span>
                                  </div>

                                  {isVerified && (
                                    <span className="text-[10px] font-black bg-emerald-500 text-white px-3 py-1 rounded-full uppercase tracking-wider shadow-xs inline-flex items-center gap-1">
                                      <CheckCircle2 size={12} /> Peserta Terverifikasi
                                    </span>
                                  )}
                                </div>

                                {/* Title */}
                                <h4 className="font-display font-bold text-slate-900 text-base sm:text-xl leading-snug">
                                  {title}
                                </h4>

                                {/* Maksud & Tujuan (Deskripsi) */}
                                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                                  {desc}
                                </p>

                                {/* Lokasi & Tanggal Pelaksanaan (Full, tidak terpotong) */}
                                <div className="space-y-1.5 pt-1 text-xs sm:text-[13px] text-slate-600 font-medium">
                                  <div className="flex items-start gap-2">
                                    <MapPin size={15} className="text-amber-600 shrink-0 mt-0.5" />
                                    <span className="leading-snug">{loc}</span>
                                  </div>
                                  <div className="flex items-start gap-2">
                                    <Calendar size={15} className="text-emerald-700 shrink-0 mt-0.5" />
                                    <span className="leading-snug">{date}</span>
                                  </div>
                                </div>
                              </div>

                              {/* Status & Tagihan Details for Pending Member */}
                              {userApplication && !isVerified && (
                                <div className="bg-amber-50/90 p-4 rounded-2xl border border-amber-200/80 text-xs text-amber-900 space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-black text-[10px] uppercase tracking-wider text-amber-800 flex items-center gap-1">
                                      <CreditCard size={13} className="text-amber-700" />
                                      <span>Tagihan &amp; Status Pendaftaran Anda</span>
                                    </span>
                                    <span className={`text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                                      userApplication.status === 'pending' ? 'bg-amber-200 text-amber-900 border border-amber-300' : 'bg-red-200 text-red-900'
                                    }`}>
                                      {userApplication.status === 'pending' ? 'Menunggu Verifikasi Admin' : 'Ditolak'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-amber-800 leading-relaxed">
                                    Pendaftaran dikirim pada <strong>{new Date(userApplication.tanggalAjuan || Date.now()).toLocaleDateString('id-ID')}</strong>. Silakan lakukan transfer pembiayaan untuk memverifikasi kepesertaan Anda:
                                  </p>
                                  <div className="bg-white p-3 rounded-xl border border-amber-200 space-y-1 text-gray-800">
                                    <div className="flex justify-between gap-2 text-[11px]">
                                      <span className="text-gray-500 font-medium">Biaya Pelatihan:</span>
                                      <span className="font-black text-emerald-700">{userApplication.biayaPelatihan || act.biayaPelatihan || 'Rp 50.000'}</span>
                                    </div>
                                    <div className="flex justify-between gap-2 text-[11px] pt-1 border-t border-gray-100">
                                      <span className="text-gray-500 font-medium">Rekening Tujuan:</span>
                                      <span className="font-bold text-gray-900 text-right">{userApplication.rekeningPembiayaan || act.rekeningPembiayaan || 'Bank BSI 7307427448 a.n. Kwarwil HW Jateng'}</span>
                                    </div>
                                  </div>
                                  <a
                                    href={`https://wa.me/${String(userApplication.noWhatsappPanitia || act.noWhatsappPanitia || '089688754000').replace(/[^0-9]/g, '').replace(/^0/, '62')}?text=${encodeURIComponent(`Assalamu'alaikum Panitia, saya ${userApplication.nama || user?.namaLengkap} telah mendaftar pelatihan ${title}. Berikut bukti konfirmasi transfer pembiayaan (${userApplication.biayaPelatihan || act.biayaPelatihan || 'Rp 50.000'}). Mohon konfirmasinya. Terima kasih.`)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center justify-center gap-2 w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs transition-all cursor-pointer"
                                  >
                                    <MessageCircle size={15} />
                                    <span>Konfirmasi Transfer via WhatsApp Panitia ({userApplication.noWhatsappPanitia || act.noWhatsappPanitia || '089688754000'})</span>
                                  </a>
                                </div>
                              )}

                              {/* Action Row: Primary CTA + Share WA */}
                              <div className="pt-1 flex items-center gap-2">
                                {isVerified || userApplication ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setViewOtherTrainings(false);
                                      if (userApplication) {
                                        openApprovedPortal(userApplication, 'materi');
                                      } else {
                                        setSelectedActivity(act);
                                        const matchedJenjang = DEFAULT_JENJANG_CONFIGS.find(j => j.id === resolveJenjangKey(act.jenisPelatihan));
                                        if (matchedJenjang) {
                                          setSelectedLevel(matchedJenjang.code);
                                        }
                                        setActiveTab('materi');
                                      }
                                    }}
                                    className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
                                  >
                                    <GraduationCap size={16} className="shrink-0" />
                                    <span>Buka Dasbor Pelatihan Saya</span>
                                    <ChevronRight size={15} className="shrink-0" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openRegisterModal(act)}
                                    className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
                                  >
                                    <GraduationCap size={16} className="shrink-0" />
                                    <span>Daftar Pelatihan</span>
                                    <ChevronRight size={15} className="shrink-0" />
                                  </button>
                                )}
                                <a
                                  href={buildTrainingShareWhatsAppUrl(act)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Bagikan info & link pelatihan ini ke WhatsApp"
                                  className="px-3.5 py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                                >
                                  <Share2 size={15} className="text-emerald-600 shrink-0" />
                                  <span>Share WA</span>
                                </a>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <div className="text-center py-8 bg-gray-50 rounded-2xl border border-dashed border-gray-200 space-y-2">
                    <GraduationCap className="mx-auto text-gray-400" size={32} />
                    <p className="text-xs text-gray-600 font-bold">Saat ini belum ada jadwal pelatihan baru yang sedang dibuka.</p>
                    <p className="text-[10px] text-gray-400">Pengurus HW Jateng akan mengumumkan jadwal kegiatan pelatihan berikutnya di portal ini.</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* --------------------------------------------------------------------- */
            /* MODE B: DASBOR PELATIHAN PESERTA AKTIF (PANEL PRESENSI, TUGAS, DLL)  */
            /* --------------------------------------------------------------------- */
            <div className="space-y-6 animate-fade-in">
              {/* Participant Dashboard Top Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-emerald-100 shadow-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  {approvedUserApps.length > 1 ? (
                    <div className="flex items-center gap-1.5 p-1 bg-gray-100 rounded-xl flex-wrap">
                      {approvedUserApps.map((app: any) => {
                        const isThisSelected = selectedActivity
                          ? isAppMatchingActivity(app, selectedActivity)
                          : resolveTrainingRoleFromApp(app, trainingActivities).roleKey === normalizeLevelCode(selectedLevel);
                        return (
                          <button
                            key={app.id}
                            onClick={() => openApprovedPortal(app, activeTab)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                              isThisSelected
                                ? 'bg-hw-green text-white shadow-xs'
                                : 'text-gray-600 hover:text-gray-900'
                            }`}
                          >
                            {app.pelatihanAkanDiikuti || 'Pelatihan'}
                          </button>
                        );
                      })}
                    </div>
                  ) : isSuperAdminPreviewMode ? (
                    <span className="text-[10px] font-black bg-indigo-600 text-white px-3 py-1.5 rounded-full uppercase tracking-wider shadow-xs flex items-center gap-1">
                      <Shield size={13} /> Mode Super Admin · Dasbor Peserta
                    </span>
                  ) : isAppApproved(userApp) ? (
                    <span className="text-[10px] font-black bg-emerald-500 text-white px-3 py-1.5 rounded-full uppercase tracking-wider shadow-xs flex items-center gap-1">
                      <CheckCircle2 size={13} /> Peserta Aktif Terverifikasi
                    </span>
                  ) : (
                    <span className="text-[10px] font-black bg-amber-500 text-white px-3 py-1.5 rounded-full uppercase tracking-wider shadow-xs flex items-center gap-1">
                      <CheckCircle2 size={13} /> Peserta Terdaftar · Menunggu Verifikasi
                    </span>
                  )}
                </div>

                {isSuperAdminPreviewMode ? (
                  <button
                    type="button"
                    onClick={exitSuperAdminPreview}
                    className="inline-flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-black uppercase tracking-wider px-3.5 py-2 rounded-xl transition-all cursor-pointer self-start sm:self-center border border-indigo-200"
                  >
                    <ArrowLeft size={15} className="text-indigo-700" />
                    <span>Kembali ke Data Peserta (Admin)</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setViewOtherTrainings(true);
                    }}
                    className="inline-flex items-center gap-1.5 bg-gray-100 hover:bg-emerald-50 hover:text-emerald-800 text-gray-700 text-xs font-black uppercase tracking-wider px-3.5 py-2 rounded-xl transition-all cursor-pointer self-start sm:self-center border border-gray-200"
                  >
                    <Calendar size={15} className="text-hw-green" />
                    <span>Jadwal Pelatihan Lain yang Dibuka</span>
                  </button>
                )}
              </div>

              {/* Salam Pembuka Peserta Pelatihan Hizbul Wathan */}
              {(() => {
                const participantName =
                  String(
                    userApp?.nama ||
                      userApp?.namaLengkap ||
                      (!isSuperAdminPreviewMode ? user?.namaLengkap : '') ||
                      'Peserta Pelatihan'
                  ).trim();
                const rawParticipantPhoto = String(
                  userApp?.photo ||
                    (userApp as any)?.foto ||
                    (userApp as any)?.fotoUrl ||
                    (!isSuperAdminPreviewMode
                      ? user?.photo || (user as any)?.foto || (user as any)?.fotoUrl || ''
                      : '')
                ).trim();
                const resolvedParticipantPhoto = rawParticipantPhoto
                  ? getCorsSafeUrl(getDriveDirectLink(rawParticipantPhoto) || rawParticipantPhoto) || rawParticipantPhoto
                  : '';
                const nameInitials = participantName
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() || '')
                  .join('') || 'HW';
                const participantOrigin = String(
                  userApp?.asalDaerah || (!isSuperAdminPreviewMode ? user?.asalKwarda : '') || userApp?.qabilah || ''
                ).trim();

                return (
                  <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-teal-700 to-emerald-900 p-5 sm:p-6 text-white shadow-md border border-emerald-600/40 text-left">
                    {/* Decorative soft ambient accents */}
                    <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-amber-400/20 blur-2xl" />
                    <div className="pointer-events-none absolute -bottom-20 -left-12 w-52 h-52 rounded-full bg-teal-300/15 blur-2xl" />
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-300 via-yellow-400 to-emerald-300" />

                    <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
                      {/* Foto Peserta di Sebelah Kiri */}
                      <div className="shrink-0 flex flex-col items-center gap-1.5">
                        <div className="relative w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 rounded-2xl overflow-hidden ring-3 ring-amber-300/85 shadow-lg bg-gradient-to-br from-emerald-950 to-teal-800 flex items-center justify-center">
                          <span className="font-display font-black text-2xl sm:text-3xl text-amber-200 select-none">
                            {nameInitials}
                          </span>
                          {resolvedParticipantPhoto && (
                            <img
                              src={resolvedParticipantPhoto}
                              alt={participantName}
                              referrerPolicy="no-referrer"
                              className="absolute inset-0 w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          )}
                        </div>
                        {participantOrigin && (
                          <span className="text-[10px] font-bold text-emerald-100/90 bg-white/10 border border-white/15 px-2.5 py-0.5 rounded-md max-w-[130px] truncate text-center">
                            {participantOrigin}
                          </span>
                        )}
                      </div>

                      {/* Salam Greeting & Kutipan UU Pandu HW No. 7 di Sebelah Kanan */}
                      <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                        <div className="space-y-1">
                          <h2 className="font-display font-black text-lg sm:text-xl md:text-2xl text-white leading-snug tracking-tight">
                            Selamat Datang, <span className="text-amber-300">{participantName}</span>! 👋
                          </h2>
                          <p className="text-xs sm:text-[13.5px] text-emerald-50/95 leading-relaxed">
                            Selamat mengikuti Pelatihan Hizbul Wathan. Ikuti setiap materi dengan penuh semangat, disiplin, dan kesungguhan. Laksanakan setiap arahan pelatih dengan taat dan penuh tanggung jawab sesuai <strong>UU Pandu HW Nomor 7</strong>.
                          </p>
                        </div>

                        <blockquote className="rounded-2xl bg-white/12 backdrop-blur-xs border border-amber-300/35 border-l-4 border-l-amber-300 px-3.5 py-2.5 shadow-2xs">
                          <p className="text-xs sm:text-sm font-bold italic text-amber-100 leading-relaxed">
                            &ldquo;Pandu Hizbul Wathan itu siap melaksanakan perintah tanpa membantah.&rdquo;
                          </p>
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-amber-200/85 mt-0.5">
                            — Undang-Undang Pandu Hizbul Wathan Nomor 7
                          </span>
                        </blockquote>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Verified Activity Header Summary */}
              {(() => {
                const rawImg = selectedActivity.gambarUrl || selectedActivity.imageUrl || selectedActivity.gambar || selectedActivity.posterUrl || selectedActivity.coverImage || selectedActivity.thumbnailUrl;
                const cleanRawImg = rawImg && !String(rawImg).includes('unsplash.com') ? rawImg : '';
                const img = cleanRawImg ? (getDriveDirectLink(cleanRawImg) || cleanRawImg) : '';

                const normalizeDownloadHref = (raw: any): string => {
                  const s = String(raw || '').trim();
                  if (!s) return '';
                  if (/^https?:\/\//i.test(s)) return s;
                  return `https://${s}`;
                };

                const proposalHref = normalizeDownloadHref(
                  selectedActivity.proposalUrl ||
                  (selectedActivity as any).linkProposal ||
                  (selectedActivity as any).proposal ||
                  (selectedActivity as any).silabusUrl
                );
                const jadwalHref = normalizeDownloadHref(
                  selectedActivity.jadwalUrl ||
                  (selectedActivity as any).jadwalPelatihanUrl ||
                  (selectedActivity as any).linkJadwal
                );

                return (
                  <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs text-left overflow-hidden relative grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                    <div className="lg:col-span-4 h-36 sm:h-40 w-full rounded-2xl overflow-hidden bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 relative shadow-inner flex items-center justify-center">
                      {img ? (
                        <img 
                          src={getCorsSafeUrl(img, selectedActivity.id) || img} 
                          alt={selectedActivity.namaKegiatan} 
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover" 
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <GraduationCap size={32} className="text-white/85" />
                      )}
                      <div className="absolute top-3 left-3 bg-black/65 backdrop-blur-md text-white text-[9.5px] font-black uppercase tracking-widest px-3 py-1 rounded-xl border border-white/20 shadow-xs">
                        {selectedActivity.jenisPelatihan || selectedLevel}
                      </div>
                    </div>

                    <div className="lg:col-span-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg bg-emerald-700 text-white">
                            {selectedActivity.jenisPelatihan || selectedLevel}
                          </span>
                          {userApp?.statusKelulusan === 'Lulus' && (
                            <span className="text-[10px] font-black bg-amber-500 text-white px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1 shadow-xs">
                              <Sparkles size={12} /> LULUS PELATIHAN
                            </span>
                          )}
                        </div>
                        <h3 className="font-display font-black text-gray-800 text-lg sm:text-xl leading-snug">
                          {selectedActivity.namaKegiatan}
                        </h3>
                        <p className="text-xs text-gray-500 font-medium">
                          {selectedActivity.lokasiPelatihan || 'Pusdiklat HW'} • {selectedActivity.tanggalPelatihan || 'Jadwal Pelatihan'}
                        </p>
                      </div>

                      {(proposalHref || jadwalHref) && (
                        <div className="flex flex-wrap sm:flex-nowrap md:flex-col xl:flex-row items-stretch sm:items-center gap-2 shrink-0">
                          {proposalHref && (
                            <a
                              href={proposalHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-xs transition-all whitespace-nowrap"
                            >
                              <Download size={14} />
                              <span>Surat / Proposal</span>
                            </a>
                          )}
                          {jadwalHref && (
                            <a
                              href={jadwalHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-xs transition-all whitespace-nowrap"
                            >
                              <Calendar size={14} />
                              <span>Jadwal Pelatihan</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* PARTICIPANT QUICK RECAP BANNER: ATTENDANCE STATUS & PRE/POST TEST SCORES */}
              {(() => {
                const attendanceMap = parseAttendance(userApp);
                const totalCurriculumSessions = program.sessions.length;
                const attendedSessionsCount = program.sessions.filter((ses) => {
                  const st = getAttendanceStatus(attendanceMap, ses.id);
                  return st === 'hadir';
                }).length;
                const izinCount = program.sessions.filter((ses) => getAttendanceStatus(attendanceMap, ses.id) === 'izin').length;
                const absenCount = program.sessions.filter((ses) => getAttendanceStatus(attendanceMap, ses.id) === 'absen').length;
                const recordedSessionsCount = attendedSessionsCount + izinCount + absenCount;
                const unrecordedSessionsCount = Math.max(0, totalCurriculumSessions - recordedSessionsCount);
                const attendancePercentage = totalCurriculumSessions > 0 
                  ? Math.round((attendedSessionsCount / totalCurriculumSessions) * 100) 
                  : 0;

                const preQsForDash = getQuestionsForTarget(trainingSettings, activeTargetKey, 'pre_test');
                const postQsForDash = getQuestionsForTarget(trainingSettings, activeTargetKey, 'post_test');
                const preScore = getAppPreTestScore(userApp, preQsForDash);
                const postScore = getAppPostTestScore(userApp, postQsForDash);
                const hasPreScore = preScore !== null;
                const hasPostScore = postScore !== null;

                return (
                  <div className="relative bg-gradient-to-br from-orange-50/85 via-amber-50/75 to-yellow-50/85 p-4 sm:p-5 md:p-6 rounded-3xl border border-amber-300/75 shadow-sm space-y-4 text-left w-full overflow-hidden">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-400 via-amber-400 to-yellow-400" />
                    <div className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-orange-300/20 blur-2xl" />
                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200/80 pb-3.5">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-amber-900 bg-white/85 px-2.5 py-0.5 rounded-full border border-amber-300/80 shadow-2xs">
                            Dasbor Rekap Akademik & Kehadiran Peserta
                          </span>
                          <span className="text-[10px] text-amber-800/75 font-semibold">• Real-time Sync</span>
                        </div>
                        <h4 className="text-base sm:text-lg font-black text-amber-950 font-display tracking-tight leading-snug">
                          Ringkasan Status Kehadiran & Rekap Nilai Ujian
                        </h4>
                      </div>
                      {unrecordedSessionsCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/90 text-amber-900 border border-amber-300 rounded-full text-xs font-bold self-start sm:self-auto shrink-0 shadow-2xs">
                          <AlertCircle size={14} className="text-orange-500 shrink-0" />
                          <span>{unrecordedSessionsCount} Sesi Belum Presensi</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/90 text-emerald-900 border border-emerald-300 rounded-full text-xs font-bold self-start sm:self-auto shrink-0 shadow-2xs">
                          <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                          <span>Presensi Lengkap ({totalCurriculumSessions}/{totalCurriculumSessions})</span>
                        </span>
                      )}
                    </div>

                    {/* 4 Responsive Stat Cards */}
                    <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-3.5">
                      
                      {/* CARD 1: STATUS PRESENSI */}
                      <div 
                        onClick={() => setActiveTab('presensi')}
                        className="bg-gradient-to-br from-white via-emerald-50/85 to-teal-50/75 p-4 rounded-2xl border border-emerald-200/90 hover:border-emerald-400 shadow-2xs cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group flex flex-col justify-between min-w-0 overflow-hidden min-h-[145px]"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-black shrink-0">1</span>
                            <span className="text-xs font-black uppercase tracking-wider text-emerald-950 truncate">Kehadiran</span>
                          </div>
                          <div className="w-7 h-7 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-2xs group-hover:scale-110 transition-transform shrink-0">
                            <CheckCircle2 size={15} />
                          </div>
                        </div>
                        
                        <div className="my-2 min-w-0">
                          <div className="text-xl sm:text-2xl font-black text-emerald-950 font-display tracking-tight leading-none truncate">
                            {attendancePercentage}%
                          </div>
                          <p className="text-[11px] sm:text-xs font-semibold text-emerald-850/90 mt-1 leading-snug truncate">
                            {attendedSessionsCount} Hadir • {recordedSessionsCount}/{totalCurriculumSessions} Sesi
                          </p>
                        </div>

                        <div className="pt-2 mt-auto border-t border-emerald-200/70 flex items-center justify-between gap-1 text-[11px] font-bold min-w-0">
                          <span className={`truncate flex-1 text-left ${unrecordedSessionsCount > 0 ? 'text-amber-800' : 'text-emerald-800'}`}>
                            {unrecordedSessionsCount > 0 ? `⚠️ ${unrecordedSessionsCount} Belum Presensi` : '✓ Lengkap'}
                          </span>
                          <span className="text-emerald-900 group-hover:underline shrink-0 flex items-center gap-1 font-extrabold">
                            Buka →
                          </span>
                        </div>
                      </div>

                      {/* CARD 2: HASIL PRE TEST */}
                      <div 
                        onClick={() => setActiveTab('tugas')}
                        className="bg-gradient-to-br from-white via-teal-50/85 to-cyan-50/75 p-4 rounded-2xl border border-teal-200/90 hover:border-teal-400 shadow-2xs cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group flex flex-col justify-between min-w-0 overflow-hidden min-h-[145px]"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px] font-black shrink-0">2</span>
                            <span className="text-xs font-black uppercase tracking-wider text-teal-950 truncate">Pre Test</span>
                          </div>
                          <div className="w-7 h-7 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-2xs group-hover:scale-110 transition-transform shrink-0">
                            <Sparkles size={15} />
                          </div>
                        </div>

                        <div className="my-2 min-w-0">
                          <div className="text-xl sm:text-2xl font-black text-teal-950 font-display tracking-tight leading-none truncate">
                            {hasPreScore ? `${preScore} / 100` : 'Belum Tes'}
                          </div>
                          <p className="text-[11px] sm:text-xs font-semibold text-teal-850/90 mt-1 leading-snug truncate">
                            {hasPreScore ? '✓ Evaluasi Awal Selesai' : 'Evaluasi Awal Kurikulum'}
                          </p>
                        </div>

                        <div className="pt-2 mt-auto border-t border-teal-200/70 flex items-center justify-between gap-1 text-[11px] font-bold min-w-0">
                          <span className={`truncate flex-1 text-left ${hasPreScore ? 'text-teal-800 font-extrabold' : 'text-amber-800'}`}>
                            {hasPreScore ? 'Terekap di Sistem' : 'Belum Selesai'}
                          </span>
                          <span className="text-teal-900 group-hover:underline shrink-0 flex items-center gap-1 font-extrabold">
                            {hasPreScore ? 'Tinjau →' : 'Mulai →'}
                          </span>
                        </div>
                      </div>

                      {/* CARD 3: HASIL POST TEST */}
                      <div 
                        onClick={() => setActiveTab('tugas')}
                        className="bg-gradient-to-br from-white via-blue-50/85 to-indigo-50/75 p-4 rounded-2xl border border-blue-200/90 hover:border-blue-400 shadow-2xs cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group flex flex-col justify-between min-w-0 overflow-hidden min-h-[145px]"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-black shrink-0">3</span>
                            <span className="text-xs font-black uppercase tracking-wider text-blue-950 truncate">Post Test</span>
                          </div>
                          <div className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-2xs group-hover:scale-110 transition-transform shrink-0">
                            <Award size={15} />
                          </div>
                        </div>

                        <div className="my-2 min-w-0">
                          <div className="text-xl sm:text-2xl font-black text-blue-950 font-display tracking-tight leading-none truncate">
                            {hasPostScore ? `${postScore} / 100` : 'Belum Tes'}
                          </div>
                          <p className="text-[11px] sm:text-xs font-semibold text-blue-850/90 mt-1 leading-snug truncate">
                            {(() => {
                              const kkmTarget = Number(getTestConfigForTarget(trainingSettings, activeTargetKey, 'post_test').passingScore ?? 70);
                              return hasPostScore ? (postScore! >= kkmTarget ? `✓ Lulus KKM (≥${kkmTarget})` : `⚠️ Di Bawah KKM (≥${kkmTarget})`) : 'Syarat Kelulusan Akhir';
                            })()}
                          </p>
                        </div>

                        <div className="pt-2 mt-auto border-t border-blue-200/70 flex items-center justify-between gap-1 text-[11px] font-bold min-w-0">
                          <span className={`truncate flex-1 text-left ${hasPostScore ? 'text-blue-800 font-extrabold' : 'text-amber-800'}`}>
                            {hasPostScore ? 'Terekap di Sistem' : 'Belum Selesai'}
                          </span>
                          <span className="text-blue-900 group-hover:underline shrink-0 flex items-center gap-1 font-extrabold">
                            {hasPostScore ? 'Tinjau →' : 'Mulai →'}
                          </span>
                        </div>
                      </div>

                      {/* CARD 4: STATUS AKHIR */}
                      <div 
                        onClick={() => setActiveTab('piagam')}
                        className="bg-gradient-to-br from-white via-amber-50/90 to-orange-50/75 p-4 rounded-2xl border border-amber-300/85 hover:border-amber-500 shadow-2xs cursor-pointer transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 group flex flex-col justify-between min-w-0 overflow-hidden min-h-[145px]"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px] font-black shrink-0">4</span>
                            <span className="text-xs font-black uppercase tracking-wider text-amber-950 truncate">Kelulusan</span>
                          </div>
                          <div className="w-7 h-7 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-2xs group-hover:scale-110 transition-transform shrink-0">
                            <GraduationCap size={15} />
                          </div>
                        </div>

                        <div className="my-2 min-w-0">
                          {(() => {
                            const postKkm = Number(getTestConfigForTarget(trainingSettings, activeTargetKey, 'post_test').passingScore ?? resolvedProgramMeta.defaultKkm ?? 70);
                            const liveEval = computeConsolidatedEvaluation(
                              userApp,
                              program.sessions,
                              program.assignments.length,
                              postKkm,
                              resolvedProgramMeta.minAttendancePercent
                            );
                            return (
                              <>
                                <div className="text-base sm:text-lg font-black text-amber-950 font-display tracking-tight leading-tight truncate">
                                  {liveEval.displayStatus}
                                </div>
                                <p className="text-[11px] sm:text-xs font-semibold text-amber-900/90 mt-1 leading-snug truncate tabular-nums">
                                  Skor Akhir: {liveEval.finalScore}% · PW2: {liveEval.pw2Pct}%
                                </p>
                              </>
                            );
                          })()}
                        </div>

                        <div className="pt-2 mt-auto border-t border-amber-200/70 flex items-center justify-between gap-1 text-[11px] font-bold min-w-0">
                          <span className="text-amber-900 truncate flex-1 text-left">Piagam Pelatihan</span>
                          <span className="text-amber-900 group-hover:underline shrink-0 flex items-center gap-1 font-extrabold">
                            Buka →
                          </span>
                        </div>
                      </div>

                    </div>
                  </div>
                );
              })()}

              {/* Portal Navigation Tabs: 5 Pure Participant Menus */}
              {(() => {
                const attendanceMap = parseAttendance(userApp);
                const postKkm = Number(getTestConfigForTarget(trainingSettings, activeTargetKey, 'post_test').passingScore ?? resolvedProgramMeta.defaultKkm ?? 70);
                const evalSummary = computeConsolidatedEvaluation(
                  userApp,
                  program.sessions,
                  program.assignments.length,
                  postKkm,
                  resolvedProgramMeta.minAttendancePercent
                );
                const totalCurriculumSessions = evalSummary.totalSessions;
                const attendedSessionsCount = evalSummary.attendanceHadir;
                const attendancePercentage = evalSummary.attendancePct;
                const isPiagamValidated = evalSummary.isPiagamValidated;
                const pw2Summary = extractPenugasanWajib2(userApp);
                const activeTrainersForPortal = getActiveTrainersForActivity(selectedActivity, trainingSettings);
                const trainerEvalProgress = computeParticipantEvaluationProgress(
                  activeTrainersForPortal,
                  participantTrainerEvaluations
                );
                const detectedParticipantName =
                  userApp?.nama ||
                  userApp?.namaLengkap ||
                  (!isSuperAdminPreviewMode ? (user?.namaLengkap || user?.nama) : '') ||
                  'Peserta Pelatihan';
                const portalTrainingName =
                  selectedActivity?.namaKegiatan ||
                  userApp?.pelatihanAkanDiikuti ||
                  selectedActivity?.jenisPelatihan ||
                  'Pelatihan HW Jateng';
                const trainerEvaluationPanelNode = (
                  <ParticipantTrainerEvaluationPanel
                    trainingId={portalCanonicalTrainingId}
                    trainingName={portalTrainingName}
                    participantId={portalCanonicalParticipantId}
                    participantName={detectedParticipantName}
                    participantEmail={userApp?.email || (!isSuperAdminPreviewMode ? user?.email : undefined)}
                    participantNoKta={userApp?.noKta || userApp?.nomorKta || (!isSuperAdminPreviewMode ? user?.noKta : undefined)}
                    participantAsalDaerah={userApp?.asalDaerah || (!isSuperAdminPreviewMode ? user?.asalKwarda : undefined)}
                    activeTrainers={activeTrainersForPortal}
                    evaluations={participantTrainerEvaluations}
                    progress={trainerEvalProgress}
                    isPreviewMode={isSuperAdminPreviewMode}
                    onEvaluationSaved={(savedRecord) => {
                      setParticipantTrainerEvaluations((prev) =>
                        prev.some((item) => item.id === savedRecord.id)
                          ? prev.map((item) => (item.id === savedRecord.id ? savedRecord : item))
                          : [savedRecord, ...prev]
                      );
                    }}
                  />
                );

                const trainingEvalProgress = computeTrainingEvaluationProgress(
                  participantTrainingEvaluation?.answers,
                  participantTrainingEvaluation?.completionStatus
                );
                const portalTrainingDate =
                  selectedActivity?.tanggalPelatihan ||
                  (selectedActivity as any)?.tanggal ||
                  userApp?.tanggalPelatihan ||
                  '';
                const portalTrainingLocation =
                  selectedActivity?.lokasiPelatihan ||
                  (selectedActivity as any)?.lokasi ||
                  userApp?.lokasiPelatihan ||
                  '';
                const trainingEvaluationPanelNode = (
                  <ParticipantTrainingEvaluationPanel
                    trainingId={portalCanonicalTrainingId}
                    trainingName={portalTrainingName}
                    trainingDate={portalTrainingDate}
                    trainingLocation={portalTrainingLocation}
                    participantId={portalCanonicalParticipantId}
                    participantName={detectedParticipantName}
                    participantEmail={userApp?.email || (!isSuperAdminPreviewMode ? user?.email : undefined)}
                    participantNoKta={userApp?.noKta || userApp?.nomorKta || (!isSuperAdminPreviewMode ? user?.noKta : undefined)}
                    participantAsalDaerah={userApp?.asalDaerah || (!isSuperAdminPreviewMode ? user?.asalKwarda : undefined)}
                    evaluation={participantTrainingEvaluation}
                    isPreviewMode={isSuperAdminPreviewMode}
                    onEvaluationSaved={(savedRecord) => {
                      setParticipantTrainingEvaluation(savedRecord);
                    }}
                  />
                );

                const peerEvalProgress = computeEvaluatorProgress(
                  activePeersForPortal,
                  participantPeerGivenEvaluations
                );
                const peerEvaluationPanelNode = (
                  <ParticipantPeerEvaluationPanel
                    trainingId={portalCanonicalTrainingId}
                    trainingName={portalTrainingName}
                    participantId={portalCanonicalParticipantId}
                    participantName={detectedParticipantName}
                    participantEmail={userApp?.email || (!isSuperAdminPreviewMode ? user?.email : undefined)}
                    participantNoKta={userApp?.noKta || userApp?.nomorKta || (!isSuperAdminPreviewMode ? user?.noKta : undefined)}
                    peersToEvaluate={activePeersForPortal}
                    givenEvaluations={participantPeerGivenEvaluations}
                    receivedSummary={participantPeerReceivedSummary}
                    progress={peerEvalProgress}
                    isPreviewMode={isSuperAdminPreviewMode}
                    onEvaluationSaved={(savedRecord) => {
                      setParticipantPeerGivenEvaluations((prev) =>
                        prev.some((item) => item.id === savedRecord.id)
                          ? prev.map((item) => (item.id === savedRecord.id ? savedRecord : item))
                          : [savedRecord, ...prev]
                      );
                    }}
                  />
                );

                return (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                          Menu & Fitur Portal Peserta Pelatihan
                        </span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                          8 Menu Pelatihan · Sinkron Realtime
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {[
                          { id: 'materi', title: '1. Materi Pelatihan', sub: 'Modul & PDF Ajar', icon: BookOpen, color: 'bg-emerald-600' },
                          { id: 'presensi', title: '2. Presensi', sub: `Kehadiran: ${attendancePercentage}%`, icon: CheckCircle2, color: 'bg-teal-600' },
                          { id: 'tugas', title: '3. Penugasan Wajib 1', sub: `Pre/Post Test (${evalSummary.pw1Pct}%)`, icon: FileText, color: 'bg-blue-600' },
                          { id: 'tugas2', title: '4. Penugasan Wajib 2', sub: `Syiar, Refleksi & RTL (${pw2Summary.scores.overall}%)`, icon: ClipboardList, color: 'bg-indigo-600' },
                          {
                            id: 'penilaian_pelatih',
                            title: '5. Penilaian Pelatih',
                            sub:
                              trainerEvalProgress.totalTrainers > 0
                                ? `Evaluasi Kinerja Pelatih · ${trainerEvalProgress.evaluatedCount}/${trainerEvalProgress.totalTrainers} (${trainerEvalProgress.percentage}%)`
                                : 'Evaluasi & Penilaian Kinerja Pelatih',
                            icon: Star,
                            color: 'bg-emerald-700',
                            progressPct: trainerEvalProgress.totalTrainers > 0 ? trainerEvalProgress.percentage : undefined
                          },
                          {
                            id: 'penilaian_pelatihan',
                            title: '6. Penilaian Pelatihan',
                            sub:
                              trainingEvalProgress.isComplete
                                ? 'Selesai ✓ (38/38 · 100%)'
                                : trainingEvalProgress.answeredCount > 0
                                  ? `Lanjutkan · ${trainingEvalProgress.answeredCount}/38 (${formatIndonesianPercent(trainingEvalProgress.percentage)})`
                                  : 'Evaluasi penyelenggaraan & pelaksanaan pelatihan',
                            icon: ClipboardCheck,
                            color: 'bg-teal-700',
                            progressPct: trainingEvalProgress.percentage
                          },
                          {
                            id: 'penilaian_peserta',
                            title: '7. Penilaian Peserta',
                            sub: peerEvalProgress.isSoloParticipant
                              ? 'Belum ada rekan lain · Menunggu peserta'
                              : peerEvalProgress.isComplete
                                ? `Selesai ✓ (${peerEvalProgress.evaluatedPeersCount}/${peerEvalProgress.requiredPeersCount} · 100%)`
                                : `${peerEvalProgress.statusLabel} · ${peerEvalProgress.evaluatedPeersCount}/${peerEvalProgress.requiredPeersCount} rekan (Sisa ${peerEvalProgress.remainingPeersCount} · ${formatPeerPercent(peerEvalProgress.percentage)})`,
                            icon: Users,
                            color: 'bg-emerald-800',
                            progressPct: peerEvalProgress.percentage
                          },
                          { id: 'piagam', title: '8. Piagam Pelatihan', sub: isPiagamValidated ? `Terbit ✓ (${evalSummary.finalScore}%)` : `Progres: ${evalSummary.finalScore}%`, icon: Award, color: 'bg-amber-600' }
                        ].map((tab: any) => {
                          const Icon = tab.icon;
                          const isActive = activeTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              onClick={() => setActiveTab(tab.id as any)}
                              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer shadow-xs flex flex-col justify-between group ${
                                isActive
                                  ? 'bg-gradient-to-br from-emerald-800 via-hw-green to-teal-800 text-white border-emerald-500 ring-2 ring-emerald-400/50 shadow-md scale-[1.01]'
                                  : 'bg-white hover:bg-emerald-50/50 text-gray-800 border-gray-200 hover:border-emerald-300 hover:scale-[1.01]'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black transition-transform group-hover:scale-110 ${
                                  isActive ? 'bg-white text-emerald-950 shadow-xs' : `${tab.color} text-white`
                                }`}>
                                  <Icon size={16} />
                                </div>
                                {isActive && (
                                  <span className="text-[9px] font-black uppercase tracking-wider bg-white/20 text-white px-2 py-0.5 rounded-full backdrop-blur-md">
                                    Aktif
                                  </span>
                                )}
                              </div>
                              <div>
                                <div className={`text-xs font-black uppercase tracking-wider leading-snug ${isActive ? 'text-white' : 'text-gray-800'}`}>
                                  {tab.title}
                                </div>
                                <div className={`text-[10px] font-medium mt-0.5 tabular-nums leading-snug ${isActive ? 'text-emerald-100' : 'text-gray-500'}`}>
                                  {tab.sub}
                                </div>
                                {typeof tab.progressPct === 'number' && (
                                  <div className={`w-full h-1.5 rounded-full overflow-hidden mt-2 ${isActive ? 'bg-black/25' : 'bg-slate-100'}`}>
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        isActive ? 'bg-amber-300' : tab.progressPct >= 100 ? 'bg-emerald-600' : 'bg-teal-500'
                                      }`}
                                      style={{ width: `${Math.min(100, tab.progressPct)}%` }}
                                    />
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* TAB CONTENTS */}
                    <div className="min-h-[300px]">
                      
                      {/* 1. MATERI PELATIHAN TAB */}
                      {activeTab === 'materi' && (() => {
                        const normalizedMateriQuery = materiSearchQuery.trim().toLowerCase();
                        const filteredMateriList = normalizedMateriQuery
                          ? materiList.filter((item) => {
                              const haystack = `${item.judul || ''} ${item.konten || ''} ${item.deskripsi || ''} ${item.pemateri || ''} ${item.kategori || ''} ${item.tanggal || ''}`.toLowerCase();
                              return haystack.includes(normalizedMateriQuery);
                            })
                          : materiList;

                        return (
                          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 text-left">
                            <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                                  Materi & Modul Pembelajaran {selectedActivity.jenisPelatihan || selectedLevel}
                                </h4>
                                <span className="text-[9px] font-black bg-hw-green/10 text-hw-green px-2.5 py-1 rounded-md uppercase shrink-0 tabular-nums">
                                  {normalizedMateriQuery
                                    ? `${filteredMateriList.length} / ${materiList.length} Berkas`
                                    : `${materiList.length} Berkas`}
                                </span>
                              </div>
                              <p className="text-xs text-gray-400">
                                Unduh berkas materi, slide presentasi, dan buku panduan kurikulum resmi yang disediakan oleh Tim Pelatih Hizbul Wathan.
                              </p>

                              {/* Kolom Pencarian Materi Pembelajaran + Tombol X Clear */}
                              {materiList.length > 0 && (
                                <div className="relative pt-1">
                                  <Search
                                    size={16}
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 mt-0.5 text-slate-400 pointer-events-none"
                                  />
                                  <input
                                    type="text"
                                    value={materiSearchQuery}
                                    onChange={(e) => setMateriSearchQuery(e.target.value)}
                                    placeholder="Cari judul materi atau pemateri (contoh: Sasaran, Kemuhammadiyahan, AD/ART)..."
                                    aria-label="Cari materi modul pembelajaran"
                                    className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-all"
                                  />
                                  {materiSearchQuery && (
                                    <button
                                      type="button"
                                      onClick={() => setMateriSearchQuery('')}
                                      aria-label="Hapus pencarian materi"
                                      title="Hapus semua pencarian"
                                      className="absolute right-2.5 top-1/2 -translate-y-1/2 mt-0.5 w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    >
                                      <X size={15} />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {loadingMateri ? (
                              <div className="flex flex-col items-center justify-center py-10 space-y-2 bg-white rounded-3xl border border-gray-100 shadow-sm">
                                <Loader2 className="animate-spin text-hw-green" size={24} />
                                <p className="text-xs text-gray-400 font-bold uppercase tracking-widest">Memuat berkas materi...</p>
                              </div>
                            ) : materiList.length === 0 ? (
                              <div className="bg-white p-8 rounded-3xl border border-gray-100 text-center text-gray-400 shadow-sm">
                                <FileText size={28} className="mx-auto text-gray-300 mb-2" />
                                <p className="text-xs font-bold">Belum ada berkas materi tambahan yang diunggah untuk tingkat ini.</p>
                              </div>
                            ) : filteredMateriList.length === 0 ? (
                              <div className="bg-white p-8 rounded-3xl border border-dashed border-slate-200 text-center space-y-3">
                                <Search size={26} className="mx-auto text-slate-300" />
                                <div className="space-y-1">
                                  <p className="text-sm font-bold text-slate-800">
                                    Materi "{materiSearchQuery.trim()}" tidak ditemukan
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    Coba kata kunci lain atau hapus pencarian untuk menampilkan seluruh {materiList.length} berkas materi.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setMateriSearchQuery('')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                                >
                                  <X size={14} />
                                  <span>Hapus Pencarian</span>
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                                {filteredMateriList.map((item, index) => {
                                  const downloadHref = resolveMateriLinkHref(
                                    item.driveUrl || item.linkExternal || item.materiUrl || ''
                                  );
                                  const parsedDate = item.tanggal ? new Date(item.tanggal) : null;
                                  const dateLabel =
                                    parsedDate && !isNaN(parsedDate.getTime())
                                      ? parsedDate.toLocaleDateString('id-ID')
                                      : (item.tanggal || '-');

                                  return (
                                    <div
                                      key={`materi-item-${item.id}-${index}`}
                                      className="bg-white rounded-2xl p-4 shadow-xs border border-gray-100 hover:shadow-sm transition-all flex items-center gap-3.5 text-left"
                                    >
                                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-gray-50 flex items-center justify-center border border-gray-100">
                                        <img 
                                          src={getCorsSafeUrl(item.coverImage, item.updatedAt || item.id) || 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'} 
                                          alt={item.judul} 
                                          className="w-full h-full object-cover" 
                                        />
                                      </div>
                                      
                                      <div className="flex-1 min-w-0">
                                        <h5 className="font-display font-bold text-gray-800 text-xs leading-snug break-words">
                                          {item.judul}
                                        </h5>
                                        <div className="flex items-center gap-1.5 flex-wrap text-gray-400 text-[10px] font-medium mt-1">
                                          <span>Tanggal: {dateLabel}</span>
                                          {item.pemateri && (
                                            <>
                                              <span>•</span>
                                              <span className="text-gray-600 font-semibold break-words">Oleh: {item.pemateri}</span>
                                            </>
                                          )}
                                        </div>
                                      </div>

                                      {downloadHref && (
                                        <div className="shrink-0 ml-auto">
                                          <a 
                                            href={downloadHref} 
                                            target="_blank" 
                                            rel="noopener noreferrer" 
                                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-hw-green/10 text-hw-green hover:bg-hw-green hover:text-white rounded-xl transition-all font-black text-xs uppercase whitespace-nowrap border border-hw-green/20"
                                            title="Unduh / Buka Berkas Materi"
                                          >
                                            <Download size={14} />
                                            <span>Unduh</span>
                                          </a>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                          {/* Ringkasan Informasi & Tata Tertib Pelatihan */}
                          <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                            <div className="flex items-center gap-2">
                              <ScrollText className="text-hw-green" size={18} />
                              <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                                Deskripsi & Panduan Pelatihan
                              </h4>
                            </div>
                            <p className="text-xs text-gray-600 leading-relaxed">
                              {selectedActivity.deskripsi || program.description}
                            </p>
                          </div>
                          </motion.div>
                        );
                      })()}

                      {/* 2. PRESENSI SESUAI MATERI KURIKULUM TAB */}
                      {activeTab === 'presensi' && (() => {
                        const izinCount = program.sessions.filter(ses => getAttendanceStatus(attendanceMap, ses.id) === 'izin').length;
                        const absenCount = program.sessions.filter(ses => getAttendanceStatus(attendanceMap, ses.id) === 'absen').length;
                        const belumCount = totalCurriculumSessions - (attendedSessionsCount + izinCount + absenCount);

                        return (
                          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 text-left">
                            
                            {/* Rekap Persentase & Otomatisasi Sync Ke Dashboard Admin / Pelatih */}
                            <div className="bg-gradient-to-br from-teal-900 via-emerald-800 to-teal-950 rounded-3xl p-5 sm:p-6 text-white shadow-lg space-y-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-200 bg-white/10 px-2.5 py-0.5 rounded-full">
                                    Presensi Real-Time Tersinkronisasi
                                  </span>
                                  <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wide mt-1">
                                    Rekap Presensi Materi Kurikulum
                                  </h3>
                                </div>
                                <div className="bg-white/15 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/20 text-center sm:text-right shrink-0">
                                  <span className="text-[10px] text-emerald-200 uppercase font-black tracking-wider block">Persentase Kehadiran</span>
                                  <span className="text-2xl font-black text-amber-300 font-display">{attendancePercentage}%</span>
                                </div>
                              </div>

                              {/* Progress bar */}
                              <div className="space-y-1.5">
                                <div className="flex justify-between text-[11px] font-bold text-emerald-100">
                                  <span>Tingkat Partisipasi Sesi</span>
                                  <span>{attendedSessionsCount} dari {totalCurriculumSessions} Sesi Hadir</span>
                                </div>
                                <div className="w-full bg-black/30 rounded-full h-3.5 p-0.5 border border-white/20 overflow-hidden">
                                  <div 
                                    className="bg-gradient-to-r from-amber-400 to-emerald-400 h-full rounded-full transition-all duration-500 shadow-sm"
                                    style={{ width: `${Math.min(100, Math.max(0, attendancePercentage))}%` }}
                                  />
                                </div>
                              </div>

                              {/* Grid Stat Presensi */}
                              <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                                <div className="bg-white/10 rounded-xl p-2 border border-white/10">
                                  <span className="text-[9px] font-bold uppercase text-emerald-200 block">Hadir</span>
                                  <span className="text-sm font-black text-white">{attendedSessionsCount}</span>
                                </div>
                                <div className="bg-white/10 rounded-xl p-2 border border-white/10">
                                  <span className="text-[9px] font-bold uppercase text-blue-200 block">Izin</span>
                                  <span className="text-sm font-black text-white">{izinCount}</span>
                                </div>
                                <div className="bg-white/10 rounded-xl p-2 border border-white/10">
                                  <span className="text-[9px] font-bold uppercase text-red-200 block">Tidak Hadir</span>
                                  <span className="text-sm font-black text-white">{absenCount}</span>
                                </div>
                                <div className="bg-white/10 rounded-xl p-2 border border-white/10">
                                  <span className="text-[9px] font-bold uppercase text-gray-300 block">Belum Isi</span>
                                  <span className="text-sm font-black text-white">{belumCount}</span>
                                </div>
                              </div>

                              {/* Highlight Real-time notice */}
                              <div className="bg-black/20 p-3 rounded-2xl border border-white/15 text-[11px] text-emerald-100 flex items-start gap-2 leading-relaxed">
                                <Sparkles size={16} className="text-amber-300 shrink-0 mt-0.5" />
                                <span>
                                  <strong>Otomatis Terekap:</strong> Setiap kali Anda mengisi presensi pada sesi di bawah ini, data presensi dan persentasenya akan <strong>langsung terakumulasi dan muncul di dasbor Admin, Tim Pelatih, dan Asisten Pelatih</strong> untuk evaluasi kelulusan.
                                </span>
                              </div>
                            </div>

                            {/* Daftar Sesi Materi Kurikulum */}
                            {(() => {
                              const normalizedPresensiQuery = presensiSearchQuery.trim().toLowerCase();
                              const filteredPresensiSessions = normalizedPresensiQuery
                                ? program.sessions.filter((ses, idx) => {
                                    const haystack = `${ses.id || ''} sesi ${idx + 1} materi ${idx + 1} ${ses.title || ''} ${ses.description || ''}`.toLowerCase();
                                    return haystack.includes(normalizedPresensiQuery);
                                  })
                                : program.sessions;

                              return (
                                <>
                                  <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                                        Daftar Sesi Materi Kurikulum ({program.sessions.length} Sesi)
                                      </h4>
                                      <span className="text-[10px] font-bold text-gray-500 tabular-nums">
                                        {normalizedPresensiQuery
                                          ? `Menampilkan ${filteredPresensiSessions.length} dari ${program.sessions.length} Sesi`
                                          : 'Silabus Lengkap'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-gray-500">
                                      Klik tombol presensi pada sesi materi yang diikuti. Anda juga dapat mengubah status atau membatalkan presensi kapan saja dan perubahannya tersinkron real-time ke dasbor Admin.
                                    </p>

                                    {/* Kolom Pencarian Nama Materi Pelatihan + Tombol X Clear All */}
                                    <div className="relative pt-1">
                                      <Search
                                        size={16}
                                        className="absolute left-3.5 top-1/2 -translate-y-1/2 mt-0.5 text-slate-400 pointer-events-none"
                                      />
                                      <input
                                        type="text"
                                        value={presensiSearchQuery}
                                        onChange={(e) => setPresensiSearchQuery(e.target.value)}
                                        placeholder="Cari nama materi pelatihan atau nomor sesi (contoh: Sasaran, Semboyan, Sesi 5)..."
                                        aria-label="Cari nama materi pelatihan untuk presensi"
                                        className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-all"
                                      />
                                      {presensiSearchQuery && (
                                        <button
                                          type="button"
                                          onClick={() => setPresensiSearchQuery('')}
                                          aria-label="Hapus pencarian materi"
                                          title="Hapus semua pencarian"
                                          className="absolute right-2.5 top-1/2 -translate-y-1/2 mt-0.5 w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                        >
                                          <X size={15} />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {filteredPresensiSessions.length === 0 ? (
                                    <div className="bg-white p-8 rounded-3xl border border-dashed border-slate-200 text-center space-y-3">
                                      <Search size={26} className="mx-auto text-slate-300" />
                                      <div className="space-y-1">
                                        <p className="text-sm font-bold text-slate-800">
                                          Materi "{presensiSearchQuery.trim()}" tidak ditemukan
                                        </p>
                                        <p className="text-xs text-slate-500">
                                          Coba kata kunci lain atau hapus pencarian untuk menampilkan seluruh {program.sessions.length} sesi materi.
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => setPresensiSearchQuery('')}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                                      >
                                        <X size={14} />
                                        <span>Hapus Pencarian</span>
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                      {filteredPresensiSessions.map((ses) => {
                                        const status = getAttendanceStatus(attendanceMap, ses.id);
                                        const timestamp = getAttendanceTimestamp(attendanceMap, ses.id);
                                        const isEditing = activeEditSession === ses.id;
                                        const isBusy = Boolean(savingAttendance[ses.id]);
                                
                                return (
                                  <div 
                                    key={ses.id} 
                                    className={`p-4.5 rounded-2xl border transition-all flex flex-col gap-3 text-left ${
                                      status === 'hadir' 
                                        ? 'bg-white border-emerald-200/80 shadow-xs' 
                                        : status === 'izin'
                                          ? 'bg-white border-blue-200/80 shadow-xs'
                                          : status === 'absen'
                                            ? 'bg-white border-rose-200/80 shadow-xs'
                                            : 'bg-amber-50/40 border-amber-200/80 shadow-xs'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="space-y-1 min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-[9px] font-black uppercase tracking-widest text-hw-green bg-hw-green/10 px-2 py-0.5 rounded-md">
                                            {ses.id}
                                          </span>
                                          {status === 'belum' && (
                                            <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                              Belum Presensi
                                            </span>
                                          )}
                                        </div>
                                        <h5 className="text-xs font-black text-gray-800 mt-1">{ses.title}</h5>
                                        <p className="text-[11px] text-gray-500 leading-normal">{ses.description}</p>
                                      </div>
                                      
                                      <div className="shrink-0 pt-0.5 flex flex-col items-end gap-1.5">
                                        {status === 'hadir' ? (
                                          <span className="text-[10px] font-black px-3 py-1.5 rounded-xl bg-emerald-600 text-white uppercase flex items-center gap-1.5 shadow-xs">
                                            <Check size={13} /> HADIR (Tercatat)
                                          </span>
                                        ) : status === 'izin' ? (
                                          <span className="text-[10px] font-black px-3 py-1.5 rounded-xl bg-blue-600 text-white uppercase flex items-center gap-1.5 shadow-xs">
                                            <Info size={13} /> IZIN
                                          </span>
                                        ) : status === 'absen' ? (
                                          <span className="text-[10px] font-black px-3 py-1.5 rounded-xl bg-rose-600 text-white uppercase flex items-center gap-1.5 shadow-xs">
                                            <X size={13} /> TIDAK HADIR
                                          </span>
                                        ) : !isEditing ? (
                                          <button
                                            disabled={isBusy}
                                            onClick={() => setActiveEditSession(ses.id)}
                                            className="text-[10px] font-black px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white uppercase flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                          >
                                            <AlertCircle size={13} /> Isi Presensi
                                          </button>
                                        ) : null}

                                        {status !== 'belum' && !isEditing && (
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => setActiveEditSession(ses.id)}
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                              title="Ubah status presensi"
                                            >
                                              <Pencil size={11} /> Ubah
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => handleUserSubmitAttendance(ses.id, null)}
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                              title="Batalkan presensi sesi ini"
                                            >
                                              {isBusy ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                                              Batalkan
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {timestamp && (
                                      <div className="flex items-center gap-1.5 text-[10px] text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg w-max max-w-full font-bold border border-emerald-100">
                                        <Clock size={11} className="text-emerald-600 shrink-0" />
                                        <span className="truncate">Presensi Tercatat: {timestamp}</span>
                                      </div>
                                    )}

                                    {isEditing && (
                                      <div className="mt-1 pt-3 border-t border-dashed border-gray-200 flex flex-col gap-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[10px] font-black text-gray-600 uppercase tracking-wider">
                                            {status === 'belum' ? `Pilih Status Kehadiran (${ses.id}):` : `Ubah Status Kehadiran (${ses.id}):`}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setActiveEditSession(null)}
                                            className="text-[10px] font-bold text-gray-400 hover:text-gray-700 cursor-pointer"
                                          >
                                            Tutup
                                          </button>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2">
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleUserSubmitAttendance(ses.id, 'hadir')}
                                            className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 ${
                                              status === 'hadir'
                                                ? 'bg-emerald-700 ring-2 ring-emerald-300 text-white'
                                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                            }`}
                                          >
                                            {isBusy ? <Loader2 size={13} className="animate-spin" /> : <><Check size={13} /> Hadir</>}
                                          </button>

                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleUserSubmitAttendance(ses.id, 'izin')}
                                            className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 ${
                                              status === 'izin'
                                                ? 'bg-blue-700 ring-2 ring-blue-300 text-white'
                                                : 'bg-blue-600 hover:bg-blue-700 text-white'
                                            }`}
                                          >
                                            <Info size={13} /> Izin
                                          </button>

                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleUserSubmitAttendance(ses.id, 'absen')}
                                            className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 ${
                                              status === 'absen'
                                                ? 'bg-rose-700 ring-2 ring-rose-300 text-white'
                                                : 'bg-rose-600 hover:bg-rose-700 text-white'
                                            }`}
                                          >
                                            <X size={13} /> Tidak Hadir
                                          </button>
                                        </div>

                                        {status !== 'belum' && (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleUserSubmitAttendance(ses.id, null)}
                                            className="w-full py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                                          >
                                            {isBusy ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                                            Batalkan Presensi Sesi Ini
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </motion.div>
                        );
                      })()}

                      {/* 3. PENUGASAN (PRE-TEST, POST-TEST & TUGAS TAMBAHAN DARI PELATIH) TAB */}
                      {activeTab === 'tugas' && (() => {
                        const myTasks = assignedTasks.filter(t => 
                          t.level === selectedLevel || 
                          normalizeLevelCode(t.level) === normalizeLevelCode(selectedActivity?.jenisPelatihan || selectedLevel) ||
                          (userApp?.pelatihanAkanDiikuti && normalizeLevelCode(t.level) === normalizeLevelCode(userApp.pelatihanAkanDiikuti))
                        );
                        const testTargetKey =
                          selectedActivity?.id ||
                          userApp?.activityId ||
                          normalizeLevelCode(userApp?.pelatihanAkanDiikuti || selectedActivity?.jenisPelatihan || selectedLevel);
                        const preSettings = getTestConfigForTarget(trainingSettings, testTargetKey, 'pre_test');
                        const postSettings = getTestConfigForTarget(trainingSettings, testTargetKey, 'post_test');
                        const preQuestionsList = getQuestionsForTarget(trainingSettings, testTargetKey, 'pre_test');
                        const postQuestionsList = getQuestionsForTarget(trainingSettings, testTargetKey, 'post_test');

                        const preTestStatus = isTestCurrentlyOpen(preSettings, DEFAULT_PRE_TEST_SETTINGS);
                        const postTestStatus = isTestCurrentlyOpen(postSettings, DEFAULT_POST_TEST_SETTINGS);

                        const isPreOpen = !!preTestStatus.isOpen;
                        const isPostOpen = !!postTestStatus.isOpen;

                        const parsedPreData = (() => {
                          if (!userApp?.preTestData) return null;
                          try {
                            return typeof userApp.preTestData === 'string' ? JSON.parse(userApp.preTestData) : userApp.preTestData;
                          } catch {
                            return null;
                          }
                        })();
                        const parsedPostData = (() => {
                          if (!userApp?.postTestData) return null;
                          try {
                            return typeof userApp.postTestData === 'string' ? JSON.parse(userApp.postTestData) : userApp.postTestData;
                          } catch {
                            return null;
                          }
                        })();

                        const displayPreScore = getAppPreTestScore(userApp, preQuestionsList);
                        const displayPostScore = getAppPostTestScore(userApp, postQuestionsList);

                        const hasDonePre = displayPreScore !== null;
                        const hasDonePost = displayPostScore !== null;
                        const preAttemptsUsed = Number(parsedPreData?.attemptNumber || (hasDonePre ? 1 : 0));
                        const postAttemptsUsed = Number(parsedPostData?.attemptNumber || (hasDonePost ? 1 : 0));
                        const preMaxAttempts = Math.max(1, Number(preSettings.maxAttempts || 1));
                        const postMaxAttempts = Math.max(1, Number(postSettings.maxAttempts || 1));
                        const canRetakePre = isPreOpen && preAttemptsUsed < preMaxAttempts;
                        const canRetakePost = isPostOpen && postAttemptsUsed < postMaxAttempts;
                        const preQuestionDisplayCount = preSettings.questionCount && preSettings.questionCount > 0 ? Math.min(preSettings.questionCount, preQuestionsList.length) : preQuestionsList.length;
                        const postQuestionDisplayCount = postSettings.questionCount && postSettings.questionCount > 0 ? Math.min(postSettings.questionCount, postQuestionsList.length) : postQuestionsList.length;

                        return (
                          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5 text-left">
                            
                            {/* PENUGASAN UTAMA: PRE TEST & POST TEST */}
                            <div className="bg-gradient-to-br from-emerald-800 via-hw-green to-teal-900 rounded-3xl p-5 sm:p-6 text-white shadow-lg space-y-4">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center">
                                    <Sparkles size={20} className="text-amber-300" />
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-200 bg-white/10 px-2 py-0.5 rounded-full">
                                      Evaluasi Akademik & Kemuhammadiyahan
                                    </span>
                                    <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wide">
                                      Penugasan Wajib 1: Pre Test & Post Test
                                    </h3>
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                                
                                {/* PRE TEST CARD */}
                                <div className="bg-white text-gray-800 p-5 rounded-2xl shadow-md border border-emerald-100 flex flex-col justify-between space-y-4">
                                  <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                                        1. Pre Test (Awal)
                                      </span>
                                      <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                                        hasDonePre && !canRetakePre
                                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                                          : isPreOpen 
                                            ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                                      }`}>
                                        {hasDonePre && !canRetakePre
                                          ? 'Selesai ✓'
                                          : hasDonePre && canRetakePre
                                            ? `Percobaan ${preAttemptsUsed}/${preMaxAttempts}`
                                            : isPreOpen
                                              ? 'Sedang Dibuka'
                                              : 'Akses Ditutup Panitia'}
                                      </span>
                                    </div>

                                    <h4 className="text-sm font-black text-gray-800">
                                      {preSettings.title || 'Pre Test Kepanduan Hizbul Wathan'}
                                    </h4>
                                    <p className="text-[11px] text-gray-500 line-clamp-2">
                                      {preSettings.description || 'Tes awal untuk mengukur pemahaman materi dasar Kepanduan Hizbul Wathan dan Kemuhammadiyahan.'}
                                    </p>

                                    <div className="bg-gray-50 p-2.5 rounded-xl text-[11px] text-gray-600 space-y-1 font-medium border border-slate-200">
                                      <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                                        <Clock size={12} /> Durasi: {preSettings.durationMinutes || 60} Menit • {preQuestionDisplayCount} Butir Soal
                                      </div>
                                      <div className="flex items-center gap-1.5 text-gray-500 text-[10px]">
                                        <Calendar size={11} /> 
                                        {preSettings.mode === 'manual' ? (
                                          <span>Status: {preSettings.isOpen ? 'Dibuka oleh Panitia' : 'Ditutup oleh Panitia'}</span>
                                        ) : (
                                          <span>Jadwal: {preSettings.startDate || '-'} ({preSettings.startTime || '08:00'}) s/d {preSettings.endDate || '-'} ({preSettings.endTime || '23:59'})</span>
                                        )}
                                      </div>
                                    </div>

                                    {/* STATUS NOTICE BOX */}
                                    {hasDonePre && !canRetakePre ? (
                                      <div className="bg-emerald-50/80 p-2.5 rounded-xl text-[11px] text-emerald-800 flex items-center gap-2 border border-emerald-200 font-medium">
                                        <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                        <span>Pre Test telah selesai dikerjakan ({preAttemptsUsed}/{preMaxAttempts} percobaan).</span>
                                      </div>
                                    ) : hasDonePre && canRetakePre ? (
                                      <div className="bg-sky-50/80 p-2.5 rounded-xl text-[11px] text-sky-800 flex items-center gap-2 border border-sky-200 font-medium">
                                        <Info size={14} className="text-sky-600 shrink-0" />
                                        <span>Anda masih memiliki kesempatan mengerjakan ulang ({preAttemptsUsed}/{preMaxAttempts} percobaan).</span>
                                      </div>
                                    ) : !isPreOpen ? (
                                      <div className="bg-rose-50/80 p-2.5 rounded-xl text-[11px] text-rose-800 flex items-center gap-2 border border-rose-200 font-medium">
                                        <AlertCircle size={14} className="text-rose-600 shrink-0" />
                                        <span>{preTestStatus.statusMessage || 'Akses Pre Test sedang ditutup oleh Panitia / Tim Pelatih.'}</span>
                                      </div>
                                    ) : null}
                                  </div>

                                  {/* PRE TEST ACTION & SCORE */}
                                  <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                                    {hasDonePre ? (
                                      <>
                                        <div>
                                          <span className="text-[10px] font-bold text-gray-400 uppercase">Nilai Pre Test:</span>
                                          <div className="text-xl font-black text-emerald-700 font-display tabular-nums">
                                            {displayPreScore} / 100
                                          </div>
                                          {parsedPreData?.correctCount !== undefined && (
                                            <div className="text-[10px] font-semibold text-emerald-700 tabular-nums">
                                              Benar {parsedPreData.correctCount} / {parsedPreData.totalQuestions || preQuestionDisplayCount} soal
                                            </div>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                          {canRetakePre && (
                                            <button
                                              type="button"
                                              onClick={() => setActiveTestModal({ type: 'pre_test', mode: 'take' })}
                                              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                                            >
                                              <RefreshCw size={13} /> Kerjakan Ulang
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setActiveTestModal({ type: 'pre_test', mode: 'review' })}
                                            className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-black uppercase tracking-wider border border-emerald-200 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                                          >
                                            <FileText size={14} /> Tinjau Hasil
                                          </button>
                                        </div>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!isPreOpen) {
                                            showPortalBanner('error', preTestStatus.statusMessage || 'Akses Pre Test sedang ditutup oleh Panitia / Tim Pelatih.');
                                            return;
                                          }
                                          setActiveTestModal({ type: 'pre_test', mode: 'take' });
                                        }}
                                        disabled={!isPreOpen}
                                        className={`w-full py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                                          isPreOpen
                                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-md hover:scale-[1.01] cursor-pointer font-black'
                                            : 'bg-slate-100 text-gray-400 border border-gray-200 cursor-not-allowed font-bold'
                                        }`}
                                      >
                                        <ClipboardList size={15} />
                                        {isPreOpen ? 'Mulai Kerjakan Pre Test' : (preTestStatus.statusMessage || 'Akses Pre Test Ditutup')}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* POST TEST CARD */}
                                <div className="bg-white text-gray-800 p-5 rounded-2xl shadow-md border border-teal-100 flex flex-col justify-between space-y-4">
                                  <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] font-black uppercase tracking-wider bg-teal-100 text-teal-800 px-2.5 py-0.5 rounded-full">
                                        2. Post Test (Akhir)
                                      </span>
                                      <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                                        hasDonePost && !canRetakePost
                                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                                          : isPostOpen 
                                            ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                                      }`}>
                                        {hasDonePost && !canRetakePost
                                          ? 'Selesai ✓'
                                          : hasDonePost && canRetakePost
                                            ? `Percobaan ${postAttemptsUsed}/${postMaxAttempts}`
                                            : isPostOpen
                                              ? 'Sedang Dibuka'
                                              : 'Akses Ditutup Panitia'}
                                      </span>
                                    </div>

                                    <h4 className="text-sm font-black text-gray-800">
                                      {postSettings.title || 'Post Test Kelulusan Pelatihan HW'}
                                    </h4>
                                    <p className="text-[11px] text-gray-500 line-clamp-2">
                                      {postSettings.description || 'Evaluasi akhir materi pelatihan untuk syarat kelulusan dan penerbitan sertifikat piagam.'}
                                    </p>

                                    <div className="bg-gray-50 p-2.5 rounded-xl text-[11px] text-gray-600 space-y-1 font-medium border border-slate-200">
                                      <div className="flex items-center gap-1.5 text-teal-800 font-bold">
                                        <Clock size={12} /> Durasi: {postSettings.durationMinutes || 60} Menit • {postQuestionDisplayCount} Butir Soal (KKM ≥ {postSettings.passingScore ?? 70})
                                      </div>
                                      <div className="flex items-center gap-1.5 text-gray-500 text-[10px]">
                                        <Calendar size={11} /> 
                                        {postSettings.mode === 'manual' ? (
                                          <span>Status: {postSettings.isOpen ? 'Dibuka oleh Panitia' : 'Ditutup oleh Panitia'}</span>
                                        ) : (
                                          <span>Jadwal: {postSettings.startDate || '-'} ({postSettings.startTime || '08:00'}) s/d {postSettings.endDate || '-'} ({postSettings.endTime || '23:59'})</span>
                                        )}
                                      </div>
                                    </div>

                                    {/* STATUS NOTICE BOX */}
                                    {hasDonePost && !canRetakePost ? (
                                      <div className="bg-emerald-50/80 p-2.5 rounded-xl text-[11px] text-emerald-800 flex items-center gap-2 border border-emerald-200 font-medium">
                                        <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                        <span>Post Test telah selesai dikerjakan ({postAttemptsUsed}/{postMaxAttempts} percobaan).</span>
                                      </div>
                                    ) : hasDonePost && canRetakePost ? (
                                      <div className="bg-sky-50/80 p-2.5 rounded-xl text-[11px] text-sky-800 flex items-center gap-2 border border-sky-200 font-medium">
                                        <Info size={14} className="text-sky-600 shrink-0" />
                                        <span>Anda masih memiliki kesempatan mengerjakan ulang ({postAttemptsUsed}/{postMaxAttempts} percobaan).</span>
                                      </div>
                                    ) : !isPostOpen ? (
                                      <div className="bg-rose-50/80 p-2.5 rounded-xl text-[11px] text-rose-800 flex items-center gap-2 border border-rose-200 font-medium">
                                        <AlertCircle size={14} className="text-rose-600 shrink-0" />
                                        <span>{postTestStatus.statusMessage || 'Akses Post Test sedang ditutup oleh Panitia / Tim Pelatih.'}</span>
                                      </div>
                                    ) : null}
                                  </div>

                                  {/* POST TEST ACTION & SCORE */}
                                  <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                                    {hasDonePost ? (
                                      <>
                                        <div>
                                          <span className="text-[10px] font-bold text-gray-400 uppercase">Nilai Post Test:</span>
                                          <div className="text-xl font-black text-teal-700 font-display tabular-nums">
                                            {displayPostScore} / 100
                                          </div>
                                          {parsedPostData?.correctCount !== undefined && (
                                            <div className="text-[10px] font-semibold text-teal-700 tabular-nums">
                                              Benar {parsedPostData.correctCount} / {parsedPostData.totalQuestions || postQuestionDisplayCount} soal
                                            </div>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                          {canRetakePost && (
                                            <button
                                              type="button"
                                              onClick={() => setActiveTestModal({ type: 'post_test', mode: 'take' })}
                                              className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                                            >
                                              <RefreshCw size={13} /> Kerjakan Ulang
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setActiveTestModal({ type: 'post_test', mode: 'review' })}
                                            className="px-4 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-xl text-xs font-black uppercase tracking-wider border border-teal-200 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                                          >
                                            <FileText size={14} /> Tinjau Hasil
                                          </button>
                                        </div>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!isPostOpen) {
                                            showPortalBanner('error', postTestStatus.statusMessage || 'Akses Post Test sedang ditutup oleh Panitia / Tim Pelatih.');
                                            return;
                                          }
                                          setActiveTestModal({ type: 'post_test', mode: 'take' });
                                        }}
                                        disabled={!isPostOpen}
                                        className={`w-full py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                                          isPostOpen
                                            ? 'bg-teal-700 hover:bg-teal-800 text-white shadow-md hover:scale-[1.01] cursor-pointer font-black'
                                            : 'bg-slate-100 text-gray-400 border border-gray-200 cursor-not-allowed font-bold'
                                        }`}
                                      >
                                        <ClipboardList size={15} />
                                        {isPostOpen ? 'Mulai Kerjakan Post Test' : (postTestStatus.statusMessage || 'Akses Post Test Ditutup')}
                                      </button>
                                    )}
                                  </div>
                                </div>

                              </div>
                            </div>

                            {/* TUGAS TAMBAHAN DARI TIM PELATIH */}
                            {myTasks.length > 0 && (
                              <div className="bg-white p-5 rounded-3xl border border-emerald-100 shadow-sm space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-black text-emerald-800 uppercase tracking-wider font-display">
                                    Tugas Tambahan dari Tim Pelatih
                                  </h4>
                                  <span className="text-[9px] font-black bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-md uppercase">
                                    {myTasks.length} Tugas Diberikan
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                  {myTasks.map((t) => {
                                    const tasksList = parseTasks(userApp);
                                    const submittedItem = tasksList.find((sub: any) => 
                                      String(sub.materiId) === String(t.materiId) || 
                                      sub.title === `Tugas: ${t.materiJudul}` ||
                                      (t.materiJudul && sub.title?.includes(t.materiJudul))
                                    );
                                    const isSubmitted = !!submittedItem;

                                    return (
                                      <div key={t.materiId} className="bg-emerald-50/40 p-4 rounded-2xl border border-emerald-150 space-y-2.5">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                          <span className="text-[9px] font-black bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-md uppercase tracking-wider">
                                            Instruksi Khusus Pelatih
                                          </span>
                                          <div className="flex items-center gap-2">
                                            {t.deadline && (
                                              <span className="text-[9px] font-bold text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200 flex items-center gap-1">
                                                <Clock size={10} /> Batas: {t.deadline}
                                              </span>
                                            )}
                                            <span className={`text-[9px] font-black uppercase px-2.5 py-1 rounded-md ${
                                              isSubmitted ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800 border border-amber-200'
                                            }`}>
                                              {isSubmitted ? 'Sudah Dikirim ✓' : 'Belum Dikirim'}
                                            </span>
                                          </div>
                                        </div>
                                        
                                        <div>
                                          <h5 className="text-xs font-black text-gray-800">{t.materiJudul}</h5>
                                          <p className="text-[11px] text-gray-600 bg-white p-3 rounded-xl border border-emerald-100 mt-1 whitespace-pre-line leading-relaxed">
                                            {t.instruksi || 'Silakan kerjakan tugas sesuai arahan materi pelatih.'}
                                          </p>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-1">
                                          {isSubmitted ? (
                                            <div className="flex items-center gap-2">
                                              <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                                                <CheckCircle2 size={12} /> Tugas telah Anda kirimkan
                                              </span>
                                              {submittedItem.link && (
                                                <a 
                                                  href={submittedItem.link} 
                                                  target="_blank" 
                                                  rel="noopener noreferrer" 
                                                  className="text-[10px] text-hw-green hover:underline font-bold flex items-center gap-1"
                                                >
                                                  Buka Tautan <ExternalLink size={10} />
                                                </a>
                                              )}
                                            </div>
                                          ) : (
                                            <div className="text-[10px] text-amber-700 italic">
                                              Belum ada berkas tugas yang diunggah
                                            </div>
                                          )}

                                          <button
                                            type="button"
                                            onClick={() => {
                                              setTaskTitle(`Tugas: ${t.materiJudul}`);
                                              setTaskMateriId(t.materiId);
                                              if (submittedItem) {
                                                setTaskLink(submittedItem.link || '');
                                                setTaskMessage(submittedItem.pesan || submittedItem.message || '');
                                              }
                                              const formEl = document.getElementById('assignment-submission-form');
                                              if (formEl) formEl.scrollIntoView({ behavior: 'smooth' });
                                            }}
                                            className="px-3 py-1.5 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer shadow-xs"
                                          >
                                            <Upload size={12} />
                                            {isSubmitted ? 'Perbarui Berkas' : 'Kumpulkan Tugas Ini'}
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Standard Syllabus Assignments */}
                            <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                              <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                                Penugasan Silabus Kurikulum
                              </h4>
                              <div className="space-y-2.5">
                                {program.assignments.map((asg) => (
                                  <div key={asg.id} className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 space-y-1">
                                    <h5 className="text-xs font-black text-gray-800 flex items-center gap-1.5">
                                      <FileText size={14} className="text-hw-green" /> {asg.title}
                                    </h5>
                                    <p className="text-[11px] text-gray-500 leading-normal">{asg.description}</p>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                            {/* Submission Form */}
                            <div id="assignment-submission-form" className="lg:col-span-5 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                                <div>
                                  <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                                    Formulir Pengumpulan Tugas Peserta
                                  </h4>
                                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-0.5">
                                    Kirim link Google Drive, berkas online, atau catatan tugas
                                  </p>
                                </div>
                              </div>

                              <form onSubmit={handleUserSubmitTask} className="space-y-3.5">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-gray-500 ml-1">Pilih Tugas yang Dikumpulkan</label>
                                  <select 
                                    value={taskMateriId ? `materi_${taskMateriId}` : (taskTitle || '')}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val.startsWith('materi_')) {
                                        const matId = val.replace('materi_', '');
                                        const found = myTasks.find(t => String(t.materiId) === String(matId));
                                        setTaskMateriId(matId);
                                        setTaskTitle(found ? `Tugas: ${found.materiJudul}` : val);
                                      } else {
                                        setTaskMateriId('');
                                        setTaskTitle(val);
                                      }
                                    }}
                                    className="w-full bg-gray-50 border border-gray-200 focus:ring-hw-green/20 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-800 outline-none"
                                    required
                                  >
                                    <option value="">-- Pilih Penugasan --</option>
                                    {myTasks.length > 0 && (
                                      <optgroup label="Tugas Khusus dari Pelatih">
                                        {myTasks.map(t => (
                                          <option key={t.materiId} value={`materi_${t.materiId}`}>
                                            [PELATIH] {t.materiJudul}
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                    <optgroup label="Tugas Wajib Silabus">
                                      {program.assignments.map(asg => (
                                        <option key={asg.id} value={asg.title}>{asg.title}</option>
                                      ))}
                                    </optgroup>
                                    <optgroup label="Lainnya">
                                      <option value="Tugas Proyek Lapangan Qabilah">Tugas Proyek Lapangan Qabilah</option>
                                      <option value="Tugas Rencana Tindak Lanjut (RTL)">Tugas Rencana Tindak Lanjut (RTL)</option>
                                    </optgroup>
                                  </select>
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-gray-500 ml-1">Tautan Berkas / Link Google Drive Tugas</label>
                                  <input 
                                    type="url" 
                                    placeholder="https://drive.google.com/file/d/... atau link tugas lainnya"
                                    value={taskLink || ''}
                                    onChange={(e) => setTaskLink(e.target.value)}
                                    className="w-full bg-gray-50 border border-gray-200 focus:ring-hw-green/20 rounded-xl px-3.5 py-2.5 text-xs text-gray-800 font-medium outline-none"
                                    required
                                  />
                                  <p className="text-[9px] text-gray-400 font-medium ml-1">
                                    *Pastikan link Google Drive atau berkas Anda diset ke <strong>Siapa saja yang memiliki link (Viewer/Editor)</strong> agar dapat dibuka oleh Tim Pelatih.
                                  </p>
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-gray-500 ml-1">Pesan / Ringkasan untuk Tim Pelatih (Opsional)</label>
                                  <textarea 
                                    rows={3}
                                    placeholder="Tuliskan catatan, penjelasan tugas, atau pesan Anda..."
                                    value={taskMessage || ''}
                                    onChange={(e) => setTaskMessage(e.target.value)}
                                    className="w-full bg-gray-50 border border-gray-200 focus:ring-hw-green/20 rounded-xl p-3 text-xs text-gray-800 font-medium resize-none outline-none"
                                  />
                                </div>

                                <button
                                  type="submit"
                                  disabled={submittingTask}
                                  className="w-full bg-hw-green hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider py-3 rounded-xl shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                                >
                                  {submittingTask ? (
                                    <>
                                      <Loader2 size={14} className="animate-spin" /> Mengirim Tugas...
                                    </>
                                  ) : (
                                    <>
                                      <Upload size={14} /> Simpan & Kumpulkan Penugasan
                                    </>
                                  )}
                                </button>
                              </form>
                            </div>

                            {/* Right Column: Standard Syllabus & Submitted History */}
                            <div className="lg:col-span-7 space-y-5">
                            <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                              <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                                Penugasan Silabus Kurikulum
                              </h4>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {program.assignments.map((asg) => (
                                  <div key={asg.id} className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 space-y-1">
                                    <h5 className="text-xs font-black text-gray-800 flex items-center gap-1.5">
                                      <FileText size={14} className="text-hw-green shrink-0" /> {asg.title}
                                    </h5>
                                    <p className="text-[11px] text-gray-500 leading-normal">{asg.description}</p>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Submitted Assignment History */}
                            {userApp && (
                              <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">
                                    Riwayat Penugasan Terkirim ({parseTasks(userApp).length})
                                  </h4>
                                  <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">
                                    {parseTasks(userApp).length} Dokumen
                                  </span>
                                </div>

                                {parseTasks(userApp).filter((t: any) => t?.type !== 'penugasan_wajib_2').length === 0 ? (
                                  <p className="text-xs text-gray-400 italic py-3 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                    Belum ada tugas yang dikumpulkan.
                                  </p>
                                ) : (
                                  <div className="space-y-2.5">
                                    {parseTasks(userApp).filter((t: any) => t?.type !== 'penugasan_wajib_2').map((t: any, idx: number) => (
                                      <div key={idx} className="bg-gray-50 p-4 rounded-2xl border border-slate-200 flex flex-col gap-2.5">
                                        <div className="flex items-start justify-between gap-2 flex-wrap">
                                          <div>
                                            <div className="flex items-center gap-1.5">
                                              <span className="text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                                                Tugas #{idx + 1}
                                              </span>
                                              <h6 className="text-xs font-black text-gray-800">{t.title}</h6>
                                            </div>
                                            <p className="text-[10px] text-gray-400 mt-0.5">
                                              Terkirim: {t.submittedAt ? new Date(t.submittedAt).toLocaleString('id-ID') : '-'}
                                            </p>
                                          </div>

                                          <div className="flex items-center gap-1.5">
                                            {t.link && (
                                              <a 
                                                href={t.link} 
                                                target="_blank" 
                                                rel="noopener noreferrer" 
                                                className="text-hw-green hover:text-emerald-700 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-[10px] font-bold transition-all flex items-center gap-1 shrink-0"
                                              >
                                                Buka Berkas <ExternalLink size={11} />
                                              </a>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setTaskTitle(t.title || '');
                                                setTaskMateriId(t.materiId || '');
                                                setTaskLink(t.link || '');
                                                setTaskMessage(t.pesan || t.message || '');
                                                const formEl = document.getElementById('assignment-submission-form');
                                                if (formEl) formEl.scrollIntoView({ behavior: 'smooth' });
                                              }}
                                              className="px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-[10px] font-bold transition-all"
                                              title="Edit pengumpulan tugas ini"
                                            >
                                              Edit
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleUserDeleteTask(t)}
                                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                              title="Hapus pengumpulan tugas ini"
                                            >
                                              <Trash2 size={13} />
                                            </button>
                                          </div>
                                        </div>

                                        {(t.pesan || t.message) && (
                                          <div className="bg-white p-2.5 rounded-xl border border-gray-200 text-[11px] text-gray-600 font-medium">
                                            <span className="font-extrabold text-hw-green text-[9px] uppercase tracking-wider block mb-0.5">Catatan Peserta:</span>
                                            "{t.pesan || t.message}"
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                            </div>
                            </div>

                            {/* Trainer Review & Grade Card */}
                            {userApp && (userApp.nilai || userApp.remark || userApp.statusKelulusan) && (
                              <div className="bg-gradient-to-br from-amber-50 to-orange-50/50 p-5 rounded-3xl border border-amber-200/80 shadow-sm space-y-3">
                                <div className="flex items-center justify-between border-b border-amber-200/60 pb-2.5">
                                  <div className="flex items-center gap-2">
                                    <Award className="text-amber-600" size={18} />
                                    <h4 className="text-xs font-black text-amber-950 uppercase tracking-wider font-display">
                                      Hasil Penilaian & Ulasan Tim Pelatih
                                    </h4>
                                  </div>
                                  {userApp.statusKelulusan && (
                                    <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                      userApp.statusKelulusan === 'Lulus' 
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300' 
                                        : userApp.statusKelulusan === 'Lulus Bersyarat'
                                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                                          : 'bg-rose-100 text-rose-800 border-rose-300'
                                    }`}>
                                      {userApp.statusKelulusan}
                                    </span>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                  {userApp.nilai && (
                                    <div className="bg-white/80 p-3 rounded-2xl border border-amber-100">
                                      <span className="text-[9px] font-extrabold text-amber-700 uppercase tracking-wider block">Nilai Akhir / Predikat:</span>
                                      <span className="text-base font-black text-amber-950">{userApp.nilai}</span>
                                    </div>
                                  )}
                                  {userApp.remark && (
                                    <div className="bg-white/80 p-3 rounded-2xl border border-amber-100 sm:col-span-2">
                                      <span className="text-[9px] font-extrabold text-amber-700 uppercase tracking-wider block mb-1">Catatan & Ulasan Tim Pelatih:</span>
                                      <p className="text-xs text-gray-800 font-medium italic leading-relaxed">
                                        "{userApp.remark}"
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </motion.div>
                        );
                      })()}

                      {/* 4. PENUGASAN WAJIB 2 (SYIAR, REFLEKSI 1, REFLEKSI 2, RTL) TAB */}
                      {activeTab === 'tugas2' && (() => {
                        const splitNames = (raw: any): string[] => {
                          if (!raw) return [];
                          if (Array.isArray(raw)) {
                            return raw.map((x) => String(x || '').trim()).filter(Boolean);
                          }
                          return String(raw)
                            .split(/[,;\n]/)
                            .map((s) => s.trim())
                            .filter(Boolean);
                        };
                        const resolvedRoles = getActivityTrainerRoles(
                          selectedActivity || { id: userApp?.activityId || '', namaKegiatan: userApp?.pelatihanAkanDiikuti || '' },
                          trainingSettings
                        );
                        const allTrainerNames = Array.from(
                          new Set([
                            ...resolvedRoles.pelatih,
                            ...resolvedRoles.asistenPelatih,
                            ...splitNames((userApp as any)?.namaPelatih)
                          ])
                        );
                        const finalTrainerOptions =
                          allTrainerNames.length > 0
                            ? allTrainerNames
                            : [
                                'Muhammad Dzikron',
                                'Eni Winarti',
                                'Wahyu Dewayanto',
                                'Dwi Suparwanto',
                                'Agus Dwi Setiawan',
                                'Puryadi',
                                'Retiana Maharani'
                              ];

                        const detectedName =
                          userApp?.nama ||
                          userApp?.namaLengkap ||
                          (!isSuperAdminPreviewMode ? (user?.namaLengkap || user?.nama) : '') ||
                          'Peserta Pelatihan';
                        const detectedPenyelenggara =
                          selectedActivity?.lokasiPelatihan ||
                          (selectedActivity as any)?.lokasi ||
                          userApp?.lokasiPelatihan ||
                          selectedActivity?.namaKegiatan ||
                          userApp?.pelatihanAkanDiikuti ||
                          'Kwarda HW Jawa Tengah';

                        return (
                          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                            <PenugasanWajib2Panel
                              userApp={userApp}
                              participantName={detectedName}
                              penyelenggaraPelatihan={detectedPenyelenggara}
                              trainerOptions={finalTrainerOptions}
                              onSaveSection={handleSavePenugasanWajib2Section}
                              trainerEvaluationContent={trainerEvaluationPanelNode}
                              trainerEvaluationProgress={trainerEvalProgress}
                              trainingEvaluationContent={trainingEvaluationPanelNode}
                              trainingEvaluationProgress={trainingEvalProgress}
                              peerEvaluationContent={peerEvaluationPanelNode}
                              peerEvaluationProgress={peerEvalProgress}
                            />
                          </motion.div>
                        );
                      })()}

                      {/* 5. PENILAIAN PELATIH (ADD-ON — SINKRON REALTIME) TAB */}
                      {activeTab === 'penilaian_pelatih' && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                          {trainerEvaluationPanelNode}
                        </motion.div>
                      )}

                      {/* 6. PENILAIAN PELATIHAN (ADD-ON — 38 INDIKATOR REALTIME) TAB */}
                      {activeTab === 'penilaian_pelatihan' && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                          {trainingEvaluationPanelNode}
                        </motion.div>
                      )}

                      {/* 7. PENILAIAN PESERTA (ADD-ON — PEER ASSESSMENT 23 INDIKATOR) TAB */}
                      {activeTab === 'penilaian_peserta' && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                          {peerEvaluationPanelNode}
                        </motion.div>
                      )}

                      {/* 8. PIAGAM PELATIHAN (SINKRON REALTIME DENGAN ADMIN) TAB */}
                      {activeTab === 'piagam' && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                          {isPiagamValidated ? (
                            /* ACTIVE CERTIFICATE FOR VALIDATED PARTICIPANTS */
                            <div className="space-y-5">
                              {/* Ringkasan Kelulusan Resmi */}
                              <div className="bg-white p-5 rounded-3xl border border-emerald-100 shadow-sm text-left space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-emerald-600">
                                    <Sparkles size={18} />
                                    <h4 className="text-xs sm:text-sm font-black text-gray-800 uppercase tracking-wider font-display">
                                      Piagam Penghargaan Resmi Terverifikasi
                                    </h4>
                                  </div>
                                  <span className="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black tabular-nums">
                                    Nilai Akhir: {evalSummary.finalScore}% ({evalSummary.displayStatus})
                                  </span>
                                </div>
                                <p className="text-xs text-gray-500 leading-relaxed">
                                  Selamat! Status kepesertaan Anda telah divalidasi dan dinyatakan <strong>LULUS</strong> oleh Tim Pelatih &amp; Admin Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah. Silakan unduh Piagam Penghargaan resmi Anda dalam format PDF atau PNG di bawah ini.
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-emerald-100 text-xs">
                                  <div className="bg-emerald-50/50 rounded-xl p-2.5 border border-emerald-100">
                                    <span className="text-[11px] text-gray-500 block">Presensi ({EVALUATION_WEIGHTS.attendance}%)</span>
                                    <span className="font-bold text-emerald-900 tabular-nums">{attendancePercentage}% ({attendedSessionsCount}/{totalCurriculumSessions})</span>
                                  </div>
                                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                                    <span className="text-[11px] text-gray-500 block">Pre Test ({EVALUATION_WEIGHTS.preTest}%)</span>
                                    <span className="font-bold text-gray-900 tabular-nums">{evalSummary.preScore ?? '-'}</span>
                                  </div>
                                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                                    <span className="text-[11px] text-gray-500 block">Post Test ({EVALUATION_WEIGHTS.postTest}%)</span>
                                    <span className="font-bold text-gray-900 tabular-nums">{evalSummary.postScore ?? '-'}</span>
                                  </div>
                                  <div className="bg-emerald-50/50 rounded-xl p-2.5 border border-emerald-100">
                                    <span className="text-[11px] text-gray-500 block">Penugasan Wajib 2 ({EVALUATION_WEIGHTS.pw2}%)</span>
                                    <span className="font-bold text-emerald-900 tabular-nums">{evalSummary.pw2Pct}% ({evalSummary.pw2Scores.completedCount}/4)</span>
                                  </div>
                                </div>
                              </div>

                              {/* Pratinjau & Unduh Piagam Resmi (Master Template Lampiran 2 + CAPSLOCK Nama) */}
                              <PelatihanPiagamView
                                initialData={buildDefaultPelatihanPiagamData(
                                  userApp,
                                  selectedActivity,
                                  isSuperAdminPreviewMode ? undefined : user?.namaLengkap
                                )}
                                editable={false}
                              />
                            </div>
                          ) : (
                            /* LOCKED PIAGAM NOTICE IF NOT VALIDATED BY ADMIN YET */
                            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm text-center space-y-5 py-8">
                              <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto border border-amber-200">
                                <Lock size={28} className="text-amber-600" />
                              </div>
                              <div className="space-y-1 max-w-lg mx-auto">
                                <h5 className="text-sm font-black text-gray-800">
                                  Piagam Pelatihan Menunggu Validasi Admin
                                </h5>
                                <p className="text-xs text-gray-500 leading-relaxed">
                                  Piagam kelulusan resmi otomatis terbuka secara realtime begitu seluruh persyaratan selesai dan <strong>divalidasi oleh Tim Pelatih & Admin Kwarwil HW Jawa Tengah</strong>.
                                </p>
                              </div>

                              {/* Total Akumulasi Prosentase Piagam (100% Synced with Admin) */}
                              <div className="max-w-lg mx-auto bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 text-left space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-black text-emerald-950 uppercase tracking-wider">
                                    Akumulasi Prosentase Evaluasi Piagam
                                  </span>
                                  <span className="font-black text-emerald-800 text-sm tabular-nums">
                                    {evalSummary.finalScore}% / 100%
                                  </span>
                                </div>
                                <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-emerald-200">
                                  <div
                                    className="h-full bg-gradient-to-r from-emerald-600 to-teal-500 rounded-full transition-all duration-500"
                                    style={{ width: `${Math.min(100, evalSummary.finalScore)}%` }}
                                  />
                                </div>
                                <p className="text-[11px] text-emerald-800/90">
                                  Bobot: Presensi {EVALUATION_WEIGHTS.attendance}% + Pre Test {EVALUATION_WEIGHTS.preTest}% + Post Test {EVALUATION_WEIGHTS.postTest}% + Penugasan Wajib 2 {EVALUATION_WEIGHTS.pw2}% = 100%
                                </p>
                              </div>

                              {/* Checklist Persyaratan Kelulusan */}
                              <div className="max-w-lg mx-auto bg-gray-50 rounded-2xl p-4 border border-slate-200 text-left space-y-2.5 text-xs">
                                <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider block">
                                  Rincian Komponen & Persyaratan Kelulusan (Sinkron Dasbor Admin):
                                </span>

                                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-gray-100 gap-2">
                                  <div>
                                    <span className="text-gray-800 font-semibold block">
                                      1. Presensi Kurikulum (Bobot {EVALUATION_WEIGHTS.attendance}%)
                                    </span>
                                    <span className="text-[11px] text-gray-500">
                                      Minimal kehadiran {evalSummary.minAttendancePct}% · Tercatat {attendedSessionsCount}/{totalCurriculumSessions} Sesi
                                    </span>
                                  </div>
                                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg tabular-nums shrink-0 ${
                                    attendancePercentage >= evalSummary.minAttendancePct ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {attendancePercentage}%
                                  </span>
                                </div>

                                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-gray-100 gap-2">
                                  <div>
                                    <span className="text-gray-800 font-semibold block">
                                      2. Penugasan Wajib 1 · Pre Test (Bobot {EVALUATION_WEIGHTS.preTest}%)
                                    </span>
                                    <span className="text-[11px] text-gray-500">Ujian awal pemahaman materi pelatihan</span>
                                  </div>
                                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg tabular-nums shrink-0 ${
                                    evalSummary.preScore !== null
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-gray-100 text-gray-600'
                                  }`}>
                                    {evalSummary.preScore !== null ? `Skor ${evalSummary.preScore}` : 'Belum Selesai'}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-gray-100 gap-2">
                                  <div>
                                    <span className="text-gray-800 font-semibold block">
                                      3. Penugasan Wajib 1 · Post Test (Bobot {EVALUATION_WEIGHTS.postTest}%)
                                    </span>
                                    <span className="text-[11px] text-gray-500">Target KKM kelulusan minimal ≥ {evalSummary.kkm}</span>
                                  </div>
                                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg tabular-nums shrink-0 ${
                                    evalSummary.postScore !== null && evalSummary.postScore >= evalSummary.kkm
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : evalSummary.postScore !== null
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-gray-100 text-gray-600'
                                  }`}>
                                    {evalSummary.postScore !== null ? `Skor ${evalSummary.postScore}` : 'Belum Selesai'}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-gray-100 gap-2">
                                  <div>
                                    <span className="text-gray-800 font-semibold block">
                                      4. Penugasan Wajib 2 (Bobot {EVALUATION_WEIGHTS.pw2}%)
                                    </span>
                                    <span className="text-[11px] text-gray-500">
                                      Syiar ({evalSummary.pw2Scores.syiar}%) · Refleksi 1 ({evalSummary.pw2Scores.refleksi1}%) · Refleksi 2 ({evalSummary.pw2Scores.refleksi2}%) · RTL ({evalSummary.pw2Scores.rtl}%)
                                    </span>
                                  </div>
                                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg tabular-nums shrink-0 ${
                                    evalSummary.pw2Pct >= 100
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : evalSummary.pw2Pct > 0
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-gray-100 text-gray-600'
                                  }`}>
                                    {evalSummary.pw2Pct}% ({evalSummary.pw2Scores.completedCount}/4)
                                  </span>
                                </div>

                                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-gray-100 gap-2">
                                  <div>
                                    <span className="text-gray-800 font-semibold block">
                                      5. Validasi Kelulusan & Penerbitan Piagam Admin
                                    </span>
                                    <span className="text-[11px] text-gray-500">
                                      Otomatis tersinkron saat Admin menekan tombol Terbitkan Piagam
                                    </span>
                                  </div>
                                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg shrink-0 ${
                                    evalSummary.displayStatus === 'Lulus'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {evalSummary.displayStatus}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        /* ========================================================================= */
        /* MODE ADMIN: KELOLA DATABASE PELATIHAN & GRADING                          */
        /* ========================================================================= */
        <div className="space-y-6 animate-fade-in">
          {/* Admin Stats Header */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-left">
              <span className="text-[9px] font-black text-gray-400 uppercase tracking-wider">Total Pendaftar</span>
              <p className="text-xl font-black text-gray-800 mt-0.5">{filteredApps.length}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-left">
              <span className="text-[9px] font-black text-amber-500 uppercase tracking-wider">Pending</span>
              <p className="text-xl font-black text-amber-500 mt-0.5">{filteredApps.filter(a => a.status === 'pending').length}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-left">
              <span className="text-[9px] font-black text-emerald-500 uppercase tracking-wider">Lulus Pelatihan</span>
              <p className="text-xl font-black text-emerald-500 mt-0.5">{filteredApps.filter(a => a.statusKelulusan === 'Lulus').length}</p>
            </div>
          </div>

          {/* Search Bar Peserta Pelatihan */}
          <div className="relative w-full box-border">
            <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input 
              type="text" 
              placeholder="Cari data peserta pelatihan berdasarkan nama, email, kwarda, jenis pelatihan..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-gray-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 rounded-2xl pl-12 pr-12 py-3.5 text-xs sm:text-sm text-gray-800 placeholder-gray-400 shadow-xs transition-all outline-none font-medium"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 bg-gray-100 hover:bg-gray-200 p-1.5 rounded-full transition-colors cursor-pointer"
                title="Hapus pencarian"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Applicant List for Admin */}
          {filteredApps.length === 0 ? (
            <div className="bg-white p-8 rounded-3xl border border-gray-100 text-center text-gray-400">
              <Users size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-xs font-bold">Tidak ada data pendaftar yang cocok.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredApps.map((app) => {
                const attendanceMap = parseAttendance(app);
                const tasks = parseTasks(app);

                return (
                  <div key={app.id} className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs text-left space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <span className="text-[9px] font-black bg-gray-100 text-gray-600 px-2 py-0.5 rounded uppercase">
                          ID: {app.id.substring(0, 8)}
                        </span>
                        <h5 className="text-xs font-black text-gray-800">{app.nama || app.namaLengkap}</h5>
                        <p className="text-[10px] text-gray-400">
                          {app.email} • {app.asalDaerah || 'Jawa Tengah'}
                        </p>
                      </div>

                      <div>
                        {app.status === 'pending' ? (
                          <div className="flex gap-1.5">
                            <button 
                              onClick={() => handleUpdateStatus(app.id, 'approved')}
                              disabled={actionLoading}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                            >
                              Setuju
                            </button>
                            <button 
                              onClick={() => handleUpdateStatus(app.id, 'rejected')}
                              disabled={actionLoading}
                              className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : app.status === 'rejected' ? (
                          <span className="text-[9px] font-black text-red-600 bg-red-100 px-2.5 py-1 rounded-md uppercase">Ditolak</span>
                        ) : app.statusKelulusan === 'Lulus' ? (
                          <span className="text-[9px] font-black text-white bg-emerald-600 px-2.5 py-1 rounded-md uppercase">LULUS</span>
                        ) : (
                          <span className="text-[9px] font-black text-emerald-600 bg-emerald-100 px-2.5 py-1 rounded-md uppercase">TERVERIFIKASI</span>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const isAppApproved = app.status === 'approved' || 
                        app.status === 'terverifikasi' || 
                        app.status === 'disetujui' || 
                        app.statusPembayaran === 'Lunas' || 
                        app.statusKelulusan === 'Lulus';

                      if (!isAppApproved) return null;

                      return (
                        <>
                          <div className="pt-2 border-t border-gray-100 space-y-2">
                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Kehadiran Sesi</span>
                            <div className="grid grid-cols-4 gap-1.5">
                            {['Sesi 1', 'Sesi 2', 'Sesi 3', 'Sesi 4'].map((sesId) => {
                              const attStatus = getAttendanceStatus(attendanceMap, sesId);
                              return (
                                <div key={sesId} className="bg-gray-50 p-2 rounded-xl border border-gray-100 flex flex-col gap-1 items-center justify-between">
                                  <span className="text-[8px] font-bold text-gray-500">{sesId}</span>
                                  <div className="flex gap-1">
                                    <button 
                                      onClick={() => handleToggleAttendance(app, sesId, 'hadir')}
                                      className={`w-5 h-5 rounded text-[8px] font-bold ${attStatus === 'hadir' ? 'bg-emerald-600 text-white' : 'bg-gray-200 text-gray-600'}`}
                                      title="Hadir"
                                    >
                                      H
                                    </button>
                                    <button 
                                      onClick={() => handleToggleAttendance(app, sesId, 'izin')}
                                      className={`w-5 h-5 rounded text-[8px] font-bold ${attStatus === 'izin' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'}`}
                                      title="Izin"
                                    >
                                      I
                                    </button>
                                    <button 
                                      onClick={() => handleToggleAttendance(app, sesId, 'absen')}
                                      className={`w-5 h-5 rounded text-[8px] font-bold ${attStatus === 'absen' ? 'bg-red-600 text-white' : 'bg-gray-200 text-gray-600'}`}
                                      title="Absen"
                                    >
                                      A
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-gray-100 flex justify-between items-center">
                          <div>
                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-wider block">Nilai & Status</span>
                            <span className="text-xs font-black text-emerald-700">
                              {app.nilai ? `Nilai: ${app.nilai} (${app.statusKelulusan || 'Lulus'})` : 'Belum Dinilai'}
                            </span>
                          </div>
                          <button
                            onClick={() => openGradingDialog(app)}
                            className="bg-hw-green hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                          >
                            <Award size={14} /> Penilaian & Piagam
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Admin Grading Modal Popup */}
      {gradingApp && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4 text-left border border-gray-100"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider font-display">Penilaian & Status Kelulusan</h4>
              <button onClick={() => setGradingApp(null)} className="text-gray-400 hover:text-gray-600 p-1">
                <X size={16} />
              </button>
            </div>

            <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100">
              <h5 className="text-xs font-black text-gray-800">{gradingApp.nama}</h5>
              <p className="text-[10px] text-gray-400">{gradingApp.email} • {gradingApp.pelatihanAkanDiikuti}</p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500">Grade Nilai (Contoh: A, B+, Sangat Memuaskan)</label>
                <input 
                  type="text" 
                  value={gradeInput || ''}
                  onChange={(e) => setGradeInput(e.target.value)}
                  placeholder="Masukkan grade"
                  className="w-full bg-gray-50 border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500">Status Kelulusan</label>
                <select 
                  value={passingStatus || 'Lulus'}
                  onChange={(e) => setPassingStatus(e.target.value)}
                  className="w-full bg-gray-50 border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-800"
                >
                  <option value="Lulus">Lulus (Piagam Aktif & Dapat Didownload)</option>
                  <option value="Belum Lulus">Belum Lulus / Dalam Proses</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500">Catatan Tim Pelatih</label>
                <textarea 
                  value={remarkInput || ''}
                  onChange={(e) => setRemarkInput(e.target.value)}
                  placeholder="Catatan tambahan..."
                  rows={2}
                  className="w-full bg-gray-50 border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-800 resize-none"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  onClick={() => setGradingApp(null)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-black uppercase tracking-wider py-3 rounded-xl flex-1 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handleSaveGrade}
                  disabled={actionLoading}
                  className="bg-hw-green hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider py-3 rounded-xl flex-1 shadow-md cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : 'Simpan Nilai'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* PARTICIPANT PRE TEST / POST TEST MODAL */}
      {activeTestModal && (() => {
        const testTargetKey =
          selectedActivity?.id ||
          userApp?.activityId ||
          normalizeLevelCode(userApp?.pelatihanAkanDiikuti || selectedActivity?.jenisPelatihan || selectedLevel);

        const testSettings = getTestConfigForTarget(trainingSettings, testTargetKey, activeTestModal.type);
        const testQuestions = getQuestionsForTarget(trainingSettings, testTargetKey, activeTestModal.type);

        const participantData = {
          id: userApp?.id || `app-${(!isSuperAdminPreviewMode && user?.id) || Date.now()}`,
          nama: userApp?.nama || userApp?.namaLengkap || (!isSuperAdminPreviewMode ? (user?.namaLengkap || user?.nama) : '') || 'Peserta Pelatihan',
          email: userApp?.email || (!isSuperAdminPreviewMode ? user?.email : '') || '',
          tingkatan: userApp?.pelatihanAkanDiikuti || selectedActivity?.jenisPelatihan || selectedLevel || 'Jati 1',
          asalDaerah: userApp?.asalDaerah || (!isSuperAdminPreviewMode ? user?.asalKwarda : '') || 'Jawa Tengah'
        };

        let existingSubmission: any = undefined;
        let prevAttemptCount = 0;
        if (activeTestModal.type === 'pre_test') {
          if (userApp?.preTestData) {
            try {
              const parsed = typeof userApp.preTestData === 'string' ? JSON.parse(userApp.preTestData) : userApp.preTestData;
              prevAttemptCount = Number(parsed?.attemptNumber || 1);
              if (activeTestModal.mode === 'review') existingSubmission = parsed;
            } catch {
              prevAttemptCount = userApp?.preTestScore !== undefined && userApp?.preTestScore !== null && userApp?.preTestScore !== '' ? 1 : 0;
            }
          } else if (userApp && userApp.preTestScore !== undefined && userApp.preTestScore !== null && userApp.preTestScore !== '') {
            prevAttemptCount = 1;
            if (activeTestModal.mode === 'review') {
              existingSubmission = {
                testType: 'pre_test',
                score: Number(userApp.preTestScore) || 0,
                answers: {},
                submittedAt: userApp.preTestSubmittedAt || 'Selesai',
                attemptNumber: 1
              };
            }
          }
        } else if (activeTestModal.type === 'post_test') {
          if (userApp?.postTestData) {
            try {
              const parsed = typeof userApp.postTestData === 'string' ? JSON.parse(userApp.postTestData) : userApp.postTestData;
              prevAttemptCount = Number(parsed?.attemptNumber || 1);
              if (activeTestModal.mode === 'review') existingSubmission = parsed;
            } catch {
              prevAttemptCount = userApp?.postTestScore !== undefined && userApp?.postTestScore !== null && userApp?.postTestScore !== '' ? 1 : 0;
            }
          } else if (userApp && userApp.postTestScore !== undefined && userApp.postTestScore !== null && userApp.postTestScore !== '') {
            prevAttemptCount = 1;
            if (activeTestModal.mode === 'review') {
              existingSubmission = {
                testType: 'post_test',
                score: Number(userApp.postTestScore) || 0,
                answers: {},
                submittedAt: userApp.postTestSubmittedAt || 'Selesai',
                attemptNumber: 1
              };
            }
          }
        }

        return (
          <ParticipantTestModal
            isOpen={activeTestModal !== null}
            onClose={() => setActiveTestModal(null)}
            testType={activeTestModal.type}
            testSettings={testSettings}
            questions={testQuestions}
            participantData={participantData}
            existingSubmission={existingSubmission}
            onSubmitTest={async (submission) => {
              const targetApp =
                approvedUserApps.find(a =>
                  (selectedActivity && isAppMatchingActivity(a, selectedActivity)) ||
                  normalizeLevelCode(a.pelatihanAkanDiikuti) === normalizeLevelCode(selectedActivity?.jenisPelatihan || selectedLevel)
                ) ||
                approvedUserApps[0] ||
                null;

              if (!targetApp) {
                setUserApp(null);
                setSelectedActivity(null);
                setActiveTestModal(null);
                showPortalBanner('error', 'Anda tidak lagi terdaftar sebagai peserta aktif pada pelatihan ini.');
                return;
              }

              const finalSubmission = {
                ...submission,
                targetKey: testTargetKey,
                attemptNumber: prevAttemptCount + 1
              };

              if (targetApp) {
                const isPre = finalSubmission.testType === 'pre_test';
                const nowIso = new Date().toISOString();
                const updatedApp = {
                  ...targetApp,
                  updatedAt: nowIso,
                  ...(isPre
                    ? {
                        preTestScore: finalSubmission.score,
                        preTestData: JSON.stringify(finalSubmission),
                        preTestSubmittedAt: finalSubmission.submittedAt
                      }
                    : {
                        postTestScore: finalSubmission.score,
                        postTestData: JSON.stringify(finalSubmission),
                        postTestSubmittedAt: finalSubmission.submittedAt
                      })
                };

                // Optimistically update React state before remote sync so scores appear immediately
                setUserApp(updatedApp);
                setApplications(prev => {
                  const hasIdMatch = prev.some(a => String(a.id) === String(targetApp.id));
                  return prev.map(a =>
                    hasIdMatch
                      ? (String(a.id) === String(targetApp.id) ? updatedApp : a)
                      : (!isSuperAdminPreviewMode && user && isUserAppMatch(a, user) ? updatedApp : a)
                  );
                });

                // Persists synchronously to localStorage + MEMORY_CACHE + BroadcastChannel + Firestore + Google Sheets
                const submitRes = await sheetsService.submitTestSubmission(targetApp.id, finalSubmission, updatedApp);
                if (submitRes?.application) {
                  const syncedApp = submitRes.application;
                  setUserApp(syncedApp);
                  setApplications(prev =>
                    prev.map(a => (String(a.id) === String(syncedApp.id) || String(a.id) === String(targetApp.id) ? syncedApp : a))
                  );
                }
              }
              showPortalBanner(
                'success',
                `${finalSubmission.testType === 'pre_test' ? 'Pre Test' : 'Post Test'} selesai dikerjakan dan terekap otomatis! Skor Anda: ${finalSubmission.score} / 100.`
              );
            }}
          />
        );
      })()}

      {/* AUTO-FILLED QUICK TRAINING REGISTRATION MODAL (FOR LOGGED-IN MEMBERS) */}
      {registerModalActivity && (() => {
        const pay = resolveActivityPayment(registerModalActivity);
        const programDisplayName = registerModalActivity.namaKegiatan || registerModalActivity.jenisPelatihan || 'Pelatihan HW Jateng';
        const waClean = String(pay.noWhatsappPanitia || '089688754000').replace(/[^0-9]/g, '').replace(/^0/, '62');
        const waLink = `https://wa.me/${waClean}?text=${encodeURIComponent(
          `Assalamu'alaikum Panitia, saya ${regForm.namaLengkap} (${regForm.noKta || 'Anggota HW'}) telah mendaftar pelatihan ${programDisplayName}. Berikut saya lampirkan bukti transfer biaya pendaftaran (${pay.biayaPelatihan}). Mohon konfirmasinya. Terima kasih.`
        )}`;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 bg-gradient-to-r from-emerald-800 via-hw-green to-teal-700 text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <GraduationCap size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-black text-base leading-tight truncate">
                      Form Pendaftaran Pelatihan
                    </h3>
                    <p className="text-[11px] text-emerald-100 font-medium truncate">
                      {programDisplayName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRegisterModalActivity(null);
                    setRegSuccessApp(null);
                    setRegError('');
                  }}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                  aria-label="Tutup"
                >
                  <X size={16} />
                </button>
              </div>

              {regSuccessApp ? (
                <div className="p-6 space-y-4 text-left">
                  <div className="flex flex-col items-center text-center space-y-2 py-2">
                    <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center border border-emerald-200">
                      <CheckCircle2 size={30} />
                    </div>
                    <h4 className="font-display font-black text-lg text-slate-900">
                      Pendaftaran Berhasil Dikirim!
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed max-w-md">
                      Terima kasih <strong>{regForm.namaLengkap}</strong>, data pendaftaran Anda pada <strong>{programDisplayName}</strong> telah tersimpan otomatis dan menunggu verifikasi Admin Pelatihan.
                    </p>
                  </div>

                  <div className="p-4 bg-emerald-50 border border-emerald-200/80 rounded-2xl space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-emerald-800 font-medium">Biaya Pelatihan:</span>
                      <span className="font-black text-emerald-950">{pay.biayaPelatihan}</span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1.5 border-t border-emerald-200/60">
                      <span className="text-emerald-800 font-medium">Rekening Tujuan:</span>
                      <span className="font-bold text-slate-900 text-right">{pay.rekeningPembiayaan}</span>
                    </div>
                  </div>

                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs transition-all cursor-pointer"
                  >
                    <MessageCircle size={16} />
                    <span>Konfirmasi Transfer via WA Panitia ({pay.noWhatsappPanitia})</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setRegisterModalActivity(null);
                      setRegSuccessApp(null);
                    }}
                    className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs transition-colors cursor-pointer"
                  >
                    Tutup &amp; Lihat Status Pendaftaran
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitQuickRegistration} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto text-left">
                  <div className="p-3 bg-emerald-50/90 border border-emerald-200/80 rounded-2xl flex items-center gap-2.5 text-emerald-900">
                    <CheckCircle2 size={18} className="text-hw-green shrink-0" />
                    <p className="text-[11px] font-semibold leading-snug">
                      Data profil akun Anda telah <strong>terekam otomatis</strong>. Silakan periksa kembali lalu klik <strong>Daftar</strong>.
                    </p>
                  </div>

                  {regError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{regError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Nama Lengkap</label>
                      <input
                        type="text"
                        required
                        value={regForm.namaLengkap}
                        onChange={(e) => setRegForm(prev => ({ ...prev, namaLengkap: e.target.value }))}
                        placeholder="Nama Lengkap"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Nomor KTA HW Jateng</label>
                      <input
                        type="text"
                        value={regForm.noKta}
                        onChange={(e) => setRegForm(prev => ({ ...prev, noKta: e.target.value }))}
                        placeholder="Contoh: 11.33.0001"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Email</label>
                      <input
                        type="email"
                        required
                        value={regForm.email}
                        onChange={(e) => setRegForm(prev => ({ ...prev, email: e.target.value }))}
                        placeholder="email@example.com"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">No WhatsApp</label>
                      <input
                        type="text"
                        required
                        value={regForm.noWa}
                        onChange={(e) => setRegForm(prev => ({ ...prev, noWa: e.target.value }))}
                        placeholder="0812..."
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Asal Kwarda</label>
                      <input
                        type="text"
                        value={regForm.asalKwarda}
                        onChange={(e) => setRegForm(prev => ({ ...prev, asalKwarda: e.target.value }))}
                        placeholder="Contoh: Kwarda Kota Semarang"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Qabilah / Instansi</label>
                      <input
                        type="text"
                        value={regForm.qabilah}
                        onChange={(e) => setRegForm(prev => ({ ...prev, qabilah: e.target.value }))}
                        placeholder="Nama Qabilah / Sekolah / PTMA"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Program Pelatihan</label>
                      <input
                        type="text"
                        readOnly
                        value={programDisplayName}
                        className="w-full px-3.5 py-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-950 outline-none cursor-default"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Golongan Pelatih</label>
                      <select
                        value={regForm.pelatihGolongan}
                        onChange={(e) => setRegForm(prev => ({ ...prev, pelatihGolongan: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none cursor-pointer"
                      >
                        {PELATIH_GOLONGAN_OPTIONS.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Schedule & Fee Summary */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-700 font-medium">
                    <div className="flex items-center gap-1.5">
                      <MapPin size={13} className="text-hw-green shrink-0" />
                      <span className="truncate">{registerModalActivity.lokasiPelatihan || 'Pusdiklat HW Jateng'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-hw-green shrink-0" />
                      <span className="truncate">{registerModalActivity.tanggalPelatihan || 'Sesuai Jadwal'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 sm:col-span-2 pt-1.5 border-t border-slate-200/70">
                      <span className="font-bold text-emerald-800">Biaya: {pay.biayaPelatihan}</span>
                      <span className="text-slate-300">•</span>
                      <span className="truncate text-slate-600">{pay.rekeningPembiayaan}</span>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={regForm.agreeChecked}
                      onChange={(e) => setRegForm(prev => ({ ...prev, agreeChecked: e.target.checked }))}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-hw-green focus:ring-hw-green cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] text-slate-600 font-medium leading-relaxed">
                      Saya menyatakan data diri di atas sudah benar dan siap mengikuti rangkaian pelatihan <strong>{programDisplayName}</strong>.
                    </span>
                  </label>

                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setRegisterModalActivity(null);
                        setRegError('');
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={regSubmitting}
                      className="px-6 py-2.5 rounded-xl bg-hw-green hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-md shadow-hw-green/20 disabled:opacity-60 transition-all cursor-pointer"
                    >
                      {regSubmitting ? (
                        <>
                          <Loader2 size={15} className="animate-spin" />
                          <span>Mendaftar...</span>
                        </>
                      ) : (
                        <>
                          <span>Daftar</span>
                          <ChevronRight size={15} />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        );
      })()}

      {/* Inline Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertCircle size={18} />
                </div>
                <h4 className="text-sm font-black text-slate-900 font-display">{confirmDialog.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await fn();
                }}
                className="px-4 py-2 rounded-xl bg-hw-green hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
