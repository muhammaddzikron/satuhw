import * as XLSX from 'xlsx';
import { doc, setDoc } from 'firebase/firestore';
import {
  db,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  markFirestoreQuotaExceeded,
} from '../lib/firebase';
import { safeStorageSet } from '../utils/safeStorage';
import {
  extractPenugasanWajib2,
  getAppPostTestScore,
  getAppPreTestScore,
  isLegacySoloTrainingParticipant,
  isSameTrainingParticipant,
  PENUGASAN_WAJIB_2_IDS,
} from '../utils/trainingUtils';
import { sheetsService, clearSheetsCache } from './sheetsService';
import { broadcastSpreadsheetSync } from './trainingRealtimeService';
import { trainerEvaluationService } from './trainerEvaluationService';
import { trainingEvaluationService } from './trainingEvaluationService';
import type { TrainerEvaluationRecord } from '../types/trainerEvaluation';
import type { TrainingEvaluationRecord } from '../types/trainingEvaluation';
import type { User } from '../types';

export type AssignmentBackupFormat =
  | 'penugasan_backup_v1'
  | 'satuhw_full_backup_v2'
  | 'training_apps_json'
  | 'excel_pw1_recap'
  | 'excel_pw2_recap';

export type AssignmentRestoreMode = 'merge' | 'overwrite';

export interface AssignmentParticipantBackupItem {
  id?: string;
  userId?: string;
  nama: string;
  namaLengkap?: string;
  email?: string;
  noKta?: string;
  nomorKta?: string;
  noWa?: string;
  asalDaerah?: string;
  qabilah?: string;
  activityId?: string;
  pelatihanAkanDiikuti?: string;
  jenisPelatihan?: string;
  status?: string;
  // Penugasan Wajib 1 (Pre/Post Test)
  preTestScore?: number | null;
  preTestData?: any;
  preTestSubmittedAt?: string;
  postTestScore?: number | null;
  postTestData?: any;
  postTestSubmittedAt?: string;
  // Penugasan Wajib 2 & Tugas Silabus
  tugas?: any;
  nilai?: string;
  remark?: string;
  statusKelulusan?: string;
  updatedAt?: string;
}

export interface AssignmentSettingsBackupSlice {
  preTestSettings?: any;
  postTestSettings?: any;
  preTestQuestions?: any[];
  postTestQuestions?: any[];
  testConfigsByTarget?: Record<string, any>;
  testAccessByTarget?: Record<string, any>;
  testSettingsUpdatedAt?: string;
  assignedTasks?: any[];
}

export interface TrainingAssignmentBackupPayload {
  schemaVersion: 'satuhw-penugasan-pelatihan-v1';
  exportedAt: string;
  exportedBy: string;
  scopeLabel: string;
  sourceFormat: AssignmentBackupFormat;
  counts: {
    participants: number;
    preTestDone: number;
    postTestDone: number;
    pw2Records: number;
    pw2Complete: number;
    syllabusTasks: number;
    preQuestions: number;
    postQuestions: number;
    assignedTasks: number;
    trainerEvaluations: number;
    trainingEvaluations: number;
  };
  data: {
    participants: AssignmentParticipantBackupItem[];
    testSettings: AssignmentSettingsBackupSlice | null;
    trainerEvaluations: TrainerEvaluationRecord[];
    trainingEvaluations: TrainingEvaluationRecord[];
  };
}

export interface AssignmentRestorePreviewMatch {
  incoming: AssignmentParticipantBackupItem;
  matchedExistingId: string | null;
  matchedExistingName: string | null;
  hasPreTest: boolean;
  hasPostTest: boolean;
  hasPw2: boolean;
  hasSyllabusTask: boolean;
}

export interface AssignmentBackupParseResult {
  valid: boolean;
  error?: string;
  warnings: string[];
  payload?: TrainingAssignmentBackupPayload;
  matches: AssignmentRestorePreviewMatch[];
  matchedCount: number;
  unmatchedCount: number;
}

export interface AssignmentRestoreOptions {
  payload: TrainingAssignmentBackupPayload;
  existingApps: any[];
  currentSettings: any;
  mode: AssignmentRestoreMode;
  restorePw1Submissions: boolean;
  restorePw1Settings: boolean;
  restorePw2Tasks: boolean;
  restoreEvaluations: boolean;
  createMissingParticipants: boolean;
  syncToCloud: boolean;
  allowedActivityNames?: Set<string>;
  allowedActivityIds?: Set<string>;
  onSaveSettings?: (updatedSettings: any) => Promise<void>;
  onProgress?: (label: string, pct: number) => void;
}

export interface AssignmentRestoreResult {
  updatedParticipants: number;
  createdParticipants: number;
  skippedOutOfScope: number;
  restoredPw1Count: number;
  restoredPw2Count: number;
  restoredTestSettings: boolean;
  restoredTrainerEvals: number;
  restoredTrainingEvals: number;
  firestoreSyncedCount: number;
  sheetsSyncedCount: number;
  warnings: string[];
  nextTrainingApps: any[];
  nextSettings: any;
}

const cleanUndefined = <T extends Record<string, any>>(obj: T): Record<string, any> => {
  const out: Record<string, any> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
};

const normalizeStr = (v: unknown): string => String(v || '').trim().toLowerCase();

const normalizeKta = (v: unknown): string =>
  String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const normalizeProgram = (v: unknown): string =>
  String(v || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const parseScoreNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const s = String(raw).trim();
  if (!s || /^belum|^-$|^n\/a$/i.test(s)) return null;
  const num = Number(s.replace('%', '').replace(',', '.'));
  return Number.isFinite(num) ? num : null;
};

const parseTaskArray = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object');
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.filter((item) => item && typeof item === 'object');
      if (parsed && typeof parsed === 'object') return [parsed];
    } catch {
      return [];
    }
  }
  if (typeof raw === 'object') return [raw];
  return [];
};

const hasOwnPreTest = (item: any): boolean => {
  if (!item) return false;
  if (parseScoreNumber(item.preTestScore) !== null) return true;
  if (item.preTestData && String(item.preTestData).trim() && String(item.preTestData).trim() !== '{}') return true;
  return getAppPreTestScore(item) !== null;
};

const hasOwnPostTest = (item: any): boolean => {
  if (!item) return false;
  if (parseScoreNumber(item.postTestScore) !== null) return true;
  if (item.postTestData && String(item.postTestData).trim() && String(item.postTestData).trim() !== '{}') return true;
  return getAppPostTestScore(item) !== null;
};

const extractSettingsSlice = (settingsObj: any): AssignmentSettingsBackupSlice | null => {
  if (!settingsObj || typeof settingsObj !== 'object') return null;
  const slice: AssignmentSettingsBackupSlice = {};
  let hasAny = false;

  if (settingsObj.preTestSettings && typeof settingsObj.preTestSettings === 'object') {
    slice.preTestSettings = settingsObj.preTestSettings;
    hasAny = true;
  }
  if (settingsObj.postTestSettings && typeof settingsObj.postTestSettings === 'object') {
    slice.postTestSettings = settingsObj.postTestSettings;
    hasAny = true;
  }
  if (Array.isArray(settingsObj.preTestQuestions) && settingsObj.preTestQuestions.length > 0) {
    slice.preTestQuestions = settingsObj.preTestQuestions;
    hasAny = true;
  }
  if (Array.isArray(settingsObj.postTestQuestions) && settingsObj.postTestQuestions.length > 0) {
    slice.postTestQuestions = settingsObj.postTestQuestions;
    hasAny = true;
  }
  if (
    settingsObj.testConfigsByTarget &&
    typeof settingsObj.testConfigsByTarget === 'object' &&
    Object.keys(settingsObj.testConfigsByTarget).length > 0
  ) {
    slice.testConfigsByTarget = settingsObj.testConfigsByTarget;
    hasAny = true;
  }
  if (
    settingsObj.testAccessByTarget &&
    typeof settingsObj.testAccessByTarget === 'object' &&
    Object.keys(settingsObj.testAccessByTarget).length > 0
  ) {
    slice.testAccessByTarget = settingsObj.testAccessByTarget;
    hasAny = true;
  }
  if (settingsObj.testSettingsUpdatedAt) {
    slice.testSettingsUpdatedAt = String(settingsObj.testSettingsUpdatedAt);
  }
  if (Array.isArray(settingsObj.assignedTasks) && settingsObj.assignedTasks.length > 0) {
    slice.assignedTasks = settingsObj.assignedTasks;
    hasAny = true;
  }

  return hasAny ? slice : null;
};

const normalizeParticipantBackupItem = (raw: any): AssignmentParticipantBackupItem | null => {
  if (!raw || typeof raw !== 'object') return null;
  const nama = String(raw.nama || raw.namaLengkap || raw.name || '').trim();
  const id = String(raw.id || '').trim();
  const email = String(raw.email || '').trim();
  const noKta = String(raw.noKta || raw.nomorKta || raw.nbm || '').trim();
  if (!nama && !id && !email && !noKta) return null;

  const preScore = parseScoreNumber(raw.preTestScore ?? raw.pretestscore ?? raw.pre_test_score);
  const postScore = parseScoreNumber(raw.postTestScore ?? raw.posttestscore ?? raw.post_test_score);

  const rawPreData = raw.preTestData ?? raw.pretestdata ?? raw.pre_test_data;
  const rawPostData = raw.postTestData ?? raw.posttestdata ?? raw.post_test_data;
  const rawTasks = parseTaskArray(raw.tugas);

  return {
    ...(id ? { id } : {}),
    ...(raw.userId ? { userId: String(raw.userId).trim() } : {}),
    nama: nama || email || noKta || id,
    ...(raw.namaLengkap ? { namaLengkap: String(raw.namaLengkap).trim() } : {}),
    ...(email ? { email } : {}),
    ...(noKta ? { noKta, nomorKta: noKta } : {}),
    ...(raw.noWa || raw.noHp ? { noWa: String(raw.noWa || raw.noHp).trim() } : {}),
    ...(raw.asalDaerah ? { asalDaerah: String(raw.asalDaerah).trim() } : {}),
    ...(raw.qabilah ? { qabilah: String(raw.qabilah).trim() } : {}),
    ...(raw.activityId ? { activityId: String(raw.activityId).trim() } : {}),
    ...(raw.pelatihanAkanDiikuti
      ? { pelatihanAkanDiikuti: String(raw.pelatihanAkanDiikuti).trim() }
      : {}),
    ...(raw.jenisPelatihan ? { jenisPelatihan: String(raw.jenisPelatihan).trim() } : {}),
    ...(raw.status ? { status: String(raw.status).trim() } : {}),
    ...(preScore !== null ? { preTestScore: preScore } : {}),
    ...(rawPreData !== undefined && rawPreData !== null && String(rawPreData).trim() !== ''
      ? { preTestData: typeof rawPreData === 'string' ? rawPreData : JSON.stringify(rawPreData) }
      : {}),
    ...(raw.preTestSubmittedAt ? { preTestSubmittedAt: String(raw.preTestSubmittedAt) } : {}),
    ...(postScore !== null ? { postTestScore: postScore } : {}),
    ...(rawPostData !== undefined && rawPostData !== null && String(rawPostData).trim() !== ''
      ? { postTestData: typeof rawPostData === 'string' ? rawPostData : JSON.stringify(rawPostData) }
      : {}),
    ...(raw.postTestSubmittedAt ? { postTestSubmittedAt: String(raw.postTestSubmittedAt) } : {}),
    ...(rawTasks.length > 0 ? { tugas: JSON.stringify(rawTasks) } : {}),
    ...(raw.nilai !== undefined && raw.nilai !== null && String(raw.nilai).trim() !== ''
      ? { nilai: String(raw.nilai) }
      : {}),
    ...(raw.remark !== undefined && raw.remark !== null && String(raw.remark).trim() !== ''
      ? { remark: String(raw.remark) }
      : {}),
    ...(raw.statusKelulusan ? { statusKelulusan: String(raw.statusKelulusan) } : {}),
    ...(raw.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}),
  };
};

const computePayloadCounts = (
  participants: AssignmentParticipantBackupItem[],
  testSettings: AssignmentSettingsBackupSlice | null,
  trainerEvaluations: TrainerEvaluationRecord[],
  trainingEvaluations: TrainingEvaluationRecord[]
): TrainingAssignmentBackupPayload['counts'] => {
  let preTestDone = 0;
  let postTestDone = 0;
  let pw2Records = 0;
  let pw2Complete = 0;
  let syllabusTasks = 0;

  participants.forEach((p) => {
    if (hasOwnPreTest(p)) preTestDone += 1;
    if (hasOwnPostTest(p)) postTestDone += 1;
    const tasks = parseTaskArray(p.tugas);
    const pw2 = extractPenugasanWajib2(p);
    if (pw2.scores.overall > 0) pw2Records += 1;
    if (pw2.scores.overall >= 100) pw2Complete += 1;
    syllabusTasks += tasks.filter((t: any) => t?.type !== 'penugasan_wajib_2').length;
  });

  const preQuestions = Array.isArray(testSettings?.preTestQuestions)
    ? testSettings!.preTestQuestions.length
    : 0;
  const postQuestions = Array.isArray(testSettings?.postTestQuestions)
    ? testSettings!.postTestQuestions.length
    : 0;
  const assignedTasks = Array.isArray(testSettings?.assignedTasks)
    ? testSettings!.assignedTasks.length
    : 0;

  return {
    participants: participants.length,
    preTestDone,
    postTestDone,
    pw2Records,
    pw2Complete,
    syllabusTasks,
    preQuestions,
    postQuestions,
    assignedTasks,
    trainerEvaluations: trainerEvaluations.length,
    trainingEvaluations: trainingEvaluations.length,
  };
};

export const formatTrainingAssignmentBackupFilename = (
  scopeLabel = 'Semua',
  date = new Date()
): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const safeScope = String(scopeLabel || 'Semua')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return `satuhw-penugasan-pelatihan-${safeScope || 'Semua'}-${y}-${m}-${d}_${hh}${mm}.json`;
};

/**
 * Builds a complete, portable JSON backup of Penugasan Pelatihan data:
 * - Penugasan Wajib 1 (Pre Test & Post Test scores/answers + test settings + question banks)
 * - Penugasan Wajib 2 (Syiar, Refleksi 1, Refleksi 2, RTL, syllabus tasks)
 * - Bagian 5 & 6 Evaluasi (Penilaian Pelatih & Penilaian Pelatihan)
 */
export async function buildTrainingAssignmentBackup(options: {
  trainingApps: any[];
  settings: any;
  scopeLabel?: string;
  actor?: User | null;
  includeEvaluations?: boolean;
  onProgress?: (label: string, pct: number) => void;
}): Promise<{ payload: TrainingAssignmentBackupPayload; filename: string; jsonString: string }> {
  const {
    trainingApps,
    settings,
    scopeLabel = 'Semua Program Pelatihan',
    actor,
    includeEvaluations = true,
    onProgress,
  } = options;

  onProgress?.('Mengumpulkan data Penugasan Wajib 1 & 2 peserta...', 25);

  const validApps = (Array.isArray(trainingApps) ? trainingApps : []).filter(
    (app) => app && !isLegacySoloTrainingParticipant(app) && app.status !== 'deleted'
  );

  const participants: AssignmentParticipantBackupItem[] = validApps
    .map((app) => normalizeParticipantBackupItem(app))
    .filter((item): item is AssignmentParticipantBackupItem => Boolean(item));

  const testSettings = extractSettingsSlice(settings);

  let trainerEvaluations: TrainerEvaluationRecord[] = [];
  let trainingEvaluations: TrainingEvaluationRecord[] = [];

  if (includeEvaluations) {
    onProgress?.('Mengambil data Penilaian Pelatih & Penilaian Pelatihan...', 60);
    const [trEvals, tgEvals] = await Promise.all([
      trainerEvaluationService.getAllEvaluations().catch(() => []),
      trainingEvaluationService.getAllEvaluations().catch(() => []),
    ]);

    const allowedTrainingIds = new Set(
      validApps.map((a) => normalizeStr(a.activityId)).filter(Boolean)
    );
    const allowedTrainingNames = new Set(
      validApps.map((a) => normalizeProgram(a.pelatihanAkanDiikuti)).filter(Boolean)
    );

    const filterEvalByScope = (ev: { trainingId?: string; trainingName?: string }) => {
      if (scopeLabel === 'Semua Program Pelatihan' || scopeLabel === 'Semua') return true;
      const tid = normalizeStr(ev.trainingId);
      const tname = normalizeProgram(ev.trainingName);
      return (
        (tid && allowedTrainingIds.has(tid)) ||
        (tname && allowedTrainingNames.has(tname)) ||
        (tname && normalizeProgram(scopeLabel) === tname)
      );
    };

    trainerEvaluations = (Array.isArray(trEvals) ? trEvals : []).filter(filterEvalByScope);
    trainingEvaluations = (Array.isArray(tgEvals) ? tgEvals : []).filter(filterEvalByScope);
  }

  onProgress?.('Menyusun arsip JSON Penugasan Pelatihan...', 90);

  const payload: TrainingAssignmentBackupPayload = {
    schemaVersion: 'satuhw-penugasan-pelatihan-v1',
    exportedAt: new Date().toISOString(),
    exportedBy: actor?.namaLengkap || actor?.email || 'Admin Pelatihan',
    scopeLabel,
    sourceFormat: 'penugasan_backup_v1',
    counts: computePayloadCounts(participants, testSettings, trainerEvaluations, trainingEvaluations),
    data: {
      participants,
      testSettings,
      trainerEvaluations,
      trainingEvaluations,
    },
  };

  onProgress?.('Backup Penugasan Pelatihan siap diunduh!', 100);

  return {
    payload,
    filename: formatTrainingAssignmentBackupFilename(scopeLabel),
    jsonString: JSON.stringify(payload, null, 2),
  };
}

/**
 * Matches an incoming backup participant item against existing training applications.
 */
export function findMatchingExistingApp(
  incoming: AssignmentParticipantBackupItem,
  existingApps: any[],
  memberLookupMap?: Map<string, any>
): any | null {
  if (!incoming || !Array.isArray(existingApps) || existingApps.length === 0) return null;

  // 1. Exact ID match
  if (incoming.id) {
    const byId = existingApps.find((a) => a && String(a.id || '').trim() === incoming.id);
    if (byId) return byId;
  }

  // 2. Canonical participant identity helper
  const byCanonical = existingApps.find((a) => a && isSameTrainingParticipant(a, incoming));
  if (byCanonical) return byCanonical;

  // 3. Fallback matching by No KTA, Email, or Name (+ optional Program filter)
  const incKta = normalizeKta(incoming.noKta || incoming.nomorKta);
  const incEmail = normalizeStr(incoming.email);
  const incName = normalizeStr(incoming.nama || incoming.namaLengkap);
  const incProg = normalizeProgram(incoming.pelatihanAkanDiikuti);

  const scoreCandidate = (app: any): number => {
    if (!app) return 0;
    const member =
      (app.userId && memberLookupMap?.get(`id:${app.userId}`)) ||
      (app.email && memberLookupMap?.get(`email:${normalizeStr(app.email)}`)) ||
      null;

    const appKta = normalizeKta(app.noKta || app.nomorKta || app.nbm || member?.noKta);
    const appEmail = normalizeStr(app.email || member?.email);
    const appName = normalizeStr(app.nama || app.namaLengkap || member?.namaLengkap);
    const appProg = normalizeProgram(app.pelatihanAkanDiikuti);

    const sameProg = !incProg || !appProg || appProg === incProg || appProg.includes(incProg) || incProg.includes(appProg);

    if (incKta && appKta && incKta === appKta) return sameProg ? 100 : 75;
    if (incEmail && appEmail && incEmail === appEmail) return sameProg ? 95 : 70;
    if (incName && appName && incName === appName) return sameProg ? 85 : 50;
    return 0;
  };

  let bestApp: any = null;
  let bestScore = 0;
  for (const app of existingApps) {
    const s = scoreCandidate(app);
    if (s > bestScore) {
      bestScore = s;
      bestApp = app;
    }
  }

  return bestScore >= 70 ? bestApp : null;
}

const getRowCell = (row: Record<string, any>, patterns: RegExp[]): string => {
  for (const [k, v] of Object.entries(row)) {
    if (patterns.some((re) => re.test(k))) {
      const str = String(v ?? '').trim();
      if (str && str !== '-') return str;
    }
  }
  return '';
};

const parseExcelBackupWorkbook = (
  buffer: ArrayBuffer
): {
  valid: boolean;
  error?: string;
  warnings: string[];
  format?: AssignmentBackupFormat;
  participants: AssignmentParticipantBackupItem[];
} => {
  const warnings: string[] = [];
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'array' });
  } catch {
    return {
      valid: false,
      error: 'File Excel tidak dapat dibaca. Pastikan format file adalah .xlsx atau .xls yang valid.',
      warnings,
      participants: [],
    };
  }

  const sheetNames = wb.SheetNames || [];
  if (sheetNames.length === 0) {
    return { valid: false, error: 'File Excel tidak memiliki lembar kerja (sheet).', warnings, participants: [] };
  }

  // Detect PW2 Excel export ('Jawaban Lengkap PW2' or 'Rekap PW2')
  const pw2DetailSheetName = sheetNames.find((n) => /jawaban lengkap pw2/i.test(n));
  const pw2SummarySheetName = sheetNames.find((n) => /rekap pw2/i.test(n));
  const pw1SheetName = sheetNames.find((n) => /rekap ujian pw1|pre test|post test/i.test(n));

  const targetPw2Sheet = pw2DetailSheetName || pw2SummarySheetName;
  if (targetPw2Sheet) {
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[targetPw2Sheet], {
      defval: '',
    });
    const participants: AssignmentParticipantBackupItem[] = [];
    const nowIso = new Date().toISOString();

    for (const row of rawRows) {
      const nama = getRowCell(row, [/^nama/i]);
      const noKta = getRowCell(row, [/kta|nbm/i]);
      const email = getRowCell(row, [/email/i]);
      const program = getRowCell(row, [/program pelatihan|pelatihan/i]);
      if (!nama && !noKta && !email) continue;

      const tasks: any[] = [];

      // 1. Syiar
      const igVal = getRowCell(row, [/syiar ig/i]);
      const ttVal = getRowCell(row, [/syiar tiktok/i]);
      const ytVal = getRowCell(row, [/syiar youtube/i]);
      const medsosSummary = getRowCell(row, [/medsos syiar/i]);
      const igDone = /sudah|ya|true|1|✓/i.test(igVal) || /\bIG\b/i.test(medsosSummary);
      const ttDone = /sudah|ya|true|1|✓/i.test(ttVal) || /\bTT\b/i.test(medsosSummary);
      const ytDone = /sudah|ya|true|1|✓/i.test(ytVal) || /\bYT\b/i.test(medsosSummary);
      if (igDone || ttDone || ytDone) {
        const doneCount = [igDone, ttDone, ytDone].filter(Boolean).length;
        tasks.push({
          id: PENUGASAN_WAJIB_2_IDS.syiar,
          type: 'penugasan_wajib_2',
          category: 'syiar',
          title: '1. Syiar Media Sosial HW Jateng',
          score: doneCount === 3 ? 100 : Math.round((doneCount / 3) * 100),
          data: { instagram: igDone, tiktok: ttDone, youtube: ytDone },
          submittedAt: nowIso,
          updatedAt: nowIso,
        });
      }

      // 2. Refleksi 1
      const r1 = {
        q1: getRowCell(row, [/refleksi 1.*q1/i]),
        q2: getRowCell(row, [/refleksi 1.*q2/i]),
        q3: getRowCell(row, [/refleksi 1.*q3/i]),
        q4: getRowCell(row, [/refleksi 1.*q4/i]),
        q5: getRowCell(row, [/refleksi 1.*q5/i]),
      };
      const r1Filled = [r1.q1, r1.q2, r1.q3, r1.q4, r1.q5].filter(Boolean).length;
      if (r1Filled > 0) {
        tasks.push({
          id: PENUGASAN_WAJIB_2_IDS.refleksi1,
          type: 'penugasan_wajib_2',
          category: 'refleksi1',
          title: '2. Refleksi 1',
          score: r1Filled === 5 ? 100 : Math.round((r1Filled / 5) * 100),
          data: r1,
          submittedAt: nowIso,
          updatedAt: nowIso,
        });
      }

      // 3. Refleksi 2
      const r2 = {
        q1: getRowCell(row, [/refleksi 2.*q1/i]),
        q2: getRowCell(row, [/refleksi 2.*q2/i]),
        q3: getRowCell(row, [/refleksi 2.*q3/i]),
        q4: getRowCell(row, [/refleksi 2.*q4/i]),
        q5: getRowCell(row, [/refleksi 2.*q5/i]),
      };
      const r2Filled = [r2.q1, r2.q2, r2.q3, r2.q4, r2.q5].filter(Boolean).length;
      if (r2Filled > 0) {
        tasks.push({
          id: PENUGASAN_WAJIB_2_IDS.refleksi2,
          type: 'penugasan_wajib_2',
          category: 'refleksi2',
          title: '3. Refleksi 2',
          score: r2Filled === 5 ? 100 : Math.round((r2Filled / 5) * 100),
          data: r2,
          submittedAt: nowIso,
          updatedAt: nowIso,
        });
      }

      // 4. RTL
      const rtl = {
        penyelenggara: getRowCell(row, [/rtl.*penyelenggara/i]) || program,
        pelatihMonitoring: getRowCell(row, [/rtl.*pelatih|pelatih pemantau/i]),
        q1: getRowCell(row, [/rtl.*q1/i]),
        q2: getRowCell(row, [/rtl.*q2/i]),
        q3: getRowCell(row, [/rtl.*q3/i]),
        q4: getRowCell(row, [/rtl.*q4/i]),
      };
      const rtlFilled = [rtl.q1, rtl.q2, rtl.q3, rtl.q4, rtl.pelatihMonitoring].filter(Boolean).length;
      if (rtlFilled > 0) {
        tasks.push({
          id: PENUGASAN_WAJIB_2_IDS.rtl,
          type: 'penugasan_wajib_2',
          category: 'rtl',
          title: '4. Rencana Tindak Lanjut (RTL)',
          score: rtlFilled === 5 ? 100 : Math.round((rtlFilled / 5) * 100),
          data: rtl,
          submittedAt: nowIso,
          updatedAt: nowIso,
        });
      }

      if (tasks.length > 0) {
        participants.push({
          nama: nama || noKta || email,
          ...(noKta ? { noKta, nomorKta: noKta } : {}),
          ...(email ? { email } : {}),
          ...(program ? { pelatihanAkanDiikuti: program } : {}),
          tugas: JSON.stringify(tasks),
          updatedAt: nowIso,
        });
      }
    }

    if (participants.length === 0) {
      return {
        valid: false,
        error: 'Tidak ditemukan baris jawaban Penugasan Wajib 2 yang valid di file Excel ini.',
        warnings,
        participants: [],
      };
    }

    if (!pw2DetailSheetName) {
      warnings.push(
        'File Excel hanya berisi sheet ringkasan (Rekap PW2) tanpa sheet "Jawaban Lengkap PW2"; hanya status Syiar/Pelatih Pemantau yang tersedia.'
      );
    }

    return {
      valid: true,
      warnings,
      format: 'excel_pw2_recap',
      participants,
    };
  }

  // Otherwise check PW1 Exam Recap sheet (or first sheet with Pre/Post Test columns)
  const sheetToInspect = pw1SheetName || sheetNames[0];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[sheetToInspect], {
    defval: '',
  });
  const participants: AssignmentParticipantBackupItem[] = [];
  const nowIso = new Date().toISOString();

  for (const row of rawRows) {
    const nama = getRowCell(row, [/^nama/i]);
    const noKta = getRowCell(row, [/kta|nbm/i]);
    const email = getRowCell(row, [/email/i]);
    const program = getRowCell(row, [/program pelatihan|pelatihan/i]);
    const preRaw = getRowCell(row, [/nilai pre\s*test|^pre\s*test/i]);
    const postRaw = getRowCell(row, [/nilai post\s*test|^post\s*test/i]);
    const preScore = parseScoreNumber(preRaw);
    const postScore = parseScoreNumber(postRaw);

    if ((!nama && !noKta && !email) || (preScore === null && postScore === null)) continue;

    participants.push({
      nama: nama || noKta || email,
      ...(noKta ? { noKta, nomorKta: noKta } : {}),
      ...(email ? { email } : {}),
      ...(program ? { pelatihanAkanDiikuti: program } : {}),
      ...(preScore !== null
        ? {
            preTestScore: preScore,
            preTestSubmittedAt: nowIso,
            preTestData: JSON.stringify({
              testType: 'pre_test',
              score: preScore,
              restoredFromExcel: true,
              submittedAt: nowIso,
            }),
          }
        : {}),
      ...(postScore !== null
        ? {
            postTestScore: postScore,
            postTestSubmittedAt: nowIso,
            postTestData: JSON.stringify({
              testType: 'post_test',
              score: postScore,
              restoredFromExcel: true,
              submittedAt: nowIso,
            }),
          }
        : {}),
      updatedAt: nowIso,
    });
  }

  if (participants.length === 0) {
    return {
      valid: false,
      error:
        'File Excel tidak dikenali sebagai Rekap Penugasan Wajib 1 (Pre/Post Test) maupun Penugasan Wajib 2 (Syiar/Refleksi/RTL). Gunakan file Backup JSON atau Export Excel resmi SATU HW.',
      warnings,
      participants: [],
    };
  }

  warnings.push(
    'Restore dari Excel Rekap Ujian hanya memulihkan skor akhir Pre Test & Post Test (tanpa rincian pilihan jawaban per soal). Untuk restore penuh beserta rincian jawaban & bank soal, gunakan file Backup JSON.'
  );

  return {
    valid: true,
    warnings,
    format: 'excel_pw1_recap',
    participants,
  };
};

/**
 * Parses an uploaded backup file (.json, .xlsx, .xls) and builds a complete preview
 * matched against existing training participants.
 */
export async function parseTrainingAssignmentBackupFile(
  file: File,
  existingApps: any[],
  memberLookupMap?: Map<string, any>
): Promise<AssignmentBackupParseResult> {
  const warnings: string[] = [];
  const lowerName = String(file?.name || '').toLowerCase();

  let participants: AssignmentParticipantBackupItem[] = [];
  let testSettings: AssignmentSettingsBackupSlice | null = null;
  let trainerEvaluations: TrainerEvaluationRecord[] = [];
  let trainingEvaluations: TrainingEvaluationRecord[] = [];
  let sourceFormat: AssignmentBackupFormat = 'penugasan_backup_v1';
  let exportedAt = '';
  let exportedBy = 'Admin';
  let scopeLabel = 'Dari File Upload';

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const excelRes = parseExcelBackupWorkbook(buffer);
    if (!excelRes.valid || !excelRes.format) {
      return {
        valid: false,
        error: excelRes.error || 'File Excel tidak valid.',
        warnings: excelRes.warnings,
        matches: [],
        matchedCount: 0,
        unmatchedCount: 0,
      };
    }
    participants = excelRes.participants;
    sourceFormat = excelRes.format;
    warnings.push(...excelRes.warnings);
    scopeLabel =
      excelRes.format === 'excel_pw2_recap'
        ? 'Excel Rekap Penugasan Wajib 2'
        : 'Excel Rekap Ujian Penugasan Wajib 1';
  } else {
    let rawText = '';
    try {
      rawText = await file.text();
    } catch {
      return {
        valid: false,
        error: 'Gagal membaca isi file yang diunggah.',
        warnings,
        matches: [],
        matchedCount: 0,
        unmatchedCount: 0,
      };
    }

    if (!rawText.trim()) {
      return {
        valid: false,
        error: 'File JSON kosong.',
        warnings,
        matches: [],
        matchedCount: 0,
        unmatchedCount: 0,
      };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        valid: false,
        error:
          'Format JSON tidak valid. Pastikan file berasal dari Backup Penugasan Pelatihan atau Backup Lengkap SATU HW (.json).',
        warnings,
        matches: [],
        matchedCount: 0,
        unmatchedCount: 0,
      };
    }

    if (Array.isArray(parsed)) {
      sourceFormat = 'training_apps_json';
      participants = parsed
        .map((item) => normalizeParticipantBackupItem(item))
        .filter((item): item is AssignmentParticipantBackupItem => Boolean(item));
      scopeLabel = 'Array JSON Peserta Pelatihan';
    } else if (parsed && typeof parsed === 'object') {
      exportedAt = String(parsed.exportedAt || '');
      exportedBy = String(parsed.exportedBy || 'Admin / Super Admin');

      if (parsed.schemaVersion === 'satuhw-penugasan-pelatihan-v1' && parsed.data) {
        sourceFormat = 'penugasan_backup_v1';
        scopeLabel = String(parsed.scopeLabel || 'Backup Penugasan Pelatihan');
        participants = (Array.isArray(parsed.data.participants) ? parsed.data.participants : [])
          .map((item: any) => normalizeParticipantBackupItem(item))
          .filter((item: AssignmentParticipantBackupItem | null): item is AssignmentParticipantBackupItem =>
            Boolean(item)
          );
        testSettings = extractSettingsSlice(parsed.data.testSettings);
        trainerEvaluations = Array.isArray(parsed.data.trainerEvaluations)
          ? parsed.data.trainerEvaluations
          : [];
        trainingEvaluations = Array.isArray(parsed.data.trainingEvaluations)
          ? parsed.data.trainingEvaluations
          : [];
      } else {
        // Support Full App Backup (`satuhw-backup-v2`) or partial structured backup JSON
        const dataRoot = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        const isFullBackup =
          parsed.schemaVersion === 'satuhw-backup-v2' ||
          'trainingApplications' in dataRoot ||
          'localStorageSnapshot' in dataRoot;

        if (!isFullBackup && !('participants' in dataRoot) && !('settings' in dataRoot)) {
          return {
            valid: false,
            error:
              'File JSON tidak berisi data penugasan pelatihan, peserta pelatihan, maupun backup aplikasi SATU HW.',
            warnings,
            matches: [],
            matchedCount: 0,
            unmatchedCount: 0,
          };
        }

        sourceFormat = isFullBackup ? 'satuhw_full_backup_v2' : 'penugasan_backup_v1';
        scopeLabel = isFullBackup
          ? `Ekstraksi Penugasan dari Backup Lengkap (${parsed.appName || 'SATU HW'})`
          : String(parsed.scopeLabel || 'Backup JSON Penugasan');

        const rawApps = Array.isArray(dataRoot.trainingApplications)
          ? dataRoot.trainingApplications
          : Array.isArray(dataRoot.participants)
            ? dataRoot.participants
            : [];

        participants = rawApps
          .filter((a: any) => a && !isLegacySoloTrainingParticipant(a))
          .map((item: any) => normalizeParticipantBackupItem(item))
          .filter((item: AssignmentParticipantBackupItem | null): item is AssignmentParticipantBackupItem =>
            Boolean(item)
          );

        testSettings = extractSettingsSlice(dataRoot.testSettings || dataRoot.settings);

        // Extract trainer & training evaluations from direct keys or localStorageSnapshot
        if (Array.isArray(dataRoot.trainerEvaluations)) {
          trainerEvaluations = dataRoot.trainerEvaluations;
        } else if (dataRoot.localStorageSnapshot?.hw_trainer_evaluations_cache_v1) {
          try {
            const arr = JSON.parse(dataRoot.localStorageSnapshot.hw_trainer_evaluations_cache_v1);
            if (Array.isArray(arr)) trainerEvaluations = arr;
          } catch {
            // ignore malformed snapshot
          }
        }

        if (Array.isArray(dataRoot.trainingEvaluations)) {
          trainingEvaluations = dataRoot.trainingEvaluations;
        } else if (dataRoot.localStorageSnapshot?.hw_training_evaluations_cache_v1) {
          try {
            const arr = JSON.parse(dataRoot.localStorageSnapshot.hw_training_evaluations_cache_v1);
            if (Array.isArray(arr)) trainingEvaluations = arr;
          } catch {
            // ignore malformed snapshot
          }
        }

        if (isFullBackup) {
          warnings.push(
            'Terdeteksi file Backup Lengkap SATU HW. Sistem hanya akan memulihkan data Penugasan Pelatihan (Pre/Post Test, Bank Soal, Syiar/Refleksi/RTL, & Evaluasi) tanpa mengubah data modul lain.'
          );
        }
      }
    } else {
      return {
        valid: false,
        error: 'Struktur file backup JSON tidak dikenali.',
        warnings,
        matches: [],
        matchedCount: 0,
        unmatchedCount: 0,
      };
    }
  }

  const counts = computePayloadCounts(
    participants,
    testSettings,
    trainerEvaluations,
    trainingEvaluations
  );

  const hasAnyRestorableData =
    counts.participants > 0 ||
    Boolean(testSettings) ||
    counts.trainerEvaluations > 0 ||
    counts.trainingEvaluations > 0;

  if (!hasAnyRestorableData) {
    return {
      valid: false,
      error: 'File yang diunggah tidak mengandung data penugasan pelatihan yang dapat dipulihkan.',
      warnings,
      matches: [],
      matchedCount: 0,
      unmatchedCount: 0,
    };
  }

  const matches: AssignmentRestorePreviewMatch[] = participants.map((incoming) => {
    const existing = findMatchingExistingApp(incoming, existingApps, memberLookupMap);
    const tasks = parseTaskArray(incoming.tugas);
    const pw2 = extractPenugasanWajib2(incoming);
    return {
      incoming,
      matchedExistingId: existing ? String(existing.id) : null,
      matchedExistingName: existing ? String(existing.nama || existing.namaLengkap || '') : null,
      hasPreTest: hasOwnPreTest(incoming),
      hasPostTest: hasOwnPostTest(incoming),
      hasPw2: pw2.scores.overall > 0,
      hasSyllabusTask: tasks.some((t: any) => t?.type !== 'penugasan_wajib_2'),
    };
  });

  const matchedCount = matches.filter((m) => Boolean(m.matchedExistingId)).length;
  const unmatchedCount = matches.length - matchedCount;

  const payload: TrainingAssignmentBackupPayload = {
    schemaVersion: 'satuhw-penugasan-pelatihan-v1',
    exportedAt,
    exportedBy,
    scopeLabel,
    sourceFormat,
    counts,
    data: {
      participants,
      testSettings,
      trainerEvaluations,
      trainingEvaluations,
    },
  };

  return {
    valid: true,
    warnings,
    payload,
    matches,
    matchedCount,
    unmatchedCount,
  };
}

const mergeTasksLists = (existingRaw: any, incomingRaw: any, mode: AssignmentRestoreMode): string => {
  const incomingTasks = parseTaskArray(incomingRaw);
  if (mode === 'overwrite') {
    return JSON.stringify(incomingTasks);
  }
  const existingTasks = parseTaskArray(existingRaw);
  const byKey = new Map<string, any>();

  const taskKey = (t: any, idx: number): string => {
    if (t?.type === 'penugasan_wajib_2' && t?.category) return `pw2::${String(t.category)}`;
    if (t?.id) return `id::${String(t.id)}`;
    if (t?.title) return `title::${normalizeStr(t.title)}`;
    return `idx::${idx}`;
  };

  existingTasks.forEach((t, idx) => byKey.set(taskKey(t, idx), t));
  incomingTasks.forEach((t, idx) => {
    const key = taskKey(t, idx);
    const prev = byKey.get(key);
    if (prev && t?.type === 'penugasan_wajib_2') {
      // Deep-merge section data so non-empty backup fields enrich existing record safely
      const mergedData = { ...(prev.data || {}), ...(t.data || {}) };
      byKey.set(key, {
        ...prev,
        ...t,
        data: mergedData,
        score: Math.max(Number(prev.score || 0), Number(t.score || 0)),
      });
    } else {
      byKey.set(key, t);
    }
  });

  return JSON.stringify(Array.from(byKey.values()));
};

const isAppAllowedByScope = (
  app: any,
  allowedActivityIds?: Set<string>,
  allowedActivityNames?: Set<string>
): boolean => {
  if (!allowedActivityIds && !allowedActivityNames) return true;
  const aid = normalizeStr(app?.activityId);
  const aname = normalizeProgram(app?.pelatihanAkanDiikuti);
  if (allowedActivityIds && aid && allowedActivityIds.has(aid)) return true;
  if (allowedActivityNames && aname && allowedActivityNames.has(aname)) return true;
  return false;
};

/**
 * Executes restore of Penugasan Pelatihan data into local cache, React state,
 * Firestore, and Google Spreadsheet safely and non-destructively.
 */
export async function restoreTrainingAssignmentBackup(
  options: AssignmentRestoreOptions
): Promise<AssignmentRestoreResult> {
  const {
    payload,
    existingApps,
    currentSettings,
    mode,
    restorePw1Submissions,
    restorePw1Settings,
    restorePw2Tasks,
    restoreEvaluations,
    createMissingParticipants,
    syncToCloud,
    allowedActivityIds,
    allowedActivityNames,
    onSaveSettings,
    onProgress,
  } = options;

  const warnings: string[] = [];
  let updatedParticipants = 0;
  let createdParticipants = 0;
  let skippedOutOfScope = 0;
  let restoredPw1Count = 0;
  let restoredPw2Count = 0;
  let restoredTestSettings = false;
  let restoredTrainerEvals = 0;
  let restoredTrainingEvals = 0;
  let firestoreSyncedCount = 0;
  let sheetsSyncedCount = 0;

  onProgress?.('Menyiapkan data peserta pelatihan saat ini...', 10);

  // Load full list from localStorage so we never drop unscoped training apps
  let fullList: any[] = [];
  try {
    const raw = localStorage.getItem('training_applications');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) fullList = [...parsed];
    }
  } catch {
    fullList = [];
  }
  if (fullList.length === 0 && Array.isArray(existingApps)) {
    fullList = [...existingApps];
  }

  const nowIso = new Date().toISOString();
  const changedAppsForSync: {
    app: any;
    pw1PreChanged: boolean;
    pw1PostChanged: boolean;
    pw2Changed: boolean;
    isNew: boolean;
  }[] = [];

  if (restorePw1Submissions || restorePw2Tasks) {
    onProgress?.('Mencocokkan & memulihkan data penugasan peserta...', 25);

    for (const incoming of payload.data.participants) {
      const matched = findMatchingExistingApp(incoming, fullList);

      if (matched) {
        if (!isAppAllowedByScope(matched, allowedActivityIds, allowedActivityNames)) {
          skippedOutOfScope += 1;
          continue;
        }

        const nextApp = { ...matched };
        let pw1PreChanged = false;
        let pw1PostChanged = false;
        let pw2Changed = false;

        if (restorePw1Submissions) {
          const incPreScore = parseScoreNumber(incoming.preTestScore);
          const incPostScore = parseScoreNumber(incoming.postTestScore);
          const hasIncPre = incPreScore !== null || Boolean(incoming.preTestData);
          const hasIncPost = incPostScore !== null || Boolean(incoming.postTestData);

          if (mode === 'overwrite' || hasIncPre) {
            if (incPreScore !== null) nextApp.preTestScore = incPreScore;
            else if (mode === 'overwrite') delete nextApp.preTestScore;

            if (incoming.preTestData !== undefined) {
              nextApp.preTestData =
                typeof incoming.preTestData === 'string'
                  ? incoming.preTestData
                  : JSON.stringify(incoming.preTestData);
            } else if (mode === 'overwrite') {
              delete nextApp.preTestData;
            }

            if (incoming.preTestSubmittedAt) {
              nextApp.preTestSubmittedAt = incoming.preTestSubmittedAt;
            } else if (hasIncPre && !nextApp.preTestSubmittedAt) {
              nextApp.preTestSubmittedAt = nowIso;
            }
            if (hasIncPre || mode === 'overwrite') pw1PreChanged = true;
          }

          if (mode === 'overwrite' || hasIncPost) {
            if (incPostScore !== null) nextApp.postTestScore = incPostScore;
            else if (mode === 'overwrite') delete nextApp.postTestScore;

            if (incoming.postTestData !== undefined) {
              nextApp.postTestData =
                typeof incoming.postTestData === 'string'
                  ? incoming.postTestData
                  : JSON.stringify(incoming.postTestData);
            } else if (mode === 'overwrite') {
              delete nextApp.postTestData;
            }

            if (incoming.postTestSubmittedAt) {
              nextApp.postTestSubmittedAt = incoming.postTestSubmittedAt;
            } else if (hasIncPost && !nextApp.postTestSubmittedAt) {
              nextApp.postTestSubmittedAt = nowIso;
            }
            if (hasIncPost || mode === 'overwrite') pw1PostChanged = true;
          }
        }

        if (restorePw2Tasks) {
          const incTasks = parseTaskArray(incoming.tugas);
          if (mode === 'overwrite' || incTasks.length > 0) {
            nextApp.tugas = mergeTasksLists(matched.tugas, incTasks, mode);
            pw2Changed = true;
          }
          if (incoming.remark && (mode === 'overwrite' || !nextApp.remark)) {
            nextApp.remark = incoming.remark;
          }
        }

        if (pw1PreChanged || pw1PostChanged || pw2Changed) {
          nextApp.updatedAt = nowIso;
          const idx = fullList.findIndex((x) => x && String(x.id) === String(matched.id));
          if (idx >= 0) {
            fullList[idx] = nextApp;
          }
          updatedParticipants += 1;
          if (pw1PreChanged || pw1PostChanged) restoredPw1Count += 1;
          if (pw2Changed) restoredPw2Count += 1;
          changedAppsForSync.push({
            app: nextApp,
            pw1PreChanged,
            pw1PostChanged,
            pw2Changed,
            isNew: false,
          });
        }
      } else if (createMissingParticipants) {
        if (!isAppAllowedByScope(incoming, allowedActivityIds, allowedActivityNames)) {
          skippedOutOfScope += 1;
          continue;
        }
        const newId =
          incoming.id ||
          `training-restore-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const incTasks = parseTaskArray(incoming.tugas);
        const newRecord: Record<string, any> = cleanUndefined({
          id: newId,
          userId: incoming.userId,
          nama: incoming.nama || incoming.namaLengkap || 'Peserta Pelatihan',
          namaLengkap: incoming.namaLengkap || incoming.nama || 'Peserta Pelatihan',
          email: incoming.email || '',
          noKta: incoming.noKta || incoming.nomorKta || '',
          nomorKta: incoming.nomorKta || incoming.noKta || '',
          noWa: incoming.noWa || '',
          asalDaerah: incoming.asalDaerah || '',
          qabilah: incoming.qabilah || '',
          activityId: incoming.activityId || '',
          pelatihanAkanDiikuti: incoming.pelatihanAkanDiikuti || '',
          jenisPelatihan: incoming.jenisPelatihan || '',
          status: incoming.status || 'approved',
          kehadiran: '[]',
          tugas: restorePw2Tasks ? JSON.stringify(incTasks) : '[]',
          ...(restorePw1Submissions && parseScoreNumber(incoming.preTestScore) !== null
            ? {
                preTestScore: parseScoreNumber(incoming.preTestScore),
                preTestData:
                  typeof incoming.preTestData === 'string'
                    ? incoming.preTestData
                    : incoming.preTestData
                      ? JSON.stringify(incoming.preTestData)
                      : undefined,
                preTestSubmittedAt: incoming.preTestSubmittedAt || nowIso,
              }
            : {}),
          ...(restorePw1Submissions && parseScoreNumber(incoming.postTestScore) !== null
            ? {
                postTestScore: parseScoreNumber(incoming.postTestScore),
                postTestData:
                  typeof incoming.postTestData === 'string'
                    ? incoming.postTestData
                    : incoming.postTestData
                      ? JSON.stringify(incoming.postTestData)
                      : undefined,
                postTestSubmittedAt: incoming.postTestSubmittedAt || nowIso,
              }
            : {}),
          updatedAt: nowIso,
        });

        fullList.unshift(newRecord);
        createdParticipants += 1;
        const hasPre = restorePw1Submissions && parseScoreNumber(incoming.preTestScore) !== null;
        const hasPost = restorePw1Submissions && parseScoreNumber(incoming.postTestScore) !== null;
        const hasPw2 = restorePw2Tasks && incTasks.length > 0;
        if (hasPre || hasPost) restoredPw1Count += 1;
        if (hasPw2) restoredPw2Count += 1;
        changedAppsForSync.push({
          app: newRecord,
          pw1PreChanged: hasPre,
          pw1PostChanged: hasPost,
          pw2Changed: hasPw2,
          isNew: true,
        });
      }
    }

    // Persist immediately to localStorage + broadcast
    safeStorageSet('training_applications', fullList);
    safeStorageSet('training_applications_initialized', 'true');
    clearSheetsCache('trainingApplications');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('training_applications_updated'));
    }
    broadcastSpreadsheetSync('hw_training_sync', {
      type: 'assignment_backup_restored',
      count: changedAppsForSync.length,
    });
  }

  // 2. Restore Penugasan Wajib 1 Settings & Bank Soal
  let nextSettings = currentSettings || {};
  if (restorePw1Settings && payload.data.testSettings) {
    onProgress?.('Memulihkan pengaturan & bank soal Pre Test / Post Test...', 45);
    const slice = payload.data.testSettings;
    const mergedConfigsByTarget =
      mode === 'overwrite'
        ? slice.testConfigsByTarget || nextSettings.testConfigsByTarget
        : {
            ...(nextSettings.testConfigsByTarget || {}),
            ...(slice.testConfigsByTarget || {}),
          };
    const mergedAccessByTarget =
      mode === 'overwrite'
        ? slice.testAccessByTarget || nextSettings.testAccessByTarget
        : {
            ...(nextSettings.testAccessByTarget || {}),
            ...(slice.testAccessByTarget || {}),
          };

    nextSettings = {
      ...nextSettings,
      ...(slice.preTestSettings ? { preTestSettings: slice.preTestSettings } : {}),
      ...(slice.postTestSettings ? { postTestSettings: slice.postTestSettings } : {}),
      ...(Array.isArray(slice.preTestQuestions) && slice.preTestQuestions.length > 0
        ? { preTestQuestions: slice.preTestQuestions }
        : {}),
      ...(Array.isArray(slice.postTestQuestions) && slice.postTestQuestions.length > 0
        ? { postTestQuestions: slice.postTestQuestions }
        : {}),
      ...(mergedConfigsByTarget ? { testConfigsByTarget: mergedConfigsByTarget } : {}),
      ...(mergedAccessByTarget ? { testAccessByTarget: mergedAccessByTarget } : {}),
      ...(Array.isArray(slice.assignedTasks)
        ? {
            assignedTasks:
              mode === 'overwrite'
                ? slice.assignedTasks
                : [
                    ...(Array.isArray(nextSettings.assignedTasks) ? nextSettings.assignedTasks : []),
                    ...slice.assignedTasks.filter(
                      (incTask: any) =>
                        !(Array.isArray(nextSettings.assignedTasks) ? nextSettings.assignedTasks : []).some(
                          (ex: any) =>
                            ex?.level === incTask?.level && ex?.materiId === incTask?.materiId
                        )
                    ),
                  ],
          }
        : {}),
      testSettingsUpdatedAt: nowIso,
    };

    safeStorageSet('hw_settings', nextSettings);
    if (syncToCloud) {
      try {
        if (onSaveSettings) {
          await onSaveSettings(nextSettings);
        } else {
          await sheetsService.saveSettings(nextSettings);
        }
        sheetsSyncedCount += 1;
      } catch (err: any) {
        warnings.push(`Pengaturan bank soal tersimpan lokal, sync cloud tertunda: ${err?.message || 'Cek koneksi'}`);
      }
    }
    restoredTestSettings = true;
  }

  // 3. Sync restored participant assignments to Firestore & Google Spreadsheet
  if (syncToCloud && changedAppsForSync.length > 0) {
    const total = changedAppsForSync.length;
    for (let i = 0; i < total; i++) {
      const item = changedAppsForSync[i];
      const pct = 50 + Math.round(((i + 1) / total) * 30);
      onProgress?.(
        `Menyinkronkan data penugasan peserta ${i + 1}/${total} ke Firestore & Spreadsheet...`,
        pct
      );

      const appId = String(item.app.id || '').trim();
      if (!appId) continue;

      // 3a. Firestore dual-backup (training_applications)
      if (!isFirestoreQuotaPaused()) {
        try {
          const fsPayload = cleanUndefined({
            id: appId,
            nama: item.app.nama || item.app.namaLengkap || '',
            email: item.app.email || '',
            noKta: item.app.noKta || item.app.nomorKta || '',
            pelatihanAkanDiikuti: item.app.pelatihanAkanDiikuti || '',
            activityId: item.app.activityId || '',
            status: item.app.status || 'approved',
            ...(item.pw1PreChanged
              ? {
                  preTestScore: item.app.preTestScore,
                  preTestData: item.app.preTestData,
                  preTestSubmittedAt: item.app.preTestSubmittedAt,
                }
              : {}),
            ...(item.pw1PostChanged
              ? {
                  postTestScore: item.app.postTestScore,
                  postTestData: item.app.postTestData,
                  postTestSubmittedAt: item.app.postTestSubmittedAt,
                }
              : {}),
            ...(item.pw2Changed ? { tugas: item.app.tugas } : {}),
            updatedAt: nowIso,
          });
          await setDoc(doc(db, 'training_applications', appId), fsPayload, { merge: true });
          firestoreSyncedCount += 1;
        } catch (err: any) {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
            warnings.push(
              'Kuota harian Firestore tercapai; sisa sinkronisasi dilanjutkan ke penyimpanan lokal & Google Spreadsheet.'
            );
          }
        }
      }

      // 3b. Google Spreadsheet reliable non-destructive sync
      try {
        if (item.pw1PreChanged && parseScoreNumber(item.app.preTestScore) !== null) {
          let parsedPreObj: any = {};
          try {
            parsedPreObj =
              typeof item.app.preTestData === 'string'
                ? JSON.parse(item.app.preTestData)
                : item.app.preTestData || {};
          } catch {
            parsedPreObj = {};
          }
          await sheetsService.submitTestSubmission(
            appId,
            {
              ...parsedPreObj,
              testType: 'pre_test',
              score: parseScoreNumber(item.app.preTestScore),
              submittedAt: item.app.preTestSubmittedAt || nowIso,
            },
            item.app
          );
          sheetsSyncedCount += 1;
        }

        if (item.pw1PostChanged && parseScoreNumber(item.app.postTestScore) !== null) {
          let parsedPostObj: any = {};
          try {
            parsedPostObj =
              typeof item.app.postTestData === 'string'
                ? JSON.parse(item.app.postTestData)
                : item.app.postTestData || {};
          } catch {
            parsedPostObj = {};
          }
          await sheetsService.submitTestSubmission(
            appId,
            {
              ...parsedPostObj,
              testType: 'post_test',
              score: parseScoreNumber(item.app.postTestScore),
              submittedAt: item.app.postTestSubmittedAt || nowIso,
            },
            item.app
          );
          sheetsSyncedCount += 1;
        }

        if (item.pw2Changed && item.app.tugas !== undefined) {
          const tugasStr =
            typeof item.app.tugas === 'string' ? item.app.tugas : JSON.stringify(item.app.tugas);
          await sheetsService.updateAssignmentGrade(
            appId,
            tugasStr,
            undefined,
            item.app.remark,
            undefined,
            item.app
          );
          sheetsSyncedCount += 1;
        }
      } catch (err: any) {
        warnings.push(`Sinkronisasi Spreadsheet untuk ${item.app.nama || appId} masuk antrean retry.`);
      }
    }
  }

  // 4. Restore Penilaian Pelatih & Penilaian Pelatihan (PW2 Bagian 5 & 6)
  if (restoreEvaluations) {
    if (payload.data.trainerEvaluations.length > 0) {
      onProgress?.('Memulihkan data Penilaian Pelatih (Bagian 5)...', 86);
      const trRes = await trainerEvaluationService.restoreFromBackup(
        payload.data.trainerEvaluations,
        { syncToCloud }
      );
      restoredTrainerEvals = trRes.restoredCount;
      firestoreSyncedCount += trRes.firestoreSynced;
      sheetsSyncedCount += trRes.sheetsSynced;
    }

    if (payload.data.trainingEvaluations.length > 0) {
      onProgress?.('Memulihkan data Penilaian Pelatihan (Bagian 6)...', 94);
      const tgRes = await trainingEvaluationService.restoreFromBackup(
        payload.data.trainingEvaluations,
        { syncToCloud }
      );
      restoredTrainingEvals = tgRes.restoredCount;
      firestoreSyncedCount += tgRes.firestoreSynced;
      sheetsSyncedCount += tgRes.sheetsSynced;
    }
  }

  clearSheetsCache('trainingApplications');
  onProgress?.('Restore data Penugasan Pelatihan selesai!', 100);

  return {
    updatedParticipants,
    createdParticipants,
    skippedOutOfScope,
    restoredPw1Count,
    restoredPw2Count,
    restoredTestSettings,
    restoredTrainerEvals,
    restoredTrainingEvals,
    firestoreSyncedCount,
    sheetsSyncedCount,
    warnings,
    nextTrainingApps: fullList,
    nextSettings,
  };
}
