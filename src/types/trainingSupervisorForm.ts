import { User } from '../types';
import { isAdminPortalUser } from '../utils/authRoles';
import {
  AssignedTrainingEntry,
  doesTrainingAppMatchActivity,
  getAppAttendanceMap,
  getAppPostTestScore,
  getAppPreTestScore,
  isActiveRegisteredTrainingApp,
  normalizeTrainingKey,
} from '../utils/trainingUtils';

/* ============================================================================
 * FORM SUPERVISOR PELATIHAN — TYPES, OFFICIAL SCHEMA & AUTO-AGGREGATION
 * Strictly isolated ADD-ON module for satuhw.com
 * Access Control: ADMIN, PELATIH, ASISTEN PELATIH ONLY (NEVER PESERTA)
 * ========================================================================== */

export type SupervisorActorRole =
  | 'superadmin'
  | 'admin'
  | 'diklat'
  | 'admin_pandu'
  | 'pelatih'
  | 'asisten_pelatih';

export type SupervisorFormStatus =
  | 'draft'
  | 'dalam_pemeriksaan'
  | 'lengkap'
  | 'disahkan';

export type SupervisorDisplayStatus = 'belum_dibuat' | SupervisorFormStatus;

export type SupervisorChecklistStatus = '' | 'ADA' | 'TIDAK_ADA';

export type SupervisorChecklistKey =
  | 'jadwal_pelatihan'
  | 'daftar_peserta'
  | 'daftar_pelatih'
  | 'daftar_hadir'
  | 'kelengkapan_peserta_buku_panduan'
  | 'kelengkapan_peserta_atk'
  | 'kelengkapan_peserta_tanda_peserta'
  | 'kurikulum_silabi'
  | 'tanda_penghargaan_piagam'
  | 'sk_pendirian_pelatihan'
  | 'daftar_hadir_pelatih'
  | 'penilaian_pelatihan';

export interface SupervisorChecklistItemDef {
  key: SupervisorChecklistKey;
  numberLabel: string;
  sectionGroup: 'pelaksanaan' | 'kelengkapan_peserta' | 'administrasi_lanjutan';
  label: string;
  shortLabel: string;
  indentLevel: 0 | 1;
}

/**
 * Exact official numbering preserved from FORM SUPERVISOR PELATIHAN:
 * 16, 17, 18, 19, 20 (a, b, c), 24, 25, 26, 27, 28
 */
export const SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS: SupervisorChecklistItemDef[] = [
  {
    key: 'jadwal_pelatihan',
    numberLabel: '16',
    sectionGroup: 'pelaksanaan',
    label: 'Jadwal Pelatihan',
    shortLabel: 'Jadwal Pelatihan',
    indentLevel: 0,
  },
  {
    key: 'daftar_peserta',
    numberLabel: '17',
    sectionGroup: 'pelaksanaan',
    label: 'Daftar Peserta',
    shortLabel: 'Daftar Peserta',
    indentLevel: 0,
  },
  {
    key: 'daftar_pelatih',
    numberLabel: '18',
    sectionGroup: 'pelaksanaan',
    label: 'Daftar Pelatih',
    shortLabel: 'Daftar Pelatih',
    indentLevel: 0,
  },
  {
    key: 'daftar_hadir',
    numberLabel: '19',
    sectionGroup: 'pelaksanaan',
    label: 'Daftar Hadir',
    shortLabel: 'Daftar Hadir',
    indentLevel: 0,
  },
  {
    key: 'kelengkapan_peserta_buku_panduan',
    numberLabel: '20.a',
    sectionGroup: 'kelengkapan_peserta',
    label: 'Buku Panduan',
    shortLabel: 'Buku Panduan (20.a)',
    indentLevel: 1,
  },
  {
    key: 'kelengkapan_peserta_atk',
    numberLabel: '20.b',
    sectionGroup: 'kelengkapan_peserta',
    label: 'ATK (Alat Tulis Kantor)',
    shortLabel: 'ATK (20.b)',
    indentLevel: 1,
  },
  {
    key: 'kelengkapan_peserta_tanda_peserta',
    numberLabel: '20.c',
    sectionGroup: 'kelengkapan_peserta',
    label: 'Tanda Peserta',
    shortLabel: 'Tanda Peserta (20.c)',
    indentLevel: 1,
  },
  {
    key: 'kurikulum_silabi',
    numberLabel: '24',
    sectionGroup: 'administrasi_lanjutan',
    label: 'Kurikulum / Silabi',
    shortLabel: 'Kurikulum / Silabi',
    indentLevel: 0,
  },
  {
    key: 'tanda_penghargaan_piagam',
    numberLabel: '25',
    sectionGroup: 'administrasi_lanjutan',
    label: 'Tanda Penghargaan / Piagam',
    shortLabel: 'Tanda Penghargaan / Piagam',
    indentLevel: 0,
  },
  {
    key: 'sk_pendirian_pelatihan',
    numberLabel: '26',
    sectionGroup: 'administrasi_lanjutan',
    label: 'SK Pendirian Pelatihan',
    shortLabel: 'SK Pendirian Pelatihan',
    indentLevel: 0,
  },
  {
    key: 'daftar_hadir_pelatih',
    numberLabel: '27',
    sectionGroup: 'administrasi_lanjutan',
    label: 'Daftar Hadir Pelatih',
    shortLabel: 'Daftar Hadir Pelatih',
    indentLevel: 0,
  },
  {
    key: 'penilaian_pelatihan',
    numberLabel: '28',
    sectionGroup: 'administrasi_lanjutan',
    label: 'Penilaian Pelatihan',
    shortLabel: 'Penilaian Pelatihan',
    indentLevel: 0,
  },
];

export interface SupervisorChecklistItemValue {
  status: SupervisorChecklistStatus;
  note: string;
}

export type SupervisorDocumentChecklist = Record<
  SupervisorChecklistKey,
  SupervisorChecklistItemValue
>;

export interface SupervisorParticipantGolongan {
  athfal: number;
  pengenal: number;
  penghela: number;
  penuntun: number;
  unclassified: number;
}

export interface SupervisorParticipantSummary {
  male: number;
  female: number;
  unknownGender: number;
  total: number;
  golongan: SupervisorParticipantGolongan;
}

export interface SupervisorTrainerSummary {
  male: number;
  female: number;
  unknownGender: number;
  total: number;
  pelatihCount: number;
  asistenCount: number;
}

export interface SupervisorSuccessSummary {
  passedUnconditional: number; // 29.a Berhasil tanpa syarat
  passedConditional: number;   // 29.b Berhasil dengan syarat
  failed: number;              // 29.c Tidak berhasil
}

export interface SupervisorApprovalBlock {
  roleTitle: string;
  signerName: string;
  signerDate: string;
  confirmed: boolean;
  confirmedAt?: string;
}

export interface SupervisorChangeHistoryEntry {
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: SupervisorActorRole;
  action:
    | 'create'
    | 'update'
    | 'refresh_data'
    | 'status_change'
    | 'approve'
    | 'reopen'
    | 'new_version';
  summary: string;
}

export interface TrainingSupervisorFormRecord {
  id: string;
  trainingId: string;
  version: number;
  periodLabel: string;

  // 1 - 4. Identitas Pelatihan
  trainingName: string;
  trainingLocation: string;
  trainingStartDate: string;
  trainingEndDate: string;
  trainingDateLabel: string;
  organizer: string;
  organizerIsManual: boolean;

  // 5, 8, 13. Auto-synced snapshots
  participantSummary: SupervisorParticipantSummary;
  trainerSummary: SupervisorTrainerSummary;

  // 16 - 20 (a,b,c) & 24 - 28. Pemeriksaan Administrasi
  documentChecklist: SupervisorDocumentChecklist;

  // 29. Keberhasilan
  successSummary: SupervisorSuccessSummary;

  // 33, 36, 37. Catatan Evaluasi
  problemsFound: string;
  conclusion: string;
  recommendations: string;

  // Pengesahan
  organizerApproval: SupervisorApprovalBlock;
  supervisorApproval: SupervisorApprovalBlock;

  // Status & Actor Metadata
  status: SupervisorFormStatus;
  supervisorUserId: string;
  supervisorName: string;
  supervisorRole: SupervisorActorRole;
  lastSyncedAt: string;
  createdAt: string;
  updatedAt: string;
  createdById: string;
  createdByName: string;
  updatedById: string;
  updatedByName: string;
  approvedAt?: string;
  approvedById?: string;
  approvedByName?: string;
  changeHistory: SupervisorChangeHistoryEntry[];
}

export interface SupervisorTrainerRosterEntry {
  id: string;
  name: string;
  roleInTraining: 'Pelatih' | 'Asisten Pelatih';
  gender: 'male' | 'female' | 'unknown';
}

export interface SupervisorEvaluationReference {
  hasEvaluations: boolean;
  evaluatedCount: number;
  lulusCount: number;
  lulusBersyaratCount: number;
  tidakLulusCount: number;
  prosesCount: number;
  piagamValidatedCount: number;
  preTestCount: number;
  postTestCount: number;
  attendanceRecordedCount: number;
  curriculumSessionCount: number;
  kkmScore: number;
  minAttendancePercent: number;
}

export interface SupervisorAutoDataSnapshot {
  trainingId: string;
  trainingName: string;
  trainingLocation: string;
  trainingStartDate: string;
  trainingEndDate: string;
  trainingDateLabel: string;
  organizerFromDb: string;
  participantSummary: SupervisorParticipantSummary;
  trainerSummary: SupervisorTrainerSummary;
  trainerRoster: SupervisorTrainerRosterEntry[];
  evaluationReference: SupervisorEvaluationReference;
  digitalHints: Partial<Record<SupervisorChecklistKey, string>>;
  syncedAt: string;
}

export interface SupervisorFormValidationResult {
  isCompleteForLengkap: boolean;
  canApprove: boolean;
  checklistAnsweredCount: number;
  checklistAdaCount: number;
  checklistTidakAdaCount: number;
  checklistTotalCount: number;
  completionPercent: number;
  successTotal: number;
  successExceedsParticipants: boolean;
  successMismatchWarning: string | null;
  missingFields: string[];
}

/* ============================================================================
 * STATUS METADATA
 * ========================================================================== */

export const SUPERVISOR_STATUS_META: Record<
  SupervisorDisplayStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  belum_dibuat: {
    label: 'Belum Dibuat',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
  draft: {
    label: 'Draft',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  dalam_pemeriksaan: {
    label: 'Dalam Pemeriksaan',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  lengkap: {
    label: 'Lengkap',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    dotClass: 'bg-teal-500',
  },
  disahkan: {
    label: 'Disahkan',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    dotClass: 'bg-emerald-600',
  },
};

/* ============================================================================
 * ACCESS CONTROL HELPERS (ADMIN, PELATIH, ASISTEN PELATIH ONLY)
 * ========================================================================== */

export interface SupervisorAccessContext {
  allowed: boolean;
  isAdmin: boolean;
  isPelatih: boolean;
  isAsistenPelatih: boolean;
  actorRole: SupervisorActorRole | null;
  actorRoleLabel: string;
  assignedTrainingIds: Set<string>;
}

export const resolveSupervisorActorRole = (
  user: User | null | undefined,
  assignedTrainingEntries: AssignedTrainingEntry[] = []
): SupervisorAccessContext => {
  if (!user) {
    return {
      allowed: false,
      isAdmin: false,
      isPelatih: false,
      isAsistenPelatih: false,
      actorRole: null,
      actorRoleLabel: 'Tidak Berwenang',
      assignedTrainingIds: new Set<string>(),
    };
  }

  const isAdmin = isAdminPortalUser(user);
  const hasPelatih = assignedTrainingEntries.some((e) => Boolean(e?.isPelatih));
  const hasAsisten = assignedTrainingEntries.some((e) => Boolean(e?.isAsisten));
  const assignedTrainingIds = new Set(
    assignedTrainingEntries
      .map((e) => String(e?.activity?.id || '').trim())
      .filter(Boolean)
  );

  if (isAdmin) {
    const rawRole = String(user.role || '').trim().toLowerCase();
    const adminType = String((user as any).adminType || '').trim().toLowerCase();
    let actorRole: SupervisorActorRole = 'admin';
    let actorRoleLabel = 'Admin';
    if (rawRole === 'superadmin') {
      actorRole = 'superadmin';
      actorRoleLabel = 'Super Admin';
    } else if (rawRole === 'diklat' || rawRole === 'admin_diklat' || adminType === 'diklat') {
      actorRole = 'diklat';
      actorRoleLabel = 'Admin Diklat';
    } else if (rawRole === 'admin_pandu' || adminType === 'pandu' || adminType === 'admin_pandu') {
      actorRole = 'admin_pandu';
      actorRoleLabel = 'Admin Pandu';
    }

    return {
      allowed: true,
      isAdmin: true,
      isPelatih: hasPelatih,
      isAsistenPelatih: hasAsisten,
      actorRole,
      actorRoleLabel,
      assignedTrainingIds,
    };
  }

  if (hasPelatih) {
    return {
      allowed: true,
      isAdmin: false,
      isPelatih: true,
      isAsistenPelatih: hasAsisten,
      actorRole: 'pelatih',
      actorRoleLabel: hasAsisten ? 'Pelatih / Asisten Pelatih' : 'Pelatih',
      assignedTrainingIds,
    };
  }

  if (hasAsisten) {
    return {
      allowed: true,
      isAdmin: false,
      isPelatih: false,
      isAsistenPelatih: true,
      actorRole: 'asisten_pelatih',
      actorRoleLabel: 'Asisten Pelatih',
      assignedTrainingIds,
    };
  }

  // Regular participants & members are strictly denied
  return {
    allowed: false,
    isAdmin: false,
    isPelatih: false,
    isAsistenPelatih: false,
    actorRole: null,
    actorRoleLabel: 'Peserta',
    assignedTrainingIds: new Set<string>(),
  };
};

/* ============================================================================
 * FACTORY & VALIDATION HELPERS
 * ========================================================================== */

export const createEmptyDocumentChecklist = (): SupervisorDocumentChecklist => {
  const out = {} as SupervisorDocumentChecklist;
  for (const item of SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS) {
    out[item.key] = { status: '', note: '' };
  }
  return out;
};

export const normalizeDocumentChecklist = (
  raw: any
): SupervisorDocumentChecklist => {
  const base = createEmptyDocumentChecklist();
  if (!raw || typeof raw !== 'object') return base;
  for (const item of SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS) {
    const entry = raw[item.key];
    if (entry && typeof entry === 'object') {
      const st = String(entry.status || '').trim().toUpperCase();
      base[item.key] = {
        status: st === 'ADA' || st === 'TIDAK_ADA' ? (st as SupervisorChecklistStatus) : '',
        note: String(entry.note || '').slice(0, 500),
      };
    }
  }
  return base;
};

export const normalizeNonNegativeInt = (value: any): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
};

export const evaluateSupervisorFormCompleteness = (input: {
  trainingName: string;
  trainingLocation: string;
  trainingDateLabel: string;
  organizer: string;
  participantTotal: number;
  documentChecklist: SupervisorDocumentChecklist;
  successSummary: SupervisorSuccessSummary;
  problemsFound: string;
  conclusion: string;
  recommendations: string;
}): SupervisorFormValidationResult => {
  const checklistTotalCount = SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS.length;
  let checklistAnsweredCount = 0;
  let checklistAdaCount = 0;
  let checklistTidakAdaCount = 0;

  for (const item of SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS) {
    const val = input.documentChecklist?.[item.key];
    if (val?.status === 'ADA') {
      checklistAnsweredCount += 1;
      checklistAdaCount += 1;
    } else if (val?.status === 'TIDAK_ADA') {
      checklistAnsweredCount += 1;
      checklistTidakAdaCount += 1;
    }
  }

  const passedUnconditional = normalizeNonNegativeInt(input.successSummary?.passedUnconditional);
  const passedConditional = normalizeNonNegativeInt(input.successSummary?.passedConditional);
  const failed = normalizeNonNegativeInt(input.successSummary?.failed);
  const successTotal = passedUnconditional + passedConditional + failed;
  const participantTotal = normalizeNonNegativeInt(input.participantTotal);
  const successExceedsParticipants = participantTotal > 0 && successTotal > participantTotal;

  let successMismatchWarning: string | null = null;
  if (successExceedsParticipants) {
    successMismatchWarning = `Total keberhasilan (${successTotal} orang) melebihi total peserta aktif (${participantTotal} orang).`;
  } else if (participantTotal > 0 && successTotal > 0 && successTotal < participantTotal) {
    successMismatchWarning = `Total keberhasilan (${successTotal} orang) tidak sama dengan total peserta (${participantTotal} orang). Sisa ${participantTotal - successTotal} peserta belum diklasifikasikan.`;
  }

  const missingFields: string[] = [];
  if (!String(input.trainingName || '').trim()) missingFields.push('1. Nama Pelatihan');
  if (!String(input.trainingLocation || '').trim()) missingFields.push('2. Tempat Pelatihan');
  if (!String(input.trainingDateLabel || '').trim()) missingFields.push('3. Tanggal Pelatihan');
  if (!String(input.organizer || '').trim()) missingFields.push('4. Pelaksana');
  if (checklistAnsweredCount < checklistTotalCount) {
    missingFields.push(
      `Pemeriksaan Administrasi (${checklistTotalCount - checklistAnsweredCount} item belum dipilih ADA/TIDAK ADA)`
    );
  }
  if (successExceedsParticipants) {
    missingFields.push('29. Keberhasilan melebihi jumlah peserta');
  }
  if (!String(input.problemsFound || '').trim()) {
    missingFields.push('33. Masalah yang ditemukan');
  }
  if (!String(input.conclusion || '').trim()) {
    missingFields.push('36. Kesimpulan');
  }
  if (!String(input.recommendations || '').trim()) {
    missingFields.push('37. Saran');
  }

  // Compute completion percentage across key milestones (12 checklist + 4 identity + 3 notes = 19 units)
  let completedUnits = checklistAnsweredCount;
  if (String(input.trainingName || '').trim()) completedUnits += 1;
  if (String(input.trainingLocation || '').trim()) completedUnits += 1;
  if (String(input.trainingDateLabel || '').trim()) completedUnits += 1;
  if (String(input.organizer || '').trim()) completedUnits += 1;
  if (String(input.problemsFound || '').trim()) completedUnits += 1;
  if (String(input.conclusion || '').trim()) completedUnits += 1;
  if (String(input.recommendations || '').trim()) completedUnits += 1;
  const totalUnits = checklistTotalCount + 7;
  const completionPercent = Math.min(100, Math.round((completedUnits / totalUnits) * 100));

  const isCompleteForLengkap = missingFields.length === 0 && !successExceedsParticipants;

  return {
    isCompleteForLengkap,
    canApprove: isCompleteForLengkap,
    checklistAnsweredCount,
    checklistAdaCount,
    checklistTidakAdaCount,
    checklistTotalCount,
    completionPercent,
    successTotal,
    successExceedsParticipants,
    successMismatchWarning,
    missingFields,
  };
};

/* ============================================================================
 * AUTOMATED DATA SYNC & RELATIONAL AGGREGATION (FROM EXISTING DB)
 * ========================================================================== */

const normalizeGender = (raw: any): 'male' | 'female' | 'unknown' => {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'unknown';
  if (
    s === 'l' ||
    s === 'lk' ||
    s === 'laki' ||
    s === 'laki-laki' ||
    s === 'laki laki' ||
    s === 'pria' ||
    s === 'male' ||
    s === 'putra'
  ) {
    return 'male';
  }
  if (
    s === 'p' ||
    s === 'pr' ||
    s === 'perempuan' ||
    s === 'wanita' ||
    s === 'female' ||
    s === 'putri'
  ) {
    return 'female';
  }
  if (s.includes('laki') || s.includes('pria') || s.includes('putra')) return 'male';
  if (s.includes('perempuan') || s.includes('wanita') || s.includes('putri')) return 'female';
  return 'unknown';
};

/**
 * Strictly classifies golongan from actual stored member/registration attributes.
 * NEVER guesses from age or name. Empty/unrecognized -> 'unclassified'.
 */
export const classifyParticipantGolongan = (
  app: any,
  member: any
): keyof SupervisorParticipantGolongan => {
  const rawCandidates = [
    app?.golongan,
    app?.tingkatan,
    app?.jenjangGolongan,
    app?.kategoriGolongan,
    member?.golongan,
    member?.tingkatan,
    member?.jenjangGolongan,
    member?.kategoriGolongan,
  ];

  const combined = rawCandidates
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean)
    .join(' | ');

  if (!combined) return 'unclassified';
  if (combined.includes('athfal') || combined.includes('atfal')) return 'athfal';
  if (combined.includes('pengenal')) return 'pengenal';
  if (combined.includes('penghela')) return 'penghela';
  if (combined.includes('penuntun')) return 'penuntun';
  return 'unclassified';
};

const formatDateLabel = (startRaw: string, endRaw: string, fallbackRaw: string): string => {
  const clean = (v: string) => String(v || '').trim();
  const s = clean(startRaw);
  const e = clean(endRaw);
  const f = clean(fallbackRaw);

  const fmtIso = (val: string): string => {
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
      const dt = new Date(val.slice(0, 10) + 'T00:00:00');
      if (!Number.isNaN(dt.getTime())) {
        try {
          return new Intl.DateTimeFormat('id-ID', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }).format(dt);
        } catch {
          return val;
        }
      }
    }
    return val;
  };

  if (s && e && s !== e) return `${fmtIso(s)} s.d. ${fmtIso(e)}`;
  if (s) return fmtIso(s);
  if (f) return fmtIso(f);
  return '';
};

const resolveOrganizerFromActivity = (activity: any): string => {
  const candidates = [
    activity?.pelaksana,
    activity?.penyelenggara,
    activity?.panitiaPelaksana,
    activity?.panitia,
    activity?.kwartirPelaksana,
    activity?.kwardaPenyelenggara,
    activity?.organizer,
  ];
  for (const c of candidates) {
    const val = String(c || '').trim();
    if (val) return val;
  }
  return '';
};

const findMemberRecord = (
  appOrRef: any,
  memberLookupMap: Map<string, any> | undefined,
  members: any[]
): any | null => {
  if (!appOrRef) return null;
  const candidateIds = [
    appOrRef?.memberId,
    appOrRef?.userId,
    appOrRef?.id,
    appOrRef?.uid,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  const email = String(appOrRef?.email || '').trim().toLowerCase();
  const kta = String(appOrRef?.noKta || appOrRef?.kta || '').trim().toLowerCase();
  const name = String(appOrRef?.namaLengkap || appOrRef?.name || '').trim().toLowerCase();

  if (memberLookupMap && memberLookupMap.size > 0) {
    for (const id of candidateIds) {
      const hit = memberLookupMap.get(id) || memberLookupMap.get(`id:${id}`);
      if (hit) return hit;
    }
    if (email) {
      const hit = memberLookupMap.get(email) || memberLookupMap.get(`email:${email}`);
      if (hit) return hit;
    }
    if (kta) {
      const hit = memberLookupMap.get(kta) || memberLookupMap.get(`kta:${kta}`);
      if (hit) return hit;
    }
    if (name) {
      const hit = memberLookupMap.get(name) || memberLookupMap.get(`name:${name}`);
      if (hit) return hit;
    }
  }

  for (const m of members || []) {
    if (!m) continue;
    const mId = String(m.id || '').trim();
    if (mId && candidateIds.includes(mId)) return m;
    const mEmail = String(m.email || '').trim().toLowerCase();
    if (email && mEmail && mEmail === email) return m;
    const mKta = String(m.noKta || m.kta || '').trim().toLowerCase();
    if (kta && mKta && mKta === kta) return m;
    const mName = String(m.namaLengkap || m.name || '').trim().toLowerCase();
    if (name && mName && mName === name) return m;
  }
  return null;
};

const collectAssignedTrainerRoster = (
  activity: any,
  settings: any,
  members: any[],
  memberLookupMap: Map<string, any> | undefined
): SupervisorTrainerRosterEntry[] => {
  const actId = String(activity?.id || '').trim();
  const actNameKey = normalizeTrainingKey(
    activity?.namaKegiatan || activity?.jenisPelatihan || ''
  );

  const configs = settings?.trainingTrainerConfigs || {};
  let matchedConfig: any = null;

  if (actId && configs[actId]) {
    matchedConfig = configs[actId];
  } else {
    for (const [key, cfg] of Object.entries(configs)) {
      if (!cfg || typeof cfg !== 'object') continue;
      if (key === actId) {
        matchedConfig = cfg;
        break;
      }
      const cfgKey = normalizeTrainingKey(
        (cfg as any).activityName || (cfg as any).namaKegiatan || key
      );
      if (actNameKey && cfgKey && cfgKey === actNameKey) {
        matchedConfig = cfg;
        break;
      }
    }
  }

  const rawPelatih: any[] = [];
  const rawAsisten: any[] = [];

  if (matchedConfig) {
    if (Array.isArray(matchedConfig.pelatih)) rawPelatih.push(...matchedConfig.pelatih);
    if (Array.isArray(matchedConfig.pelatihIds)) rawPelatih.push(...matchedConfig.pelatihIds);
    if (Array.isArray(matchedConfig.asisten)) rawAsisten.push(...matchedConfig.asisten);
    if (Array.isArray(matchedConfig.asistenPelatih)) rawAsisten.push(...matchedConfig.asistenPelatih);
    if (Array.isArray(matchedConfig.asistenIds)) rawAsisten.push(...matchedConfig.asistenIds);
  }

  if (Array.isArray(activity?.pelatih)) rawPelatih.push(...activity.pelatih);
  if (Array.isArray(activity?.asistenPelatih)) rawAsisten.push(...activity.asistenPelatih);

  const seenKeys = new Set<string>();
  const roster: SupervisorTrainerRosterEntry[] = [];

  const pushEntries = (list: any[], roleInTraining: 'Pelatih' | 'Asisten Pelatih') => {
    for (const entry of list) {
      if (!entry) continue;
      let refObj: any = entry;
      if (typeof entry === 'string') {
        const cleaned = entry.trim();
        if (!cleaned) continue;
        refObj = { id: cleaned, namaLengkap: cleaned };
      }
      const member = findMemberRecord(refObj, memberLookupMap, members);
      const id = String(member?.id || refObj?.id || refObj?.memberId || refObj?.email || refObj?.namaLengkap || '').trim();
      const name = String(member?.namaLengkap || refObj?.namaLengkap || refObj?.name || id).trim();
      if (!name) continue;
      const dedupeKey = `${id.toLowerCase() || name.toLowerCase()}::${name.toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const gender = normalizeGender(
        member?.jenisKelamin ||
          member?.gender ||
          refObj?.jenisKelamin ||
          refObj?.gender
      );

      roster.push({
        id: id || name,
        name,
        roleInTraining,
        gender,
      });
    }
  };

  pushEntries(rawPelatih, 'Pelatih');
  pushEntries(rawAsisten, 'Asisten Pelatih');

  return roster;
};

export const computeSupervisorAutoSnapshot = (params: {
  activity: any;
  trainingApps: any[];
  members: any[];
  memberLookupMap?: Map<string, any>;
  settings?: any;
  allTrainingActivities?: any[];
}): SupervisorAutoDataSnapshot => {
  const {
    activity,
    trainingApps = [],
    members = [],
    memberLookupMap,
    settings,
    allTrainingActivities = [],
  } = params;

  const trainingId = String(activity?.id || '').trim();
  const trainingName = String(
    activity?.namaKegiatan || activity?.jenisPelatihan || 'Program Pelatihan'
  ).trim();
  const trainingLocation = String(
    activity?.tempat || activity?.lokasi || activity?.location || ''
  ).trim();
  const trainingStartDate = String(
    activity?.tanggalMulai || activity?.startDate || activity?.tanggal || ''
  ).trim();
  const trainingEndDate = String(
    activity?.tanggalSelesai || activity?.endDate || ''
  ).trim();
  const trainingDateLabel = formatDateLabel(
    trainingStartDate,
    trainingEndDate,
    String(activity?.tanggal || activity?.date || '')
  );
  const organizerFromDb = resolveOrganizerFromActivity(activity);

  // Filter strictly to active registered participants of THIS training program
  const matchedApps = trainingApps.filter(
    (app) =>
      isActiveRegisteredTrainingApp(app) &&
      doesTrainingAppMatchActivity(app, activity, allTrainingActivities)
  );

  let male = 0;
  let female = 0;
  let unknownGender = 0;
  const golongan: SupervisorParticipantGolongan = {
    athfal: 0,
    pengenal: 0,
    penghela: 0,
    penuntun: 0,
    unclassified: 0,
  };

  let evaluatedCount = 0;
  let lulusCount = 0;
  let lulusBersyaratCount = 0;
  let tidakLulusCount = 0;
  let prosesCount = 0;
  let piagamValidatedCount = 0;
  let preTestCount = 0;
  let postTestCount = 0;
  let attendanceRecordedCount = 0;

  for (const rawApp of matchedApps) {
    const member = findMemberRecord(rawApp, memberLookupMap, members);

    // Strictly use real stored gender from registration or member profile (never synthetic default 'L')
    const g = normalizeGender(
      rawApp?.jenisKelamin ||
        rawApp?.gender ||
        member?.jenisKelamin ||
        member?.gender
    );
    if (g === 'male') male += 1;
    else if (g === 'female') female += 1;
    else unknownGender += 1;

    const gol = classifyParticipantGolongan(rawApp, member);
    golongan[gol] += 1;

    const stKel = String(rawApp?.statusKelulusan || '').trim().toLowerCase();
    if (stKel === 'lulus bersyarat') {
      evaluatedCount += 1;
      lulusCount += 1;
      lulusBersyaratCount += 1;
    } else if (stKel === 'lulus') {
      evaluatedCount += 1;
      lulusCount += 1;
    } else if (stKel === 'tidak lulus') {
      evaluatedCount += 1;
      tidakLulusCount += 1;
    } else {
      prosesCount += 1;
    }

    if (
      rawApp?.validasiPiagam === true ||
      rawApp?.validasiPiagam === 'true'
    ) {
      piagamValidatedCount += 1;
    }

    if (getAppPreTestScore(rawApp) !== null) preTestCount += 1;
    if (getAppPostTestScore(rawApp) !== null) postTestCount += 1;

    const attMap = getAppAttendanceMap(rawApp);
    if (attMap && Object.keys(attMap).length > 0) {
      attendanceRecordedCount += 1;
    }
  }

  const trainerRoster = collectAssignedTrainerRoster(
    activity,
    settings,
    members,
    memberLookupMap
  );
  let trainerMale = 0;
  let trainerFemale = 0;
  let trainerUnknown = 0;
  let pelatihCount = 0;
  let asistenCount = 0;

  for (const t of trainerRoster) {
    if (t.gender === 'male') trainerMale += 1;
    else if (t.gender === 'female') trainerFemale += 1;
    else trainerUnknown += 1;

    if (t.roleInTraining === 'Pelatih') pelatihCount += 1;
    else asistenCount += 1;
  }

  const curriculumSessions = Array.isArray(activity?.sesiMateri)
    ? activity.sesiMateri.length
    : Array.isArray(activity?.kurikulum)
    ? activity.kurikulum.length
    : 0;

  // Read-only digital hints from system records (NEVER auto-set ADA)
  const digitalHints: Partial<Record<SupervisorChecklistKey, string>> = {};
  if (matchedApps.length > 0) {
    digitalHints.daftar_peserta = `Terdata di sistem: ${matchedApps.length} peserta aktif`;
  }
  if (trainerRoster.length > 0) {
    digitalHints.daftar_pelatih = `Terdata di sistem: ${trainerRoster.length} tim pelatih (${pelatihCount} Pelatih, ${asistenCount} Asisten)`;
  }
  if (attendanceRecordedCount > 0) {
    digitalHints.daftar_hadir = `Presensi digital tercatat pada ${attendanceRecordedCount}/${matchedApps.length} peserta`;
  }
  if (curriculumSessions > 0) {
    digitalHints.kurikulum_silabi = `Terdata ${curriculumSessions} sesi materi kurikulum pada program ini`;
  }
  if (piagamValidatedCount > 0) {
    digitalHints.tanda_penghargaan_piagam = `${piagamValidatedCount} piagam tervalidasi secara digital`;
  }
  if (preTestCount > 0 || postTestCount > 0 || evaluatedCount > 0) {
    digitalHints.penilaian_pelatihan = `Evaluasi sistem: Pre-Test ${preTestCount}, Post-Test ${postTestCount}, Penilaian Akhir ${evaluatedCount}`;
  }

  return {
    trainingId,
    trainingName,
    trainingLocation,
    trainingStartDate,
    trainingEndDate,
    trainingDateLabel,
    organizerFromDb,
    participantSummary: {
      male,
      female,
      unknownGender,
      total: matchedApps.length,
      golongan,
    },
    trainerSummary: {
      male: trainerMale,
      female: trainerFemale,
      unknownGender: trainerUnknown,
      total: trainerRoster.length,
      pelatihCount,
      asistenCount,
    },
    trainerRoster,
    evaluationReference: {
      hasEvaluations: evaluatedCount > 0 || preTestCount > 0 || postTestCount > 0,
      evaluatedCount,
      lulusCount,
      lulusBersyaratCount,
      tidakLulusCount,
      prosesCount,
      piagamValidatedCount,
      preTestCount,
      postTestCount,
      attendanceRecordedCount,
      curriculumSessionCount: curriculumSessions,
      kkmScore: Number(activity?.kkm || settings?.kkmPelatihan || 70),
      minAttendancePercent: Number(activity?.minKehadiran || 75),
    },
    digitalHints,
    syncedAt: new Date().toISOString(),
  };
};
