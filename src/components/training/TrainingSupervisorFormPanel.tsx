import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  Info,
  Lock,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { User } from '../../types';
import { AssignedTrainingEntry } from '../../utils/trainingUtils';
import {
  SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS,
  SUPERVISOR_STATUS_META,
  SupervisorApprovalBlock,
  SupervisorAutoDataSnapshot,
  SupervisorChecklistStatus,
  SupervisorDisplayStatus,
  SupervisorDocumentChecklist,
  SupervisorFormStatus,
  SupervisorSuccessSummary,
  TrainingSupervisorFormRecord,
  computeSupervisorAutoSnapshot,
  createEmptyDocumentChecklist,
  evaluateSupervisorFormCompleteness,
  resolveSupervisorActorRole,
} from '../../types/trainingSupervisorForm';
import {
  trainingSupervisorService,
  updateChecklistItem,
} from '../../services/trainingSupervisorService';
import {
  SupervisorProgramRecapRow,
  exportAllSupervisorFormsExcel,
  exportSupervisorFormExcel,
  exportSupervisorFormPdf,
} from '../../utils/trainingSupervisorExport';
import { TrainingSupervisorPrintView } from './TrainingSupervisorPrintView';

interface TrainingSupervisorFormPanelProps {
  user: User | null | undefined;
  assignedTrainingEntries: AssignedTrainingEntry[];
  trainingActivities: any[];
  allTrainingActivities: any[];
  trainingApps: any[];
  members: any[];
  memberLookupMap: Map<string, any>;
  settings: any;
  onRefreshLive?: () => Promise<void>;
  showToast?: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface DraftEditorState {
  trainingId: string;
  version: number;
  periodLabel: string;
  organizer: string;
  organizerIsManual: boolean;
  documentChecklist: SupervisorDocumentChecklist;
  successSummary: SupervisorSuccessSummary;
  problemsFound: string;
  conclusion: string;
  recommendations: string;
  organizerApproval: SupervisorApprovalBlock;
  supervisorApproval: SupervisorApprovalBlock;
  status: SupervisorFormStatus;
  existingRecord: TrainingSupervisorFormRecord | null;
  isNewVersionCreation: boolean;
}

const formatDateTimeShort = (iso?: string): string => {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return iso;
  }
};

const getTodayIndoDate = (): string => {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const extractYearFromText = (raw: string): string => {
  const m = String(raw || '').match(/\b(20\d{2})\b/);
  return m ? m[1] : '';
};

export const TrainingSupervisorFormPanel: React.FC<TrainingSupervisorFormPanelProps> = ({
  user,
  assignedTrainingEntries,
  trainingActivities,
  allTrainingActivities,
  trainingApps,
  members,
  memberLookupMap,
  settings,
  onRefreshLive,
  showToast,
}) => {
  // 1. STRICT RBAC GUARD: Admin, Pelatih, Asisten Pelatih ONLY (NEVER Peserta)
  const access = useMemo(
    () => resolveSupervisorActorRole(user, assignedTrainingEntries),
    [user, assignedTrainingEntries]
  );

  const [forms, setForms] = useState<TrainingSupervisorFormRecord[]>([]);
  const [loadingForms, setLoadingForms] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshingLive, setRefreshingLive] = useState(false);

  // Dashboard filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOrganizer, setFilterOrganizer] = useState('ALL');
  const [filterYear, setFilterYear] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | SupervisorDisplayStatus>('ALL');
  const [filterSupervisor, setFilterSupervisor] = useState('ALL');

  // View state
  const [viewMode, setViewMode] = useState<'list' | 'input' | 'print'>('list');
  const [draft, setDraft] = useState<DraftEditorState | null>(null);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [approveCheckbox, setApproveCheckbox] = useState(false);
  const [newVersionTarget, setNewVersionTarget] = useState<{
    activity: any;
    nextVersion: number;
  } | null>(null);
  const [newVersionLabel, setNewVersionLabel] = useState('');

  // Subscribe to Firestore ONLY if actor is authorized
  useEffect(() => {
    if (!access.allowed) {
      setForms([]);
      setLoadingForms(false);
      return;
    }
    setLoadingForms(true);
    const unsub = trainingSupervisorService.subscribeForms(
      access,
      (list) => {
        setForms(list);
        setLoadingForms(false);
      },
      () => {
        setLoadingForms(false);
      }
    );
    return () => unsub();
  }, [access]);

  // Accessible training programs list
  const scopedActivities = useMemo(() => {
    if (!access.allowed) return [];
    const base = Array.isArray(trainingActivities) ? trainingActivities : [];
    if (access.isAdmin) return base;
    return base.filter((a) => access.assignedTrainingIds.has(String(a?.id || '').trim()));
  }, [access, trainingActivities]);

  // Live auto snapshots per trainingId
  const snapshotMap = useMemo(() => {
    const map = new Map<string, SupervisorAutoDataSnapshot>();
    for (const act of scopedActivities) {
      const id = String(act?.id || '').trim();
      if (!id) continue;
      map.set(
        id,
        computeSupervisorAutoSnapshot({
          activity: act,
          trainingApps,
          members,
          memberLookupMap,
          settings,
          allTrainingActivities,
        })
      );
    }
    return map;
  }, [
    scopedActivities,
    trainingApps,
    members,
    memberLookupMap,
    settings,
    allTrainingActivities,
  ]);

  // Group saved forms by trainingId (latest version primary)
  const formsByTrainingId = useMemo(() => {
    const map = new Map<string, TrainingSupervisorFormRecord[]>();
    for (const f of forms) {
      const tid = String(f.trainingId || '').trim();
      if (!tid) continue;
      const arr = map.get(tid) || [];
      arr.push(f);
      map.set(tid, arr);
    }
    for (const [tid, arr] of map.entries()) {
      arr.sort((a, b) => b.version - a.version || b.updatedAt.localeCompare(a.updatedAt));
      map.set(tid, arr);
    }
    return map;
  }, [forms]);

  // Combined Dashboard rows
  const programRows = useMemo(() => {
    return scopedActivities.map((act) => {
      const tid = String(act?.id || '').trim();
      const snap = snapshotMap.get(tid);
      const versions = formsByTrainingId.get(tid) || [];
      const primaryForm = versions[0] || null;
      const displayStatus: SupervisorDisplayStatus = primaryForm
        ? primaryForm.status
        : 'belum_dibuat';
      const organizer = primaryForm?.organizer || snap?.organizerFromDb || '';
      const year =
        extractYearFromText(snap?.trainingStartDate || '') ||
        extractYearFromText(snap?.trainingDateLabel || '') ||
        extractYearFromText(act?.tanggal || '');

      return {
        activity: act,
        trainingId: tid,
        snapshot: snap!,
        versions,
        primaryForm,
        displayStatus,
        organizer,
        year,
        supervisorName: primaryForm?.supervisorName || '',
      };
    });
  }, [scopedActivities, snapshotMap, formsByTrainingId]);

  // Filter dropdown options
  const organizerOptions = useMemo(() => {
    const set = new Set<string>();
    programRows.forEach((r) => {
      if (r.organizer) set.add(r.organizer);
    });
    return Array.from(set).sort();
  }, [programRows]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    programRows.forEach((r) => {
      if (r.year) set.add(r.year);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [programRows]);

  const supervisorOptions = useMemo(() => {
    const set = new Set<string>();
    programRows.forEach((r) => {
      if (r.supervisorName) set.add(r.supervisorName);
    });
    return Array.from(set).sort();
  }, [programRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return programRows.filter((row) => {
      if (q) {
        const hay = `${row.snapshot?.trainingName || ''} ${row.snapshot?.trainingLocation || ''} ${row.organizer} ${row.supervisorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterOrganizer !== 'ALL' && row.organizer !== filterOrganizer) return false;
      if (filterYear !== 'ALL' && row.year !== filterYear) return false;
      if (filterStatus !== 'ALL' && row.displayStatus !== filterStatus) return false;
      if (filterSupervisor !== 'ALL' && row.supervisorName !== filterSupervisor) return false;
      return true;
    });
  }, [programRows, searchQuery, filterOrganizer, filterYear, filterStatus, filterSupervisor]);

  // KPI metrics
  const kpi = useMemo(() => {
    const total = programRows.length;
    const created = programRows.filter((r) => r.primaryForm !== null).length;
    const notCreated = total - created;
    const completeOrApproved = programRows.filter(
      (r) => r.displayStatus === 'lengkap' || r.displayStatus === 'disahkan'
    ).length;
    const incomplete = created - completeOrApproved;
    return { total, created, notCreated, completeOrApproved, incomplete };
  }, [programRows]);

  // Open editor for create / edit / view
  const openFormEditor = (
    activity: any,
    existing: TrainingSupervisorFormRecord | null,
    targetMode: 'input' | 'print',
    opts?: { version?: number; periodLabel?: string; isNewVersionCreation?: boolean }
  ) => {
    const tid = String(activity?.id || '').trim();
    const snap = snapshotMap.get(tid);
    if (!snap) return;

    const actorName = String(user?.namaLengkap || user?.email || 'Supervisor').trim();
    const todayStr = getTodayIndoDate();

    if (existing && !opts?.isNewVersionCreation) {
      setDraft({
        trainingId: tid,
        version: existing.version,
        periodLabel: existing.periodLabel || `Periode ${existing.version}`,
        organizer: existing.organizer || snap.organizerFromDb || '',
        organizerIsManual: existing.organizerIsManual,
        documentChecklist: existing.documentChecklist,
        successSummary: { ...existing.successSummary },
        problemsFound: existing.problemsFound,
        conclusion: existing.conclusion,
        recommendations: existing.recommendations,
        organizerApproval: { ...existing.organizerApproval },
        supervisorApproval: {
          ...existing.supervisorApproval,
          signerName: existing.supervisorApproval.signerName || actorName,
          signerDate: existing.supervisorApproval.signerDate || todayStr,
        },
        status: existing.status,
        existingRecord: existing,
        isNewVersionCreation: false,
      });
    } else {
      const nextVer = opts?.version || 1;
      setDraft({
        trainingId: tid,
        version: nextVer,
        periodLabel: opts?.periodLabel || (nextVer === 1 ? 'Periode Utama' : `Periode ${nextVer}`),
        organizer: snap.organizerFromDb || '',
        organizerIsManual: !snap.organizerFromDb,
        documentChecklist: createEmptyDocumentChecklist(),
        successSummary: {
          passedUnconditional: 0,
          passedConditional: 0,
          failed: 0,
        },
        problemsFound: '',
        conclusion: '',
        recommendations: '',
        organizerApproval: {
          roleTitle: 'PANITIA PELAKSANA',
          signerName: '',
          signerDate: todayStr,
          confirmed: false,
        },
        supervisorApproval: {
          roleTitle: 'SUPERVISOR',
          signerName: actorName,
          signerDate: todayStr,
          confirmed: false,
        },
        status: 'draft',
        existingRecord: null,
        isNewVersionCreation: Boolean(opts?.isNewVersionCreation),
      });
    }

    setShowHistoryDrawer(false);
    setViewMode(targetMode);
  };

  // Active snapshot & validation for open draft
  const activeSnapshot = draft ? snapshotMap.get(draft.trainingId) || null : null;
  const activeValidation = useMemo(() => {
    if (!draft || !activeSnapshot) return null;
    return evaluateSupervisorFormCompleteness({
      trainingName: activeSnapshot.trainingName,
      trainingLocation: activeSnapshot.trainingLocation,
      trainingDateLabel: activeSnapshot.trainingDateLabel,
      organizer: draft.organizer,
      participantTotal: activeSnapshot.participantSummary.total,
      documentChecklist: draft.documentChecklist,
      successSummary: draft.successSummary,
      problemsFound: draft.problemsFound,
      conclusion: draft.conclusion,
      recommendations: draft.recommendations,
    });
  }, [draft, activeSnapshot]);

  const isLockedForCurrentUser = Boolean(
    draft?.existingRecord?.status === 'disahkan' && !access.isAdmin
  );

  // Build printable preview record from current draft + live snapshot
  const buildPrintableRecord = (): TrainingSupervisorFormRecord | null => {
    if (!draft || !activeSnapshot) return null;
    const base = draft.existingRecord;
    const nowIso = new Date().toISOString();
    return {
      id: base?.id || `preview_${draft.trainingId}_v${draft.version}`,
      trainingId: draft.trainingId,
      version: draft.version,
      periodLabel: draft.periodLabel,
      trainingName: activeSnapshot.trainingName,
      trainingLocation: activeSnapshot.trainingLocation,
      trainingStartDate: activeSnapshot.trainingStartDate,
      trainingEndDate: activeSnapshot.trainingEndDate,
      trainingDateLabel: activeSnapshot.trainingDateLabel,
      organizer: draft.organizer,
      organizerIsManual: draft.organizerIsManual,
      participantSummary: activeSnapshot.participantSummary,
      trainerSummary: activeSnapshot.trainerSummary,
      documentChecklist: draft.documentChecklist,
      successSummary: draft.successSummary,
      problemsFound: draft.problemsFound,
      conclusion: draft.conclusion,
      recommendations: draft.recommendations,
      organizerApproval: draft.organizerApproval,
      supervisorApproval: draft.supervisorApproval,
      status: draft.status,
      supervisorUserId: base?.supervisorUserId || String(user?.id || ''),
      supervisorName: draft.supervisorApproval.signerName || String(user?.namaLengkap || ''),
      supervisorRole: base?.supervisorRole || access.actorRole || 'admin',
      lastSyncedAt: activeSnapshot.syncedAt,
      createdAt: base?.createdAt || nowIso,
      updatedAt: base?.updatedAt || nowIso,
      createdById: base?.createdById || String(user?.id || ''),
      createdByName: base?.createdByName || String(user?.namaLengkap || ''),
      updatedById: String(user?.id || ''),
      updatedByName: String(user?.namaLengkap || ''),
      changeHistory: base?.changeHistory || [],
    };
  };

  // Save handler
  const handleSave = async (
    targetStatus: SupervisorFormStatus,
    explicitApprovalConfirmed = false
  ) => {
    if (!draft || !activeSnapshot) return;
    setSaving(true);
    try {
      const saved = await trainingSupervisorService.saveForm({
        access,
        actorId: String(user?.id || user?.email || 'unknown'),
        actorName: String(user?.namaLengkap || user?.email || 'Supervisor'),
        snapshot: activeSnapshot,
        version: draft.version,
        periodLabel: draft.periodLabel,
        organizer: draft.organizer,
        organizerIsManual: draft.organizerIsManual,
        documentChecklist: draft.documentChecklist,
        successSummary: draft.successSummary,
        problemsFound: draft.problemsFound,
        conclusion: draft.conclusion,
        recommendations: draft.recommendations,
        organizerApproval: draft.organizerApproval,
        supervisorApproval: draft.supervisorApproval,
        requestedStatus: targetStatus,
        explicitApprovalConfirmed,
        existingRecord: draft.existingRecord,
        isNewVersionCreation: draft.isNewVersionCreation,
      });

      setDraft((prev) =>
        prev
          ? {
              ...prev,
              status: saved.status,
              existingRecord: saved,
              isNewVersionCreation: false,
              organizerApproval: saved.organizerApproval,
              supervisorApproval: saved.supervisorApproval,
            }
          : null
      );
      setShowApproveModal(false);
      setApproveCheckbox(false);
      showToast?.(
        'success',
        targetStatus === 'disahkan'
          ? 'Form Supervisor Pelatihan berhasil disahkan.'
          : `Form Supervisor berhasil disimpan (${SUPERVISOR_STATUS_META[saved.status].label}).`
      );
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal menyimpan Form Supervisor.');
    } finally {
      setSaving(false);
    }
  };

  // REFRESH DATA handler (syncs live DB WITHOUT overwriting manual inputs)
  const handleRefreshAutoData = async () => {
    setRefreshingLive(true);
    try {
      if (onRefreshLive) {
        await onRefreshLive();
      }
      if (draft?.existingRecord && activeSnapshot && !isLockedForCurrentUser) {
        const synced = await trainingSupervisorService.syncAutoDataOnly({
          access,
          actorId: String(user?.id || user?.email || 'unknown'),
          actorName: String(user?.namaLengkap || user?.email || 'Supervisor'),
          existingRecord: draft.existingRecord,
          snapshot: activeSnapshot,
        });
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                organizer: prev.organizerIsManual ? prev.organizer : synced.organizer,
                existingRecord: synced,
              }
            : null
        );
      }
      showToast?.(
        'success',
        'Data peserta, penggolongan, dan pelatih berhasil disinkronkan tanpa mengubah isian manual.'
      );
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal menyegarkan data pelatihan.');
    } finally {
      setRefreshingLive(false);
    }
  };

  const handleExportAllExcel = () => {
    const recapRows: SupervisorProgramRecapRow[] = filteredRows.map((r) => ({
      trainingId: r.trainingId,
      trainingName: r.snapshot?.trainingName || r.activity?.namaKegiatan || '-',
      trainingLocation: r.snapshot?.trainingLocation || '-',
      trainingDateLabel: r.snapshot?.trainingDateLabel || '-',
      organizer: r.organizer || '-',
      participantTotal: r.snapshot?.participantSummary.total || 0,
      trainerTotal: r.snapshot?.trainerSummary.total || 0,
      displayStatus: r.displayStatus,
      supervisorName: r.supervisorName || '-',
      version: r.primaryForm?.version || 0,
      updatedAt: r.primaryForm?.updatedAt || '',
    }));
    exportAllSupervisorFormsExcel(recapRows);
    showToast?.('success', 'Rekap Form Supervisor berhasil diekspor ke Excel.');
  };

  // STRICT DENY UI if unauthorized user ever reaches this component
  if (!access.allowed) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
          <ShieldAlert size={24} />
        </div>
        <h3 className="text-base font-bold text-slate-900">Akses Terbatas</h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Menu <strong>8. Form Supervisor Pelatihan</strong> hanya dapat diakses oleh{' '}
          <strong>Admin</strong>, <strong>Pelatih</strong>, dan <strong>Asisten Pelatih</strong>{' '}
          yang berwenang.
        </p>
      </div>
    );
  }

  /* ==========================================================================
   * MODE CETAK (OFFICIAL PRINT SHEET VIEW)
   * ======================================================================== */
  if (viewMode === 'print' && draft) {
    const printable = buildPrintableRecord();
    if (!printable) return null;
    return (
      <TrainingSupervisorPrintView
        form={printable}
        canEdit={!isLockedForCurrentUser}
        onBackToList={() => setViewMode('list')}
        onSwitchToEdit={() => setViewMode('input')}
        onExportPdf={() => {
          exportSupervisorFormPdf(printable);
          showToast?.('success', 'PDF Form Supervisor berhasil diunduh.');
        }}
        onExportExcel={() => {
          exportSupervisorFormExcel(printable);
          showToast?.('success', 'Excel Form Supervisor berhasil diunduh.');
        }}
      />
    );
  }

  /* ==========================================================================
   * MODE INPUT / EDIT FORM SUPERVISOR PELATIHAN
   * ======================================================================== */
  if (viewMode === 'input' && draft && activeSnapshot && activeValidation) {
    const statusMeta = SUPERVISOR_STATUS_META[draft.status];

    return (
      <div className="space-y-4">
        {/* Sticky Top Form Header Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <ArrowLeft size={14} />
                Kembali ke Daftar
              </button>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${statusMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                v{draft.version} · {draft.periodLabel}
              </span>
              {draft.status === 'disahkan' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                  <Lock size={12} />
                  {access.isAdmin ? 'Disahkan (Admin dapat membuka kembali)' : 'Terkunci'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshAutoData}
                disabled={refreshingLive || isLockedForCurrentUser}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold disabled:opacity-50 cursor-pointer"
                title="Sinkronkan ulang jumlah peserta, penggolongan, dan pelatih dari database tanpa mengubah isian manual"
              >
                <RefreshCw size={14} className={refreshingLive ? 'animate-spin' : ''} />
                REFRESH DATA
              </button>
              <button
                type="button"
                onClick={() => setViewMode('print')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
              >
                <Printer size={14} />
                Mode Cetak
              </button>
              <button
                type="button"
                onClick={() => {
                  const rec = buildPrintableRecord();
                  if (rec) exportSupervisorFormPdf(rec);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
              >
                <FileText size={14} />
                PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  const rec = buildPrintableRecord();
                  if (rec) exportSupervisorFormExcel(rec);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet size={14} />
                Excel
              </button>
              {draft.existingRecord && (
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  <History size={14} />
                  Riwayat ({draft.existingRecord.changeHistory?.length || 0})
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                FORM SUPERVISOR PELATIHAN — {activeSnapshot.trainingName}
              </h3>
              <p className="text-xs text-slate-500">
                Peran Anda: <strong>{access.actorRoleLabel}</strong> · Kelengkapan:{' '}
                <strong>{activeValidation.completionPercent}%</strong> (
                {activeValidation.checklistAnsweredCount}/{activeValidation.checklistTotalCount}{' '}
                administrasi diperiksa) · Sinkronisasi terakhir:{' '}
                {formatDateTimeShort(draft.existingRecord?.lastSyncedAt || activeSnapshot.syncedAt)}
              </p>
            </div>
            <div className="w-full sm:w-48">
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all"
                  style={{ width: `${activeValidation.completionPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Audit History Panel (Collapsible) */}
        {showHistoryDrawer && draft.existingRecord && (
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                <History size={14} /> Riwayat Perubahan Form Supervisor
              </h4>
              <button
                type="button"
                onClick={() => setShowHistoryDrawer(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {[...(draft.existingRecord.changeHistory || [])].reverse().map((h, i) => (
                <div
                  key={`${h.timestamp}-${i}`}
                  className="bg-white rounded-xl border border-slate-200 px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                >
                  <div>
                    <span className="font-bold text-slate-900">{h.actorName}</span>{' '}
                    <span className="text-slate-500">({h.actorRole})</span> —{' '}
                    <span className="text-slate-700">{h.summary}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatDateTimeShort(h.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 1-4: IDENTITAS PELATIHAN */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h4 className="text-sm font-extrabold text-slate-900">
              Bagian A · Identitas Pelatihan (No. 1 – 4)
            </h4>
            <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
              Sinkron Otomatis dari Database
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-bold text-slate-500">1. Nama Pelatihan</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {activeSnapshot.trainingName || '-'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <MapPin size={12} /> 2. Tempat Pelatihan
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {activeSnapshot.trainingLocation || '-'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <Calendar size={12} /> 3. Tanggal Pelatihan
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {activeSnapshot.trainingDateLabel || '-'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[11px] font-bold text-slate-700">4. Pelaksana *</label>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    draft.organizerIsManual
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  {draft.organizerIsManual ? 'Input Manual' : 'Auto DB'}
                </span>
              </div>
              <input
                type="text"
                disabled={isLockedForCurrentUser}
                value={draft.organizer}
                onChange={(e) =>
                  setDraft((prev) =>
                    prev
                      ? { ...prev, organizer: e.target.value, organizerIsManual: true }
                      : null
                  )
                }
                placeholder="Contoh: Kwartir Daerah HW Kota Semarang"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>
          </div>
        </section>

        {/* SECTION 5, 8, 13: REKAP PESERTA, PENGGOLONGAN & PELATIH (AUTO) */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* No. 5 Jumlah Peserta */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900">5. Jumlah Peserta</h4>
              <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                Total: {activeSnapshot.participantSummary.total} Orang
              </span>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-700 font-medium">a. Laki-laki</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.participantSummary.male} Orang
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-700 font-medium">b. Perempuan</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.participantSummary.female} Orang
                </span>
              </div>
              {activeSnapshot.participantSummary.unknownGender > 0 && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                  <Info size={13} className="shrink-0" />
                  {activeSnapshot.participantSummary.unknownGender} peserta belum mengisi jenis
                  kelamin pada profil.
                </div>
              )}
            </div>
          </div>

          {/* No. 8 Penggolongan */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900">8. Penggolongan</h4>
              <span className="text-[11px] font-semibold text-slate-500">Auto Profil</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="font-medium text-slate-700">a. Athfal</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.participantSummary.golongan.athfal}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="font-medium text-slate-700">b. Pengenal</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.participantSummary.golongan.pengenal}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="font-medium text-slate-700">c. Penghela</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.participantSummary.golongan.penghela}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="font-medium text-slate-700">d. Penuntun</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.participantSummary.golongan.penuntun}
                </span>
              </div>
            </div>
            {activeSnapshot.participantSummary.golongan.unclassified > 0 && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 flex items-start gap-1.5">
                <Info size={13} className="shrink-0 mt-0.5" />
                <span>
                  <strong>{activeSnapshot.participantSummary.golongan.unclassified} peserta</strong>{' '}
                  belum terklasifikasi golongannya di profil (tidak ditebak otomatis).
                </span>
              </div>
            )}
          </div>

          {/* No. 13 Jumlah Pelatih */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900">13. Jumlah Pelatih</h4>
              <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
                Total: {activeSnapshot.trainerSummary.total} Orang
              </span>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-700 font-medium">a. Laki-laki</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.trainerSummary.male} Orang
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-700 font-medium">b. Perempuan</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {activeSnapshot.trainerSummary.female} Orang
                </span>
              </div>
              <div className="text-[11px] text-slate-600 px-1">
                Komposisi tim program ini: <strong>{activeSnapshot.trainerSummary.pelatihCount}</strong>{' '}
                Pelatih &amp; <strong>{activeSnapshot.trainerSummary.asistenCount}</strong> Asisten
                Pelatih.
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 16-20 (a,b,c) & 24-28: PEMERIKSAAN ADMINISTRASI */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                Bagian B · Pemeriksaan Administrasi Pelatihan (No. 16 – 20 &amp; 24 – 28)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih <strong>ADA</strong> atau <strong>TIDAK ADA</strong> berdasarkan pemeriksaan
                langsung oleh Supervisor. Info sistem digital bersifat referensi (tidak otomatis
                mengisi status ADA).
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                ADA: {activeValidation.checklistAdaCount}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200">
                TIDAK ADA: {activeValidation.checklistTidakAdaCount}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                {activeValidation.checklistAnsweredCount}/{activeValidation.checklistTotalCount}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS.map((item, idx) => {
              const showGroup20 =
                item.sectionGroup === 'kelengkapan_peserta' &&
                (idx === 0 ||
                  SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS[idx - 1].sectionGroup !==
                    'kelengkapan_peserta');
              const val = draft.documentChecklist[item.key] || { status: '', note: '' };
              const hint = activeSnapshot.digitalHints[item.key];

              const setStatus = (nextStatus: SupervisorChecklistStatus) => {
                if (isLockedForCurrentUser) return;
                setDraft((prev) =>
                  prev
                    ? {
                        ...prev,
                        documentChecklist: updateChecklistItem(
                          prev.documentChecklist,
                          item.key,
                          nextStatus
                        ),
                      }
                    : null
                );
              };

              const setNote = (nextNote: string) => {
                if (isLockedForCurrentUser) return;
                setDraft((prev) =>
                  prev
                    ? {
                        ...prev,
                        documentChecklist: updateChecklistItem(
                          prev.documentChecklist,
                          item.key,
                          val.status,
                          nextNote
                        ),
                      }
                    : null
                );
              };

              return (
                <React.Fragment key={item.key}>
                  {showGroup20 && (
                    <div className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-extrabold text-slate-800">
                      20. Kelengkapan Peserta (Sub-item a, b, c)
                    </div>
                  )}
                  <div
                    className={`p-3 rounded-xl border transition-colors ${
                      item.indentLevel === 1 ? 'ml-0 sm:ml-5' : ''
                    } ${
                      val.status === 'ADA'
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : val.status === 'TIDAK_ADA'
                        ? 'bg-rose-50/40 border-rose-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center min-w-[2.25rem] px-1.5 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold">
                            {item.numberLabel}
                          </span>
                          <span className="text-sm font-bold text-slate-900">{item.label}</span>
                        </div>
                        {hint && (
                          <div className="mt-1 text-[11px] text-teal-800 bg-teal-50/80 border border-teal-200/70 rounded-lg px-2 py-0.5 inline-flex items-center gap-1">
                            <Info size={11} className="shrink-0" />
                            <span>Referensi sistem: {hint}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isLockedForCurrentUser}
                          onClick={() => setStatus('ADA')}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer disabled:opacity-60 ${
                            val.status === 'ADA'
                              ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                              : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          ADA
                        </button>
                        <button
                          type="button"
                          disabled={isLockedForCurrentUser}
                          onClick={() => setStatus('TIDAK_ADA')}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer disabled:opacity-60 ${
                            val.status === 'TIDAK_ADA'
                              ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                              : 'bg-white text-rose-800 border-rose-200 hover:bg-rose-50'
                          }`}
                        >
                          <XCircle size={13} />
                          TIDAK ADA
                        </button>
                        <select
                          aria-label={`Status ${item.label}`}
                          disabled={isLockedForCurrentUser}
                          value={val.status}
                          onChange={(e) =>
                            setStatus(e.target.value as SupervisorChecklistStatus)
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
                        >
                          <option value="">-- Pilih --</option>
                          <option value="ADA">ADA</option>
                          <option value="TIDAK_ADA">TIDAK ADA</option>
                        </select>
                      </div>
                    </div>

                    <div className="mt-2.5">
                      <input
                        type="text"
                        disabled={isLockedForCurrentUser}
                        value={val.note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Keterangan opsional (misal: kelengkapan berkas, catatan verifikasi fisik)..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </section>

        {/* SECTION 29: KEBERHASILAN */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                Bagian C · 29. Keberhasilan Peserta
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Total peserta aktif pada program ini:{' '}
                <strong>{activeSnapshot.participantSummary.total} Orang</strong>. Total keberhasilan
                tidak boleh melebihi jumlah peserta.
              </p>
            </div>
            {activeSnapshot.evaluationReference.hasEvaluations && !isLockedForCurrentUser && (
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          successSummary: {
                            passedUnconditional: Math.max(
                              0,
                              activeSnapshot.evaluationReference.lulusCount -
                                activeSnapshot.evaluationReference.lulusBersyaratCount
                            ),
                            passedConditional:
                              activeSnapshot.evaluationReference.lulusBersyaratCount,
                            failed: activeSnapshot.evaluationReference.tidakLulusCount,
                          },
                        }
                      : null
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold cursor-pointer"
              >
                <ClipboardCheck size={13} />
                Salin dari Rekap Evaluasi Sistem
              </button>
            )}
          </div>

          {activeSnapshot.evaluationReference.hasEvaluations && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong>Referensi Sistem:</strong>
              </span>
              <span>
                Lulus:{' '}
                <strong>
                  {Math.max(
                    0,
                    activeSnapshot.evaluationReference.lulusCount -
                      activeSnapshot.evaluationReference.lulusBersyaratCount
                  )}
                </strong>
              </span>
              <span>
                Lulus Bersyarat:{' '}
                <strong>{activeSnapshot.evaluationReference.lulusBersyaratCount}</strong>
              </span>
              <span>
                Tidak Lulus:{' '}
                <strong>{activeSnapshot.evaluationReference.tidakLulusCount}</strong>
              </span>
              <span>
                Proses: <strong>{activeSnapshot.evaluationReference.prosesCount}</strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 bg-emerald-50/30">
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                a. Berhasil tanpa syarat (Orang)
              </label>
              <input
                type="number"
                min={0}
                disabled={isLockedForCurrentUser}
                value={draft.successSummary.passedUnconditional}
                onChange={(e) =>
                  setDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          successSummary: {
                            ...prev.successSummary,
                            passedUnconditional: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                          },
                        }
                      : null
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-amber-50/30">
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                b. Berhasil dengan syarat (Orang)
              </label>
              <input
                type="number"
                min={0}
                disabled={isLockedForCurrentUser}
                value={draft.successSummary.passedConditional}
                onChange={(e) =>
                  setDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          successSummary: {
                            ...prev.successSummary,
                            passedConditional: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                          },
                        }
                      : null
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-rose-50/30">
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                c. Tidak berhasil (Orang)
              </label>
              <input
                type="number"
                min={0}
                disabled={isLockedForCurrentUser}
                value={draft.successSummary.failed}
                onChange={(e) =>
                  setDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          successSummary: {
                            ...prev.successSummary,
                            failed: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                          },
                        }
                      : null
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>
          </div>

          {activeValidation.successMismatchWarning && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                activeValidation.successExceedsParticipants
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{activeValidation.successMismatchWarning}</span>
            </div>
          )}
        </section>

        {/* SECTION 33, 36, 37: CATATAN EVALUASI SUPERVISOR */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
          <h4 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
            Bagian D · Catatan Evaluasi Supervisor (No. 33, 36, 37)
          </h4>

          <div className="space-y-3.5">
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1">
                33. Masalah yang ditemukan
              </label>
              <textarea
                rows={4}
                disabled={isLockedForCurrentUser}
                value={draft.problemsFound}
                onChange={(e) =>
                  setDraft((prev) => (prev ? { ...prev, problemsFound: e.target.value } : null))
                }
                placeholder="Tuliskan kendala teknis, administratif, kehadiran, sarana, atau pelaksanaan yang ditemukan selama supervisi..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1">36. Kesimpulan</label>
              <textarea
                rows={4}
                disabled={isLockedForCurrentUser}
                value={draft.conclusion}
                onChange={(e) =>
                  setDraft((prev) => (prev ? { ...prev, conclusion: e.target.value } : null))
                }
                placeholder="Tuliskan kesimpulan menyeluruh terhadap mutu pelaksanaan dan pencapaian tujuan pelatihan..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1">37. Saran</label>
              <textarea
                rows={4}
                disabled={isLockedForCurrentUser}
                value={draft.recommendations}
                onChange={(e) =>
                  setDraft((prev) => (prev ? { ...prev, recommendations: e.target.value } : null))
                }
                placeholder="Tuliskan saran perbaikan konstruktif untuk penyelenggaraan pelatihan berikutnya..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>
          </div>
        </section>

        {/* PENGESAHAN BLOCK */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
          <h4 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
            Bagian E · Pengesahan (Panitia Pelaksana &amp; Supervisor)
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left: PANITIA PELAKSANA */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                Kolom Kiri · PANITIA PELAKSANA
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Nama Perwakilan Panitia Pelaksana
                </label>
                <input
                  type="text"
                  disabled={isLockedForCurrentUser}
                  value={draft.organizerApproval.signerName}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            organizerApproval: {
                              ...prev.organizerApproval,
                              signerName: e.target.value,
                            },
                          }
                        : null
                    )
                  }
                  placeholder="Nama Ketua / Sekretaris Panitia Pelaksana"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Tanggal Pengesahan Panitia
                </label>
                <input
                  type="text"
                  disabled={isLockedForCurrentUser}
                  value={draft.organizerApproval.signerDate}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            organizerApproval: {
                              ...prev.organizerApproval,
                              signerDate: e.target.value,
                            },
                          }
                        : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 disabled:bg-slate-100"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isLockedForCurrentUser}
                  checked={draft.organizerApproval.confirmed}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            organizerApproval: {
                              ...prev.organizerApproval,
                              confirmed: e.target.checked,
                              confirmedAt: e.target.checked ? new Date().toISOString() : undefined,
                            },
                          }
                        : null
                    )
                  }
                  className="rounded border-slate-300 text-emerald-700"
                />
                Konfirmasi penerimaan / verifikasi Panitia Pelaksana
              </label>
            </div>

            {/* Right: SUPERVISOR */}
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-900">
                Kolom Kanan · SUPERVISOR
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Nama Supervisor *
                </label>
                <input
                  type="text"
                  disabled={isLockedForCurrentUser}
                  value={draft.supervisorApproval.signerName}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            supervisorApproval: {
                              ...prev.supervisorApproval,
                              signerName: e.target.value,
                            },
                          }
                        : null
                    )
                  }
                  placeholder="Nama lengkap Supervisor"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Tanggal Pengesahan Supervisor
                </label>
                <input
                  type="text"
                  disabled={isLockedForCurrentUser}
                  value={draft.supervisorApproval.signerDate}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            supervisorApproval: {
                              ...prev.supervisorApproval,
                              signerDate: e.target.value,
                            },
                          }
                        : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 disabled:bg-slate-100"
                />
              </div>
              <p className="text-[11px] text-emerald-900">
                Pengesahan digital tidak pernah dilakukan otomatis; gunakan tombol{' '}
                <strong>Sahkan Form Supervisor</strong> di bawah untuk mengonfirmasi secara
                eksplisit.
              </p>
            </div>
          </div>
        </section>

        {/* STICKY SAVE / STATUS ACTION FOOTER */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          {activeValidation.missingFields.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong className="block mb-1">
                Belum lengkap untuk status Lengkap / Disahkan:
              </strong>
              <span>{activeValidation.missingFields.join(' · ')}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {!isLockedForCurrentUser && (
                <>
                  <button
                    type="button"
                    disabled={saving || activeValidation.successExceedsParticipants}
                    onClick={() => handleSave('draft')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <Save size={14} />
                    Simpan Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving || activeValidation.successExceedsParticipants}
                    onClick={() => handleSave('dalam_pemeriksaan')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <Clock size={14} />
                    Simpan Dalam Pemeriksaan
                  </button>
                  <button
                    type="button"
                    disabled={saving || !activeValidation.isCompleteForLengkap}
                    onClick={() => handleSave('lengkap')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 size={14} />
                    Tandai Lengkap
                  </button>
                </>
              )}

              {draft.status === 'disahkan' && access.isAdmin && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('dalam_pemeriksaan')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
                >
                  <Unlock size={14} />
                  Buka Kunci Form (Admin)
                </button>
              )}
            </div>

            {draft.status !== 'disahkan' && (
              <button
                type="button"
                disabled={saving || !activeValidation.canApprove}
                onClick={() => {
                  setApproveCheckbox(false);
                  setShowApproveModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-extrabold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck size={15} />
                Sahkan Form Supervisor
              </button>
            )}
          </div>
        </div>

        {/* EXPLICIT RATIFICATION CONFIRMATION MODAL */}
        {showApproveModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-900">
                      Konfirmasi Pengesahan Form Supervisor
                    </h4>
                    <p className="text-xs text-slate-500">
                      {activeSnapshot.trainingName} (v{draft.version})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowApproveModal(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <div>
                  Supervisor: <strong>{draft.supervisorApproval.signerName || '-'}</strong>
                </div>
                <div>
                  Kelengkapan Administrasi:{' '}
                  <strong>
                    {activeValidation.checklistAdaCount} ADA /{' '}
                    {activeValidation.checklistTidakAdaCount} TIDAK ADA
                  </strong>
                </div>
                <p className="pt-1 text-slate-600">
                  Setelah disahkan, form akan terkunci untuk Pelatih/Asisten Pelatih dan hanya dapat
                  dibuka kembali oleh Admin.
                </p>
              </div>

              <label className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={approveCheckbox}
                  onChange={(e) => setApproveCheckbox(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-700"
                />
                <span>
                  Saya menyatakan bahwa seluruh data supervisi dan pemeriksaan administrasi di atas
                  telah diperiksa secara faktual dan siap disahkan.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApproveModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!approveCheckbox || saving}
                  onClick={() => handleSave('disahkan', true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck size={14} />
                  {saving ? 'Menyimpan...' : 'Ya, Sahkan Sekarang'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ==========================================================================
   * DASHBOARD LIST VIEW (DEFAULT)
   * ======================================================================== */
  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-extrabold uppercase tracking-wider">
            <FileCheck2 size={12} /> KHUSUS ADMIN · PELATIH · ASISTEN PELATIH
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
            8. Form Supervisor Pelatihan
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            Monitoring, pemeriksaan administrasi (12 item resmi), rekapitulasi peserta &amp; pelatih
            otomatis, pengesahan, serta cetak PDF/Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshingLive}
            onClick={handleRefreshAutoData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshingLive ? 'animate-spin' : ''} />
            Refresh Data Live
          </button>
          <button
            type="button"
            onClick={handleExportAllExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
          >
            <FileSpreadsheet size={14} />
            Export Rekap Excel
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">Total Program</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            {kpi.total}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-teal-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-teal-700">Sudah Dibuat</div>
          <div className="text-2xl font-extrabold text-teal-900 tabular-nums mt-1">
            {kpi.created}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">Belum Dibuat</div>
          <div className="text-2xl font-extrabold text-slate-700 tabular-nums mt-1">
            {kpi.notCreated}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-emerald-700">Lengkap / Disahkan</div>
          <div className="text-2xl font-extrabold text-emerald-900 tabular-nums mt-1">
            {kpi.completeOrApproved}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-3.5 shadow-2xs col-span-2 sm:col-span-1">
          <div className="text-[11px] font-bold text-amber-700">Belum Lengkap</div>
          <div className="text-2xl font-extrabold text-amber-900 tabular-nums mt-1">
            {kpi.incomplete}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari pelatihan / tempat..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <select
          value={filterOrganizer}
          onChange={(e) => setFilterOrganizer(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
        >
          <option value="ALL">Semua Penyelenggara</option>
          {organizerOptions.map((org) => (
            <option key={org} value={org}>
              {org}
            </option>
          ))}
        </select>

        <select
          value={filterYear}
          onChange={(e) => setFilterYear(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
        >
          <option value="ALL">Semua Tahun</option>
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              Tahun {y}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as any)}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
        >
          <option value="ALL">Semua Status</option>
          <option value="belum_dibuat">Belum Dibuat</option>
          <option value="draft">Draft</option>
          <option value="dalam_pemeriksaan">Dalam Pemeriksaan</option>
          <option value="lengkap">Lengkap</option>
          <option value="disahkan">Disahkan</option>
        </select>

        <select
          value={filterSupervisor}
          onChange={(e) => setFilterSupervisor(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
        >
          <option value="ALL">Semua Supervisor</option>
          {supervisorOptions.map((sup) => (
            <option key={sup} value={sup}>
              {sup}
            </option>
          ))}
        </select>
      </div>

      {/* Program Table (Desktop) & Cards (Mobile) */}
      {loadingForms ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Memuat data Form Supervisor Pelatihan...
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Tidak ada program pelatihan yang sesuai dengan filter atau penugasan Anda.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Program Pelatihan</th>
                  <th className="px-3 py-3">Pelaksana &amp; Tanggal</th>
                  <th className="px-3 py-3 text-center">Peserta / Pelatih</th>
                  <th className="px-3 py-3">Status &amp; Supervisor</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRows.map((row) => {
                  const stMeta = SUPERVISOR_STATUS_META[row.displayStatus];
                  const canEditRow =
                    !row.primaryForm ||
                    row.primaryForm.status !== 'disahkan' ||
                    access.isAdmin;

                  return (
                    <tr key={row.trainingId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-bold text-slate-900 text-sm">
                          {row.snapshot.trainingName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                          <MapPin size={11} /> {row.snapshot.trainingLocation || 'Lokasi belum diisi'}
                        </div>
                        {row.versions.length > 1 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {row.versions.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => openFormEditor(row.activity, v, 'input')}
                                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                              >
                                v{v.version} ({SUPERVISOR_STATUS_META[v.status].label})
                              </button>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top">
                        <div className="font-semibold text-slate-800">
                          {row.organizer || <span className="text-slate-400 italic">Belum diisi</span>}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {row.snapshot.trainingDateLabel || '-'}
                        </div>
                      </td>

                      <td className="px-3 py-3.5 align-top text-center">
                        <div className="inline-flex items-center gap-2 font-bold text-slate-800 tabular-nums">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                            <Users size={11} /> {row.snapshot.participantSummary.total}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 text-teal-800">
                            <UserCheck size={11} /> {row.snapshot.trainerSummary.total}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3.5 align-top">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${stMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dotClass}`} />
                          {stMeta.label}
                          {row.primaryForm ? ` · v${row.primaryForm.version}` : ''}
                        </span>
                        {row.supervisorName && (
                          <div className="text-[11px] text-slate-600 mt-1">
                            Supervisor: <strong>{row.supervisorName}</strong>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {!row.primaryForm ? (
                            <button
                              type="button"
                              onClick={() => openFormEditor(row.activity, null, 'input')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                            >
                              <Plus size={13} />
                              Buat Form Supervisor
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openFormEditor(row.activity, row.primaryForm, 'print')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                              >
                                <Eye size={13} />
                                Lihat Form
                              </button>
                              {canEditRow && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openFormEditor(row.activity, row.primaryForm, 'input')
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                                >
                                  <Edit3 size={13} />
                                  Edit Form
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => exportSupervisorFormPdf(row.primaryForm!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold cursor-pointer"
                                title="Cetak / Unduh PDF"
                              >
                                <FileText size={13} />
                                PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => exportSupervisorFormExcel(row.primaryForm!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold cursor-pointer"
                                title="Export Excel"
                              >
                                <FileSpreadsheet size={13} />
                                Excel
                              </button>
                              {access.isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextVer = (row.primaryForm?.version || 1) + 1;
                                    setNewVersionLabel(`Periode ${nextVer}`);
                                    setNewVersionTarget({
                                      activity: row.activity,
                                      nextVersion: nextVer,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                                  title="Buat Versi / Periode Baru (Khusus Admin)"
                                >
                                  <Plus size={12} /> v{(row.primaryForm?.version || 1) + 1}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="lg:hidden space-y-3">
            {filteredRows.map((row) => {
              const stMeta = SUPERVISOR_STATUS_META[row.displayStatus];
              const canEditRow =
                !row.primaryForm ||
                row.primaryForm.status !== 'disahkan' ||
                access.isAdmin;

              return (
                <div
                  key={row.trainingId}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {row.snapshot.trainingName}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {row.snapshot.trainingLocation || '-'} · {row.snapshot.trainingDateLabel || '-'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${stMeta.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dotClass}`} />
                      {stMeta.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] text-slate-500 block">Peserta Aktif</span>
                      <strong className="text-slate-900">
                        {row.snapshot.participantSummary.total} Orang
                      </strong>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] text-slate-500 block">Tim Pelatih</span>
                      <strong className="text-slate-900">
                        {row.snapshot.trainerSummary.total} Orang
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {!row.primaryForm ? (
                      <button
                        type="button"
                        onClick={() => openFormEditor(row.activity, null, 'input')}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus size={14} /> Buat Form Supervisor
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openFormEditor(row.activity, row.primaryForm, 'print')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-bold cursor-pointer"
                        >
                          <Eye size={13} /> Lihat
                        </button>
                        {canEditRow && (
                          <button
                            type="button"
                            onClick={() =>
                              openFormEditor(row.activity, row.primaryForm, 'input')
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                          >
                            <Edit3 size={13} /> Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => exportSupervisorFormPdf(row.primaryForm!)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold cursor-pointer"
                        >
                          <FileText size={13} /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => exportSupervisorFormExcel(row.primaryForm!)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                        >
                          <FileSpreadsheet size={13} /> Excel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ADMIN-ONLY NEW VERSION / PERIOD MODAL */}
      {newVersionTarget && access.isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900">
                Buat Versi / Periode Baru (v{newVersionTarget.nextVersion})
              </h4>
              <button
                type="button"
                onClick={() => setNewVersionTarget(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Form versi sebelumnya tetap tersimpan aman. Buat versi baru hanya untuk periode
              supervisi tambahan pada program{' '}
              <strong>{newVersionTarget.activity?.namaKegiatan}</strong>.
            </p>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Label Periode / Versi
              </label>
              <input
                type="text"
                value={newVersionLabel}
                onChange={(e) => setNewVersionLabel(e.target.value)}
                placeholder="Contoh: Supervisi Hari Ke-2 / Evaluasi Lanjutan"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewVersionTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = newVersionTarget;
                  const label = newVersionLabel.trim() || `Periode ${target.nextVersion}`;
                  setNewVersionTarget(null);
                  openFormEditor(target.activity, null, 'input', {
                    version: target.nextVersion,
                    periodLabel: label,
                    isNewVersionCreation: true,
                  });
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                Lanjutkan Buat v{newVersionTarget.nextVersion}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
