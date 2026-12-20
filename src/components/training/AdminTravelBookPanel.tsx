import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileSpreadsheet,
  FileText,
  History,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  EffectiveTravelStatus,
  TravelParticipantOption,
  TravelPermitRecord,
  buildTravelBookWhatsAppUrl,
  combineWibDateAndTime,
  computeDurationMinutes,
  computeTravelBookSummary,
  extractWibDatePart,
  extractWibTimePart,
  formatDurationIndonesian,
  formatWibDate,
  formatWibDateTime,
  formatWibTime,
  getCurrentWibIso,
  getCurrentWibTimeHHmm,
  getEffectiveTravelStatus,
  getLateMinutes,
  getLiveElapsedMinutes,
  getReturnVarianceMinutes,
  getTodayWibDate,
  getTravelStatusMeta,
  isPermitActive,
  parseIsoTimestampMs,
} from '../../types/travelBook';
import {
  TravelOfficerActor,
  buildRegisteredTravelParticipants,
  canActorApproveTravelPermit,
  isTravelAdminRole,
  resolveTravelOfficerRole,
  travelBookService,
} from '../../services/travelBookService';
import { slugifyEvaluationKey } from '../../services/trainerEvaluationService';
import { exportTravelBookExcel, exportTravelBookPdf } from '../../utils/travelBookExport';

interface AdminTravelBookPanelProps {
  trainingApps: any[];
  trainingActivities: any[];
  memberLookupMap: Map<string, any>;
  actor: any;
  isPelatihOnly: boolean;
  assignedTrainingEntries?: Array<{
    activityId?: string;
    activityName?: string;
    isPelatih?: boolean;
    isAsistenPelatih?: boolean;
  }>;
  settings: any;
  onSaveSettings?: (updatedSettings: any) => Promise<void>;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type TravelTabKey = 'all' | 'pending' | 'out' | 'late' | 'returned' | 'history';

type ActionModalMode =
  | 'approve'
  | 'confirm_departure'
  | 'confirm_return'
  | 'reject'
  | 'cancel'
  | 'follow_up';

const PAGE_SIZE = 15;

const addMinutesToWibDateTime = (
  dateStr: string,
  timeHHmm: string,
  minutesToAdd: number
): { date: string; time: string } => {
  const iso = combineWibDateAndTime(dateStr, timeHHmm);
  const ms = parseIsoTimestampMs(iso) ?? Date.now();
  const nextMs = ms + minutesToAdd * 60000;
  return {
    date: getTodayWibDate(nextMs),
    time: getCurrentWibTimeHHmm(nextMs),
  };
};

const getRoleDisplayLabel = (role: string): string => {
  switch (role) {
    case 'superadmin':
      return 'Super Admin';
    case 'diklat':
      return 'Admin Diklat';
    case 'admin_pandu':
      return 'Admin Pandu';
    case 'admin':
      return 'Admin Pelatihan';
    case 'pelatih':
      return 'Pelatih';
    case 'asisten_pelatih':
      return 'Asisten Pelatih';
    default:
      return 'Petugas';
  }
};

export const AdminTravelBookPanel: React.FC<AdminTravelBookPanelProps> = ({
  trainingApps,
  trainingActivities,
  memberLookupMap,
  actor,
  isPelatihOnly,
  assignedTrainingEntries = [],
  settings,
  onSaveSettings,
  showToast,
}) => {
  const [allPermits, setAllPermits] = useState<TravelPermitRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<TravelTabKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterProgram, setFilterProgram] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | EffectiveTravelStatus>('all');
  const [filterOfficer, setFilterOfficer] = useState('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);

  // Create Form Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [participantSearch, setParticipantSearch] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<TravelParticipantOption | null>(null);
  const [formTravelDate, setFormTravelDate] = useState(() => getTodayWibDate());
  const [formDepartureTime, setFormDepartureTime] = useState(() => getCurrentWibTimeHHmm());
  const [formEstReturnDate, setFormEstReturnDate] = useState(() => getTodayWibDate());
  const [formEstReturnTime, setFormEstReturnTime] = useState(
    () => addMinutesToWibDateTime(getTodayWibDate(), getCurrentWibTimeHHmm(), 120).time
  );
  const [formDestination, setFormDestination] = useState('');
  const [formReason, setFormReason] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  // Action Confirmation Modal
  const [actionModal, setActionModal] = useState<{
    mode: ActionModalMode;
    permit: TravelPermitRecord;
    noteOrReason: string;
    alsoDepart: boolean;
  } | null>(null);
  const [isRunningAction, setIsRunningAction] = useState(false);

  // Admin Correction Modal
  const [correctionModal, setCorrectionModal] = useState<{
    permit: TravelPermitRecord;
    destination: string;
    reason: string;
    depDate: string;
    depTime: string;
    estDate: string;
    estTime: string;
    actDepDate: string;
    actDepTime: string;
    actRetDate: string;
    actRetTime: string;
    notes: string;
    correctionReason: string;
  } | null>(null);
  const [isSavingCorrection, setIsSavingCorrection] = useState(false);

  // Participant Detail & History Modal
  const [historyParticipant, setHistoryParticipant] = useState<{
    participantId: string;
    participantName: string;
    trainingProgramId: string;
  } | null>(null);

  const assistantCanApprove = Boolean(settings?.travelBookAssistantCanApprove);

  const currentRole = useMemo(
    () => resolveTravelOfficerRole(actor, isPelatihOnly, assignedTrainingEntries),
    [actor, isPelatihOnly, assignedTrainingEntries]
  );

  const isAdmin = isTravelAdminRole(currentRole);

  const buildActorForProgram = (
    trainingId?: string,
    trainingName?: string
  ): TravelOfficerActor => {
    const roleForProgram = resolveTravelOfficerRole(
      actor,
      isPelatihOnly,
      assignedTrainingEntries,
      trainingId,
      trainingName
    );
    return {
      id: String(actor?.id || actor?.uid || actor?.email || 'officer').trim(),
      name: String(actor?.namaLengkap || actor?.nama || actor?.name || actor?.email || 'Petugas').trim(),
      role: roleForProgram,
    };
  };

  // Realtime subscription
  useEffect(() => {
    let firstEmit = true;
    const unsub = travelBookService.subscribeAllPermits((records) => {
      setAllPermits(records);
      if (firstEmit) {
        setIsLoading(false);
        firstEmit = false;
      }
    });
    return () => unsub();
  }, []);

  // Live 30s clock tick for real-time elapsed duration and automatic late status detection
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Registered active participants from existing database (no duplicate DB)
  const registeredParticipants = useMemo(
    () =>
      buildRegisteredTravelParticipants({
        trainingApps,
        trainingActivities,
        memberLookupMap,
      }),
    [trainingApps, trainingActivities, memberLookupMap]
  );

  // Allowed training scope for Pelatih / Asisten Pelatih vs Admin
  const allowedProgramSlugs = useMemo(() => {
    if (!isPelatihOnly) return null; // Admin sees all
    const set = new Set<string>();
    for (const p of registeredParticipants) {
      if (p.trainingProgramId) set.add(slugifyEvaluationKey(p.trainingProgramId, 100));
    }
    for (const e of assignedTrainingEntries) {
      if (e.activityId) set.add(slugifyEvaluationKey(e.activityId, 100));
      if (e.activityName) set.add(slugifyEvaluationKey(e.activityName, 100));
    }
    for (const act of trainingActivities || []) {
      if (act?.id) set.add(slugifyEvaluationKey(String(act.id), 100));
      if (act?.namaKegiatan) set.add(slugifyEvaluationKey(String(act.namaKegiatan), 100));
    }
    return set;
  }, [isPelatihOnly, registeredParticipants, assignedTrainingEntries, trainingActivities]);

  const scopedPermits = useMemo(() => {
    if (!allowedProgramSlugs) return allPermits;
    return allPermits.filter((p) => {
      const idSlug = slugifyEvaluationKey(p.training_program_id, 100);
      const nameSlug = slugifyEvaluationKey(p.training_program_name, 100);
      return allowedProgramSlugs.has(idSlug) || allowedProgramSlugs.has(nameSlug);
    });
  }, [allPermits, allowedProgramSlugs]);

  // Active permit lookup per participant (used to prevent concurrent active permits)
  const activePermitByParticipantSlug = useMemo(() => {
    const map = new Map<string, TravelPermitRecord>();
    for (const p of allPermits) {
      if (isPermitActive(p)) {
        map.set(slugifyEvaluationKey(p.participant_id, 100), p);
      }
    }
    return map;
  }, [allPermits]);

  // Program options for filter
  const programOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of registeredParticipants) {
      map.set(p.trainingProgramId, p.trainingProgramName);
    }
    for (const perm of scopedPermits) {
      if (!map.has(perm.training_program_id)) {
        map.set(perm.training_program_id, perm.training_program_name);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [registeredParticipants, scopedPermits]);

  // Officer options for filter
  const officerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of scopedPermits) {
      if (p.approved_by_name) set.add(p.approved_by_name);
      if (p.created_by_name) set.add(p.created_by_name);
      if (p.departure_confirmed_by_name) set.add(p.departure_confirmed_by_name);
      if (p.return_confirmed_by_name) set.add(p.return_confirmed_by_name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [scopedPermits]);

  // Summary statistics (realtime on scopedPermits or filtered program)
  const permitsForSummary = useMemo(() => {
    if (filterProgram === 'all') return scopedPermits;
    return scopedPermits.filter((p) => p.training_program_id === filterProgram);
  }, [scopedPermits, filterProgram]);

  const summary = useMemo(
    () => computeTravelBookSummary(permitsForSummary, nowMs),
    [permitsForSummary, nowMs]
  );

  // Active late permits (for live alert panel)
  const latePermits = useMemo(
    () =>
      permitsForSummary
        .filter((p) => getEffectiveTravelStatus(p, nowMs) === 'late')
        .sort((a, b) => getLateMinutes(b, nowMs) - getLateMinutes(a, nowMs)),
    [permitsForSummary, nowMs]
  );

  // Tab counts
  const tabCounts = useMemo(() => {
    let pending = 0;
    let out = 0;
    let late = 0;
    let returned = 0;
    let history = 0;

    for (const p of permitsForSummary) {
      const eff = getEffectiveTravelStatus(p, nowMs);
      if (eff === 'pending' || eff === 'approved') pending += 1;
      if (eff === 'out' || eff === 'late') out += 1;
      if (eff === 'late') late += 1;
      if (eff === 'returned') returned += 1;
      if (eff === 'returned' || eff === 'rejected' || eff === 'cancelled') history += 1;
    }

    return {
      all: permitsForSummary.length,
      pending,
      out,
      late,
      returned,
      history,
    };
  }, [permitsForSummary, nowMs]);

  // Filtered & sorted rows for main table
  const filteredPermits = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = scopedPermits.filter((p) => {
      const eff = getEffectiveTravelStatus(p, nowMs);

      // Tab filter
      if (activeTab === 'pending' && eff !== 'pending' && eff !== 'approved') return false;
      if (activeTab === 'out' && eff !== 'out' && eff !== 'late') return false;
      if (activeTab === 'late' && eff !== 'late') return false;
      if (activeTab === 'returned' && eff !== 'returned') return false;
      if (
        activeTab === 'history' &&
        eff !== 'returned' &&
        eff !== 'rejected' &&
        eff !== 'cancelled'
      ) {
        return false;
      }

      if (filterProgram !== 'all' && p.training_program_id !== filterProgram) return false;
      if (filterDate && p.travel_date !== filterDate) return false;
      if (filterStatus !== 'all' && eff !== filterStatus) return false;

      if (filterOfficer !== 'all') {
        const officers = [
          p.approved_by_name,
          p.created_by_name,
          p.departure_confirmed_by_name,
          p.return_confirmed_by_name,
        ];
        if (!officers.includes(filterOfficer)) return false;
      }

      if (q) {
        const haystack = [
          p.participant_name_snapshot,
          p.participant_registration_no,
          p.participant_origin,
          p.training_program_name,
          p.destination,
          p.reason,
          p.notes,
          p.approved_by_name,
          p.return_confirmed_by_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      const tA =
        parseIsoTimestampMs(a.actual_departure_time || a.departure_time || a.created_at) ?? 0;
      const tB =
        parseIsoTimestampMs(b.actual_departure_time || b.departure_time || b.created_at) ?? 0;
      return sortOrder === 'desc' ? tB - tA : tA - tB;
    });
  }, [
    scopedPermits,
    activeTab,
    filterProgram,
    filterDate,
    filterStatus,
    filterOfficer,
    searchQuery,
    sortOrder,
    nowMs,
  ]);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, filterProgram, filterDate, filterStatus, filterOfficer, searchQuery, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredPermits.length / PAGE_SIZE));
  const paginatedPermits = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredPermits.slice(start, start + PAGE_SIZE);
  }, [filteredPermits, currentPage]);

  // Searchable dropdown options
  const filteredParticipantOptions = useMemo(() => {
    const q = participantSearch.toLowerCase().trim();
    const list = registeredParticipants.filter((opt) => {
      if (filterProgram !== 'all' && opt.trainingProgramId !== filterProgram) {
        return false;
      }
      if (!q) return true;
      return (
        opt.nama.toLowerCase().includes(q) ||
        opt.registrationNo.toLowerCase().includes(q) ||
        opt.origin.toLowerCase().includes(q) ||
        opt.trainingProgramName.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 50);
  }, [registeredParticipants, participantSearch, filterProgram]);

  const activeScopeLabel = useMemo(() => {
    if (filterProgram === 'all') return 'Semua Program Pelatihan';
    return (
      programOptions.find((o) => o.id === filterProgram)?.name || 'Program Pelatihan Terpilih'
    );
  }, [filterProgram, programOptions]);

  const handleRefreshLive = async () => {
    setIsRefreshing(true);
    try {
      const res = await travelBookService.syncAllToSpreadsheet();
      setAllPermits(res.records);
      setNowMs(Date.now());
      if (res.pendingRemaining > 0) {
        showToast?.(
          'info',
          `Data dimuat (${res.records.length} transaksi). ${res.pendingRemaining} antrean menunggu sinkronisasi Spreadsheet (pastikan Code.gs terbaru sudah di-deploy).`
        );
      } else if (res.syncedToSheet > 0) {
        showToast?.(
          'success',
          `${res.syncedToSheet} transaksi Buku Bepergian berhasil disinkronkan ke Google Spreadsheet.`
        );
      } else {
        showToast?.('success', 'Data Buku Bepergian Peserta tersinkron realtime dengan Spreadsheet.');
      }
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal menyinkronkan data.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleAssistantApprovalPolicy = async () => {
    if (!isAdmin || !onSaveSettings) return;
    setSavingPolicy(true);
    try {
      const nextVal = !assistantCanApprove;
      await onSaveSettings({
        ...(settings || {}),
        travelBookAssistantCanApprove: nextVal,
      });
      showToast?.(
        'success',
        nextVal
          ? 'Asisten Pelatih kini diizinkan menyetujui perizinan bepergian.'
          : 'Persetujuan perizinan dibatasi hanya untuk Admin dan Pelatih.'
      );
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal menyimpan pengaturan kewenangan.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const openCreateModal = () => {
    const today = getTodayWibDate();
    const nowTime = getCurrentWibTimeHHmm();
    const est = addMinutesToWibDateTime(today, nowTime, 120);
    setSelectedParticipant(null);
    setParticipantSearch('');
    setIsDropdownOpen(false);
    setFormTravelDate(today);
    setFormDepartureTime(nowTime);
    setFormEstReturnDate(est.date);
    setFormEstReturnTime(est.time);
    setFormDestination('');
    setFormReason('');
    setFormNotes('');
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (approveAndDepartImmediately: boolean) => {
    if (!selectedParticipant) {
      showToast?.('error', 'Silakan pilih peserta pelatihan terlebih dahulu.');
      return;
    }
    setIsSubmittingForm(true);
    try {
      const depIso = combineWibDateAndTime(formTravelDate, formDepartureTime);
      const estIso = combineWibDateAndTime(formEstReturnDate, formEstReturnTime);
      const programActor = buildActorForProgram(
        selectedParticipant.trainingProgramId,
        selectedParticipant.trainingProgramName
      );

      await travelBookService.createPermit({
        participant: selectedParticipant,
        travel_date: formTravelDate,
        departure_time: depIso,
        estimated_return_time: estIso,
        destination: formDestination,
        reason: formReason,
        notes: formNotes,
        actor: programActor,
        approveAndDepartImmediately,
        assistantCanApprove,
      });

      setIsCreateOpen(false);
      setNowMs(Date.now());
      showToast?.(
        'success',
        approveAndDepartImmediately
          ? `Izin ${selectedParticipant.nama} disetujui & tercatat sedang bepergian.`
          : `Pengajuan izin ${selectedParticipant.nama} berhasil disimpan (Menunggu Persetujuan).`
      );
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal menyimpan pengajuan perizinan.');
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleConfirmActionModal = async () => {
    if (!actionModal) return;
    setIsRunningAction(true);
    try {
      const { mode, permit, noteOrReason, alsoDepart } = actionModal;
      const programActor = buildActorForProgram(
        permit.training_program_id,
        permit.training_program_name
      );

      if (mode === 'approve') {
        await travelBookService.approvePermit(permit.id, programActor, {
          assistantCanApprove,
          alsoConfirmDeparture: alsoDepart,
          note: noteOrReason,
        });
        showToast?.(
          'success',
          alsoDepart
            ? `Izin ${permit.participant_name_snapshot} disetujui & dikonfirmasi keluar zona.`
            : `Izin ${permit.participant_name_snapshot} telah disetujui.`
        );
      } else if (mode === 'confirm_departure') {
        await travelBookService.confirmDeparture(permit.id, programActor, noteOrReason);
        showToast?.(
          'success',
          `${permit.participant_name_snapshot} tercatat KELUAR zona pelatihan.`
        );
      } else if (mode === 'confirm_return') {
        const updated = await travelBookService.confirmReturn(
          permit.id,
          programActor,
          noteOrReason
        );
        showToast?.(
          'success',
          `${permit.participant_name_snapshot} dikonfirmasi SUDAH KEMBALI (Durasi: ${formatDurationIndonesian(
            updated.total_duration_minutes
          )}).`
        );
      } else if (mode === 'reject') {
        await travelBookService.rejectPermit(
          permit.id,
          programActor,
          noteOrReason,
          assistantCanApprove
        );
        showToast?.('info', `Pengajuan izin ${permit.participant_name_snapshot} ditolak.`);
      } else if (mode === 'cancel') {
        await travelBookService.cancelPermit(permit.id, programActor, noteOrReason);
        showToast?.('info', `Perizinan ${permit.participant_name_snapshot} dibatalkan.`);
      } else if (mode === 'follow_up') {
        await travelBookService.updateFollowUpNote(permit.id, programActor, noteOrReason);
        showToast?.('success', 'Catatan tindak lanjut berhasil disimpan.');
      }

      setActionModal(null);
      setNowMs(Date.now());
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal memproses tindakan perizinan.');
    } finally {
      setIsRunningAction(false);
    }
  };

  const openCorrectionModal = (permit: TravelPermitRecord) => {
    setCorrectionModal({
      permit,
      destination: permit.destination,
      reason: permit.reason,
      depDate: extractWibDatePart(permit.departure_time) || permit.travel_date,
      depTime: extractWibTimePart(permit.departure_time) || '08:00',
      estDate: extractWibDatePart(permit.estimated_return_time) || permit.travel_date,
      estTime: extractWibTimePart(permit.estimated_return_time) || '10:00',
      actDepDate: extractWibDatePart(permit.actual_departure_time),
      actDepTime: extractWibTimePart(permit.actual_departure_time),
      actRetDate: extractWibDatePart(permit.actual_return_time),
      actRetTime: extractWibTimePart(permit.actual_return_time),
      notes: permit.notes || '',
      correctionReason: '',
    });
  };

  const handleSaveCorrection = async () => {
    if (!correctionModal) return;
    setIsSavingCorrection(true);
    try {
      const m = correctionModal;
      const programActor = buildActorForProgram(
        m.permit.training_program_id,
        m.permit.training_program_name
      );
      await travelBookService.correctPermit(m.permit.id, programActor, {
        destination: m.destination,
        reason: m.reason,
        departure_time: combineWibDateAndTime(m.depDate, m.depTime),
        estimated_return_time: combineWibDateAndTime(m.estDate, m.estTime),
        actual_departure_time:
          m.actDepDate && m.actDepTime
            ? combineWibDateAndTime(m.actDepDate, m.actDepTime)
            : m.permit.actual_departure_time,
        actual_return_time:
          m.actRetDate && m.actRetTime
            ? combineWibDateAndTime(m.actRetDate, m.actRetTime)
            : m.permit.actual_return_time,
        notes: m.notes,
        correctionReason: m.correctionReason,
      });
      setCorrectionModal(null);
      setNowMs(Date.now());
      showToast?.('success', 'Koreksi data berhasil disimpan dan dicatat pada audit log.');
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal menyimpan koreksi.');
    } finally {
      setIsSavingCorrection(false);
    }
  };

  // Participant history modal data
  const participantHistoryData = useMemo(() => {
    if (!historyParticipant) return null;
    const pidSlug = slugifyEvaluationKey(historyParticipant.participantId, 100);
    const items = scopedPermits
      .filter((p) => slugifyEvaluationKey(p.participant_id, 100) === pidSlug)
      .sort((a, b) => {
        const tA = parseIsoTimestampMs(a.actual_departure_time || a.departure_time || a.created_at) ?? 0;
        const tB = parseIsoTimestampMs(b.actual_departure_time || b.departure_time || b.created_at) ?? 0;
        return tB - tA;
      });
    const totalDuration = items.reduce(
      (acc, p) => acc + (p.status === 'returned' ? p.total_duration_minutes || 0 : 0),
      0
    );
    const lateCount = items.filter((p) => {
      if (getEffectiveTravelStatus(p, nowMs) === 'late') return true;
      const v = getReturnVarianceMinutes(p);
      return p.status === 'returned' && v !== null && v > 0;
    }).length;
    const activeItem = items.find((p) => isPermitActive(p)) || null;
    const sample = items[0] || null;
    return {
      items,
      totalCount: items.length,
      returnedCount: items.filter((p) => p.status === 'returned').length,
      lateCount,
      totalDuration,
      activeItem,
      sample,
    };
  }, [historyParticipant, scopedPermits, nowMs]);

  const canApproveSelectedParticipant = useMemo(() => {
    if (!selectedParticipant) {
      return canActorApproveTravelPermit(currentRole, assistantCanApprove);
    }
    const roleForProg = resolveTravelOfficerRole(
      actor,
      isPelatihOnly,
      assignedTrainingEntries,
      selectedParticipant.trainingProgramId,
      selectedParticipant.trainingProgramName
    );
    return canActorApproveTravelPermit(roleForProg, assistantCanApprove);
  }, [
    selectedParticipant,
    currentRole,
    assistantCanApprove,
    actor,
    isPelatihOnly,
    assignedTrainingEntries,
  ]);

  const activeFiltersCount = [
    filterDate,
    filterProgram !== 'all' ? filterProgram : '',
    filterStatus !== 'all' ? filterStatus : '',
    filterOfficer !== 'all' ? filterOfficer : '',
    searchQuery.trim(),
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      {/* Official Print-Only Header (visible when window.print() is triggered) */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 text-center">
        <h1 className="text-lg font-bold tracking-wide text-slate-900 uppercase">
          BUKU BEPERGIAN PESERTA
        </h1>
        <p className="text-xs font-bold text-slate-800 uppercase mt-0.5">
          SISTEM MANAJEMEN PELATIHAN
        </p>
        <p className="text-xs font-semibold text-slate-700 uppercase">
          GERAKAN KEPANDUAN HIZBUL WATHAN JAWA TENGAH
        </p>
        <div className="flex items-center justify-between text-[11px] text-slate-600 mt-2 pt-2 border-t border-slate-300">
          <span>Lingkup: {activeScopeLabel}</span>
          <span>Tanggal Cetak: {formatWibDateTime(getCurrentWibIso(nowMs))}</span>
        </div>
        <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-slate-800 mt-1.5 tabular-nums">
          <span>Total: {summary.total}</span>
          <span>Sedang Bepergian: {summary.outNow}</span>
          <span>Terlambat: {summary.lateNow}</span>
          <span>Sudah Kembali: {summary.returned}</span>
          <span>Menunggu: {summary.pending}</span>
        </div>
      </div>

      {/* Header & Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-800 text-white flex items-center justify-center shrink-0">
              <BookOpen size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  10. Buku Bepergian Peserta
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  <Shield size={11} className="text-emerald-700" />
                  {getRoleDisplayLabel(currentRole)}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Pencatatan izin keluar-masuk zona pelatihan, durasi, alasan, persetujuan petugas, dan monitoring keterlambatan secara realtime.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus size={15} /> Catat Izin Bepergian
            </button>

            <button
              type="button"
              onClick={handleRefreshLive}
              disabled={isRefreshing}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-emerald-700' : 'text-slate-600'} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                exportTravelBookExcel(filteredPermits, summary, activeScopeLabel);
                showToast?.('success', 'Laporan Buku Bepergian Peserta berhasil diekspor ke Excel.');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet size={14} className="text-emerald-700" /> Excel
            </button>

            <button
              type="button"
              onClick={() => {
                exportTravelBookPdf(filteredPermits, summary, activeScopeLabel);
                showToast?.('success', 'Laporan Buku Bepergian Peserta berhasil diekspor ke PDF.');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText size={14} className="text-rose-600" /> PDF
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer size={14} className="text-slate-600" /> Cetak
            </button>
          </div>
        </div>

        {/* Admin Policy Control Bar */}
        {isAdmin && onSaveSettings && (
          <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <ShieldCheck size={15} className="text-emerald-700 shrink-0" />
              <span>
                Kewenangan Asisten Pelatih:{' '}
                <strong className="text-slate-800">
                  {assistantCanApprove
                    ? 'Dapat menyetujui izin & mengonfirmasi keluar-masuk'
                    : 'Hanya mencatat pengajuan & konfirmasi keluar-masuk (persetujuan oleh Admin/Pelatih)'}
                </strong>
              </span>
            </div>
            <button
              type="button"
              disabled={savingPolicy}
              onClick={handleToggleAssistantApprovalPolicy}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
                assistantCanApprove
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  assistantCanApprove ? 'bg-emerald-600' : 'bg-slate-400'
                }`}
              />
              {assistantCanApprove
                ? 'Nonaktifkan Persetujuan Asisten'
                : 'Izinkan Asisten Menyetujui'}
            </button>
          </div>
        )}
      </div>

      {/* 5 Realtime Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 print:hidden">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`text-left bg-white border rounded-xl p-3.5 transition-colors cursor-pointer ${
            activeTab === 'all' ? 'border-slate-800 ring-1 ring-slate-800/15' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500">Total Perizinan</span>
            <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {summary.total}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Seluruh transaksi tercatat</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('out')}
          className={`text-left bg-white border rounded-xl p-3.5 transition-colors cursor-pointer ${
            activeTab === 'out' ? 'border-blue-600 ring-1 ring-blue-600/20' : 'border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-blue-700">Sedang Bepergian</span>
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
          </div>
          <div className="text-2xl font-bold text-blue-700 mt-1.5 tabular-nums">
            {summary.outNow}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Peserta di luar zona</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('returned')}
          className={`text-left bg-white border rounded-xl p-3.5 transition-colors cursor-pointer ${
            activeTab === 'returned' ? 'border-emerald-700 ring-1 ring-emerald-700/20' : 'border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-emerald-700">Sudah Kembali</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1.5 tabular-nums">
            {summary.returned}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Selesai &amp; terkunci</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('late')}
          className={`text-left border rounded-xl p-3.5 transition-colors cursor-pointer ${
            summary.lateNow > 0
              ? activeTab === 'late'
                ? 'bg-rose-50/70 border-rose-600 ring-1 ring-rose-600/25'
                : 'bg-rose-50/40 border-rose-300 hover:border-rose-400'
              : activeTab === 'late'
                ? 'bg-white border-rose-600 ring-1 ring-rose-600/20'
                : 'bg-white border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-rose-700">Terlambat Kembali</span>
            <span className={`w-2.5 h-2.5 rounded-full bg-rose-600 ${summary.lateNow > 0 ? 'animate-pulse' : ''}`} />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-1.5 tabular-nums">
            {summary.lateNow}
          </div>
          <div className="text-[11px] text-rose-600/80 mt-0.5">
            {summary.lateNow > 0 ? 'Perlu tindak lanjut segera' : 'Tidak ada keterlambatan'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`col-span-2 sm:col-span-1 text-left bg-white border rounded-xl p-3.5 transition-colors cursor-pointer ${
            activeTab === 'pending' ? 'border-amber-600 ring-1 ring-amber-600/20' : 'border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-amber-800">Menunggu Persetujuan</span>
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1.5 tabular-nums">
            {summary.pending}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {summary.approvedWaitingExit > 0
              ? `+ ${summary.approvedWaitingExit} siap keluar`
              : 'Menunggu verifikasi petugas'}
          </div>
        </button>
      </div>

      {/* Automatic Late Monitoring Alert Strip */}
      {latePermits.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-3 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                <AlertTriangle size={16} />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-rose-900">
                  Monitoring Keterlambatan ({latePermits.length} Peserta Melewati Estimasi Kembali)
                </h4>
                <p className="text-[11px] text-rose-700">
                  Status tetap terbuka hingga petugas mengonfirmasi kepulangan aktual peserta di zona pelatihan.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {latePermits.map((p) => {
              const lateMins = getLateMinutes(p, nowMs);
              const waUrl = buildTravelBookWhatsAppUrl(
                p.participant_phone,
                p.participant_name_snapshot,
                p.training_program_name
              );
              return (
                <div
                  key={p.id}
                  className="bg-white border border-rose-200 rounded-lg p-3 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryParticipant({
                            participantId: p.participant_id,
                            participantName: p.participant_name_snapshot,
                            trainingProgramId: p.training_program_id,
                          })
                        }
                        className="text-xs font-bold text-slate-900 hover:text-emerald-800 hover:underline text-left cursor-pointer"
                      >
                        {p.participant_name_snapshot}
                      </button>
                      <div className="text-[11px] text-slate-500 truncate">
                        {p.training_program_name} · {p.destination}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-600 text-white whitespace-nowrap shrink-0 tabular-nums">
                      <Clock size={11} /> +{formatDurationIndonesian(lateMins)}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-600 space-y-0.5 tabular-nums">
                    <div>
                      Keluar: <strong>{formatWibTime(p.actual_departure_time || p.departure_time)}</strong> · Est. Kembali:{' '}
                      <strong className="text-rose-700">{formatWibTime(p.estimated_return_time)}</strong>
                    </div>
                    <div className="text-slate-500">Alasan: {p.reason}</div>
                    {p.follow_up_note && (
                      <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1">
                        Tindak lanjut: {p.follow_up_note}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        setActionModal({
                          mode: 'confirm_return',
                          permit: p,
                          noteOrReason: '',
                          alsoDepart: false,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <LogIn size={12} /> Konfirmasi Sudah Kembali
                    </button>

                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold"
                      >
                        <Phone size={12} className="text-emerald-700" /> Hubungi Peserta
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-400">
                        <Phone size={11} /> No. HP tidak tersedia
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setActionModal({
                          mode: 'follow_up',
                          permit: p,
                          noteOrReason: p.follow_up_note || '',
                          alsoDepart: false,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <MessageSquare size={12} /> Catatan Tindak Lanjut
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Ledger Container: Tabs + Filters + Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Tab Bar */}
        <div className="px-4 pt-3 pb-2 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto print:hidden">
          {(
            [
              { key: 'all', label: 'Semua Perizinan', count: tabCounts.all },
              { key: 'pending', label: 'Menunggu Persetujuan', count: tabCounts.pending },
              { key: 'out', label: 'Sedang Bepergian', count: tabCounts.out },
              { key: 'late', label: 'Terlambat Kembali', count: tabCounts.late },
              { key: 'returned', label: 'Sudah Kembali', count: tabCounts.returned },
              { key: 'history', label: 'Riwayat', count: tabCounts.history },
            ] as Array<{ key: TravelTabKey; label: string; count: number }>
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? tab.key === 'late'
                      ? 'bg-rose-700 text-white'
                      : 'bg-emerald-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Toolbar */}
        <div className="p-3.5 border-b border-slate-100 bg-slate-50/50 space-y-2.5 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
            {/* Search */}
            <div className="relative lg:col-span-2">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama peserta, tujuan, alasan, KTA..."
                className="w-full pl-8 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Filter Tanggal */}
            <div className="relative">
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                aria-label="Filter tanggal perizinan"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 font-medium tabular-nums"
              />
            </div>

            {/* Filter Program */}
            <select
              value={filterProgram}
              onChange={(e) => setFilterProgram(e.target.value)}
              className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 font-medium"
            >
              <option value="all">Semua Program Pelatihan</option>
              {programOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>

            {/* Filter Status */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 font-medium"
            >
              <option value="all">Semua Status</option>
              <option value="pending">Menunggu Persetujuan</option>
              <option value="approved">Disetujui (Belum Keluar)</option>
              <option value="out">Sedang Bepergian</option>
              <option value="late">Terlambat Kembali</option>
              <option value="returned">Sudah Kembali</option>
              <option value="rejected">Ditolak</option>
              <option value="cancelled">Dibatalkan</option>
            </select>

            {/* Filter Petugas & Sort */}
            <div className="flex items-center gap-1.5">
              <select
                value={filterOfficer}
                onChange={(e) => setFilterOfficer(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 font-medium"
              >
                <option value="all">Semua Petugas</option>
                {officerOptions.map((off) => (
                  <option key={off} value={off}>
                    {off}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                title={
                  sortOrder === 'desc'
                    ? 'Urutkan waktu keluar terlama dulu'
                    : 'Urutkan waktu keluar terbaru dulu'
                }
                className="px-2.5 py-2 text-xs bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {sortOrder === 'desc' ? 'Terbaru' : 'Terlama'}
              </button>
            </div>
          </div>

          {activeFiltersCount > 0 && (
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="tabular-nums">
                Menampilkan <strong>{filteredPermits.length}</strong> transaksi sesuai filter
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilterDate('');
                  setFilterProgram('all');
                  setFilterStatus('all');
                  setFilterOfficer('all');
                }}
                className="text-emerald-700 hover:underline font-semibold cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          )}
        </div>

        {/* Loading State */}
        {isLoading ? (
          <div className="p-6 space-y-2.5">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="h-11 rounded-lg bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : filteredPermits.length === 0 ? (
          /* Empty State */
          <div className="py-12 px-4 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
              <BookOpen size={20} />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">
                Belum ada catatan perizinan bepergian
              </p>
              <p className="text-xs text-slate-500 mt-0.5 max-w-md mx-auto">
                {activeFiltersCount > 0 || activeTab !== 'all'
                  ? 'Tidak ada transaksi yang cocok dengan tab atau filter yang aktif.'
                  : 'Catat izin keluar-masuk peserta pelatihan untuk memantau durasi, status kepulangan, dan keterlambatan secara realtime.'}
              </p>
            </div>
            {activeFiltersCount === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus size={14} /> Catat Izin Pertama
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="lg:hidden divide-y divide-slate-100 print:hidden">
              {paginatedPermits.map((p, idx) => {
                const eff = getEffectiveTravelStatus(p, nowMs);
                const meta = getTravelStatusMeta(eff);
                const elapsedMins = getLiveElapsedMinutes(p, nowMs);
                const lateMins = getLateMinutes(p, nowMs);
                const rowNo = (currentPage - 1) * PAGE_SIZE + idx + 1;
                const roleForProg = resolveTravelOfficerRole(
                  actor,
                  isPelatihOnly,
                  assignedTrainingEntries,
                  p.training_program_id,
                  p.training_program_name
                );
                const canApproveRow = canActorApproveTravelPermit(roleForProg, assistantCanApprove);

                return (
                  <div
                    key={p.id}
                    className={`p-4 space-y-2.5 ${eff === 'late' ? 'bg-rose-50/40' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                        #{rowNo} · {formatWibDate(p.travel_date)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryParticipant({
                            participantId: p.participant_id,
                            participantName: p.participant_name_snapshot,
                            trainingProgramId: p.training_program_id,
                          })
                        }
                        className="text-sm font-bold text-slate-900 hover:text-emerald-800 hover:underline text-left cursor-pointer"
                      >
                        {p.participant_name_snapshot}
                      </button>
                      <div className="text-[11px] text-slate-500">
                        {p.training_program_name} · {p.participant_origin || '-'}
                      </div>
                    </div>

                    <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-xs space-y-1">
                      <div className="font-semibold text-slate-800 flex items-start gap-1.5">
                        <MapPin size={13} className="text-emerald-700 shrink-0 mt-0.5" />
                        <span>{p.destination}</span>
                      </div>
                      <div className="text-[11px] text-slate-600">{p.reason}</div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                      <div>
                        <span className="text-slate-400 block">Jam Keluar</span>
                        <span className="font-semibold text-slate-800">
                          {p.actual_departure_time
                            ? formatWibTime(p.actual_departure_time)
                            : `Rnc: ${formatWibTime(p.departure_time)}`}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Estimasi Kembali</span>
                        <span className={`font-semibold ${eff === 'late' ? 'text-rose-700' : 'text-slate-800'}`}>
                          {formatWibTime(p.estimated_return_time)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Jam Kembali</span>
                        <span className="font-semibold text-slate-800">
                          {p.actual_return_time ? formatWibTime(p.actual_return_time) : '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Durasi</span>
                        <span className={`font-semibold ${eff === 'late' ? 'text-rose-700' : 'text-slate-800'}`}>
                          {elapsedMins !== null ? formatDurationIndonesian(elapsedMins) : '-'}
                          {eff === 'late' && lateMins > 0 ? ` (Telat ${formatDurationIndonesian(lateMins)})` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      Petugas:{' '}
                      <span className="font-medium text-slate-700">
                        {p.approved_by_name || p.created_by_name || '-'}
                      </span>
                      {p.return_confirmed_by_name && (
                        <> · Kembali: <span className="font-medium text-slate-700">{p.return_confirmed_by_name}</span></>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      {p.status === 'pending' && canApproveRow && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({
                                mode: 'approve',
                                permit: p,
                                noteOrReason: '',
                                alsoDepart: true,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Setujui &amp; Keluar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({
                                mode: 'reject',
                                permit: p,
                                noteOrReason: '',
                                alsoDepart: false,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Tolak
                          </button>
                        </>
                      )}
                      {p.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            setActionModal({
                              mode: 'confirm_departure',
                              permit: p,
                              noteOrReason: '',
                              alsoDepart: false,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Konfirmasi Keluar
                        </button>
                      )}
                      {p.status === 'out' && (
                        <button
                          type="button"
                          onClick={() =>
                            setActionModal({
                              mode: 'confirm_return',
                              permit: p,
                              noteOrReason: '',
                              alsoDepart: false,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Konfirmasi Sudah Kembali
                        </button>
                      )}
                      {(p.status === 'pending' || p.status === 'approved' || (p.status === 'out' && isAdmin)) && (
                        <button
                          type="button"
                          onClick={() =>
                            setActionModal({
                              mode: 'cancel',
                              permit: p,
                              noteOrReason: '',
                              alsoDepart: false,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Batalkan
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openCorrectionModal(p)}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Koreksi
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop High-Density Table (also used for print) */}
            <div className="hidden lg:block print:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-3 w-10 text-center">No</th>
                    <th className="py-3 px-3">Nama Peserta</th>
                    <th className="py-3 px-3">Tujuan</th>
                    <th className="py-3 px-3">Alasan</th>
                    <th className="py-3 px-3 whitespace-nowrap">Jam Keluar</th>
                    <th className="py-3 px-3 whitespace-nowrap">Estimasi Kembali</th>
                    <th className="py-3 px-3 whitespace-nowrap">Jam Kembali</th>
                    <th className="py-3 px-3 whitespace-nowrap">Durasi</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Petugas</th>
                    <th className="py-3 px-3 text-right print:hidden">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {paginatedPermits.map((p, idx) => {
                    const eff = getEffectiveTravelStatus(p, nowMs);
                    const meta = getTravelStatusMeta(eff);
                    const elapsedMins = getLiveElapsedMinutes(p, nowMs);
                    const lateMins = getLateMinutes(p, nowMs);
                    const returnVariance = getReturnVarianceMinutes(p);
                    const rowNo = (currentPage - 1) * PAGE_SIZE + idx + 1;
                    const roleForProg = resolveTravelOfficerRole(
                      actor,
                      isPelatihOnly,
                      assignedTrainingEntries,
                      p.training_program_id,
                      p.training_program_name
                    );
                    const canApproveRow = canActorApproveTravelPermit(
                      roleForProg,
                      assistantCanApprove
                    );

                    return (
                      <tr
                        key={p.id}
                        className={`transition-colors ${
                          eff === 'late'
                            ? 'bg-rose-50/45 hover:bg-rose-50/80'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3 px-3 text-center font-semibold text-slate-500 tabular-nums align-top">
                          {rowNo}
                        </td>
                        <td className="py-3 px-3 align-top max-w-[200px]">
                          <button
                            type="button"
                            onClick={() =>
                              setHistoryParticipant({
                                participantId: p.participant_id,
                                participantName: p.participant_name_snapshot,
                                trainingProgramId: p.training_program_id,
                              })
                            }
                            className="font-semibold text-slate-900 hover:text-emerald-800 hover:underline text-left cursor-pointer leading-snug"
                            title="Klik untuk melihat detail & riwayat bepergian peserta"
                          >
                            {p.participant_name_snapshot}
                          </button>
                          <div className="text-[11px] text-slate-500 truncate" title={p.training_program_name}>
                            {p.training_program_name}
                          </div>
                          <div className="text-[10px] text-slate-400 tabular-nums truncate">
                            {p.participant_registration_no || '-'} · {formatWibDate(p.travel_date)}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top max-w-[160px]">
                          <div className="font-medium text-slate-800 break-words leading-snug">
                            {p.destination}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top max-w-[190px]">
                          <div className="text-slate-600 break-words leading-snug">{p.reason}</div>
                          {p.follow_up_note && (
                            <div className="text-[10px] text-amber-800 mt-1">
                              Tindak lanjut: {p.follow_up_note}
                            </div>
                          )}
                          {p.rejection_or_cancel_reason && (
                            <div className="text-[10px] text-slate-500 mt-1 italic">
                              Ket: {p.rejection_or_cancel_reason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                          {p.actual_departure_time ? (
                            <div>
                              <div className="font-semibold text-slate-900">
                                {formatWibTime(p.actual_departure_time)}
                              </div>
                              <div className="text-[10px] text-slate-400">Aktual</div>
                            </div>
                          ) : (
                            <div>
                              <div className="text-slate-700">{formatWibTime(p.departure_time)}</div>
                              <div className="text-[10px] text-slate-400">Rencana</div>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                          <div
                            className={`font-semibold ${
                              eff === 'late' ? 'text-rose-700' : 'text-slate-800'
                            }`}
                          >
                            {formatWibTime(p.estimated_return_time)}
                          </div>
                          {extractWibDatePart(p.estimated_return_time) !== p.travel_date && (
                            <div className="text-[10px] text-slate-400">
                              {formatWibDate(p.estimated_return_time)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                          {p.actual_return_time ? (
                            <div>
                              <div className="font-semibold text-emerald-700">
                                {formatWibTime(p.actual_return_time)}
                              </div>
                              {extractWibDatePart(p.actual_return_time) !== p.travel_date && (
                                <div className="text-[10px] text-slate-400">
                                  {formatWibDate(p.actual_return_time)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums">
                          {elapsedMins !== null ? (
                            <div>
                              <div
                                className={`font-semibold ${
                                  eff === 'late' ? 'text-rose-700' : 'text-slate-900'
                                }`}
                              >
                                {formatDurationIndonesian(elapsedMins)}
                              </div>
                              {eff === 'late' && lateMins > 0 && (
                                <div className="text-[10px] font-semibold text-rose-600">
                                  Telat {formatDurationIndonesian(lateMins)}
                                </div>
                              )}
                              {p.status === 'out' && eff !== 'late' && (
                                <div className="text-[10px] text-blue-600">Berjalan</div>
                              )}
                              {p.status === 'returned' && returnVariance !== null && (
                                <div
                                  className={`text-[10px] ${
                                    returnVariance > 0
                                      ? 'text-rose-600 font-semibold'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  {returnVariance > 0
                                    ? `+${formatDurationIndonesian(returnVariance)} telat`
                                    : 'Tepat waktu'}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 align-top max-w-[150px]">
                          <div className="text-[11px] text-slate-800 font-medium truncate">
                            {p.approved_by_name || p.created_by_name || '-'}
                          </div>
                          {p.return_confirmed_by_name && (
                            <div
                              className="text-[10px] text-emerald-700 truncate"
                              title={`Konfirmasi kembali: ${p.return_confirmed_by_name}`}
                            >
                              Kembali: {p.return_confirmed_by_name}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top text-right print:hidden">
                          <div className="inline-flex items-center justify-end gap-1 flex-wrap max-w-[210px]">
                            {p.status === 'pending' && canApproveRow && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      mode: 'approve',
                                      permit: p,
                                      noteOrReason: '',
                                      alsoDepart: true,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                                  title="Setujui dan izinkan peserta keluar zona"
                                >
                                  <Check size={12} /> Setujui
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      mode: 'reject',
                                      permit: p,
                                      noteOrReason: '',
                                      alsoDepart: false,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                                  title="Tolak pengajuan"
                                >
                                  <XCircle size={12} /> Tolak
                                </button>
                              </>
                            )}

                            {p.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActionModal({
                                    mode: 'confirm_departure',
                                    permit: p,
                                    noteOrReason: '',
                                    alsoDepart: false,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                              >
                                <LogOut size={12} /> Konfirmasi Keluar
                              </button>
                            )}

                            {p.status === 'out' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActionModal({
                                    mode: 'confirm_return',
                                    permit: p,
                                    noteOrReason: '',
                                    alsoDepart: false,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                              >
                                <LogIn size={12} /> Konfirmasi Kembali
                              </button>
                            )}

                            {(p.status === 'pending' ||
                              p.status === 'approved' ||
                              (p.status === 'out' && isAdmin)) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActionModal({
                                    mode: 'cancel',
                                    permit: p,
                                    noteOrReason: '',
                                    alsoDepart: false,
                                  })
                                }
                                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                                title="Batalkan pengajuan"
                              >
                                <X size={13} />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setHistoryParticipant({
                                  participantId: p.participant_id,
                                  participantName: p.participant_name_snapshot,
                                  trainingProgramId: p.training_program_id,
                                })
                              }
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-emerald-800 cursor-pointer"
                              title="Riwayat & Audit Log Peserta"
                            >
                              <History size={13} />
                            </button>

                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openCorrectionModal(p)}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-amber-700 cursor-pointer"
                                title="Koreksi Admin (tercatat di audit log)"
                              >
                                <Edit3 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs print:hidden">
              <span className="text-slate-500 tabular-nums">
                Menampilkan {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filteredPermits.length)} dari{' '}
                <strong>{filteredPermits.length}</strong> perizinan
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft size={13} /> Sebelumnya
                  </button>
                  <span className="px-2 font-semibold text-slate-700 tabular-nums">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Berikutnya <ChevronRight size={13} />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* =================================================================== */}
      {/* MODAL A: FORM PENGAJUAN PERIZINAN                                   */}
      {/* =================================================================== */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center shrink-0">
                  <BookOpen size={18} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm sm:text-base font-bold text-slate-900">
                    Form Pengajuan Izin Bepergian Peserta
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Gunakan peserta pelatihan terdaftar. Setiap peserta maksimal 1 izin aktif.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Section A: Identitas Peserta */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  A. Identitas Peserta Terdaftar
                </div>

                {/* Searchable Participant Dropdown */}
                <div className="relative">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Cari &amp; Pilih Peserta Pelatihan <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={
                        selectedParticipant && !isDropdownOpen
                          ? `${selectedParticipant.nama} — ${selectedParticipant.trainingProgramName}`
                          : participantSearch
                      }
                      onFocus={() => {
                        setIsDropdownOpen(true);
                        if (selectedParticipant) setParticipantSearch('');
                      }}
                      onChange={(e) => {
                        setParticipantSearch(e.target.value);
                        setIsDropdownOpen(true);
                      }}
                      placeholder="Ketik nama peserta, No. KTA/Registrasi, asal Qabilah/Kwarda..."
                      className="w-full pl-9 pr-9 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setIsDropdownOpen((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <ChevronDown size={15} />
                    </button>
                  </div>

                  {isDropdownOpen && (
                    <div className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                      {filteredParticipantOptions.length === 0 ? (
                        <div className="p-3 text-xs text-slate-500 text-center">
                          Tidak ada peserta terverifikasi yang cocok.
                        </div>
                      ) : (
                        filteredParticipantOptions.map((opt) => {
                          const activePermit = activePermitByParticipantSlug.get(
                            slugifyEvaluationKey(opt.participantId, 100)
                          );
                          return (
                            <button
                              key={`${opt.trainingProgramId}::${opt.participantId}`}
                              type="button"
                              disabled={Boolean(activePermit)}
                              onClick={() => {
                                setSelectedParticipant(opt);
                                setIsDropdownOpen(false);
                                setParticipantSearch('');
                              }}
                              className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                                activePermit
                                  ? 'bg-slate-50 opacity-60 cursor-not-allowed'
                                  : 'hover:bg-emerald-50/70 cursor-pointer'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {opt.nama}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {opt.trainingProgramName} · {opt.origin} · KTA: {opt.registrationNo}
                                </div>
                              </div>
                              {activePermit ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 whitespace-nowrap shrink-0">
                                  Izin Aktif
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                                  Pilih
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Auto-filled Read-Only Identity Grid */}
                {selectedParticipant && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">
                        Nama Peserta
                      </span>
                      <div className="font-bold text-slate-900">{selectedParticipant.nama}</div>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">
                        No. Registrasi / KTA
                      </span>
                      <div className="font-semibold text-slate-800 tabular-nums">
                        {selectedParticipant.registrationNo}
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">
                        Asal Instansi / Qabilah
                      </span>
                      <div className="font-medium text-slate-700">{selectedParticipant.origin}</div>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">
                        Program &amp; Jenis Pelatihan
                      </span>
                      <div className="font-medium text-slate-700">
                        {selectedParticipant.trainingProgramName}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">
                        Nomor HP / WhatsApp
                      </span>
                      <div className="font-medium text-slate-700 tabular-nums">
                        {selectedParticipant.phone || 'Tidak tercatat'}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Section B: Informasi Perjalanan */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  B. Informasi Perjalanan (Zona Waktu WIB)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tanggal Bepergian <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="date"
                      value={formTravelDate}
                      onChange={(e) => {
                        setFormTravelDate(e.target.value);
                        if (e.target.value > formEstReturnDate) {
                          setFormEstReturnDate(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Jam Keluar (WIB) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="time"
                      value={formDepartureTime}
                      onChange={(e) => setFormDepartureTime(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tanggal Estimasi Kembali <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="date"
                      value={formEstReturnDate}
                      onChange={(e) => setFormEstReturnDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Jam Estimasi Kembali (WIB) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="time"
                      value={formEstReturnTime}
                      onChange={(e) => setFormEstReturnTime(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tujuan Bepergian <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formDestination}
                    onChange={(e) => setFormDestination(e.target.value)}
                    placeholder="Contoh: Apotek K24 / Puskesmas / Bank BRI / Rumah Keluarga"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Keperluan / Alasan Bepergian <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={formReason}
                    onChange={(e) => setFormReason(e.target.value)}
                    placeholder="Jelaskan keperluan meninggalkan zona pelatihan secara singkat dan jelas..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Keterangan Tambahan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="Misal: Didampingi panitia / membawa motor"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Petugas Pencatat / Pemberi Izin
                    </label>
                    <div className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-semibold flex items-center gap-1.5">
                      <UserCheck size={14} className="text-emerald-700 shrink-0" />
                      <span className="truncate">
                        {actor?.namaLengkap || actor?.nama || actor?.email || 'Petugas'} (
                        {getRoleDisplayLabel(currentRole)})
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Approval Buttons */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmittingForm}
                  onClick={() => handleCreateSubmit(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-amber-300 hover:bg-amber-50 text-amber-900 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Clock size={14} /> Simpan Pengajuan
                </button>

                {canApproveSelectedParticipant && (
                  <button
                    type="button"
                    disabled={isSubmittingForm}
                    onClick={() => handleCreateSubmit(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <LogOut size={14} /> Setujui &amp; Izinkan Keluar
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL B: ACTION CONFIRMATION (APPROVE / OUT / RETURN / REJECT / CANCEL / FOLLOW-UP) */}
      {/* =================================================================== */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                {actionModal.mode === 'approve' && 'Persetujuan Perizinan Bepergian'}
                {actionModal.mode === 'confirm_departure' && 'Konfirmasi Keluar Zona Pelatihan'}
                {actionModal.mode === 'confirm_return' && 'Konfirmasi Sudah Kembali'}
                {actionModal.mode === 'reject' && 'Tolak Pengajuan Perizinan'}
                {actionModal.mode === 'cancel' && 'Batalkan Perizinan'}
                {actionModal.mode === 'follow_up' && 'Catatan Tindak Lanjut Petugas'}
              </h4>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                <div className="font-bold text-slate-900">
                  {actionModal.permit.participant_name_snapshot}
                </div>
                <div className="text-slate-600">
                  Tujuan: <strong>{actionModal.permit.destination}</strong> ({actionModal.permit.reason})
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {actionModal.permit.actual_departure_time
                    ? `Keluar aktual: ${formatWibDateTime(actionModal.permit.actual_departure_time)}`
                    : `Rencana keluar: ${formatWibDateTime(actionModal.permit.departure_time)}`}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Estimasi kembali: {formatWibDateTime(actionModal.permit.estimated_return_time)}
                </div>
              </div>

              {actionModal.mode === 'confirm_return' && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1 tabular-nums">
                  <div className="text-[11px] font-semibold text-emerald-800">
                    Pratinjau Pencatatan Kembali (Waktu WIB Sekarang)
                  </div>
                  <div className="text-xs font-bold text-emerald-950">
                    Jam Kembali Aktual: {formatWibDateTime(getCurrentWibIso(Date.now()))}
                  </div>
                  <div className="text-xs text-emerald-900">
                    Total Durasi Otomatis:{' '}
                    <strong>
                      {formatDurationIndonesian(
                        computeDurationMinutes(
                          actionModal.permit.actual_departure_time ||
                            actionModal.permit.departure_time,
                          getCurrentWibIso(Date.now())
                        )
                      )}
                    </strong>
                  </div>
                </div>
              )}

              {actionModal.mode === 'approve' && (
                <label className="flex items-start gap-2 p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actionModal.alsoDepart}
                    onChange={(e) =>
                      setActionModal({ ...actionModal, alsoDepart: e.target.checked })
                    }
                    className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span className="text-xs text-blue-950">
                    <strong>Sekaligus Konfirmasi Keluar Sekarang</strong> — mencatat waktu keluar aktual WIB dan mengubah status menjadi <em>Sedang Bepergian</em>.
                  </span>
                </label>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {actionModal.mode === 'reject'
                    ? 'Alasan Penolakan (Wajib) *'
                    : actionModal.mode === 'cancel'
                      ? 'Alasan Pembatalan (Wajib) *'
                      : actionModal.mode === 'follow_up'
                        ? 'Catatan Tindak Lanjut (Wajib) *'
                        : 'Catatan Petugas (Opsional)'}
                </label>
                <textarea
                  rows={3}
                  value={actionModal.noteOrReason}
                  onChange={(e) =>
                    setActionModal({ ...actionModal, noteOrReason: e.target.value })
                  }
                  placeholder={
                    actionModal.mode === 'reject'
                      ? 'Tuliskan alasan penolakan izin...'
                      : actionModal.mode === 'cancel'
                        ? 'Tuliskan alasan pembatalan...'
                        : actionModal.mode === 'follow_up'
                          ? 'Misal: Sudah dihubungi via WA, posisi 10 menit menuju lokasi pelatihan...'
                          : 'Catatan tambahan bila diperlukan...'
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isRunningAction}
                onClick={handleConfirmActionModal}
                className={`px-4 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                  actionModal.mode === 'reject' || actionModal.mode === 'cancel'
                    ? 'bg-rose-700 hover:bg-rose-800'
                    : actionModal.mode === 'confirm_departure'
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-emerald-800 hover:bg-emerald-900'
                }`}
              >
                {isRunningAction
                  ? 'Menyimpan...'
                  : actionModal.mode === 'approve'
                    ? actionModal.alsoDepart
                      ? 'Setujui & Konfirmasi Keluar'
                      : 'Setujui Perizinan'
                    : actionModal.mode === 'confirm_departure'
                      ? 'KONFIRMASI KELUAR'
                      : actionModal.mode === 'confirm_return'
                        ? 'KONFIRMASI SUDAH KEMBALI'
                        : actionModal.mode === 'reject'
                          ? 'Tolak Perizinan'
                          : actionModal.mode === 'cancel'
                            ? 'Batalkan Pengajuan'
                            : 'Simpan Catatan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL C: KOREKSI ADMIN (AUDITED)                                    */}
      {/* =================================================================== */}
      {correctionModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Koreksi Data Transaksi (Audit Admin)
                </h4>
                <p className="text-[11px] text-slate-500">
                  {correctionModal.permit.participant_name_snapshot} · Setiap koreksi dicatat permanen di audit log.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCorrectionModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tujuan</label>
                <input
                  type="text"
                  value={correctionModal.destination}
                  onChange={(e) =>
                    setCorrectionModal({ ...correctionModal, destination: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Alasan</label>
                <input
                  type="text"
                  value={correctionModal.reason}
                  onChange={(e) =>
                    setCorrectionModal({ ...correctionModal, reason: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tgl Estimasi Kembali
                  </label>
                  <input
                    type="date"
                    value={correctionModal.estDate}
                    onChange={(e) =>
                      setCorrectionModal({ ...correctionModal, estDate: e.target.value })
                    }
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Jam Estimasi Kembali
                  </label>
                  <input
                    type="time"
                    value={correctionModal.estTime}
                    onChange={(e) =>
                      setCorrectionModal({ ...correctionModal, estTime: e.target.value })
                    }
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              {correctionModal.permit.actual_departure_time && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tgl Keluar Aktual
                    </label>
                    <input
                      type="date"
                      value={correctionModal.actDepDate}
                      onChange={(e) =>
                        setCorrectionModal({ ...correctionModal, actDepDate: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Jam Keluar Aktual
                    </label>
                    <input
                      type="time"
                      value={correctionModal.actDepTime}
                      onChange={(e) =>
                        setCorrectionModal({ ...correctionModal, actDepTime: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>
              )}

              {correctionModal.permit.actual_return_time && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tgl Kembali Aktual
                    </label>
                    <input
                      type="date"
                      value={correctionModal.actRetDate}
                      onChange={(e) =>
                        setCorrectionModal({ ...correctionModal, actRetDate: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Jam Kembali Aktual
                    </label>
                    <input
                      type="time"
                      value={correctionModal.actRetTime}
                      onChange={(e) =>
                        setCorrectionModal({ ...correctionModal, actRetTime: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Catatan Petugas
                </label>
                <input
                  type="text"
                  value={correctionModal.notes}
                  onChange={(e) =>
                    setCorrectionModal({ ...correctionModal, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 border-t border-slate-100">
                <label className="block text-[11px] font-bold text-amber-800 mb-1">
                  Alasan Koreksi Wajib (Audit Log, min. 5 karakter) *
                </label>
                <textarea
                  rows={2}
                  value={correctionModal.correctionReason}
                  onChange={(e) =>
                    setCorrectionModal({ ...correctionModal, correctionReason: e.target.value })
                  }
                  placeholder="Jelaskan mengapa data waktu atau informasi perjalanan dikoreksi..."
                  className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-lg resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectionModal(null)}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingCorrection}
                onClick={handleSaveCorrection}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isSavingCorrection ? 'Menyimpan...' : 'Simpan Koreksi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL D: DETAIL & RIWAYAT BEPERGIAN PESERTA                         */}
      {/* =================================================================== */}
      {historyParticipant && participantHistoryData && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <History size={17} className="text-emerald-800 shrink-0" />
                  <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    Detail &amp; Riwayat Bepergian — {historyParticipant.participantName}
                  </h4>
                </div>
                {participantHistoryData.sample && (
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    KTA / Reg: {participantHistoryData.sample.participant_registration_no || '-'} ·{' '}
                    {participantHistoryData.sample.training_program_name} ·{' '}
                    {participantHistoryData.sample.participant_origin || '-'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHistoryParticipant(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Participant Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">
                    Frekuensi Izin
                  </div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                    {participantHistoryData.totalCount}x
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">
                    Total Durasi
                  </div>
                  <div className="text-sm font-bold text-emerald-800 mt-1 tabular-nums">
                    {formatDurationIndonesian(participantHistoryData.totalDuration)}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">
                    Selesai Kembali
                  </div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                    {participantHistoryData.returnedCount}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">
                    Keterlambatan
                  </div>
                  <div
                    className={`text-lg font-bold mt-0.5 tabular-nums ${
                      participantHistoryData.lateCount > 0 ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {participantHistoryData.lateCount}x
                  </div>
                </div>
              </div>

              {/* Chronological Permit Timeline */}
              <div className="space-y-3">
                {participantHistoryData.items.map((item, idx) => {
                  const eff = getEffectiveTravelStatus(item, nowMs);
                  const meta = getTravelStatusMeta(eff);
                  const elapsed = getLiveElapsedMinutes(item, nowMs);
                  return (
                    <div
                      key={item.id}
                      className="border border-slate-200 rounded-xl p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <Calendar size={13} className="text-emerald-700" />
                          <span>
                            Izin #{participantHistoryData.items.length - idx} ·{' '}
                            {formatWibDate(item.travel_date)}
                          </span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                      </div>

                      <div className="text-xs space-y-1">
                        <div>
                          <span className="text-slate-500">Tujuan:</span>{' '}
                          <strong className="text-slate-900">{item.destination}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Alasan:</span>{' '}
                          <span className="text-slate-700">{item.reason}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5 tabular-nums">
                        <div>
                          <span className="text-slate-400 block">Keluar Aktual</span>
                          <span className="font-semibold text-slate-800">
                            {item.actual_departure_time
                              ? formatWibTime(item.actual_departure_time)
                              : `Rnc: ${formatWibTime(item.departure_time)}`}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Estimasi Kembali</span>
                          <span className="font-semibold text-slate-800">
                            {formatWibTime(item.estimated_return_time)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Kembali Aktual</span>
                          <span className="font-semibold text-emerald-700">
                            {item.actual_return_time ? formatWibTime(item.actual_return_time) : '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Durasi</span>
                          <span className="font-semibold text-slate-900">
                            {elapsed !== null ? formatDurationIndonesian(elapsed) : '-'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        <span>
                          Pencatat: <strong className="text-slate-700">{item.created_by_name || '-'}</strong>
                        </span>
                        {item.approved_by_name && (
                          <span>
                            Pemberi Izin: <strong className="text-slate-700">{item.approved_by_name}</strong>
                          </span>
                        )}
                        {item.return_confirmed_by_name && (
                          <span>
                            Konfirmasi Kembali:{' '}
                            <strong className="text-emerald-700">{item.return_confirmed_by_name}</strong>
                          </span>
                        )}
                      </div>

                      {item.audit_log && item.audit_log.length > 0 && (
                        <details className="text-[11px] border-t border-slate-100 pt-2">
                          <summary className="font-semibold text-slate-600 cursor-pointer hover:text-slate-900">
                            Audit Log Aktivitas ({item.audit_log.length} catatan)
                          </summary>
                          <div className="mt-2 space-y-1.5 pl-2 border-l-2 border-slate-200">
                            {item.audit_log.map((entry, aIdx) => (
                              <div key={aIdx} className="text-slate-600">
                                <span className="font-semibold text-slate-800">
                                  {entry.actor_name}
                                </span>{' '}
                                ({getRoleDisplayLabel(entry.actor_role)}) ·{' '}
                                <span className="tabular-nums text-slate-400">
                                  {formatWibDateTime(entry.timestamp)}
                                </span>
                                <div className="text-slate-600">
                                  {entry.summary || entry.action}
                                  {entry.reason ? ` — Alasan: ${entry.reason}` : ''}
                                </div>
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setHistoryParticipant(null)}
                className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
