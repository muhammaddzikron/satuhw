import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FinanceAuditLog,
  FinanceBill,
  FinanceBundleData,
  FinanceEntityStatus,
  FinanceFeeType,
  FinancePayment,
  FinanceTargetScope,
  FinanceTreasurerContact,
  User,
} from '../types';
import {
  auth,
  db,
  FirestoreErrorInfo,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  markFirestoreQuotaExceeded,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import { fetchSheetsApi, IS_API_VALID, postSheetsApi, updateApiUrlFromStorage } from '../utils/sheetsClient';
import { getKwardaPtmaByCode, getKwardaPtmaMasterList } from '../utils/kwardaPtmaUtils';
import { canManageBendaharaContact, canManageKwardaFinance } from '../utils/authRoles';
import { normalizeWhatsappNumber, parseRupiahInput } from '../utils/keuanganUtils';

const STORAGE_KEY = 'satuhw_kwarda_keuangan_bundle_v1';
const DELETED_TOMBSTONE_KEY = 'satuhw_kwarda_keuangan_deleted_v1';
const PENDING_SYNC_KEY = 'satuhw_kwarda_keuangan_pending_v1';
const SHEETS_QUEUE_KEY = 'satuhw_kwarda_keuangan_sheets_queue_v1';
const FS_MIGRATED_KEY = 'satuhw_kwarda_keuangan_fs_migrated_v1';
const BROADCAST_CHANNEL = 'satuhw_realtime_kwarda_keuangan';

const COL_FEE_TYPES = 'kwarda_keuangan_fee_types';
const COL_BILLS = 'kwarda_keuangan_bills';
const COL_PAYMENTS = 'kwarda_keuangan_payments';
const COL_SETTINGS = 'kwarda_keuangan_settings';
const COL_AUDIT_LOGS = 'kwarda_keuangan_audit_logs';
const TREASURER_DOC_ID = 'treasurer-main';

type FinanceListener = (info?: { forceRefresh?: boolean; source?: 'firestore' | 'sheets' | 'local' }) => void;

interface SubscriberEntry {
  listener: FinanceListener;
  orgCode?: string;
}

interface DeletedTombstones {
  feeTypeIds: Record<string, number>;
  billIds: Record<string, number>;
  paymentIds: Record<string, number>;
}

interface PendingSyncState {
  feeTypeIds: string[];
  billIds: string[];
  paymentIds: string[];
  treasurer: boolean;
  deletedFeeTypeIds: string[];
  deletedBillIds: string[];
  deletedPaymentIds: string[];
}

interface PendingSheetMutation {
  id: string;
  action: string;
  payload: Record<string, any>;
  createdAt: string;
  retries: number;
}

interface BatchOp {
  type: 'set' | 'delete';
  col: string;
  id: string;
  data?: Record<string, unknown>;
}

export interface FinanceSpreadsheetSyncResult {
  bundle: FinanceBundleData;
  sheetsConfigured: boolean;
  sheetsSynced: boolean;
  flushedQueueCount: number;
  pushedToSheetsCount: number;
  pulledToCloudCount: number;
  pendingSheetsQueue: number;
  sheetsMessage?: string;
}

const subscribers = new Map<FinanceListener, SubscriberEntry>();
let broadcastChannel: BroadcastChannel | null = null;
let lastRemoteSyncAt = 0;
let lastSheetsSyncAt = 0;
const pendingFetchByKey = new Map<string, Promise<FinanceBundleData>>();

// Active Firestore realtime listener pool
let activeRealtimeMode: 'none' | 'full' | 'scoped' = 'none';
let activeRealtimeScopeKey = '';
let activeUnsubscribes: Unsubscribe[] = [];
let firestoreHydrated = {
  feeTypes: false,
  bills: false,
  payments: false,
  treasurer: false,
  auditLogs: false,
};
let backfillInProgress = false;
let sheetsPushInProgress = false;
let flushingSheetsQueue = false;
let sheetsQueueTimer: ReturnType<typeof setInterval> | null = null;
let lifecycleListenersRegistered = false;
let lastActiveActor: User | null = null;

function getEmptyBundle(): FinanceBundleData {
  return {
    feeTypes: [],
    bills: [],
    payments: [],
    treasurer: null,
    auditLogs: [],
  };
}

function normalizeOrgCode(raw: unknown): string {
  const s = String(raw || '').replace(/^'/, '').trim();
  if (!s) return '';
  if (/^\d+$/.test(s)) return s.length < 2 ? `0${s}` : s;
  return s;
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(input as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  return input;
}

function isSheetsApiConfigured(): boolean {
  updateApiUrlFromStorage();
  return IS_API_VALID;
}

function logFirestoreError(error: unknown, operationType: OperationType, path: string | null): void {
  if (isFirestoreQuotaError(error)) {
    markFirestoreQuotaExceeded();
    return;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
  console.error('[Keuangan] Firestore Error:', JSON.stringify(errInfo));
}

// Strict validators prevent malformed/empty rows from un-redeployed Apps Script from corrupting valid data
function isValidFeeType(f: any): f is FinanceFeeType {
  if (!f || typeof f !== 'object') return false;
  const id = String(f.id || '').trim();
  const namaIuran = String(f.namaIuran || '').trim();
  return Boolean(id && namaIuran);
}

function isValidBill(b: any): b is FinanceBill {
  if (!b || typeof b !== 'object') return false;
  const id = String(b.id || '').trim();
  const feeTypeId = String(b.feeTypeId || '').trim();
  const orgCode = normalizeOrgCode(b.orgCode);
  return Boolean(id && feeTypeId && orgCode);
}

function isValidPayment(p: any): p is FinancePayment {
  if (!p || typeof p !== 'object') return false;
  const id = String(p.id || '').trim();
  const billId = String(p.billId || '').trim();
  const orgCode = normalizeOrgCode(p.orgCode);
  const nominal = parseRupiahInput(p.nominal);
  return Boolean(id && billId && orgCode && nominal > 0);
}

function isValidTreasurer(t: any): t is FinanceTreasurerContact {
  if (!t || typeof t !== 'object') return false;
  const nama = String(t.namaBendahara || '').trim();
  const wa = normalizeWhatsappNumber(t.noWhatsapp || '');
  return Boolean(nama || wa.length >= 9);
}

function isValidAuditLog(a: any): a is FinanceAuditLog {
  if (!a || typeof a !== 'object') return false;
  return Boolean(String(a.id || '').trim() && String(a.action || '').trim());
}

function sanitizeFeeType(raw: any): FinanceFeeType {
  const now = new Date().toISOString();
  const codes = Array.isArray(raw.targetOrgCodes)
    ? raw.targetOrgCodes.map((c: any) => normalizeOrgCode(c)).filter(Boolean)
    : [];
  return {
    id: clampStr(raw.id, 120),
    namaIuran: clampStr(raw.namaIuran, 200),
    nominalDefault: parseRupiahInput(raw.nominalDefault),
    periode: clampStr(raw.periode, 80),
    tanggalMulai: clampStr(raw.tanggalMulai, 40),
    batasAkhir: clampStr(raw.batasAkhir, 40),
    keterangan: clampStr(raw.keterangan, 1000),
    status: raw.status === 'tidak_aktif' ? 'tidak_aktif' : 'aktif',
    targetScope:
      raw.targetScope === 'kwarda' || raw.targetScope === 'ptma' || raw.targetScope === 'selected'
        ? raw.targetScope
        : 'all',
    targetOrgCodes: codes.slice(0, 100),
    createdBy: clampStr(raw.createdBy || '', 160),
    createdAt: clampStr(raw.createdAt || now, 64),
    updatedAt: clampStr(raw.updatedAt || now, 64),
  };
}

function sanitizeBill(raw: any): FinanceBill {
  const now = new Date().toISOString();
  const orgCode = normalizeOrgCode(raw.orgCode);
  const canonical = getKwardaPtmaByCode(orgCode);
  const history = Array.isArray(raw.adjustmentHistory)
    ? raw.adjustmentHistory.slice(-50).map((h: any) => ({
        oldNominal: parseRupiahInput(h?.oldNominal),
        newNominal: parseRupiahInput(h?.newNominal),
        reason: clampStr(h?.reason || '', 500),
        adjustedBy: clampStr(h?.adjustedBy || '', 160),
        adjustedAt: clampStr(h?.adjustedAt || now, 64),
      }))
    : [];
  return {
    id: clampStr(raw.id, 160),
    feeTypeId: clampStr(raw.feeTypeId, 120),
    orgCode,
    orgName: canonical ? canonical.name : clampStr(raw.orgName, 200),
    orgType: canonical ? canonical.type : raw.orgType === 'Qabilah PTMA' ? 'Qabilah PTMA' : 'Kwarda',
    namaIuran: clampStr(raw.namaIuran, 200),
    periode: clampStr(raw.periode, 80),
    nominalTagihan: parseRupiahInput(raw.nominalTagihan),
    tanggalMulai: clampStr(raw.tanggalMulai, 40),
    batasAkhir: clampStr(raw.batasAkhir, 40),
    keterangan: clampStr(raw.keterangan, 1000),
    statusIuran: raw.statusIuran === 'tidak_aktif' ? 'tidak_aktif' : 'aktif',
    isCustomNominal: Boolean(raw.isCustomNominal),
    adjustmentHistory: history,
    createdBy: clampStr(raw.createdBy || '', 160),
    createdAt: clampStr(raw.createdAt || now, 64),
    updatedAt: clampStr(raw.updatedAt || now, 64),
  };
}

function sanitizePayment(raw: any): FinancePayment {
  const now = new Date().toISOString();
  const orgCode = normalizeOrgCode(raw.orgCode);
  const canonical = getKwardaPtmaByCode(orgCode);
  return {
    id: clampStr(raw.id, 160),
    billId: clampStr(raw.billId, 160),
    feeTypeId: clampStr(raw.feeTypeId, 120),
    orgCode,
    orgName: canonical ? canonical.name : clampStr(raw.orgName, 200),
    namaIuran: clampStr(raw.namaIuran, 200),
    periode: clampStr(raw.periode, 80),
    nominal: parseRupiahInput(raw.nominal),
    tanggalBayar: clampStr(raw.tanggalBayar, 40),
    metodePembayaran: clampStr(raw.metodePembayaran || 'Transfer Bank', 100),
    noReferensi: clampStr(raw.noReferensi || '', 160),
    buktiUrl: clampStr(raw.buktiUrl || '', 1000),
    keterangan: clampStr(raw.keterangan || '', 1000),
    status: raw.status === 'dibatalkan' ? 'dibatalkan' : 'aktif',
    allowOverpayment: Boolean(raw.allowOverpayment),
    cancelReason: clampStr(raw.cancelReason || '', 500),
    cancelledBy: clampStr(raw.cancelledBy || '', 160),
    cancelledAt: clampStr(raw.cancelledAt || '', 64),
    clientRequestId: clampStr(raw.clientRequestId || '', 160),
    recordedBy: clampStr(raw.recordedBy || 'Administrator', 160),
    recordedById: clampStr(raw.recordedById || '', 120),
    recordedByEmail: clampStr(raw.recordedByEmail || '', 160),
    createdAt: clampStr(raw.createdAt || now, 64),
    updatedAt: clampStr(raw.updatedAt || now, 64),
  };
}

function sanitizeTreasurer(raw: any): FinanceTreasurerContact {
  const now = new Date().toISOString();
  return {
    id: clampStr(raw.id || TREASURER_DOC_ID, 80),
    namaBendahara: clampStr(raw.namaBendahara, 160),
    jabatan: clampStr(raw.jabatan || 'Bendahara Kwartir Wilayah', 160),
    noWhatsapp: normalizeWhatsappNumber(raw.noWhatsapp || '').slice(0, 32),
    email: clampStr(raw.email || '', 160),
    fotoUrl: clampStr(raw.fotoUrl || '', 1500),
    keterangan: clampStr(raw.keterangan || '', 1000),
    status: raw.status === 'tidak_aktif' ? 'tidak_aktif' : 'aktif',
    updatedBy: clampStr(raw.updatedBy || '', 160),
    updatedAt: clampStr(raw.updatedAt || now, 64),
  };
}

function sanitizeAuditLog(raw: any): FinanceAuditLog {
  const now = new Date().toISOString();
  return {
    id: clampStr(raw.id, 160),
    entityType:
      raw.entityType === 'fee_type' ||
      raw.entityType === 'bill' ||
      raw.entityType === 'payment' ||
      raw.entityType === 'treasurer'
        ? raw.entityType
        : 'payment',
    entityId: clampStr(raw.entityId, 160),
    orgCode: raw.orgCode ? normalizeOrgCode(raw.orgCode) : '',
    action: clampStr(raw.action, 80),
    summary: clampStr(raw.summary, 600),
    reason: clampStr(raw.reason || '', 500),
    beforeJson: clampStr(raw.beforeJson || '', 4000),
    afterJson: clampStr(raw.afterJson || '', 4000),
    actorId: clampStr(raw.actorId || '', 120),
    actorName: clampStr(raw.actorName || 'Administrator', 160),
    actorEmail: clampStr(raw.actorEmail || '', 160),
    actorRole: clampStr(raw.actorRole || '', 80),
    createdAt: clampStr(raw.createdAt || now, 64),
  };
}

function normalizeBundleOrgNames(bundle: FinanceBundleData): FinanceBundleData {
  return {
    feeTypes: (bundle.feeTypes || []).filter(isValidFeeType).map(sanitizeFeeType),
    bills: (bundle.bills || []).filter(isValidBill).map(sanitizeBill),
    payments: (bundle.payments || []).filter(isValidPayment).map(sanitizePayment),
    treasurer: bundle.treasurer && isValidTreasurer(bundle.treasurer) ? sanitizeTreasurer(bundle.treasurer) : null,
    auditLogs: (bundle.auditLogs || []).filter(isValidAuditLog).map(sanitizeAuditLog),
  };
}

function readTombstones(): DeletedTombstones {
  try {
    const raw = localStorage.getItem(DELETED_TOMBSTONE_KEY);
    if (!raw) return { feeTypeIds: {}, billIds: {}, paymentIds: {} };
    const parsed = JSON.parse(raw);
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const feeTypeIds: Record<string, number> = {};
    const billIds: Record<string, number> = {};
    const paymentIds: Record<string, number> = {};
    Object.entries(parsed?.feeTypeIds || {}).forEach(([k, v]) => {
      if (Number(v) > cutoff) feeTypeIds[k] = Number(v);
    });
    Object.entries(parsed?.billIds || {}).forEach(([k, v]) => {
      if (Number(v) > cutoff) billIds[k] = Number(v);
    });
    Object.entries(parsed?.paymentIds || {}).forEach(([k, v]) => {
      if (Number(v) > cutoff) paymentIds[k] = Number(v);
    });
    return { feeTypeIds, billIds, paymentIds };
  } catch {
    return { feeTypeIds: {}, billIds: {}, paymentIds: {} };
  }
}

function writeTombstones(t: DeletedTombstones): void {
  try {
    localStorage.setItem(DELETED_TOMBSTONE_KEY, JSON.stringify(t));
  } catch {
    // Ignore storage errors
  }
}

function recordDeletedTombstones(feeTypeId: string, billIds: string[], paymentIds: string[] = []): void {
  const t = readTombstones();
  const now = Date.now();
  t.feeTypeIds[feeTypeId] = now;
  billIds.forEach((id) => {
    t.billIds[id] = now;
  });
  paymentIds.forEach((id) => {
    t.paymentIds[id] = now;
  });
  writeTombstones(t);
}

function clearDeletedTombstone(feeTypeId: string, billIds: string[] = [], paymentIds: string[] = []): void {
  const t = readTombstones();
  let changed = false;
  if (t.feeTypeIds[feeTypeId]) {
    delete t.feeTypeIds[feeTypeId];
    changed = true;
  }
  billIds.forEach((id) => {
    if (t.billIds[id]) {
      delete t.billIds[id];
      changed = true;
    }
  });
  paymentIds.forEach((id) => {
    if (t.paymentIds[id]) {
      delete t.paymentIds[id];
      changed = true;
    }
  });
  if (changed) writeTombstones(t);
}

function readPendingSync(): PendingSyncState {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) {
      return {
        feeTypeIds: [],
        billIds: [],
        paymentIds: [],
        treasurer: false,
        deletedFeeTypeIds: [],
        deletedBillIds: [],
        deletedPaymentIds: [],
      };
    }
    const parsed = JSON.parse(raw);
    return {
      feeTypeIds: Array.isArray(parsed.feeTypeIds) ? parsed.feeTypeIds : [],
      billIds: Array.isArray(parsed.billIds) ? parsed.billIds : [],
      paymentIds: Array.isArray(parsed.paymentIds) ? parsed.paymentIds : [],
      treasurer: Boolean(parsed.treasurer),
      deletedFeeTypeIds: Array.isArray(parsed.deletedFeeTypeIds) ? parsed.deletedFeeTypeIds : [],
      deletedBillIds: Array.isArray(parsed.deletedBillIds) ? parsed.deletedBillIds : [],
      deletedPaymentIds: Array.isArray(parsed.deletedPaymentIds) ? parsed.deletedPaymentIds : [],
    };
  } catch {
    return {
      feeTypeIds: [],
      billIds: [],
      paymentIds: [],
      treasurer: false,
      deletedFeeTypeIds: [],
      deletedBillIds: [],
      deletedPaymentIds: [],
    };
  }
}

function writePendingSync(state: PendingSyncState): void {
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

function markPending(patch: Partial<PendingSyncState>): void {
  const cur = readPendingSync();
  const mergeUnique = (a: string[], b?: string[]) => Array.from(new Set([...a, ...(b || [])]));
  writePendingSync({
    feeTypeIds: mergeUnique(cur.feeTypeIds, patch.feeTypeIds),
    billIds: mergeUnique(cur.billIds, patch.billIds),
    paymentIds: mergeUnique(cur.paymentIds, patch.paymentIds),
    treasurer: cur.treasurer || Boolean(patch.treasurer),
    deletedFeeTypeIds: mergeUnique(cur.deletedFeeTypeIds, patch.deletedFeeTypeIds),
    deletedBillIds: mergeUnique(cur.deletedBillIds, patch.deletedBillIds),
    deletedPaymentIds: mergeUnique(cur.deletedPaymentIds, patch.deletedPaymentIds),
  });
}

function clearPending(patch: Partial<PendingSyncState>): void {
  const cur = readPendingSync();
  const removeSet = (a: string[], rem?: string[]) => {
    if (!rem || rem.length === 0) return a;
    const set = new Set(rem);
    return a.filter((x) => !set.has(x));
  };
  writePendingSync({
    feeTypeIds: removeSet(cur.feeTypeIds, patch.feeTypeIds),
    billIds: removeSet(cur.billIds, patch.billIds),
    paymentIds: removeSet(cur.paymentIds, patch.paymentIds),
    treasurer: patch.treasurer ? false : cur.treasurer,
    deletedFeeTypeIds: removeSet(cur.deletedFeeTypeIds, patch.deletedFeeTypeIds),
    deletedBillIds: removeSet(cur.deletedBillIds, patch.deletedBillIds),
    deletedPaymentIds: removeSet(cur.deletedPaymentIds, patch.deletedPaymentIds),
  });
}

function hasAnyPendingSync(): boolean {
  const p = readPendingSync();
  return (
    p.feeTypeIds.length > 0 ||
    p.billIds.length > 0 ||
    p.paymentIds.length > 0 ||
    p.treasurer ||
    p.deletedFeeTypeIds.length > 0 ||
    p.deletedBillIds.length > 0 ||
    p.deletedPaymentIds.length > 0
  );
}

// Persistent Google Spreadsheet Retry Queue
function readSheetsQueue(): PendingSheetMutation[] {
  try {
    const raw = localStorage.getItem(SHEETS_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSheetsQueue(items: PendingSheetMutation[]): void {
  try {
    const trimmed = items.slice(-150);
    localStorage.setItem(SHEETS_QUEUE_KEY, JSON.stringify(trimmed));
    manageSheetsQueueTimer(trimmed.length > 0);
  } catch {
    // Ignore storage errors
  }
}

function enqueueSheetsMutation(action: string, payload: Record<string, any>): void {
  const cur = readSheetsQueue();
  const sig = JSON.stringify({ action, payload });
  const deduped = cur.filter((q) => JSON.stringify({ action: q.action, payload: q.payload }) !== sig);
  deduped.push({
    id: `SHQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    action,
    payload,
    createdAt: new Date().toISOString(),
    retries: 0,
  });
  writeSheetsQueue(deduped);
}

function manageSheetsQueueTimer(hasItems: boolean): void {
  if (typeof window === 'undefined') return;
  if (hasItems && !sheetsQueueTimer) {
    sheetsQueueTimer = setInterval(() => {
      if (readSheetsQueue().length === 0) {
        manageSheetsQueueTimer(false);
        return;
      }
      if (navigator.onLine && isSheetsApiConfigured()) {
        void flushSheetsQueue();
      }
    }, 20000);
  } else if (!hasItems && sheetsQueueTimer) {
    clearInterval(sheetsQueueTimer);
    sheetsQueueTimer = null;
  }
}

/**
 * Posts a Keuangan mutation to Google Spreadsheet in real time with automatic retry backoff
 * and persistent offline queue fallback so no Spreadsheet update is ever dropped.
 */
async function postFinanceSheetActionWithRetry(
  action: string,
  payload: Record<string, any>,
  timeoutMs = 24000,
  maxRetries = 3
): Promise<{ saved: boolean; errorMessage?: string; notConfigured?: boolean }> {
  if (!isSheetsApiConfigured()) {
    enqueueSheetsMutation(action, payload);
    return { saved: false, notConfigured: true, errorMessage: 'URL Google Spreadsheet belum dikonfigurasi.' };
  }

  let attempt = 0;
  let lastMsg = '';
  while (attempt < maxRetries) {
    try {
      const res = await postSheetsApi({ action, ...payload }, timeoutMs);
      if (res && res.status !== 'local' && !res.error) {
        lastSheetsSyncAt = Date.now();
        return { saved: true };
      }
      if (res && res.error) {
        lastMsg = String(res.error);
        const low = lastMsg.toLowerCase();
        if (low.includes('akses ditolak') || low.includes('action not found') || low.includes('belum tersedia')) {
          break;
        }
      }
    } catch (err: any) {
      lastMsg = err?.message ? String(err.message) : 'Koneksi ke Google Spreadsheet gagal.';
      const low = lastMsg.toLowerCase();
      if (low.includes('action not found') || low.includes('belum tersedia') || low.includes('akses ditolak')) {
        break;
      }
    }
    attempt += 1;
    if (attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }

  enqueueSheetsMutation(action, payload);
  console.warn(`[Keuangan] Queued Spreadsheet sync (${action}):`, lastMsg);
  return { saved: false, errorMessage: lastMsg || 'Sinkronisasi ke Spreadsheet tertunda dan masuk antrean otomatis.' };
}

async function flushSheetsQueue(): Promise<number> {
  if (flushingSheetsQueue || !isSheetsApiConfigured()) return 0;
  const queue = readSheetsQueue();
  if (queue.length === 0) {
    manageSheetsQueueTimer(false);
    return 0;
  }

  flushingSheetsQueue = true;
  let flushed = 0;
  const remaining: PendingSheetMutation[] = [];
  try {
    for (const item of queue) {
      try {
        const res = await postSheetsApi({ action: item.action, ...item.payload }, 24000);
        if (res && res.status !== 'local' && !res.error) {
          flushed += 1;
          lastSheetsSyncAt = Date.now();
        } else {
          remaining.push({ ...item, retries: item.retries + 1 });
        }
      } catch {
        remaining.push({ ...item, retries: item.retries + 1 });
      }
    }
    writeSheetsQueue(remaining);
  } finally {
    flushingSheetsQueue = false;
  }
  return flushed;
}

function readLocalBundle(): FinanceBundleData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getEmptyBundle();
    const parsed = JSON.parse(raw);
    return normalizeBundleOrgNames({
      feeTypes: Array.isArray(parsed.feeTypes) ? parsed.feeTypes : [],
      bills: Array.isArray(parsed.bills) ? parsed.bills : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      treasurer: parsed.treasurer && typeof parsed.treasurer === 'object' ? parsed.treasurer : null,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    });
  } catch {
    return getEmptyBundle();
  }
}

function writeLocalBundle(bundle: FinanceBundleData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch (err) {
    console.warn('[Keuangan] Failed writing local cache:', err);
  }
}

function recordTimestamp(item: { updatedAt?: string; createdAt?: string }): number {
  const raw = item.updatedAt || item.createdAt || '';
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

function mergeById<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  primary: T[],
  secondary: T[],
  deletedIds?: Set<string>
): T[] {
  const map = new Map<string, T>();
  secondary.forEach((item) => {
    if (!item?.id) return;
    if (deletedIds?.has(item.id)) return;
    map.set(item.id, item);
  });
  primary.forEach((item) => {
    if (!item?.id) return;
    if (deletedIds?.has(item.id)) return;
    const existing = map.get(item.id);
    if (!existing || recordTimestamp(item) >= recordTimestamp(existing)) {
      map.set(item.id, item);
    }
  });
  return Array.from(map.values());
}

function sortBundleStable(bundle: FinanceBundleData): FinanceBundleData {
  return {
    feeTypes: [...bundle.feeTypes].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    ),
    bills: [...bundle.bills],
    payments: [...bundle.payments].sort((a, b) =>
      String(b.createdAt || b.tanggalBayar || '').localeCompare(String(a.createdAt || a.tanggalBayar || ''))
    ),
    treasurer: bundle.treasurer,
    auditLogs: [...bundle.auditLogs]
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 500),
  };
}

/**
 * Non-destructive merge: NEVER wipes valid records when remote returns empty or partial arrays.
 */
function mergeBundlesNonDestructive(local: FinanceBundleData, remote: FinanceBundleData): FinanceBundleData {
  const cleanLocal = normalizeBundleOrgNames(local);
  const cleanRemote = normalizeBundleOrgNames(remote);
  const tombstones = readTombstones();
  const deletedFeeIds = new Set(Object.keys(tombstones.feeTypeIds));
  const deletedBillIds = new Set(Object.keys(tombstones.billIds));
  const deletedPaymentIds = new Set(Object.keys(tombstones.paymentIds));

  const pickTreasurer = (): FinanceTreasurerContact | null => {
    if (cleanRemote.treasurer && cleanLocal.treasurer) {
      return recordTimestamp(cleanRemote.treasurer) >= recordTimestamp(cleanLocal.treasurer)
        ? cleanRemote.treasurer
        : cleanLocal.treasurer;
    }
    return cleanRemote.treasurer || cleanLocal.treasurer;
  };

  return sortBundleStable({
    feeTypes: mergeById(cleanRemote.feeTypes, cleanLocal.feeTypes, deletedFeeIds),
    bills: mergeById(cleanRemote.bills, cleanLocal.bills, deletedBillIds),
    payments: mergeById(cleanRemote.payments, cleanLocal.payments, deletedPaymentIds),
    treasurer: pickTreasurer(),
    auditLogs: mergeById(cleanRemote.auditLogs, cleanLocal.auditLogs),
  });
}

function initBroadcast() {
  if (typeof window === 'undefined') return;
  if (!broadcastChannel && 'BroadcastChannel' in window) {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL);
      broadcastChannel.onmessage = (evt) => {
        notifyListeners({ forceRefresh: Boolean(evt?.data?.forceRefresh), source: 'local' });
      };
    } catch {
      // Ignore if BroadcastChannel unsupported
    }
  }
}

if (typeof window !== 'undefined') {
  initBroadcast();
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      notifyListeners({ forceRefresh: false, source: 'local' });
    }
  });
}

function notifyListeners(info?: { forceRefresh?: boolean; source?: 'firestore' | 'sheets' | 'local' }) {
  subscribers.forEach((entry) => {
    try {
      entry.listener(info);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function broadcastChange(forceRefresh = false, source: 'firestore' | 'sheets' | 'local' = 'local') {
  notifyListeners({ forceRefresh, source });
  try {
    broadcastChannel?.postMessage({ type: 'FINANCE_UPDATED', forceRefresh, ts: Date.now() });
  } catch {
    // Ignore
  }
}

function buildActorPayload(actor: User | null) {
  const roleSet = new Set<string>();
  if (actor?.role) roleSet.add(String(actor.role).trim().toLowerCase());
  if (actor?.activeRole) roleSet.add(String(actor.activeRole).trim().toLowerCase());
  if (Array.isArray(actor?.roles)) {
    actor.roles.forEach((r) => {
      const clean = String(r || '').trim().toLowerCase();
      if (clean) roleSet.add(clean);
    });
  }
  return {
    actorId: actor?.id || actor?.uid || '',
    actorName: actor?.namaLengkap || actor?.nama || actor?.email || 'Administrator',
    actorEmail: actor?.email || '',
    actorRole: actor?.role || actor?.activeRole || '',
    actorRoles: Array.from(roleSet),
    actorAdminType: (actor as any)?.adminType || '',
  };
}

function resolveTargetEntities(scope: FinanceTargetScope, selectedCodes: string[]) {
  const master = getKwardaPtmaMasterList();
  if (scope === 'all') return master;
  if (scope === 'kwarda') return master.filter((m) => m.type === 'Kwarda');
  if (scope === 'ptma') return master.filter((m) => m.type === 'Qabilah PTMA');
  const codeSet = new Set(selectedCodes.map((c) => normalizeOrgCode(c)));
  return master.filter((m) => codeSet.has(m.code));
}

function appendLocalAudit(
  bundle: FinanceBundleData,
  actor: User | null,
  entry: Omit<FinanceAuditLog, 'id' | 'actorId' | 'actorName' | 'actorEmail' | 'actorRole' | 'createdAt'>
): FinanceAuditLog {
  const act = buildActorPayload(actor);
  const log: FinanceAuditLog = sanitizeAuditLog({
    id: `AUD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    ...entry,
    actorId: act.actorId,
    actorName: act.actorName,
    actorEmail: act.actorEmail,
    actorRole: act.actorRole,
    createdAt: new Date().toISOString(),
  });
  bundle.auditLogs = [log, ...bundle.auditLogs].slice(0, 500);
  return log;
}

async function commitFirestoreOps(ops: BatchOp[]): Promise<void> {
  if (ops.length === 0) return;
  if (isFirestoreQuotaPaused()) {
    throw new Error('FIRESTORE_QUOTA_EXCEEDED');
  }
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      const ref = doc(db, op.col, op.id);
      if (op.type === 'delete') {
        batch.delete(ref);
      } else {
        batch.set(ref, stripUndefinedDeep(op.data || {}), { merge: true });
      }
    });
    try {
      await batch.commit();
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, chunk[0]?.col || COL_BILLS);
      throw err;
    }
  }
}

async function fetchBundleFromFirestore(orgCode?: string): Promise<FinanceBundleData | null> {
  if (isFirestoreQuotaPaused()) return null;
  const normCode = orgCode ? normalizeOrgCode(orgCode) : '';
  try {
    const feeQ = query(collection(db, COL_FEE_TYPES), limit(200));
    const billsQ = normCode
      ? query(collection(db, COL_BILLS), where('orgCode', '==', normCode), limit(300))
      : query(collection(db, COL_BILLS), limit(3000));
    const payQ = normCode
      ? query(collection(db, COL_PAYMENTS), where('orgCode', '==', normCode), limit(300))
      : query(collection(db, COL_PAYMENTS), limit(3000));
    const trRef = doc(db, COL_SETTINGS, TREASURER_DOC_ID);
    const auditQ = !normCode
      ? query(collection(db, COL_AUDIT_LOGS), orderBy('createdAt', 'desc'), limit(200))
      : null;

    const [feeSnap, billSnap, paySnap, trSnap, auditSnap] = await Promise.all([
      getDocs(feeQ),
      getDocs(billsQ),
      getDocs(payQ),
      getDoc(trRef),
      auditQ ? getDocs(auditQ) : Promise.resolve(null),
    ]);

    const feeTypes = feeSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(isValidFeeType)
      .map(sanitizeFeeType);
    const bills = billSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(isValidBill)
      .map(sanitizeBill);
    const payments = paySnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(isValidPayment)
      .map(sanitizePayment);
    const rawTr = trSnap.exists() ? { id: trSnap.id, ...trSnap.data() } : null;
    const treasurer = rawTr && isValidTreasurer(rawTr) ? sanitizeTreasurer(rawTr) : null;
    const auditLogs = auditSnap
      ? auditSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter(isValidAuditLog)
          .map(sanitizeAuditLog)
      : [];

    return sortBundleStable({ feeTypes, bills, payments, treasurer, auditLogs });
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, COL_BILLS);
    return null;
  }
}

async function fetchBundleFromSheets(orgCode?: string, actor?: User | null): Promise<FinanceBundleData | null> {
  if (!isSheetsApiConfigured()) return null;
  try {
    const act = buildActorPayload(actor || null);
    const params: Record<string, string> = {};
    if (orgCode) params.orgCode = normalizeOrgCode(orgCode);
    if (act.actorEmail) params.actorEmail = act.actorEmail;
    if (act.actorId) params.actorId = act.actorId;
    if (act.actorRole) params.actorRole = act.actorRole;
    if (act.actorAdminType) params.actorAdminType = act.actorAdminType;

    const remote = await fetchSheetsApi('getFinanceBundle', params, 18000);
    if (!remote || typeof remote !== 'object' || remote.error) return null;

    lastSheetsSyncAt = Date.now();
    const feeTypes = (Array.isArray(remote.feeTypes) ? remote.feeTypes : [])
      .filter(isValidFeeType)
      .map(sanitizeFeeType);
    const bills = (Array.isArray(remote.bills) ? remote.bills : [])
      .filter(isValidBill)
      .map(sanitizeBill);
    const payments = (Array.isArray(remote.payments) ? remote.payments : [])
      .filter(isValidPayment)
      .map(sanitizePayment);
    const treasurer = remote.treasurer && isValidTreasurer(remote.treasurer) ? sanitizeTreasurer(remote.treasurer) : null;
    const auditLogs = (Array.isArray(remote.auditLogs) ? remote.auditLogs : [])
      .filter(isValidAuditLog)
      .map(sanitizeAuditLog);

    return sortBundleStable({ feeTypes, bills, payments, treasurer, auditLogs });
  } catch (err) {
    console.warn('[Keuangan] Sheets fetch failed:', err);
    return null;
  }
}

/**
 * Automatically pushes any valid records present in `sourceBundle` (e.g. legacy localStorage or Google Sheets)
 * that are missing or newer than `firestoreBundle` into Firestore, so data becomes live across all devices.
 */
async function backfillMissingToFirestore(
  sourceBundle: FinanceBundleData,
  firestoreBundle: FinanceBundleData
): Promise<number> {
  if (backfillInProgress || isFirestoreQuotaPaused()) return 0;
  backfillInProgress = true;
  try {
    const tombstones = readTombstones();
    const deletedFees = new Set(Object.keys(tombstones.feeTypeIds));
    const deletedBills = new Set(Object.keys(tombstones.billIds));
    const deletedPayments = new Set(Object.keys(tombstones.paymentIds));

    const fsFeeMap = new Map(firestoreBundle.feeTypes.map((f) => [f.id, f]));
    const fsBillMap = new Map(firestoreBundle.bills.map((b) => [b.id, b]));
    const fsPayMap = new Map(firestoreBundle.payments.map((p) => [p.id, p]));

    const ops: BatchOp[] = [];
    sourceBundle.feeTypes.forEach((f) => {
      if (!isValidFeeType(f) || deletedFees.has(f.id)) return;
      const existing = fsFeeMap.get(f.id);
      if (!existing || recordTimestamp(f) > recordTimestamp(existing)) {
        ops.push({ type: 'set', col: COL_FEE_TYPES, id: f.id, data: sanitizeFeeType(f) as unknown as Record<string, unknown> });
      }
    });
    sourceBundle.bills.forEach((b) => {
      if (!isValidBill(b) || deletedBills.has(b.id)) return;
      const existing = fsBillMap.get(b.id);
      if (!existing || recordTimestamp(b) > recordTimestamp(existing)) {
        ops.push({ type: 'set', col: COL_BILLS, id: b.id, data: sanitizeBill(b) as unknown as Record<string, unknown> });
      }
    });
    sourceBundle.payments.forEach((p) => {
      if (!isValidPayment(p) || deletedPayments.has(p.id)) return;
      const existing = fsPayMap.get(p.id);
      if (!existing || recordTimestamp(p) > recordTimestamp(existing)) {
        ops.push({ type: 'set', col: COL_PAYMENTS, id: p.id, data: sanitizePayment(p) as unknown as Record<string, unknown> });
      }
    });
    if (
      sourceBundle.treasurer &&
      isValidTreasurer(sourceBundle.treasurer) &&
      (!firestoreBundle.treasurer || recordTimestamp(sourceBundle.treasurer) > recordTimestamp(firestoreBundle.treasurer))
    ) {
      ops.push({
        type: 'set',
        col: COL_SETTINGS,
        id: TREASURER_DOC_ID,
        data: sanitizeTreasurer(sourceBundle.treasurer) as unknown as Record<string, unknown>,
      });
    }

    if (ops.length > 0) {
      await commitFirestoreOps(ops);
    }
    return ops.length;
  } catch (err) {
    console.warn('[Keuangan] Backfill to Firestore deferred:', err);
    return 0;
  } finally {
    backfillInProgress = false;
  }
}

/**
 * Bidirectional sync: pushes any valid records in `sourceBundle` (Firestore / local)
 * that are missing or newer than `sheetsBundle` into Google Spreadsheet in a single fast batch.
 * Gracefully falls back to individual endpoints if `syncFinanceBundle` is not yet deployed.
 */
async function pushMissingToSpreadsheet(
  sourceBundle: FinanceBundleData,
  sheetsBundle: FinanceBundleData | null,
  actor: User | null
): Promise<{ pushedCount: number; synced: boolean; errorMessage?: string }> {
  if (!isSheetsApiConfigured()) {
    return { pushedCount: 0, synced: false, errorMessage: 'URL Google Spreadsheet belum diatur.' };
  }
  if (!canManageKwardaFinance(actor)) {
    return { pushedCount: 0, synced: true };
  }
  if (sheetsPushInProgress) {
    return { pushedCount: 0, synced: true };
  }

  sheetsPushInProgress = true;
  try {
    const shFeeMap = new Map((sheetsBundle?.feeTypes || []).map((f) => [f.id, f]));
    const shBillMap = new Map((sheetsBundle?.bills || []).map((b) => [b.id, b]));
    const shPayMap = new Map((sheetsBundle?.payments || []).map((p) => [p.id, p]));
    const shTr = sheetsBundle?.treasurer || null;

    const feeTypesToPush = sourceBundle.feeTypes.filter((f) => {
      const ex = shFeeMap.get(f.id);
      return !ex || recordTimestamp(f) > recordTimestamp(ex);
    });
    const billsToPush = sourceBundle.bills.filter((b) => {
      const ex = shBillMap.get(b.id);
      return !ex || recordTimestamp(b) > recordTimestamp(ex);
    });
    const paymentsToPush = sourceBundle.payments.filter((p) => {
      const ex = shPayMap.get(p.id);
      return !ex || recordTimestamp(p) > recordTimestamp(ex);
    });
    const treasurerToPush =
      sourceBundle.treasurer &&
      isValidTreasurer(sourceBundle.treasurer) &&
      (!shTr || recordTimestamp(sourceBundle.treasurer) > recordTimestamp(shTr))
        ? sourceBundle.treasurer
        : null;

    const totalDiff =
      feeTypesToPush.length +
      billsToPush.length +
      paymentsToPush.length +
      (treasurerToPush ? 1 : 0);

    if (totalDiff === 0) {
      return { pushedCount: 0, synced: true };
    }

    const act = buildActorPayload(actor);

    // Primary fast path: single batch syncFinanceBundle endpoint
    try {
      const res = await postSheetsApi(
        {
          action: 'syncFinanceBundle',
          feeTypes: feeTypesToPush,
          bills: billsToPush,
          payments: paymentsToPush,
          treasurer: treasurerToPush,
          auditLogs: sourceBundle.auditLogs.slice(0, 40),
          actor: act,
        },
        30000
      );
      if (res && res.status !== 'local' && !res.error) {
        lastSheetsSyncAt = Date.now();
        return { pushedCount: totalDiff, synced: true };
      }
    } catch (batchErr: any) {
      const msg = String(batchErr?.message || '');
      const isActionMissing =
        msg.toLowerCase().includes('action not found') || msg.toLowerCase().includes('belum tersedia');
      if (!isActionMissing) {
        return { pushedCount: 0, synced: false, errorMessage: msg || 'Gagal mengirim data ke Spreadsheet.' };
      }

      // Graceful fallback for older deployed Code.gs without syncFinanceBundle
      let fallbackPushed = 0;
      for (const ft of feeTypesToPush) {
        const targets = resolveTargetEntities(ft.targetScope, ft.targetOrgCodes).map((e) => ({
          code: e.code,
          name: e.name,
          type: e.type,
        }));
        try {
          await postSheetsApi(
            { action: 'saveFinanceFeeType', feeType: ft, targetEntities: targets, actor: act },
            28000
          );
          fallbackPushed++;
        } catch {
          // Continue pushing remaining records
        }
      }
      for (const b of billsToPush) {
        if (b.isCustomNominal) {
          try {
            await postSheetsApi({ action: 'saveFinanceBill', bill: b, reason: 'Sinkronisasi ke Spreadsheet', actor: act }, 20000);
            fallbackPushed++;
          } catch {
            // Continue
          }
        }
      }
      for (const p of paymentsToPush) {
        try {
          await postSheetsApi({ action: 'recordFinancePayment', payment: p, actor: act }, 20000);
          fallbackPushed++;
        } catch {
          // Continue
        }
      }
      if (treasurerToPush) {
        try {
          await postSheetsApi({ action: 'saveFinanceTreasurer', treasurer: treasurerToPush, actor: act }, 20000);
          fallbackPushed++;
        } catch {
          // Continue
        }
      }
      return {
        pushedCount: fallbackPushed,
        synced: fallbackPushed > 0,
        errorMessage:
          fallbackPushed === 0
            ? 'Silakan deploy ulang Code.gs terbaru agar sinkronisasi batch Spreadsheet aktif.'
            : undefined,
      };
    }

    return { pushedCount: 0, synced: false, errorMessage: 'Sinkronisasi ke Spreadsheet tidak mengembalikan konfirmasi.' };
  } finally {
    sheetsPushInProgress = false;
  }
}

async function flushPendingSyncToFirestore(): Promise<void> {
  if (!hasAnyPendingSync() || isFirestoreQuotaPaused()) return;
  const pending = readPendingSync();
  const local = readLocalBundle();
  const ops: BatchOp[] = [];

  const feeSet = new Set(pending.feeTypeIds);
  const billSet = new Set(pending.billIds);
  const paySet = new Set(pending.paymentIds);

  local.feeTypes.forEach((f) => {
    if (feeSet.has(f.id)) {
      ops.push({ type: 'set', col: COL_FEE_TYPES, id: f.id, data: sanitizeFeeType(f) as unknown as Record<string, unknown> });
    }
  });
  local.bills.forEach((b) => {
    if (billSet.has(b.id)) {
      ops.push({ type: 'set', col: COL_BILLS, id: b.id, data: sanitizeBill(b) as unknown as Record<string, unknown> });
    }
  });
  local.payments.forEach((p) => {
    if (paySet.has(p.id)) {
      ops.push({ type: 'set', col: COL_PAYMENTS, id: p.id, data: sanitizePayment(p) as unknown as Record<string, unknown> });
    }
  });
  if (pending.treasurer && local.treasurer && isValidTreasurer(local.treasurer)) {
    ops.push({
      type: 'set',
      col: COL_SETTINGS,
      id: TREASURER_DOC_ID,
      data: sanitizeTreasurer(local.treasurer) as unknown as Record<string, unknown>,
    });
  }
  pending.deletedFeeTypeIds.forEach((id) => {
    ops.push({ type: 'delete', col: COL_FEE_TYPES, id });
  });
  pending.deletedBillIds.forEach((id) => {
    ops.push({ type: 'delete', col: COL_BILLS, id });
  });
  pending.deletedPaymentIds.forEach((id) => {
    ops.push({ type: 'delete', col: COL_PAYMENTS, id });
  });

  if (ops.length === 0) {
    clearPending(pending);
    return;
  }

  try {
    await commitFirestoreOps(ops);
    clearPending(pending);
  } catch {
    // Keep pending for next retry
  }
}

function applyAuthoritativeCollectionUpdate(
  kind: 'feeTypes' | 'bills' | 'payments' | 'treasurer' | 'auditLogs',
  payload: any,
  scopedOrgCode?: string
) {
  const cur = readLocalBundle();
  const pending = readPendingSync();
  const pendingFeeSet = new Set(pending.feeTypeIds);
  const pendingBillSet = new Set(pending.billIds);
  const pendingPaySet = new Set(pending.paymentIds);
  const deletedFeeSet = new Set(pending.deletedFeeTypeIds);
  const deletedBillSet = new Set(pending.deletedBillIds);
  const deletedPaySet = new Set(pending.deletedPaymentIds);

  const isMigrated = (() => {
    try {
      return localStorage.getItem(FS_MIGRATED_KEY) === '1';
    } catch {
      return true;
    }
  })();

  if (kind === 'feeTypes') {
    const incoming: FinanceFeeType[] = (payload as any[]).filter(isValidFeeType).map(sanitizeFeeType);
    const filteredIncoming = incoming.filter((f) => !deletedFeeSet.has(f.id));
    if (!isMigrated && cur.feeTypes.length > 0 && filteredIncoming.length === 0) {
      return;
    }
    const unsyncedLocal = cur.feeTypes.filter((f) => pendingFeeSet.has(f.id));
    cur.feeTypes = mergeById(unsyncedLocal, filteredIncoming, deletedFeeSet);
    firestoreHydrated.feeTypes = true;
  } else if (kind === 'bills') {
    const incoming: FinanceBill[] = (payload as any[]).filter(isValidBill).map(sanitizeBill);
    const filteredIncoming = incoming.filter((b) => !deletedBillSet.has(b.id));
    if (!isMigrated && cur.bills.length > 0 && filteredIncoming.length === 0) {
      return;
    }
    if (scopedOrgCode) {
      const otherOrgs = cur.bills.filter((b) => normalizeOrgCode(b.orgCode) !== scopedOrgCode);
      const unsyncedOwn = cur.bills.filter(
        (b) => normalizeOrgCode(b.orgCode) === scopedOrgCode && pendingBillSet.has(b.id)
      );
      cur.bills = [...otherOrgs, ...mergeById(unsyncedOwn, filteredIncoming, deletedBillSet)];
    } else {
      const unsyncedLocal = cur.bills.filter((b) => pendingBillSet.has(b.id));
      cur.bills = mergeById(unsyncedLocal, filteredIncoming, deletedBillSet);
    }
    firestoreHydrated.bills = true;
  } else if (kind === 'payments') {
    const incoming: FinancePayment[] = (payload as any[]).filter(isValidPayment).map(sanitizePayment);
    const filteredIncoming = incoming.filter((p) => !deletedPaySet.has(p.id));
    if (!isMigrated && cur.payments.length > 0 && filteredIncoming.length === 0) {
      return;
    }
    if (scopedOrgCode) {
      const otherOrgs = cur.payments.filter((p) => normalizeOrgCode(p.orgCode) !== scopedOrgCode);
      const unsyncedOwn = cur.payments.filter(
        (p) => normalizeOrgCode(p.orgCode) === scopedOrgCode && pendingPaySet.has(p.id)
      );
      cur.payments = [...otherOrgs, ...mergeById(unsyncedOwn, filteredIncoming, deletedPaySet)];
    } else {
      const unsyncedLocal = cur.payments.filter((p) => pendingPaySet.has(p.id));
      cur.payments = mergeById(unsyncedLocal, filteredIncoming, deletedPaySet);
    }
    firestoreHydrated.payments = true;
  } else if (kind === 'treasurer') {
    const incoming = payload && isValidTreasurer(payload) ? sanitizeTreasurer(payload) : null;
    if (!isMigrated && cur.treasurer && !incoming) {
      return;
    }
    if (!pending.treasurer) {
      cur.treasurer = incoming;
    }
    firestoreHydrated.treasurer = true;
  } else if (kind === 'auditLogs') {
    const incoming: FinanceAuditLog[] = (payload as any[]).filter(isValidAuditLog).map(sanitizeAuditLog);
    cur.auditLogs = mergeById(incoming, cur.auditLogs).slice(0, 500);
    firestoreHydrated.auditLogs = true;
  }

  const sorted = sortBundleStable(cur);
  writeLocalBundle(sorted);
  lastRemoteSyncAt = Date.now();
  notifyListeners({ forceRefresh: false, source: 'firestore' });
}

function detachRealtimeListeners(): void {
  activeUnsubscribes.forEach((unsub) => {
    try {
      unsub();
    } catch {
      // Ignore
    }
  });
  activeUnsubscribes = [];
  activeRealtimeMode = 'none';
  activeRealtimeScopeKey = '';
}

async function runOneTimeLocalMigrationIfNeeded(): Promise<void> {
  if (isFirestoreQuotaPaused()) return;
  try {
    const alreadyMigrated = localStorage.getItem(FS_MIGRATED_KEY) === '1';
    if (alreadyMigrated) {
      if (hasAnyPendingSync()) {
        await flushPendingSyncToFirestore();
      }
      return;
    }
    const local = readLocalBundle();
    const localHasData =
      local.feeTypes.length > 0 ||
      local.bills.length > 0 ||
      local.payments.length > 0 ||
      Boolean(local.treasurer);

    if (localHasData) {
      const fsData = await fetchBundleFromFirestore();
      if (fsData) {
        await backfillMissingToFirestore(local, fsData);
      }
    }
    localStorage.setItem(FS_MIGRATED_KEY, '1');
  } catch (err) {
    console.warn('[Keuangan] Initial local->Firestore migration deferred:', err);
  }
}

function ensureLifecycleListeners(): void {
  if (typeof window === 'undefined' || lifecycleListenersRegistered) return;
  lifecycleListenersRegistered = true;

  manageSheetsQueueTimer(readSheetsQueue().length > 0);

  window.addEventListener('online', () => {
    void flushPendingSyncToFirestore();
    void flushSheetsQueue();
    if (subscribers.size > 0) {
      notifyListeners({ forceRefresh: true, source: 'sheets' });
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || subscribers.size === 0) return;
    if (readSheetsQueue().length > 0) {
      void flushSheetsQueue();
    }
    // Pull fresh Google Spreadsheet updates when returning to tab after >15s
    if (isSheetsApiConfigured() && Date.now() - lastSheetsSyncAt > 15000) {
      void kwardaKeuanganService
        .getBundle({ forceRefresh: true, actor: lastActiveActor })
        .then(() => {
          notifyListeners({ forceRefresh: false, source: 'sheets' });
        })
        .catch(() => {});
    }
  });
}

function ensureRealtimeListeners(): void {
  if (typeof window === 'undefined') return;
  ensureLifecycleListeners();

  if (subscribers.size === 0) {
    detachRealtimeListeners();
    return;
  }

  if (isFirestoreQuotaPaused()) {
    detachRealtimeListeners();
    return;
  }

  let needsFull = false;
  const orgCodes = new Set<string>();
  subscribers.forEach((entry) => {
    if (!entry.orgCode) {
      needsFull = true;
    } else {
      orgCodes.add(normalizeOrgCode(entry.orgCode));
    }
  });

  if (orgCodes.size > 1) {
    needsFull = true;
  }

  const desiredMode: 'full' | 'scoped' = needsFull ? 'full' : 'scoped';
  const desiredScopeKey = desiredMode === 'full' ? '__all__' : Array.from(orgCodes)[0] || '__all__';

  if (activeRealtimeMode === desiredMode && activeRealtimeScopeKey === desiredScopeKey && activeUnsubscribes.length > 0) {
    return;
  }

  detachRealtimeListeners();
  activeRealtimeMode = desiredMode;
  activeRealtimeScopeKey = desiredScopeKey;
  firestoreHydrated = {
    feeTypes: false,
    bills: false,
    payments: false,
    treasurer: false,
    auditLogs: false,
  };

  void testFirestoreConnection();
  void runOneTimeLocalMigrationIfNeeded();
  if (readSheetsQueue().length > 0 && isSheetsApiConfigured()) {
    void flushSheetsQueue();
  }

  const scopedCode = desiredMode === 'scoped' ? desiredScopeKey : undefined;

  const unsubFeeTypes = onSnapshot(
    query(collection(db, COL_FEE_TYPES), limit(200)),
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      applyAuthoritativeCollectionUpdate('feeTypes', items);
    },
    (err) => logFirestoreError(err, OperationType.LIST, COL_FEE_TYPES)
  );

  const billsQuery = scopedCode
    ? query(collection(db, COL_BILLS), where('orgCode', '==', scopedCode), limit(300))
    : query(collection(db, COL_BILLS), limit(3000));
  const unsubBills = onSnapshot(
    billsQuery,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      applyAuthoritativeCollectionUpdate('bills', items, scopedCode);
    },
    (err) => logFirestoreError(err, OperationType.LIST, COL_BILLS)
  );

  const paymentsQuery = scopedCode
    ? query(collection(db, COL_PAYMENTS), where('orgCode', '==', scopedCode), limit(300))
    : query(collection(db, COL_PAYMENTS), limit(3000));
  const unsubPayments = onSnapshot(
    paymentsQuery,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      applyAuthoritativeCollectionUpdate('payments', items, scopedCode);
    },
    (err) => logFirestoreError(err, OperationType.LIST, COL_PAYMENTS)
  );

  const unsubTreasurer = onSnapshot(
    doc(db, COL_SETTINGS, TREASURER_DOC_ID),
    (snap) => {
      const data = snap.exists() ? { id: snap.id, ...snap.data() } : null;
      applyAuthoritativeCollectionUpdate('treasurer', data);
    },
    (err) => logFirestoreError(err, OperationType.GET, `${COL_SETTINGS}/${TREASURER_DOC_ID}`)
  );

  activeUnsubscribes = [unsubFeeTypes, unsubBills, unsubPayments, unsubTreasurer];

  if (desiredMode === 'full') {
    const unsubAudit = onSnapshot(
      query(collection(db, COL_AUDIT_LOGS), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        applyAuthoritativeCollectionUpdate('auditLogs', items);
      },
      (err) => logFirestoreError(err, OperationType.LIST, COL_AUDIT_LOGS)
    );
    activeUnsubscribes.push(unsubAudit);
  }
}

function scopeBundleForOrg(bundle: FinanceBundleData, orgCode?: string): FinanceBundleData {
  if (!orgCode) return bundle;
  const normCode = normalizeOrgCode(orgCode);
  return {
    feeTypes: bundle.feeTypes,
    bills: bundle.bills.filter((b) => normalizeOrgCode(b.orgCode) === normCode),
    payments: bundle.payments.filter((p) => normalizeOrgCode(p.orgCode) === normCode),
    treasurer: bundle.treasurer,
    auditLogs: [],
  };
}

export interface SaveFeeTypeInput {
  id?: string;
  namaIuran: string;
  nominalDefault: number;
  periode: string;
  tanggalMulai: string;
  batasAkhir: string;
  keterangan: string;
  status: FinanceEntityStatus;
  targetScope: FinanceTargetScope;
  targetOrgCodes: string[];
  syncDefaultNominalToBills?: boolean;
  reason?: string;
}

export interface RecordPaymentInput {
  billId: string;
  nominal: number;
  tanggalBayar: string;
  metodePembayaran: string;
  noReferensi?: string;
  buktiUrl?: string;
  keterangan?: string;
  allowOverpayment?: boolean;
  clientRequestId?: string;
}

export interface UpdatePaymentInput {
  id: string;
  nominal: number;
  tanggalBayar: string;
  metodePembayaran: string;
  noReferensi?: string;
  buktiUrl?: string;
  keterangan?: string;
  allowOverpayment?: boolean;
  reason?: string;
}

export interface SaveTreasurerInput {
  id?: string;
  namaBendahara: string;
  jabatan: string;
  noWhatsapp: string;
  email?: string;
  fotoUrl?: string;
  keterangan?: string;
  status: FinanceEntityStatus;
}

export const kwardaKeuanganService = {
  /**
   * Subscribes to live Firestore + Google Spreadsheet + cross-tab updates for Keuangan Kwarda / PTMA.
   * Pass `{ orgCode }` for single-Kwarda/PTMA views to keep Firestore reads scoped & minimal.
   */
  subscribe(listener: FinanceListener, options?: { orgCode?: string }): () => void {
    subscribers.set(listener, {
      listener,
      orgCode: options?.orgCode ? normalizeOrgCode(options.orgCode) : undefined,
    });
    ensureRealtimeListeners();
    return () => {
      subscribers.delete(listener);
      ensureRealtimeListeners();
    };
  },

  getLocalSnapshot(orgCode?: string): FinanceBundleData {
    return scopeBundleForOrg(readLocalBundle(), orgCode);
  },

  getPendingSheetsQueueCount(): number {
    return readSheetsQueue().length;
  },

  async flushPendingSheetsQueue(): Promise<number> {
    return flushSheetsQueue();
  },

  /**
   * Loads financial bundle from BOTH realtime Firestore AND Google Spreadsheet,
   * reconciling bidirectionally so neither side ever loses data.
   */
  async getBundle(options: {
    forceRefresh?: boolean;
    orgCode?: string;
    actor?: User | null;
  } = {}): Promise<FinanceBundleData> {
    if (options.actor) {
      lastActiveActor = options.actor;
    }
    const normCode = options.orgCode ? normalizeOrgCode(options.orgCode) : '';
    const act = buildActorPayload(options.actor || null);
    const local = readLocalBundle();
    const now = Date.now();
    const sheetsConfigured = isSheetsApiConfigured();
    const sheetsFresh = !sheetsConfigured || now - lastSheetsSyncAt < 20000;
    const isRealtimeFresh =
      !options.forceRefresh &&
      sheetsFresh &&
      firestoreHydrated.feeTypes &&
      firestoreHydrated.bills &&
      firestoreHydrated.payments &&
      now - lastRemoteSyncAt < 25000 &&
      readSheetsQueue().length === 0;

    if (isRealtimeFresh) {
      return scopeBundleForOrg(local, normCode);
    }

    const fetchKey = `${normCode || '__all__'}|${act.actorEmail}|${options.forceRefresh ? '1' : '0'}`;
    let inFlight = pendingFetchByKey.get(fetchKey);

    if (!inFlight) {
      inFlight = (async () => {
        try {
          void testFirestoreConnection();

          // Flush pending writes to BOTH Firestore and Google Spreadsheet first
          await Promise.all([
            hasAnyPendingSync() ? flushPendingSyncToFirestore() : Promise.resolve(),
            readSheetsQueue().length > 0 && sheetsConfigured ? flushSheetsQueue() : Promise.resolve(),
          ]);

          // Pull from BOTH Firestore and Google Spreadsheet in parallel
          const shouldFetchSheets = sheetsConfigured && (Boolean(options.forceRefresh) || now - lastSheetsSyncAt > 20000);
          const [fsBundle, sheetsBundle] = await Promise.all([
            fetchBundleFromFirestore(normCode || undefined),
            shouldFetchSheets ? fetchBundleFromSheets(normCode || undefined, options.actor || null) : Promise.resolve(null),
          ]);

          const currentLocal = readLocalBundle();
          const isMigrated = (() => {
            try {
              return localStorage.getItem(FS_MIGRATED_KEY) === '1';
            } catch {
              return true;
            }
          })();

          // Reconcile Firestore <-> Local <-> Google Spreadsheet bidirectionally
          if (fsBundle) {
            const localValidHasData =
              currentLocal.feeTypes.length > 0 ||
              currentLocal.bills.length > 0 ||
              currentLocal.payments.length > 0 ||
              Boolean(currentLocal.treasurer);

            if (!isMigrated && localValidHasData) {
              await backfillMissingToFirestore(currentLocal, fsBundle);
              try {
                localStorage.setItem(FS_MIGRATED_KEY, '1');
              } catch {
                // Ignore
              }
            }

            // 1. Sheets -> Firestore (bring any edits or older data from Google Sheets into realtime Firestore)
            if (sheetsBundle) {
              await backfillMissingToFirestore(sheetsBundle, fsBundle);
            }

            let nextBundle: FinanceBundleData;
            if (normCode) {
              const otherBills = currentLocal.bills.filter((b) => normalizeOrgCode(b.orgCode) !== normCode);
              const otherPayments = currentLocal.payments.filter((p) => normalizeOrgCode(p.orgCode) !== normCode);
              const mergedScoped = sheetsBundle
                ? mergeBundlesNonDestructive(fsBundle, sheetsBundle)
                : fsBundle;
              nextBundle = sortBundleStable({
                feeTypes: mergedScoped.feeTypes.length > 0 ? mergedScoped.feeTypes : currentLocal.feeTypes,
                bills: [...otherBills, ...mergedScoped.bills],
                payments: [...otherPayments, ...mergedScoped.payments],
                treasurer: mergedScoped.treasurer || currentLocal.treasurer,
                auditLogs: currentLocal.auditLogs,
              });
            } else {
              const combinedCloud = sheetsBundle
                ? mergeBundlesNonDestructive(fsBundle, sheetsBundle)
                : fsBundle;
              nextBundle =
                !isMigrated || hasAnyPendingSync()
                  ? mergeBundlesNonDestructive(currentLocal, combinedCloud)
                  : sortBundleStable(combinedCloud);

              // 2. Firestore/Local -> Google Spreadsheet (ensure Spreadsheet has all cloud records in real time)
              if (sheetsConfigured && canManageKwardaFinance(options.actor || null) && sheetsBundle !== null) {
                void pushMissingToSpreadsheet(nextBundle, sheetsBundle, options.actor || null);
              }
            }

            writeLocalBundle(nextBundle);
            lastRemoteSyncAt = Date.now();
            return nextBundle;
          }

          // Firestore unavailable/quota-paused fallback: use non-destructive merge with Google Spreadsheet
          if (sheetsBundle) {
            const merged = normCode
              ? sortBundleStable({
                  feeTypes: sheetsBundle.feeTypes.length > 0 ? sheetsBundle.feeTypes : currentLocal.feeTypes,
                  bills: [
                    ...currentLocal.bills.filter((b) => normalizeOrgCode(b.orgCode) !== normCode),
                    ...mergeById(
                      sheetsBundle.bills,
                      currentLocal.bills.filter((b) => normalizeOrgCode(b.orgCode) === normCode)
                    ),
                  ],
                  payments: [
                    ...currentLocal.payments.filter((p) => normalizeOrgCode(p.orgCode) !== normCode),
                    ...mergeById(
                      sheetsBundle.payments,
                      currentLocal.payments.filter((p) => normalizeOrgCode(p.orgCode) === normCode)
                    ),
                  ],
                  treasurer: sheetsBundle.treasurer || currentLocal.treasurer,
                  auditLogs: currentLocal.auditLogs,
                })
              : mergeBundlesNonDestructive(currentLocal, sheetsBundle);
            writeLocalBundle(merged);
            lastRemoteSyncAt = Date.now();
            return merged;
          }

          return currentLocal;
        } catch (err) {
          console.warn('[Keuangan] getBundle fallback to local cache:', err);
          return readLocalBundle();
        } finally {
          pendingFetchByKey.delete(fetchKey);
        }
      })();
      pendingFetchByKey.set(fetchKey, inFlight);
    }

    const result = await inFlight;
    return scopeBundleForOrg(result, normCode);
  },

  /**
   * Explicitly performs a full bidirectional sync between Local, Firestore, and Google Spreadsheet,
   * returning exact sync counts for user feedback.
   */
  async syncAllWithSpreadsheet(actor: User | null): Promise<FinanceSpreadsheetSyncResult> {
    if (actor) lastActiveActor = actor;
    const sheetsConfigured = isSheetsApiConfigured();

    // 1. Flush pending offline queues first
    await flushPendingSyncToFirestore();
    const flushedQueueCount = sheetsConfigured ? await flushSheetsQueue() : 0;

    // 2. Pull fresh snapshots from both Firestore and Google Spreadsheet
    const [fsBundle, sheetsBundle] = await Promise.all([
      fetchBundleFromFirestore(),
      sheetsConfigured ? fetchBundleFromSheets(undefined, actor) : Promise.resolve(null),
    ]);

    const currentLocal = readLocalBundle();
    let merged = currentLocal;
    if (fsBundle) {
      merged = mergeBundlesNonDestructive(merged, fsBundle);
    }
    if (sheetsBundle) {
      merged = mergeBundlesNonDestructive(merged, sheetsBundle);
    }

    // 3. Reconcile Sheets/Local -> Firestore
    let pulledToCloudCount = 0;
    if (fsBundle) {
      pulledToCloudCount = await backfillMissingToFirestore(merged, fsBundle);
      try {
        localStorage.setItem(FS_MIGRATED_KEY, '1');
      } catch {
        // Ignore
      }
    }

    // 4. Reconcile Firestore/Local -> Google Spreadsheet
    let pushedToSheetsCount = 0;
    let sheetsSynced = false;
    let sheetsMessage: string | undefined;

    if (!sheetsConfigured) {
      sheetsMessage = 'URL Google Spreadsheet (VITE_GSHEET_API_URL) belum diatur di menu Pengaturan.';
    } else if (sheetsBundle === null && !canManageKwardaFinance(actor)) {
      sheetsMessage = 'Tidak dapat terhubung ke Google Spreadsheet.';
    } else {
      const pushRes = await pushMissingToSpreadsheet(merged, sheetsBundle, actor);
      pushedToSheetsCount = pushRes.pushedCount;
      sheetsSynced = pushRes.synced && (sheetsBundle !== null || pushRes.pushedCount > 0 || flushedQueueCount > 0);
      sheetsMessage = pushRes.errorMessage;
      if (!sheetsSynced && sheetsBundle !== null && !pushRes.errorMessage) {
        sheetsSynced = true;
      }
    }

    const finalBundle = sortBundleStable(merged);
    writeLocalBundle(finalBundle);
    lastRemoteSyncAt = Date.now();
    broadcastChange(false, 'sheets');

    return {
      bundle: finalBundle,
      sheetsConfigured,
      sheetsSynced,
      flushedQueueCount,
      pushedToSheetsCount,
      pulledToCloudCount,
      pendingSheetsQueue: readSheetsQueue().length,
      sheetsMessage,
    };
  },

  /**
   * Creates or updates a Jenis Iuran and atomically generates per-entity bills
   * persisted in real time to BOTH Firestore and Google Spreadsheet.
   */
  async saveFeeType(
    input: SaveFeeTypeInput,
    actor: User | null
  ): Promise<{ feeType: FinanceFeeType; createdBills: number; updatedBills: number }> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya Super Admin atau Admin berwenang yang dapat mengelola jenis iuran.');
    }
    if (actor) lastActiveActor = actor;

    const namaIuran = input.namaIuran.trim();
    const periode = input.periode.trim();
    const nominalDefault = parseRupiahInput(input.nominalDefault);
    if (!namaIuran) throw new Error('Nama jenis iuran wajib diisi.');
    if (!periode) throw new Error('Tahun / periode iuran wajib diisi.');
    if (nominalDefault <= 0) throw new Error('Nominal iuran harus lebih dari Rp0.');

    const targetEntities = resolveTargetEntities(input.targetScope, input.targetOrgCodes);
    if (targetEntities.length === 0) {
      throw new Error('Pilih minimal satu sasaran Kwarda / Qabilah PTMA.');
    }

    const bundle = readLocalBundle();
    const now = new Date().toISOString();
    const act = buildActorPayload(actor);
    const id = input.id?.trim() || `IURAN-${Date.now()}`;
    const prevIdx = bundle.feeTypes.findIndex((f) => f.id === id);
    const prevFee = prevIdx >= 0 ? bundle.feeTypes[prevIdx] : null;

    const feeType: FinanceFeeType = sanitizeFeeType({
      id,
      namaIuran,
      nominalDefault,
      periode,
      tanggalMulai: input.tanggalMulai.trim(),
      batasAkhir: input.batasAkhir.trim(),
      keterangan: input.keterangan.trim(),
      status: input.status,
      targetScope: input.targetScope,
      targetOrgCodes: targetEntities.map((e) => e.code),
      createdBy: prevFee?.createdBy || act.actorName,
      createdAt: prevFee?.createdAt || now,
      updatedAt: now,
    });

    if (prevIdx >= 0) {
      bundle.feeTypes[prevIdx] = feeType;
    } else {
      bundle.feeTypes = [feeType, ...bundle.feeTypes];
    }

    let createdBills = 0;
    let updatedBills = 0;
    const touchedBills: FinanceBill[] = [];
    const touchedBillIds = new Set<string>();

    targetEntities.forEach((ent) => {
      const existingIdx = bundle.bills.findIndex(
        (b) =>
          normalizeOrgCode(b.orgCode) === ent.code &&
          b.feeTypeId === id &&
          b.periode === periode
      );

      if (existingIdx < 0) {
        const cleanPeriode = periode.replace(/[^a-zA-Z0-9]/g, '');
        const newBill: FinanceBill = sanitizeBill({
          id: `TAG-${ent.code}-${id}-${cleanPeriode}`,
          feeTypeId: id,
          orgCode: ent.code,
          orgName: ent.name,
          orgType: ent.type,
          namaIuran,
          periode,
          nominalTagihan: nominalDefault,
          tanggalMulai: feeType.tanggalMulai,
          batasAkhir: feeType.batasAkhir,
          keterangan: feeType.keterangan,
          statusIuran: feeType.status,
          isCustomNominal: false,
          adjustmentHistory: [],
          createdBy: act.actorName,
          createdAt: now,
          updatedAt: now,
        });
        bundle.bills.push(newBill);
        touchedBills.push(newBill);
        touchedBillIds.add(newBill.id);
        createdBills++;
      } else {
        const existing = bundle.bills[existingIdx];
        const nextNominal =
          !existing.isCustomNominal && input.syncDefaultNominalToBills
            ? nominalDefault
            : existing.nominalTagihan;
        const updatedBill = sanitizeBill({
          ...existing,
          orgName: ent.name,
          orgType: ent.type,
          namaIuran,
          nominalTagihan: nextNominal,
          tanggalMulai: feeType.tanggalMulai,
          batasAkhir: feeType.batasAkhir,
          keterangan: feeType.keterangan,
          statusIuran: feeType.status,
          updatedAt: now,
        });
        bundle.bills[existingIdx] = updatedBill;
        touchedBills.push(updatedBill);
        touchedBillIds.add(updatedBill.id);
        updatedBills++;
      }
    });

    bundle.bills = bundle.bills.map((b) => {
      if (b.feeTypeId === id && b.periode === periode && !touchedBillIds.has(b.id)) {
        const upd = sanitizeBill({ ...b, statusIuran: feeType.status, updatedAt: now });
        touchedBills.push(upd);
        touchedBillIds.add(upd.id);
        return upd;
      }
      return b;
    });

    const auditLog = appendLocalAudit(bundle, actor, {
      entityType: 'fee_type',
      entityId: id,
      action: prevFee ? 'UPDATE_FEE_TYPE' : 'CREATE_FEE_TYPE',
      summary: `${prevFee ? 'Perbarui' : 'Tambah'} jenis iuran "${namaIuran}" (${periode}) • Rp${nominalDefault.toLocaleString('id-ID')} (${targetEntities.length} entitas)`,
      reason: input.reason || '',
      beforeJson: prevFee ? JSON.stringify(prevFee) : '',
      afterJson: JSON.stringify(feeType),
    });

    clearDeletedTombstone(id, Array.from(touchedBillIds));
    markPending({ feeTypeIds: [id], billIds: Array.from(touchedBillIds) });
    writeLocalBundle(sortBundleStable(bundle));
    broadcastChange(false, 'local');

    const fsOps: BatchOp[] = [
      { type: 'set', col: COL_FEE_TYPES, id: feeType.id, data: feeType as unknown as Record<string, unknown> },
      ...touchedBills.map((b) => ({
        type: 'set' as const,
        col: COL_BILLS,
        id: b.id,
        data: b as unknown as Record<string, unknown>,
      })),
      { type: 'set', col: COL_AUDIT_LOGS, id: auditLog.id, data: auditLog as unknown as Record<string, unknown> },
    ];

    const sheetsPayload = {
      feeType,
      targetEntities: targetEntities.map((e) => ({ code: e.code, name: e.name, type: e.type })),
      syncDefaultNominalToBills: Boolean(input.syncDefaultNominalToBills),
      reason: input.reason || '',
      actor: act,
    };

    // Execute Firestore + Google Spreadsheet realtime save in parallel
    let firestoreErr: unknown = null;
    const [firestoreSaved, sheetsRes] = await Promise.all([
      commitFirestoreOps(fsOps)
        .then(() => {
          clearPending({ feeTypeIds: [id], billIds: Array.from(touchedBillIds) });
          return true;
        })
        .catch((err) => {
          firestoreErr = err;
          return false;
        }),
      postFinanceSheetActionWithRetry('saveFinanceFeeType', sheetsPayload, 30000),
    ]);

    if (!firestoreSaved && !sheetsRes.saved) {
      const msg = isFirestoreQuotaError(firestoreErr)
        ? 'Kuota harian database cloud telah tercapai dan Spreadsheet gagal dijangkau. Data masuk antrean sinkronisasi otomatis.'
        : sheetsRes.errorMessage || 'Gagal menyimpan jenis iuran ke Spreadsheet & server cloud. Periksa koneksi internet Anda lalu klik "Sinkron Data".';
      throw new Error(msg);
    }

    return { feeType, createdBills, updatedBills };
  },

  /**
   * Toggles fee type active/inactive status while preserving historical bills & transactions.
   */
  async toggleFeeTypeStatus(feeTypeId: string, actor: User | null): Promise<FinanceFeeType> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: izin administrator diperlukan.');
    }
    const bundle = readLocalBundle();
    const existing = bundle.feeTypes.find((f) => f.id === feeTypeId);
    if (!existing) throw new Error('Jenis iuran tidak ditemukan.');
    const nextStatus: FinanceEntityStatus = existing.status === 'aktif' ? 'tidak_aktif' : 'aktif';
    const res = await this.saveFeeType(
      {
        id: existing.id,
        namaIuran: existing.namaIuran,
        nominalDefault: existing.nominalDefault,
        periode: existing.periode,
        tanggalMulai: existing.tanggalMulai,
        batasAkhir: existing.batasAkhir,
        keterangan: existing.keterangan,
        status: nextStatus,
        targetScope: existing.targetScope,
        targetOrgCodes: existing.targetOrgCodes,
        reason: nextStatus === 'tidak_aktif' ? 'Nonaktifkan jenis iuran' : 'Aktifkan kembali jenis iuran',
      },
      actor
    );
    return res.feeType;
  },

  /**
   * Deletes a fee type:
   * - If status === 'aktif', deletion is only allowed when zero payment transactions exist.
   * - If status === 'tidak_aktif', deletion is allowed even when bills & payment transactions exist,
   *   cascading deletion cleanly across local cache, Firestore, and Google Spreadsheet.
   */
  async deleteFeeType(feeTypeId: string, actor: User | null): Promise<void> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya administrator yang dapat menghapus jenis iuran.');
    }
    if (actor) lastActiveActor = actor;

    const bundle = readLocalBundle();
    const prev = bundle.feeTypes.find((f) => f.id === feeTypeId);
    const isInactive = prev?.status === 'tidak_aktif';
    const removedPaymentIds = bundle.payments.filter((p) => p.feeTypeId === feeTypeId).map((p) => p.id);
    const hasTx = removedPaymentIds.length > 0;

    if (hasTx && !isInactive) {
      throw new Error(
        'Jenis iuran aktif yang sudah memiliki riwayat transaksi pembayaran tidak dapat dihapus. Nonaktifkan jenis iuran terlebih dahulu apabila ingin menghapusnya.'
      );
    }

    const removedBillIds = bundle.bills.filter((b) => b.feeTypeId === feeTypeId).map((b) => b.id);
    bundle.feeTypes = bundle.feeTypes.filter((f) => f.id !== feeTypeId);
    bundle.bills = bundle.bills.filter((b) => b.feeTypeId !== feeTypeId);
    if (hasTx) {
      bundle.payments = bundle.payments.filter((p) => p.feeTypeId !== feeTypeId);
    }

    const auditSummary = hasTx
      ? `Hapus jenis iuran non-aktif "${prev?.namaIuran || feeTypeId}" (${removedBillIds.length} tagihan & ${removedPaymentIds.length} transaksi pembayaran ikut dihapus)`
      : `Hapus jenis iuran "${prev?.namaIuran || feeTypeId}" (belum ada transaksi)`;

    const auditLog = appendLocalAudit(bundle, actor, {
      entityType: 'fee_type',
      entityId: feeTypeId,
      action: 'DELETE_FEE_TYPE',
      summary: auditSummary,
      beforeJson: prev ? JSON.stringify(prev) : '',
    });

    recordDeletedTombstones(feeTypeId, removedBillIds, removedPaymentIds);
    markPending({
      deletedFeeTypeIds: [feeTypeId],
      deletedBillIds: removedBillIds,
      deletedPaymentIds: removedPaymentIds,
    });
    writeLocalBundle(sortBundleStable(bundle));
    broadcastChange(false, 'local');

    const fsOps: BatchOp[] = [
      { type: 'delete', col: COL_FEE_TYPES, id: feeTypeId },
      ...removedBillIds.map((bid) => ({ type: 'delete' as const, col: COL_BILLS, id: bid })),
      ...removedPaymentIds.map((pid) => ({ type: 'delete' as const, col: COL_PAYMENTS, id: pid })),
      { type: 'set', col: COL_AUDIT_LOGS, id: auditLog.id, data: auditLog as unknown as Record<string, unknown> },
    ];

    const [firestoreSaved, sheetsRes] = await Promise.all([
      commitFirestoreOps(fsOps)
        .then(() => {
          clearPending({
            deletedFeeTypeIds: [feeTypeId],
            deletedBillIds: removedBillIds,
            deletedPaymentIds: removedPaymentIds,
          });
          return true;
        })
        .catch((err) => {
          console.warn('[Keuangan] deleteFeeType Firestore error:', err);
          return false;
        }),
      postFinanceSheetActionWithRetry('deleteFinanceFeeType', {
        feeTypeId,
        allowDeleteWithTransactions: isInactive,
        actor: buildActorPayload(actor),
      }),
    ]);

    if (!firestoreSaved && !sheetsRes.saved) {
      throw new Error(sheetsRes.errorMessage || 'Gagal menghapus jenis iuran di Spreadsheet & server cloud. Coba lagi.');
    }
  },

  /**
   * Adjusts an individual Kwarda / PTMA bill nominal with mandatory audit trail,
   * persisted in real time to BOTH Firestore and Google Spreadsheet.
   */
  async adjustBillNominal(
    billId: string,
    newNominalRaw: number,
    reason: string,
    actor: User | null
  ): Promise<FinanceBill> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya administrator yang dapat menyesuaikan nominal tagihan.');
    }
    if (actor) lastActiveActor = actor;
    if (newNominalRaw === null || newNominalRaw === undefined || !Number.isFinite(Number(newNominalRaw))) {
      throw new Error('Nominal tagihan tidak valid.');
    }
    const newNominal = parseRupiahInput(newNominalRaw);
    if (newNominal < 0) throw new Error('Nominal tagihan tidak boleh kurang dari Rp0.');
    if (!reason.trim()) throw new Error('Alasan penyesuaian nominal wajib diisi.');

    const bundle = readLocalBundle();
    const idx = bundle.bills.findIndex((b) => b.id === billId);
    if (idx < 0) throw new Error('Data tagihan tidak ditemukan.');

    const prev = bundle.bills[idx];
    const now = new Date().toISOString();
    const act = buildActorPayload(actor);

    const updatedBill: FinanceBill = sanitizeBill({
      ...prev,
      nominalTagihan: newNominal,
      isCustomNominal: true,
      adjustmentHistory: [
        ...(prev.adjustmentHistory || []),
        {
          oldNominal: prev.nominalTagihan,
          newNominal,
          reason: reason.trim(),
          adjustedBy: act.actorName,
          adjustedAt: now,
        },
      ],
      updatedAt: now,
    });

    bundle.bills[idx] = updatedBill;

    const auditLog = appendLocalAudit(bundle, actor, {
      entityType: 'bill',
      entityId: billId,
      orgCode: prev.orgCode,
      action: 'ADJUST_BILL',
      summary: `Sesuaikan tagihan ${prev.namaIuran} (${prev.orgName}): Rp${prev.nominalTagihan.toLocaleString('id-ID')} → Rp${newNominal.toLocaleString('id-ID')}`,
      reason: reason.trim(),
      beforeJson: JSON.stringify(prev),
      afterJson: JSON.stringify(updatedBill),
    });

    markPending({ billIds: [updatedBill.id] });
    writeLocalBundle(sortBundleStable(bundle));
    broadcastChange(false, 'local');

    const [firestoreSaved, sheetsRes] = await Promise.all([
      commitFirestoreOps([
        { type: 'set', col: COL_BILLS, id: updatedBill.id, data: updatedBill as unknown as Record<string, unknown> },
        { type: 'set', col: COL_AUDIT_LOGS, id: auditLog.id, data: auditLog as unknown as Record<string, unknown> },
      ])
        .then(() => {
          clearPending({ billIds: [updatedBill.id] });
          return true;
        })
        .catch((err) => {
          console.warn('[Keuangan] adjustBillNominal Firestore error:', err);
          return false;
        }),
      postFinanceSheetActionWithRetry('saveFinanceBill', {
        bill: updatedBill,
        reason: reason.trim(),
        actor: act,
      }),
    ]);

    if (!firestoreSaved && !sheetsRes.saved) {
      throw new Error(sheetsRes.errorMessage || 'Gagal menyimpan penyesuaian tagihan ke Spreadsheet & server cloud.');
    }

    return updatedBill;
  },

  /**
   * Records a new payment transaction (partial or full) in real time to BOTH Firestore and Google Spreadsheet.
   */
  async recordPayment(input: RecordPaymentInput, actor: User | null): Promise<FinancePayment> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya Super Admin atau Admin berwenang yang dapat mencatat pembayaran.');
    }
    if (actor) lastActiveActor = actor;

    const nominal = parseRupiahInput(input.nominal);
    if (nominal <= 0) throw new Error('Nominal pembayaran harus lebih dari Rp0.');
    if (!input.billId) throw new Error('Jenis iuran / tagihan wajib dipilih.');
    if (!input.tanggalBayar) throw new Error('Tanggal pembayaran wajib diisi.');

    const bundle = readLocalBundle();
    const bill = bundle.bills.find((b) => b.id === input.billId);
    if (!bill) throw new Error('Tagihan tidak ditemukan.');

    if (input.clientRequestId) {
      const dup = bundle.payments.find((p) => p.clientRequestId === input.clientRequestId);
      if (dup) return dup;
    }

    const totalAlreadyPaid = bundle.payments
      .filter((p) => p.billId === bill.id && p.status !== 'dibatalkan')
      .reduce((sum, p) => sum + parseRupiahInput(p.nominal), 0);
    const remaining = Math.max(0, bill.nominalTagihan - totalAlreadyPaid);

    if (!input.allowOverpayment && nominal > remaining) {
      throw new Error(
        `Nominal pembayaran (Rp${nominal.toLocaleString('id-ID')}) melebihi sisa tagihan (Rp${remaining.toLocaleString('id-ID')}). Centang izin pembayaran lebih jika pembayaran berlebih memang disengaja.`
      );
    }

    const now = new Date().toISOString();
    const act = buildActorPayload(actor);
    const payment: FinancePayment = sanitizePayment({
      id: `PAY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      billId: bill.id,
      feeTypeId: bill.feeTypeId,
      orgCode: bill.orgCode,
      orgName: bill.orgName,
      namaIuran: bill.namaIuran,
      periode: bill.periode,
      nominal,
      tanggalBayar: input.tanggalBayar,
      metodePembayaran: input.metodePembayaran || 'Transfer Bank',
      noReferensi: (input.noReferensi || '').trim(),
      buktiUrl: (input.buktiUrl || '').trim(),
      keterangan: (input.keterangan || '').trim(),
      status: 'aktif',
      allowOverpayment: Boolean(input.allowOverpayment),
      clientRequestId: input.clientRequestId || `REQ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      recordedBy: act.actorName,
      recordedById: act.actorId,
      recordedByEmail: act.actorEmail,
      createdAt: now,
      updatedAt: now,
    });

    bundle.payments = [payment, ...bundle.payments];

    const auditLog = appendLocalAudit(bundle, actor, {
      entityType: 'payment',
      entityId: payment.id,
      orgCode: bill.orgCode,
      action: 'CREATE_PAYMENT',
      summary: `Catat pembayaran Rp${nominal.toLocaleString('id-ID')} • ${bill.orgName} (${bill.namaIuran} ${bill.periode})`,
      afterJson: JSON.stringify(payment),
    });

    markPending({ paymentIds: [payment.id] });
    writeLocalBundle(sortBundleStable(bundle));
    broadcastChange(false, 'local');

    const [firestoreSaved, sheetsRes] = await Promise.all([
      commitFirestoreOps([
        { type: 'set', col: COL_PAYMENTS, id: payment.id, data: payment as unknown as Record<string, unknown> },
        { type: 'set', col: COL_AUDIT_LOGS, id: auditLog.id, data: auditLog as unknown as Record<string, unknown> },
      ])
        .then(() => {
          clearPending({ paymentIds: [payment.id] });
          return true;
        })
        .catch((err) => {
          console.warn('[Keuangan] recordPayment Firestore error:', err);
          return false;
        }),
      postFinanceSheetActionWithRetry('recordFinancePayment', {
        payment,
        actor: act,
      }),
    ]);

    if (!firestoreSaved && !sheetsRes.saved) {
      throw new Error(sheetsRes.errorMessage || 'Gagal menyimpan pembayaran ke Spreadsheet & server cloud. Klik "Sinkron Data".');
    }

    return payment;
  },

  /**
   * Edits an active payment record with audit logging in real time to BOTH Firestore and Google Spreadsheet.
   */
  async updatePayment(input: UpdatePaymentInput, actor: User | null): Promise<FinancePayment> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: izin administrator diperlukan untuk mengubah pembayaran.');
    }
    if (actor) lastActiveActor = actor;

    const nominal = parseRupiahInput(input.nominal);
    if (nominal <= 0) throw new Error('Nominal pembayaran harus lebih dari Rp0.');

    const bundle = readLocalBundle();
    const idx = bundle.payments.findIndex((p) => p.id === input.id);
    if (idx < 0) throw new Error('Transaksi pembayaran tidak ditemukan.');

    const prev = bundle.payments[idx];
    if (prev.status === 'dibatalkan') {
      throw new Error('Transaksi yang sudah dibatalkan tidak dapat diedit.');
    }

    const bill = bundle.bills.find((b) => b.id === prev.billId);
    const otherPaid = bundle.payments
      .filter((p) => p.billId === prev.billId && p.status !== 'dibatalkan' && p.id !== prev.id)
      .reduce((sum, p) => sum + parseRupiahInput(p.nominal), 0);

    const allowOver = Boolean(input.allowOverpayment ?? prev.allowOverpayment);
    if (bill && !allowOver && otherPaid + nominal > bill.nominalTagihan) {
      throw new Error(
        `Total pembayaran (Rp${(otherPaid + nominal).toLocaleString('id-ID')}) melebihi nominal tagihan (Rp${bill.nominalTagihan.toLocaleString('id-ID')}).`
      );
    }

    const now = new Date().toISOString();
    const updated: FinancePayment = sanitizePayment({
      ...prev,
      nominal,
      tanggalBayar: input.tanggalBayar || prev.tanggalBayar,
      metodePembayaran: input.metodePembayaran || prev.metodePembayaran,
      noReferensi: input.noReferensi !== undefined ? input.noReferensi.trim() : prev.noReferensi,
      buktiUrl: input.buktiUrl !== undefined ? input.buktiUrl.trim() : prev.buktiUrl,
      keterangan: input.keterangan !== undefined ? input.keterangan.trim() : prev.keterangan,
      allowOverpayment: allowOver,
      updatedAt: now,
    });

    bundle.payments[idx] = updated;

    const auditLog = appendLocalAudit(bundle, actor, {
      entityType: 'payment',
      entityId: prev.id,
      orgCode: prev.orgCode,
      action: 'UPDATE_PAYMENT',
      summary: `Edit transaksi ${prev.id} (${prev.orgName}): Rp${prev.nominal.toLocaleString('id-ID')} → Rp${nominal.toLocaleString('id-ID')}`,
      reason: (input.reason || '').trim(),
      beforeJson: JSON.stringify(prev),
      afterJson: JSON.stringify(updated),
    });

    markPending({ paymentIds: [updated.id] });
    writeLocalBundle(sortBundleStable(bundle));
    broadcastChange(false, 'local');

    const [firestoreSaved, sheetsRes] = await Promise.all([
      commitFirestoreOps([
        { type: 'set', col: COL_PAYMENTS, id: updated.id, data: updated as unknown as Record<string, unknown> },
        { type: 'set', col: COL_AUDIT_LOGS, id: auditLog.id, data: auditLog as unknown as Record<string, unknown> },
      ])
        .then(() => {
          clearPending({ paymentIds: [updated.id] });
          return true;
        })
        .catch((err) => {
          console.warn('[Keuangan] updatePayment Firestore error:', err);
          return false;
        }),
      postFinanceSheetActionWithRetry('updateFinancePayment', {
        payment: updated,
        reason: (input.reason || '').trim(),
        actor: buildActorPayload(actor),
      }),
    ]);

    if (!firestoreSaved && !sheetsRes.saved) {
      throw new Error(sheetsRes.errorMessage || 'Gagal menyimpan perubahan pembayaran ke Spreadsheet & server cloud.');
    }

    return updated;
  },

  /**
   * Reverses / cancels a payment transaction WITHOUT hard deletion so audit history stays intact.
   */
  async reversePayment(paymentId: string, reason: string, actor: User | null): Promise<FinancePayment> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: izin administrator diperlukan untuk membatalkan transaksi.');
    }
    if (actor) lastActiveActor = actor;
    if (!reason.trim()) {
      throw new Error('Alasan pembatalan transaksi wajib diisi untuk pencatatan audit.');
    }

    const bundle = readLocalBundle();
    const idx = bundle.payments.findIndex((p) => p.id === paymentId);
    if (idx < 0) throw new Error('Transaksi tidak ditemukan.');

    const prev = bundle.payments[idx];
    if (prev.status === 'dibatalkan') return prev;

    const now = new Date().toISOString();
    const act = buildActorPayload(actor);
    const reversed: FinancePayment = sanitizePayment({
      ...prev,
      status: 'dibatalkan',
      cancelReason: reason.trim(),
      cancelledBy: act.actorName,
      cancelledAt: now,
      updatedAt: now,
    });

    bundle.payments[idx] = reversed;

    const auditLog = appendLocalAudit(bundle, actor, {
      entityType: 'payment',
      entityId: prev.id,
      orgCode: prev.orgCode,
      action: 'REVERSE_PAYMENT',
      summary: `Batalkan transaksi Rp${prev.nominal.toLocaleString('id-ID')} • ${prev.orgName} (${prev.namaIuran} ${prev.periode})`,
      reason: reason.trim(),
      beforeJson: JSON.stringify(prev),
      afterJson: JSON.stringify(reversed),
    });

    markPending({ paymentIds: [reversed.id] });
    writeLocalBundle(sortBundleStable(bundle));
    broadcastChange(false, 'local');

    const [firestoreSaved, sheetsRes] = await Promise.all([
      commitFirestoreOps([
        { type: 'set', col: COL_PAYMENTS, id: reversed.id, data: reversed as unknown as Record<string, unknown> },
        { type: 'set', col: COL_AUDIT_LOGS, id: auditLog.id, data: auditLog as unknown as Record<string, unknown> },
      ])
        .then(() => {
          clearPending({ paymentIds: [reversed.id] });
          return true;
        })
        .catch((err) => {
          console.warn('[Keuangan] reversePayment Firestore error:', err);
          return false;
        }),
      postFinanceSheetActionWithRetry('reverseFinancePayment', {
        paymentId,
        reason: reason.trim(),
        actor: act,
      }),
    ]);

    if (!firestoreSaved && !sheetsRes.saved) {
      throw new Error(sheetsRes.errorMessage || 'Gagal membatalkan transaksi di Spreadsheet & server cloud.');
    }

    return reversed;
  },

  /**
   * Saves Bendahara Wilayah contact settings in real time to BOTH Firestore and Google Spreadsheet.
   */
  async saveTreasurerContact(
    input: SaveTreasurerInput,
    actor: User | null
  ): Promise<FinanceTreasurerContact> {
    if (!canManageBendaharaContact(actor)) {
      throw new Error('Akses ditolak: hanya Super Admin atau Admin berwenang yang dapat mengatur kontak Bendahara.');
    }
    if (actor) lastActiveActor = actor;

    const namaBendahara = input.namaBendahara.trim();
    const noWhatsapp = normalizeWhatsappNumber(input.noWhatsapp);
    if (!namaBendahara) throw new Error('Nama Bendahara wajib diisi.');
    if (!noWhatsapp || noWhatsapp.length < 9) {
      throw new Error('Nomor WhatsApp tidak valid. Masukkan nomor yang benar (contoh: 081234567890).');
    }

    const bundle = readLocalBundle();
    const prev = bundle.treasurer;
    const now = new Date().toISOString();
    const act = buildActorPayload(actor);

    const treasurer: FinanceTreasurerContact = sanitizeTreasurer({
      id: TREASURER_DOC_ID,
      namaBendahara,
      jabatan: input.jabatan.trim() || 'Bendahara Kwartir Wilayah',
      noWhatsapp,
      email: (input.email || '').trim(),
      fotoUrl: (input.fotoUrl || '').trim(),
      keterangan: (input.keterangan || '').trim(),
      status: input.status,
      updatedBy: act.actorName,
      updatedAt: now,
    });

    bundle.treasurer = treasurer;

    const auditLog = appendLocalAudit(bundle, actor, {
      entityType: 'treasurer',
      entityId: treasurer.id,
      action: prev ? 'UPDATE_TREASURER' : 'CREATE_TREASURER',
      summary: `Simpan kontak Bendahara: ${treasurer.namaBendahara} (${treasurer.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'})`,
      beforeJson: prev ? JSON.stringify(prev) : '',
      afterJson: JSON.stringify(treasurer),
    });

    markPending({ treasurer: true });
    writeLocalBundle(sortBundleStable(bundle));
    broadcastChange(false, 'local');

    const [firestoreSaved, sheetsRes] = await Promise.all([
      commitFirestoreOps([
        { type: 'set', col: COL_SETTINGS, id: TREASURER_DOC_ID, data: treasurer as unknown as Record<string, unknown> },
        { type: 'set', col: COL_AUDIT_LOGS, id: auditLog.id, data: auditLog as unknown as Record<string, unknown> },
      ])
        .then(() => {
          clearPending({ treasurer: true });
          return true;
        })
        .catch((err) => {
          console.warn('[Keuangan] saveTreasurerContact Firestore error:', err);
          return false;
        }),
      postFinanceSheetActionWithRetry('saveFinanceTreasurer', {
        treasurer,
        actor: act,
      }),
    ]);

    if (!firestoreSaved && !sheetsRes.saved) {
      throw new Error(sheetsRes.errorMessage || 'Gagal menyimpan kontak Bendahara ke Spreadsheet & server cloud.');
    }

    return treasurer;
  },

  /**
   * Restores a complete Keuangan Kwarda / PTMA bundle from a Super Admin JSON backup
   * into local cache, Firestore, and Google Spreadsheet.
   */
  async restoreBundleFromBackup(
    rawBundle: Partial<FinanceBundleData>,
    options: { syncToCloud?: boolean; actor?: User | null } = {}
  ): Promise<{ localCount: number; firestoreSynced: boolean; sheetsSynced: boolean }> {
    const actor = options.actor || lastActiveActor;
    const feeTypes = (Array.isArray(rawBundle?.feeTypes) ? rawBundle.feeTypes : [])
      .filter(isValidFeeType)
      .map(sanitizeFeeType);
    const bills = (Array.isArray(rawBundle?.bills) ? rawBundle.bills : [])
      .filter(isValidBill)
      .map(sanitizeBill);
    const payments = (Array.isArray(rawBundle?.payments) ? rawBundle.payments : [])
      .filter(isValidPayment)
      .map(sanitizePayment);
    const treasurer =
      rawBundle?.treasurer && isValidTreasurer(rawBundle.treasurer)
        ? sanitizeTreasurer(rawBundle.treasurer)
        : null;
    const auditLogs = (Array.isArray(rawBundle?.auditLogs) ? rawBundle.auditLogs : [])
      .filter(isValidAuditLog)
      .map(sanitizeAuditLog);

    const nextBundle = sortBundleStable({
      feeTypes,
      bills,
      payments,
      treasurer,
      auditLogs,
    });

    // Clear stale tombstones & pending queues then write restored local bundle
    writeTombstones({ feeTypeIds: {}, billIds: {}, paymentIds: {} });
    writePendingSync({
      feeTypeIds: [],
      billIds: [],
      paymentIds: [],
      treasurer: false,
      deletedFeeTypeIds: [],
      deletedBillIds: [],
      deletedPaymentIds: [],
    });
    writeLocalBundle(nextBundle);
    try {
      localStorage.setItem(FS_MIGRATED_KEY, '1');
    } catch {
      // Ignore storage error
    }
    broadcastChange(true, 'local');

    let firestoreSynced = false;
    let sheetsSynced = false;

    if (options.syncToCloud !== false) {
      const ops: BatchOp[] = [];
      feeTypes.forEach((f) => {
        ops.push({ type: 'set', col: COL_FEE_TYPES, id: f.id, data: f as unknown as Record<string, unknown> });
      });
      bills.forEach((b) => {
        ops.push({ type: 'set', col: COL_BILLS, id: b.id, data: b as unknown as Record<string, unknown> });
      });
      payments.forEach((p) => {
        ops.push({ type: 'set', col: COL_PAYMENTS, id: p.id, data: p as unknown as Record<string, unknown> });
      });
      if (treasurer) {
        ops.push({
          type: 'set',
          col: COL_SETTINGS,
          id: TREASURER_DOC_ID,
          data: treasurer as unknown as Record<string, unknown>,
        });
      }

      if (ops.length > 0 && !isFirestoreQuotaPaused()) {
        try {
          await commitFirestoreOps(ops);
          firestoreSynced = true;
        } catch (err) {
          console.warn('[Keuangan] Firestore restore deferred:', err);
          markPending({
            feeTypeIds: feeTypes.map((f) => f.id),
            billIds: bills.map((b) => b.id),
            paymentIds: payments.map((p) => p.id),
            treasurer: Boolean(treasurer),
          });
        }
      } else if (ops.length === 0) {
        firestoreSynced = true;
      }

      if (isSheetsApiConfigured()) {
        try {
          const emptySheetBundle: FinanceBundleData = {
            feeTypes: [],
            bills: [],
            payments: [],
            treasurer: null,
            auditLogs: [],
          };
          const pushRes = await pushMissingToSpreadsheet(nextBundle, emptySheetBundle, actor || null);
          sheetsSynced = pushRes.synced;
        } catch (err) {
          console.warn('[Keuangan] Spreadsheet restore warning:', err);
        }
      }
    }

    broadcastChange(true, firestoreSynced ? 'firestore' : 'local');
    return {
      localCount: feeTypes.length + bills.length + payments.length + (treasurer ? 1 : 0),
      firestoreSynced,
      sheetsSynced,
    };
  },
};
