import {
  OrganizationEntityType,
  SktAuditLog,
  SktBundleData,
  SktExamSession,
  SktJenjangId,
  SktParticipant,
  SktPelatihAssignment,
  SktPelatihStatus,
  SktQuestion,
  SktQuestionSnapshotItem,
  SktScoreItem,
  SktStlRecord,
  SktTingkatId,
  User,
} from '../types';
import { fetchSheetsApi, postSheetsApi } from '../utils/sheetsClient';
import { getKwardaPtmaByCode } from '../utils/kwardaPtmaUtils';
import { canManageSktAdmin, isPelatihQabilahUser } from '../utils/authRoles';
import {
  computeExamProgress,
  evaluateSingleSktScore,
  extractMemberKtaNumber,
  generateUniqueStlNumber,
  normalizeStlNumberForPrint,
  getActiveQuestionsForLevel,
  getSktFullLabel,
  getSktStlNomenclature,
  normalizeSktWhatsappDigits,
  resolveStrictMemberOrgCode,
} from '../utils/sktUtils';
import { resolveSingleCode } from '../data/kwardaList';
import { sheetsService } from './sheetsService';

const STORAGE_KEY = 'satuhw_skt_bundle_v1';
const RETRY_QUEUE_KEY = 'satuhw_skt_retry_queue_v1';
const DELETED_CACHE_KEY = 'satuhw_skt_deleted_cache_v1';
const BROADCAST_CHANNEL = 'satuhw_realtime_skt_hw';

type SktListener = (info?: { forceRefresh?: boolean }) => void;

interface PendingMutation {
  id: string;
  action: string;
  payload: Record<string, any>;
  createdAt: string;
  retries: number;
}

const listeners = new Set<SktListener>();
let broadcastChannel: BroadcastChannel | null = null;
let lastRemoteSyncAt = 0;
let pendingFetchPromise: Promise<SktBundleData> | null = null;
let flushingRetryQueue = false;

function getEmptyBundle(): SktBundleData {
  return {
    pelatihList: [],
    bankSoal: [],
    peserta: [],
    ujian: [],
    penilaian: [],
    stlList: [],
    logs: [],
  };
}

function readLocalBundle(): SktBundleData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getEmptyBundle();
    const parsed = JSON.parse(raw);
    return {
      pelatihList: Array.isArray(parsed.pelatihList) ? parsed.pelatihList : [],
      bankSoal: Array.isArray(parsed.bankSoal) ? parsed.bankSoal : [],
      peserta: Array.isArray(parsed.peserta) ? parsed.peserta : [],
      ujian: Array.isArray(parsed.ujian) ? parsed.ujian : [],
      penilaian: Array.isArray(parsed.penilaian) ? parsed.penilaian : [],
      stlList: Array.isArray(parsed.stlList) ? parsed.stlList : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
  } catch {
    return getEmptyBundle();
  }
}

function writeLocalBundle(bundle: SktBundleData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch (err) {
    console.warn('[SKT HW] Failed writing local cache:', err);
  }
}

function readRetryQueue(): PendingMutation[] {
  try {
    const raw = localStorage.getItem(RETRY_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRetryQueue(queue: PendingMutation[]): void {
  try {
    localStorage.setItem(RETRY_QUEUE_KEY, JSON.stringify(queue.slice(-80)));
  } catch {
    // ignore storage quota
  }
}

interface DeletedGuardState {
  participantIds: string[];
  examIds: string[];
  updatedAt: number;
}

function readDeletedGuard(): DeletedGuardState {
  try {
    const raw = localStorage.getItem(DELETED_CACHE_KEY);
    if (!raw) return { participantIds: [], examIds: [], updatedAt: 0 };
    const parsed = JSON.parse(raw);
    return {
      participantIds: Array.isArray(parsed?.participantIds) ? parsed.participantIds.map(String) : [],
      examIds: Array.isArray(parsed?.examIds) ? parsed.examIds.map(String) : [],
      updatedAt: Number(parsed?.updatedAt) || 0,
    };
  } catch {
    return { participantIds: [], examIds: [], updatedAt: 0 };
  }
}

function writeDeletedGuard(state: DeletedGuardState): void {
  try {
    localStorage.setItem(DELETED_CACHE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}

function markIdsPendingDelete(participantIds: string[], examIds: string[]): void {
  const curr = readDeletedGuard();
  const nextP = Array.from(new Set([...curr.participantIds, ...participantIds.filter(Boolean)]));
  const nextE = Array.from(new Set([...curr.examIds, ...examIds.filter(Boolean)]));
  writeDeletedGuard({ participantIds: nextP, examIds: nextE, updatedAt: Date.now() });
}

function unmarkIdsPendingDelete(participantIds: string[], examIds: string[]): void {
  const curr = readDeletedGuard();
  const pSet = new Set(participantIds);
  const eSet = new Set(examIds);
  writeDeletedGuard({
    participantIds: curr.participantIds.filter((id) => !pSet.has(id)),
    examIds: curr.examIds.filter((id) => !eSet.has(id)),
    updatedAt: curr.updatedAt,
  });
}

function initBroadcast() {
  if (typeof window === 'undefined') return;
  if (!broadcastChannel && 'BroadcastChannel' in window) {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL);
      broadcastChannel.onmessage = (evt) => {
        notifyListeners({ forceRefresh: Boolean(evt?.data?.forceRefresh) });
      };
    } catch {
      // ignore unsupported
    }
  }
}

if (typeof window !== 'undefined') {
  initBroadcast();
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      notifyListeners({ forceRefresh: false });
    }
  });
  window.addEventListener('online', () => {
    sktService.flushPendingSync().catch(() => {});
  });
}

function notifyListeners(info?: { forceRefresh?: boolean }) {
  listeners.forEach((cb) => {
    try {
      cb(info);
    } catch {
      // ignore
    }
  });
}

function broadcastChange(forceRefresh = false) {
  notifyListeners({ forceRefresh });
  try {
    broadcastChannel?.postMessage({ type: 'SKT_UPDATED', forceRefresh, ts: Date.now() });
  } catch {
    // ignore
  }
}

function buildActorPayload(actor: User | null) {
  return {
    actorId: actor?.id || actor?.uid || '',
    actorName: actor?.namaLengkap || actor?.nama || actor?.email || 'Pengguna SATU HW',
    actorEmail: actor?.email || '',
    actorRole: actor?.role || actor?.activeRole || '',
  };
}

function appendLocalLog(
  bundle: SktBundleData,
  actor: User | null,
  entry: Omit<SktAuditLog, 'id' | 'actorId' | 'actorName' | 'actorEmail' | 'actorRole' | 'createdAt'>
): SktAuditLog {
  const act = buildActorPayload(actor);
  const log: SktAuditLog = {
    id: `SKTLOG-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    ...entry,
    actorId: act.actorId,
    actorName: act.actorName,
    actorEmail: act.actorEmail,
    actorRole: act.actorRole,
    createdAt: new Date().toISOString(),
  };
  bundle.logs = [log, ...bundle.logs].slice(0, 600);
  return log;
}

/**
 * Posts to Google Sheets Apps Script with automatic exponential backoff retry (up to 3 tries)
 * and offline queue fallback so no data is ever lost on transient network drops.
 */
async function postSktActionWithRetry(
  action: string,
  payload: Record<string, any>,
  maxRetries = 3
): Promise<any | null> {
  let attempt = 0;
  let lastError: any = null;
  while (attempt < maxRetries) {
    try {
      const res = await postSheetsApi({ action, ...payload }, 20000);
      if (res && !res.error) {
        return res;
      }
      if (res && res.error) {
        const msg = String(res.error);
        if (
          msg.toLowerCase().includes('action not found') ||
          msg.toLowerCase().includes('belum tersedia') ||
          msg.toLowerCase().includes('tidak ditemukan')
        ) {
          break;
        }
        return res;
      }
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('action not found') || msg.includes('belum tersedia')) {
        break;
      }
    }
    attempt += 1;
    if (attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, 450 * attempt));
    }
  }

  // Enqueue mutation for automatic retry once Spreadsheet connection/deploy is reachable
  const queue = readRetryQueue();
  const deduped = queue.filter((q) => !(q.action === action && JSON.stringify(q.payload) === JSON.stringify(payload)));
  deduped.push({
    id: `RETRY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    action,
    payload,
    createdAt: new Date().toISOString(),
    retries: attempt,
  });
  writeRetryQueue(deduped);
  if (lastError) {
    console.warn(`[SKT HW] Queued ${action} for retry:`, lastError);
  }
  return null;
}

function mergeByIdWithTimestamp<T extends { id: string; updatedAt?: string }>(
  localItems: T[],
  remoteItems: T[]
): T[] {
  const map = new Map<string, T>();
  localItems.forEach((item) => {
    if (item && item.id) map.set(item.id, item);
  });
  remoteItems.forEach((item) => {
    if (!item || !item.id) return;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      const prevTs = prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
      const nextTs = item.updatedAt ? new Date(item.updatedAt).getTime() : 0;
      map.set(item.id, nextTs >= prevTs ? item : prev);
    }
  });
  return Array.from(map.values());
}

function mergeBundles(local: SktBundleData, remote: SktBundleData): SktBundleData {
  const remoteHasAny =
    remote.pelatihList.length > 0 ||
    remote.bankSoal.length > 0 ||
    remote.peserta.length > 0 ||
    remote.ujian.length > 0 ||
    remote.penilaian.length > 0 ||
    remote.stlList.length > 0;

  if (!remoteHasAny) {
    return local;
  }

  const guard = readDeletedGuard();
  const hasPendingRetries = readRetryQueue().length > 0;
  const delP = new Set(hasPendingRetries || Date.now() - guard.updatedAt < 45000 ? guard.participantIds : []);
  const delE = new Set(hasPendingRetries || Date.now() - guard.updatedAt < 45000 ? guard.examIds : []);

  const applyDeleteGuard = (b: SktBundleData): SktBundleData => {
    if (delP.size === 0 && delE.size === 0) return b;
    return {
      ...b,
      peserta: b.peserta.filter((p) => !delP.has(p.id) && !delE.has(p.examId)),
      ujian: b.ujian.filter((u) => !delE.has(u.id) && !delP.has(u.participantId)),
      penilaian: b.penilaian.filter((s) => !delE.has(s.examId) && !delP.has(s.participantId)),
      stlList: b.stlList.filter((s) => !delE.has(s.examId) && !delP.has(s.participantId)),
    };
  };

  if (!hasPendingRetries) {
    return applyDeleteGuard({
      pelatihList: remote.pelatihList,
      bankSoal: remote.bankSoal,
      peserta: remote.peserta,
      ujian: remote.ujian,
      penilaian: remote.penilaian,
      stlList: remote.stlList,
      logs: remote.logs.length > 0 ? remote.logs : local.logs,
    });
  }

  return applyDeleteGuard({
    pelatihList: mergeByIdWithTimestamp(local.pelatihList, remote.pelatihList),
    bankSoal: mergeByIdWithTimestamp(local.bankSoal, remote.bankSoal),
    peserta: mergeByIdWithTimestamp(local.peserta, remote.peserta),
    ujian: mergeByIdWithTimestamp(local.ujian, remote.ujian),
    penilaian: mergeByIdWithTimestamp(local.penilaian, remote.penilaian),
    stlList: mergeByIdWithTimestamp(local.stlList, remote.stlList),
    logs: mergeByIdWithTimestamp(local.logs as any, remote.logs as any)
      .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 600) as SktAuditLog[],
  });
}

export interface SavePelatihInput {
  id?: string;
  memberId: string;
  namaLengkap: string;
  email: string;
  noWhatsapp: string;
  noKta?: string;
  orgCode: string;
  qabilahId?: string;
  qabilahName: string;
  status?: SktPelatihStatus;
}

export interface SaveQuestionInput {
  id?: string;
  jenjang: SktJenjangId;
  tingkat: SktTingkatId;
  nomorUrut?: number;
  pertanyaan: string;
  statusAktif?: boolean;
}

export interface RegisterParticipantsInput {
  orgCode: string;
  qabilahId?: string;
  qabilahName: string;
  jenjang: SktJenjangId;
  tingkat: SktTingkatId;
  members: Array<{
    memberId: string;
    namaLengkap: string;
    email?: string;
    noKta?: string;
    qabilahName?: string;
    asalKwarda?: string;
    memberOrgCode?: string;
  }>;
}

export interface SaveAssessmentInput {
  examId: string;
  scores: Array<{
    questionId: string;
    nilai: 1 | 2 | 3 | 4 | 5;
    catatan?: string;
  }>;
  attemptNote?: string;
}

export interface IssueStlInput {
  examId: string;
  tanggalPelantikan: string;
  tempatPenerbitan: string;
  pemimpinQabilah: string;
  jabatanPenandatangan?: string;
  noKtaOverride?: string;
  qabilahNameOverride?: string;
}

export const sktService = {
  subscribe(listener: SktListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getLocalSnapshot(): SktBundleData {
    return readLocalBundle();
  },

  getPendingRetryCount(): number {
    return readRetryQueue().length;
  },

  async flushPendingSync(): Promise<number> {
    if (flushingRetryQueue) return 0;
    const queue = readRetryQueue();
    if (queue.length === 0) return 0;

    flushingRetryQueue = true;
    let synced = 0;
    const remaining: PendingMutation[] = [];
    try {
      for (const item of queue) {
        try {
          const res = await postSheetsApi({ action: item.action, ...item.payload }, 15000);
          if (res && !res.error) {
            synced += 1;
          } else {
            remaining.push({ ...item, retries: item.retries + 1 });
          }
        } catch {
          remaining.push({ ...item, retries: item.retries + 1 });
        }
      }
      writeRetryQueue(remaining);
      if (synced > 0) {
        broadcastChange(true);
      }
    } finally {
      flushingRetryQueue = false;
    }
    return synced;
  },

  async getBundle(options: {
    forceRefresh?: boolean;
    orgCode?: string;
    actor?: User | null;
  } = {}): Promise<SktBundleData> {
    const local = readLocalBundle();
    const now = Date.now();
    const shouldFetchRemote = Boolean(options.forceRefresh) || now - lastRemoteSyncAt > 12000;

    if (!shouldFetchRemote) {
      return local;
    }

    if (pendingFetchPromise && !options.forceRefresh) {
      return pendingFetchPromise;
    }

    const fetchPromise = (async () => {
      try {
        // Attempt flushing queued writes first
        if (readRetryQueue().length > 0) {
          await this.flushPendingSync().catch(() => {});
        }

        const act = buildActorPayload(options.actor || null);
        const res = await fetchSheetsApi(
          'getSktBundle',
          {
            orgCode: options.orgCode || '',
            actorId: act.actorId,
            actorEmail: act.actorEmail,
            actorRole: act.actorRole,
          },
          18000
        );

        if (res && !res.error && (res.pelatihList || res.bankSoal || res.ujian || res.peserta)) {
          const remote: SktBundleData = {
            pelatihList: Array.isArray(res.pelatihList) ? res.pelatihList : [],
            bankSoal: Array.isArray(res.bankSoal) ? res.bankSoal : [],
            peserta: Array.isArray(res.peserta) ? res.peserta : [],
            ujian: Array.isArray(res.ujian) ? res.ujian : [],
            penilaian: Array.isArray(res.penilaian) ? res.penilaian : [],
            stlList: Array.isArray(res.stlList) ? res.stlList : [],
            logs: Array.isArray(res.logs) ? res.logs : [],
          };
          const merged = mergeBundles(readLocalBundle(), remote);
          writeLocalBundle(merged);
          lastRemoteSyncAt = Date.now();
          return merged;
        }
      } catch (err) {
        console.warn('[SKT HW] Remote sync fallback to local cache:', err);
      } finally {
        pendingFetchPromise = null;
      }
      return readLocalBundle();
    })();

    pendingFetchPromise = fetchPromise;
    return fetchPromise;
  },

  // -------------------------------------------------------------------------
  // 1. MANAJEMEN PELATIH QABILAH (ADMIN ONLY)
  // -------------------------------------------------------------------------
  async savePelatih(input: SavePelatihInput, actor: User | null): Promise<{ ok: boolean; error?: string; record?: SktPelatihAssignment }> {
    if (!canManageSktAdmin(actor)) {
      return { ok: false, error: 'Hanya Admin yang dapat menetapkan Pelatih Qabilah.' };
    }

    const cleanOrg = String(input.orgCode || '').trim().padStart(2, '0');
    const orgEntity = getKwardaPtmaByCode(cleanOrg);
    if (!orgEntity) {
      return { ok: false, error: 'Kwarda / Qabilah PTMA tidak valid.' };
    }
    const cleanQabilah = String(input.qabilahName || '').trim();
    if (!cleanQabilah) {
      return { ok: false, error: 'Nama Qabilah wajib diisi.' };
    }
    if (!input.memberId || !input.namaLengkap) {
      return { ok: false, error: 'Anggota Pelatih Qabilah wajib dipilih dari database SATU HW.' };
    }

    const bundle = readLocalBundle();
    const now = new Date().toISOString();
    const existing = input.id
      ? bundle.pelatihList.find((p) => p.id === input.id)
      : bundle.pelatihList.find(
          (p) =>
            String(p.memberId) === String(input.memberId) &&
            p.orgCode === cleanOrg &&
            p.qabilahName.toLowerCase() === cleanQabilah.toLowerCase()
        );

    const record: SktPelatihAssignment = {
      id: existing?.id || input.id || `SKTPEL-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      memberId: String(input.memberId).trim(),
      namaLengkap: String(input.namaLengkap).trim(),
      email: String(input.email || '').trim().toLowerCase(),
      noWhatsapp: normalizeSktWhatsappDigits(input.noWhatsapp) || String(input.noWhatsapp || '').trim(),
      noKta: String(input.noKta || '').trim(),
      orgCode: cleanOrg,
      orgName: orgEntity.name,
      orgType: orgEntity.type,
      qabilahId: String(input.qabilahId || '').trim(),
      qabilahName: cleanQabilah,
      status: input.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      assignedBy: existing?.assignedBy || actor?.namaLengkap || actor?.email || 'Admin',
      assignedAt: existing?.assignedAt || now,
      updatedAt: now,
    };

    const nextList = bundle.pelatihList.filter((p) => p.id !== record.id);
    nextList.unshift(record);
    bundle.pelatihList = nextList;

    appendLocalLog(bundle, actor, {
      action: existing ? 'UPDATE_PELATIH' : 'ASSIGN_PELATIH',
      entityType: 'pelatih',
      entityId: record.id,
      orgCode: record.orgCode,
      qabilahName: record.qabilahName,
      summary: `${existing ? 'Perbarui' : 'Tetapkan'} Pelatih Qabilah: ${record.namaLengkap} (${record.qabilahName}, ${record.orgName}) [${record.status}]`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    // Sync 'pelatih_qabilah' role onto member profile in existing Users directory
    try {
      const members = await sheetsService.getMembers(false);
      const targetMember = members.find(
        (m) =>
          String(m.id) === String(record.memberId) ||
          (record.email && String(m.email || '').toLowerCase() === record.email)
      );
      if (targetMember) {
        const hasAnyActiveForMember = bundle.pelatihList.some(
          (p) =>
            p.status === 'aktif' &&
            (String(p.memberId) === String(targetMember.id) ||
              (record.email && p.email === record.email))
        );
        const currentRoles = Array.isArray(targetMember.roles)
          ? [...targetMember.roles]
          : [targetMember.role || 'umum'];
        let nextRoles = currentRoles.filter((r) => String(r).toLowerCase() !== 'pelatih_qabilah');
        if (hasAnyActiveForMember) {
          nextRoles.push('pelatih_qabilah' as any);
        }
        if (nextRoles.length === 0) nextRoles = ['umum' as any];
        const nextPrimary =
          String(targetMember.role).toLowerCase() === 'pelatih_qabilah' && !hasAnyActiveForMember
            ? nextRoles[0]
            : targetMember.role;

        await sheetsService.updateMember(targetMember.id, {
          role: nextPrimary as any,
          roles: Array.from(new Set(nextRoles)) as any,
        });
      }
    } catch (err) {
      console.warn('[SKT HW] Non-blocking member role sync warning:', err);
    }

    const res = await postSktActionWithRetry('saveSktPelatih', {
      pelatih: record,
      actor: buildActorPayload(actor),
    });
    if (res?.error) {
      return { ok: false, error: String(res.error) };
    }
    return { ok: true, record: res?.pelatih || record };
  },

  async deletePelatih(id: string, actor: User | null): Promise<{ ok: boolean; error?: string }> {
    if (!canManageSktAdmin(actor)) {
      return { ok: false, error: 'Hanya Admin yang dapat menghapus penugasan Pelatih Qabilah.' };
    }
    const bundle = readLocalBundle();
    const target = bundle.pelatihList.find((p) => p.id === id);
    if (!target) return { ok: false, error: 'Data Pelatih tidak ditemukan.' };

    bundle.pelatihList = bundle.pelatihList.filter((p) => p.id !== id);
    appendLocalLog(bundle, actor, {
      action: 'DELETE_PELATIH',
      entityType: 'pelatih',
      entityId: id,
      orgCode: target.orgCode,
      qabilahName: target.qabilahName,
      summary: `Hapus penugasan Pelatih Qabilah: ${target.namaLengkap} (${target.qabilahName})`,
    });
    writeLocalBundle(bundle);
    broadcastChange(false);

    // If member has no remaining active Pelatih Qabilah assignments, remove role cleanly
    try {
      const stillActive = bundle.pelatihList.some(
        (p) =>
          p.status === 'aktif' &&
          (String(p.memberId) === String(target.memberId) || (target.email && p.email === target.email))
      );
      if (!stillActive) {
        const members = await sheetsService.getMembers(false);
        const member = members.find(
          (m) =>
            String(m.id) === String(target.memberId) ||
            (target.email && String(m.email || '').toLowerCase() === target.email)
        );
        if (member) {
          const nextRoles = (Array.isArray(member.roles) ? member.roles : [member.role || 'umum']).filter(
            (r) => String(r).toLowerCase() !== 'pelatih_qabilah'
          );
          const safeRoles = nextRoles.length > 0 ? nextRoles : (['umum'] as any);
          await sheetsService.updateMember(member.id, {
            role: (String(member.role).toLowerCase() === 'pelatih_qabilah' ? safeRoles[0] : member.role) as any,
            roles: safeRoles,
          });
        }
      }
    } catch {
      // non-blocking
    }

    const res = await postSktActionWithRetry('deleteSktPelatih', {
      id,
      actor: buildActorPayload(actor),
    });
    if (res?.error) return { ok: false, error: String(res.error) };
    return { ok: true };
  },

  // -------------------------------------------------------------------------
  // 2. BANK SOAL SKT (ADMIN ONLY)
  // -------------------------------------------------------------------------
  async saveQuestion(input: SaveQuestionInput, actor: User | null): Promise<{ ok: boolean; error?: string; question?: SktQuestion }> {
    if (!canManageSktAdmin(actor)) {
      return { ok: false, error: 'Hanya Admin yang dapat mengelola Bank Soal SKT.' };
    }
    const cleanText = String(input.pertanyaan || '').trim();
    if (!cleanText) {
      return { ok: false, error: 'Teks pertanyaan SKT wajib diisi.' };
    }

    const bundle = readLocalBundle();
    const now = new Date().toISOString();
    const existing = input.id ? bundle.bankSoal.find((q) => q.id === input.id) : undefined;
    const sameLevel = bundle.bankSoal.filter(
      (q) => q.jenjang === input.jenjang && q.tingkat === input.tingkat
    );
    const maxOrder = sameLevel.reduce((acc, q) => Math.max(acc, Number(q.nomorUrut) || 0), 0);

    const record: SktQuestion = {
      id: existing?.id || input.id || `SKTQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      jenjang: input.jenjang,
      tingkat: input.tingkat,
      nomorUrut:
        input.nomorUrut !== undefined && Number(input.nomorUrut) > 0
          ? Math.round(Number(input.nomorUrut))
          : existing?.nomorUrut || maxOrder + 1,
      pertanyaan: cleanText,
      statusAktif: input.statusAktif !== undefined ? Boolean(input.statusAktif) : existing ? existing.statusAktif : true,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    bundle.bankSoal = [...bundle.bankSoal.filter((q) => q.id !== record.id), record].sort(
      (a, b) => a.nomorUrut - b.nomorUrut
    );

    appendLocalLog(bundle, actor, {
      action: existing ? 'UPDATE_SOAL' : 'CREATE_SOAL',
      entityType: 'bank_soal',
      entityId: record.id,
      summary: `${existing ? 'Edit' : 'Tambah'} soal #${record.nomorUrut} (${getSktFullLabel(record.jenjang, record.tingkat)})`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('saveSktQuestion', {
      question: record,
      actor: buildActorPayload(actor),
    });
    if (res?.error) return { ok: false, error: String(res.error) };
    return { ok: true, question: res?.question || record };
  },

  async saveQuestionsBatch(
    items: SaveQuestionInput[],
    actor: User | null
  ): Promise<{ ok: boolean; error?: string; count: number }> {
    if (!canManageSktAdmin(actor)) {
      return { ok: false, error: 'Hanya Admin yang dapat mengimpor Bank Soal SKT.', count: 0 };
    }
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: 'Daftar soal kosong.', count: 0 };
    }

    const bundle = readLocalBundle();
    const now = new Date().toISOString();
    const orderCounters = new Map<string, number>();

    bundle.bankSoal.forEach((q) => {
      const k = `${q.jenjang}:${q.tingkat}`;
      orderCounters.set(k, Math.max(orderCounters.get(k) || 0, Number(q.nomorUrut) || 0));
    });

    const created: SktQuestion[] = [];
    items.forEach((item, idx) => {
      const cleanText = String(item.pertanyaan || '').trim();
      if (!cleanText) return;
      const k = `${item.jenjang}:${item.tingkat}`;
      const nextOrder = item.nomorUrut && item.nomorUrut > 0 ? Math.round(item.nomorUrut) : (orderCounters.get(k) || 0) + 1;
      orderCounters.set(k, Math.max(orderCounters.get(k) || 0, nextOrder));

      const q: SktQuestion = {
        id: item.id || `SKTQ-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 900)}`,
        jenjang: item.jenjang,
        tingkat: item.tingkat,
        nomorUrut: nextOrder,
        pertanyaan: cleanText,
        statusAktif: item.statusAktif !== undefined ? Boolean(item.statusAktif) : true,
        createdAt: now,
        updatedAt: now,
      };
      created.push(q);
    });

    if (created.length === 0) {
      return { ok: false, error: 'Tidak ada soal valid yang dapat disimpan.', count: 0 };
    }

    const createdIds = new Set(created.map((c) => c.id));
    bundle.bankSoal = [...bundle.bankSoal.filter((q) => !createdIds.has(q.id)), ...created].sort(
      (a, b) => a.nomorUrut - b.nomorUrut
    );

    appendLocalLog(bundle, actor, {
      action: 'BATCH_IMPORT_SOAL',
      entityType: 'bank_soal',
      entityId: `BATCH-${Date.now()}`,
      summary: `Simpan massal ${created.length} soal SKT ke Bank Soal`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('saveSktQuestionsBatch', {
      questions: created,
      actor: buildActorPayload(actor),
    });
    if (res?.error) return { ok: false, error: String(res.error), count: 0 };
    return { ok: true, count: created.length };
  },

  async deleteQuestion(id: string, actor: User | null): Promise<{ ok: boolean; error?: string }> {
    if (!canManageSktAdmin(actor)) {
      return { ok: false, error: 'Hanya Admin yang dapat menghapus soal SKT.' };
    }
    const bundle = readLocalBundle();
    const target = bundle.bankSoal.find((q) => q.id === id);
    if (!target) return { ok: false, error: 'Soal tidak ditemukan.' };

    bundle.bankSoal = bundle.bankSoal.filter((q) => q.id !== id);
    appendLocalLog(bundle, actor, {
      action: 'DELETE_SOAL',
      entityType: 'bank_soal',
      entityId: id,
      summary: `Hapus soal #${target.nomorUrut} (${getSktFullLabel(target.jenjang, target.tingkat)})`,
    });
    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('deleteSktQuestion', {
      id,
      actor: buildActorPayload(actor),
    });
    if (res?.error) return { ok: false, error: String(res.error) };
    return { ok: true };
  },

  async reorderQuestions(
    jenjang: SktJenjangId,
    tingkat: SktTingkatId,
    orderedIds: string[],
    actor: User | null
  ): Promise<{ ok: boolean; error?: string }> {
    if (!canManageSktAdmin(actor)) {
      return { ok: false, error: 'Hanya Admin yang dapat mengatur urutan soal.' };
    }
    const bundle = readLocalBundle();
    const now = new Date().toISOString();
    const updatedBatch: SktQuestion[] = [];

    bundle.bankSoal = bundle.bankSoal.map((q) => {
      if (q.jenjang === jenjang && q.tingkat === tingkat) {
        const idx = orderedIds.indexOf(q.id);
        if (idx !== -1) {
          const next = { ...q, nomorUrut: idx + 1, updatedAt: now };
          updatedBatch.push(next);
          return next;
        }
      }
      return q;
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('saveSktQuestionsBatch', {
      questions: updatedBatch,
      actor: buildActorPayload(actor),
    });
    if (res?.error) return { ok: false, error: String(res.error) };
    return { ok: true };
  },

  // -------------------------------------------------------------------------
  // 3. PENDAFTARAN PESERTA UKT (PELATIH QABILAH / ADMIN)
  // -------------------------------------------------------------------------
  async registerParticipants(
    input: RegisterParticipantsInput,
    actor: User | null
  ): Promise<{
    ok: boolean;
    error?: string;
    added: SktParticipant[];
    skipped: Array<{ namaLengkap: string; reason: string }>;
  }> {
    const bundle = readLocalBundle();
    const isAdmin = canManageSktAdmin(actor);
    const isPelatih = isPelatihQabilahUser(actor, bundle.pelatihList);
    if (!isAdmin && !isPelatih) {
      return { ok: false, error: 'Anda tidak memiliki izin mendaftarkan peserta UKT.', added: [], skipped: [] };
    }

    const cleanOrg = String(input.orgCode || '').trim().padStart(2, '0');
    const orgEntity = getKwardaPtmaByCode(cleanOrg);
    if (!orgEntity) {
      return { ok: false, error: 'Kwarda / Qabilah PTMA tidak valid.', added: [], skipped: [] };
    }
    const rawQabilahInput = String(input.qabilahName || '').trim();
    const cleanQabilah = rawQabilahInput === '-' ? '' : rawQabilahInput;
    if (!cleanQabilah) {
      return { ok: false, error: 'Asal Qabilah wajib dipilih.', added: [], skipped: [] };
    }

    // Scope check for Pelatih Qabilah (must match assigned Kwarda/PTMA or Pelatih's own Kwarda/PTMA)
    if (!isAdmin) {
      const uid = String(actor?.id || actor?.uid || '').trim().toLowerCase();
      const email = String(actor?.email || '').trim().toLowerCase();
      const myAssignments = bundle.pelatihList.filter(
        (p) =>
          p.status === 'aktif' &&
          ((uid && String(p.memberId).toLowerCase() === uid) || (email && p.email === email))
      );
      if (myAssignments.length > 0) {
        const permitted = myAssignments.some((a) => a.orgCode === cleanOrg);
        if (!permitted) {
          return {
            ok: false,
            error: 'Pelatih Qabilah hanya dapat mendaftarkan peserta pada Kwarda / PTMA penugasannya.',
            added: [],
            skipped: [],
          };
        }
      } else {
        const actorOrgCode = resolveStrictMemberOrgCode(actor);
        if (!actorOrgCode || actorOrgCode !== cleanOrg) {
          return {
            ok: false,
            error: 'Pelatih Qabilah hanya dapat mendaftarkan peserta pada Kwarda / PTMA asalnya sendiri.',
            added: [],
            skipped: [],
          };
        }
      }
    }

    const activeQuestions = getActiveQuestionsForLevel(bundle.bankSoal, input.jenjang, input.tingkat);
    const now = new Date().toISOString();
    const added: SktParticipant[] = [];
    const createdExams: SktExamSession[] = [];
    const skipped: Array<{ namaLengkap: string; reason: string }> = [];

    input.members.forEach((m, idx) => {
      const memberId = String(m.memberId || '').trim();
      if (!memberId) return;

      // Strictly enforce same Kwarda / PTMA for non-admin Pelatih Qabilah
      if (!isAdmin) {
        const mOrg = m.memberOrgCode
          ? String(m.memberOrgCode).trim().padStart(2, '0')
          : resolveSingleCode(m.asalKwarda) || '';
        if (!mOrg || mOrg !== cleanOrg) {
          skipped.push({
            namaLengkap: m.namaLengkap,
            reason: `Asal Kwarda / PTMA berbeda dari ${orgEntity.name}`,
          });
          return;
        }
      }

      // Prevent duplicate enrollment for same member + same jenjang & tingkat if already active or graduated
      const duplicate = bundle.ujian.find(
        (u) =>
          String(u.memberId) === memberId &&
          u.jenjang === input.jenjang &&
          u.tingkat === input.tingkat &&
          ['belum_dimulai', 'sedang_diuji', 'belum_tuntas', 'lulus'].includes(u.status)
      );
      if (duplicate) {
        skipped.push({
          namaLengkap: m.namaLengkap,
          reason:
            duplicate.status === 'lulus'
              ? 'Sudah LULUS pada tingkatan ini'
              : 'Sudah terdaftar pada ujian aktif tingkatan ini',
        });
        return;
      }

      const participantId = `SKTPES-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 900)}`;
      const examId = `SKTUJN-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 900)}`;
      const rawMemberQab = String(m.qabilahName || '').trim();
      const qabilahFinal = cleanQabilah || (rawMemberQab === '-' ? '' : rawMemberQab) || orgEntity.name;

      const participant: SktParticipant = {
        id: participantId,
        memberId,
        namaLengkap: String(m.namaLengkap || '').trim(),
        email: String(m.email || '').trim().toLowerCase(),
        noKta: String(m.noKta || '').trim(),
        orgCode: cleanOrg,
        orgName: orgEntity.name,
        orgType: orgEntity.type,
        qabilahId: String(input.qabilahId || '').trim(),
        qabilahName: qabilahFinal,
        jenjang: input.jenjang,
        tingkat: input.tingkat,
        pelatihId: actor?.id || actor?.uid || '',
        pelatihName: actor?.namaLengkap || actor?.email || 'Pelatih Qabilah',
        examId,
        status: 'belum_dimulai',
        createdAt: now,
        updatedAt: now,
      };

      const exam: SktExamSession = {
        id: examId,
        participantId,
        memberId,
        namaLengkap: participant.namaLengkap,
        email: participant.email,
        noKta: participant.noKta,
        orgCode: cleanOrg,
        orgName: orgEntity.name,
        orgType: orgEntity.type,
        qabilahId: participant.qabilahId,
        qabilahName: qabilahFinal,
        jenjang: input.jenjang,
        tingkat: input.tingkat,
        pelatihId: participant.pelatihId,
        pelatihName: participant.pelatihName,
        status: 'belum_dimulai',
        totalQuestions: activeQuestions.length,
        tuntasCount: 0,
        scorePercent: 0,
        progressPercent: 0,
        attemptCount: 0,
        questionSnapshot: [],
        attemptHistory: [],
        createdAt: now,
        updatedAt: now,
      };

      added.push(participant);
      createdExams.push(exam);
    });

    if (added.length === 0) {
      return {
        ok: false,
        error: skipped[0]?.reason || 'Tidak ada peserta baru yang dapat didaftarkan.',
        added: [],
        skipped,
      };
    }

    bundle.peserta = [...added, ...bundle.peserta];
    bundle.ujian = [...createdExams, ...bundle.ujian];

    appendLocalLog(bundle, actor, {
      action: 'REGISTER_PESERTA',
      entityType: 'peserta',
      entityId: added.map((a) => a.id).join(','),
      orgCode: cleanOrg,
      qabilahName: cleanQabilah,
      summary: `Daftarkan ${added.length} peserta UKT ${getSktFullLabel(input.jenjang, input.tingkat)} (${cleanQabilah})`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('registerSktParticipants', {
      peserta: added,
      ujian: createdExams,
      actor: buildActorPayload(actor),
    });
    if (res?.error) {
      return { ok: false, error: String(res.error), added, skipped };
    }
    return { ok: true, added, skipped };
  },

  async removeParticipant(
    participantIdOrExamId: string,
    actor: User | null
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await this.removeParticipantsBatch([{ participantId: participantIdOrExamId, examId: participantIdOrExamId }], actor);
    return { ok: res.ok, error: res.error };
  },

  async removeParticipantsBatch(
    targets: Array<{ participantId?: string; examId?: string }>,
    actor: User | null
  ): Promise<{ ok: boolean; error?: string; deletedCount: number }> {
    const bundle = readLocalBundle();
    const isAdmin = canManageSktAdmin(actor);
    const isPelatih = isPelatihQabilahUser(actor, bundle.pelatihList);
    if (!isAdmin && !isPelatih) {
      return { ok: false, error: 'Anda tidak memiliki izin menghapus peserta UKT.', deletedCount: 0 };
    }

    const uid = String(actor?.id || actor?.uid || '').trim().toLowerCase();
    const email = String(actor?.email || '').trim().toLowerCase();
    const myAssignments = bundle.pelatihList.filter(
      (p) =>
        p.status === 'aktif' &&
        ((uid && String(p.memberId).toLowerCase() === uid) || (email && p.email === email))
    );

    const participantIdsToDelete = new Set<string>();
    const examIdsToDelete = new Set<string>();
    const deletedNames: string[] = [];

    targets.forEach((t) => {
      const pKey = String(t.participantId || '').trim();
      const eKey = String(t.examId || '').trim();
      const exam = bundle.ujian.find(
        (u) => (eKey && u.id === eKey) || (pKey && (u.participantId === pKey || u.id === pKey))
      );
      const participant = bundle.peserta.find(
        (p) =>
          (pKey && p.id === pKey) ||
          (eKey && p.examId === eKey) ||
          (exam && (p.id === exam.participantId || p.examId === exam.id))
      );

      if (!exam && !participant) return;

      const targetOrgCode = exam?.orgCode || participant?.orgCode || '';
      const targetPelatihId = String(exam?.pelatihId || participant?.pelatihId || '').trim().toLowerCase();
      if (!isAdmin && myAssignments.length > 0) {
        const allowed =
          myAssignments.some((a) => a.orgCode === targetOrgCode) || (uid && targetPelatihId === uid);
        if (!allowed) return;
      }

      const finalPId = participant?.id || exam?.participantId || pKey;
      const finalEId = exam?.id || participant?.examId || eKey;
      if (finalPId) participantIdsToDelete.add(finalPId);
      if (finalEId) examIdsToDelete.add(finalEId);
      deletedNames.push(exam?.namaLengkap || participant?.namaLengkap || 'Peserta');
    });

    if (participantIdsToDelete.size === 0 && examIdsToDelete.size === 0) {
      return { ok: false, error: 'Tidak ada peserta valid yang dapat dihapus.', deletedCount: 0 };
    }

    const pIdsArr = Array.from(participantIdsToDelete);
    const eIdsArr = Array.from(examIdsToDelete);
    markIdsPendingDelete(pIdsArr, eIdsArr);

    bundle.peserta = bundle.peserta.filter(
      (p) => !participantIdsToDelete.has(p.id) && !examIdsToDelete.has(p.examId)
    );
    bundle.ujian = bundle.ujian.filter(
      (u) => !examIdsToDelete.has(u.id) && !participantIdsToDelete.has(u.participantId)
    );
    bundle.penilaian = bundle.penilaian.filter(
      (s) => !examIdsToDelete.has(s.examId) && !participantIdsToDelete.has(s.participantId)
    );
    bundle.stlList = bundle.stlList.filter(
      (s) => !examIdsToDelete.has(s.examId) && !participantIdsToDelete.has(s.participantId)
    );

    const deletedCount = Math.max(deletedNames.length, pIdsArr.length, eIdsArr.length);
    appendLocalLog(bundle, actor, {
      action: deletedCount > 1 ? 'REMOVE_PESERTA_BATCH' : 'REMOVE_PESERTA',
      entityType: 'peserta',
      entityId: pIdsArr.join(','),
      summary:
        deletedCount > 1
          ? `Hapus massal ${deletedCount} peserta UKT (${deletedNames.slice(0, 3).join(', ')}${deletedNames.length > 3 ? ', ...' : ''})`
          : `Hapus peserta UKT: ${deletedNames[0] || 'Peserta'}`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const actorPayload = buildActorPayload(actor);
    try {
      const batchRes = await postSheetsApi(
        {
          action: 'removeSktParticipantsBatch',
          participantIds: pIdsArr,
          examIds: eIdsArr,
          actor: actorPayload,
        },
        20000
      );
      if (batchRes && !batchRes.error) {
        unmarkIdsPendingDelete(pIdsArr, eIdsArr);
        return { ok: true, deletedCount };
      }
      const errMsg = String(batchRes?.error || '').toLowerCase();
      if (
        errMsg &&
        !errMsg.includes('action not found') &&
        !errMsg.includes('belum tersedia') &&
        !errMsg.includes('tidak ditemukan')
      ) {
        return { ok: false, error: String(batchRes.error), deletedCount: 0 };
      }
    } catch {
      // Fallback below
    }

    // Fallback for single-item delete or older deployed Apps Script without batch endpoint
    const maxLen = Math.max(pIdsArr.length, eIdsArr.length);
    let anyFailedError = '';
    for (let i = 0; i < maxLen; i++) {
      const pId = pIdsArr[i] || '';
      const eId = eIdsArr[i] || '';
      const res = await postSktActionWithRetry('removeSktParticipant', {
        participantId: pId,
        examId: eId,
        actor: actorPayload,
      });
      if (res && !res.error) {
        unmarkIdsPendingDelete(pId ? [pId] : [], eId ? [eId] : []);
      } else if (res?.error) {
        anyFailedError = String(res.error);
      }
    }
    if (anyFailedError) return { ok: false, error: anyFailedError, deletedCount: 0 };
    return { ok: true, deletedCount };
  },

  // -------------------------------------------------------------------------
  // 4. PENILAIAN UJIAN & UJIAN ULANG (PELATIH QABILAH / ADMIN)
  // -------------------------------------------------------------------------
  async saveAssessment(
    input: SaveAssessmentInput,
    actor: User | null
  ): Promise<{ ok: boolean; error?: string; exam?: SktExamSession }> {
    const bundle = readLocalBundle();
    const isAdmin = canManageSktAdmin(actor);
    const isPelatih = isPelatihQabilahUser(actor, bundle.pelatihList);
    if (!isAdmin && !isPelatih) {
      return { ok: false, error: 'Anda tidak memiliki hak akses untuk menilai ujian SKT.' };
    }

    const examIdx = bundle.ujian.findIndex((u) => u.id === input.examId);
    if (examIdx === -1) {
      return { ok: false, error: 'Sesi ujian tidak ditemukan.' };
    }

    const exam = { ...bundle.ujian[examIdx] };

    // Prevent re-examining graduated participant without Admin unlock
    if (exam.status === 'lulus' && !isAdmin) {
      return {
        ok: false,
        error: 'Peserta sudah dinyatakan LULUS. Pengujian ulang hanya dapat dibuka kembali oleh Admin.',
      };
    }

    // Scope check for assigned Pelatih (allow exams created by Pelatih or within assigned Kwarda/PTMA)
    if (!isAdmin) {
      const uid = String(actor?.id || actor?.uid || '').trim().toLowerCase();
      const email = String(actor?.email || '').trim().toLowerCase();
      const myAssignments = bundle.pelatihList.filter(
        (p) =>
          p.status === 'aktif' &&
          ((uid && String(p.memberId).toLowerCase() === uid) || (email && p.email === email))
      );
      if (myAssignments.length > 0) {
        const permitted =
          String(exam.pelatihId || '').trim().toLowerCase() === uid ||
          myAssignments.some((a) => a.orgCode === exam.orgCode);
        if (!permitted) {
          return { ok: false, error: 'Anda tidak berwenang menilai peserta dari Kwarda / PTMA lain.' };
        }
      }
    }

    // Freeze question snapshot on first assessment so future Bank Soal changes never alter this exam
    let snapshot: SktQuestionSnapshotItem[] = Array.isArray(exam.questionSnapshot)
      ? [...exam.questionSnapshot]
      : [];
    if (snapshot.length === 0) {
      const activeQuestions = getActiveQuestionsForLevel(bundle.bankSoal, exam.jenjang, exam.tingkat);
      if (activeQuestions.length === 0) {
        return {
          ok: false,
          error: `Bank soal untuk ${getSktFullLabel(exam.jenjang, exam.tingkat)} belum tersedia. Hubungi Admin.`,
        };
      }
      snapshot = activeQuestions.map((q) => ({
        questionId: q.id,
        nomorUrut: q.nomorUrut,
        pertanyaan: q.pertanyaan,
      }));
    }

    const now = new Date().toISOString();
    const nextAttemptNo = (Number(exam.attemptCount) || 0) + 1;
    const act = buildActorPayload(actor);

    const existingScoresForExam = bundle.penilaian.filter((s) => s.examId === exam.id);
    const existingScoreMap = new Map<string, SktScoreItem>();
    existingScoresForExam.forEach((s) => existingScoreMap.set(s.questionId, s));

    const updatedScoreItems: SktScoreItem[] = [];

    snapshot.forEach((qSnap) => {
      const incoming = input.scores.find((s) => s.questionId === qSnap.questionId);
      const prev = existingScoreMap.get(qSnap.questionId);

      // Rule: Questions already achieving Nilai 5 remain Tuntas on re-exam (unless Admin explicitly overrides)
      if (prev && prev.nilai === 5 && !isAdmin) {
        updatedScoreItems.push(prev);
        return;
      }

      if (!incoming) {
        if (prev) updatedScoreItems.push(prev);
        return;
      }

      const evaluated = evaluateSingleSktScore(incoming.nilai);
      const prevHistory = Array.isArray(prev?.history) ? [...prev.history] : [];
      const changedOrFirst = !prev || prev.nilai !== evaluated.nilai || (incoming.catatan || '') !== (prev.catatan || '');

      if (changedOrFirst) {
        prevHistory.push({
          attemptNo: nextAttemptNo,
          nilai: evaluated.nilai,
          tuntas: evaluated.tuntas,
          persentase: evaluated.persentase,
          assessedById: act.actorId,
          assessedByName: act.actorName,
          assessedAt: now,
          catatan: incoming.catatan ? String(incoming.catatan).trim() : undefined,
        });
      }

      const item: SktScoreItem = {
        id: prev?.id || `SKTSCR-${exam.id}-${qSnap.questionId}`,
        examId: exam.id,
        participantId: exam.participantId,
        memberId: exam.memberId,
        questionId: qSnap.questionId,
        nomorUrut: qSnap.nomorUrut,
        pertanyaan: qSnap.pertanyaan,
        nilai: evaluated.nilai,
        tuntas: evaluated.tuntas,
        persentase: evaluated.persentase,
        attemptNo: changedOrFirst ? nextAttemptNo : prev?.attemptNo || nextAttemptNo,
        assessedById: act.actorId,
        assessedByName: act.actorName,
        assessedAt: now,
        catatan: incoming.catatan !== undefined ? String(incoming.catatan).trim() : prev?.catatan,
        history: prevHistory,
      };
      updatedScoreItems.push(item);
    });

    const computed = computeExamProgress(
      snapshot.length,
      updatedScoreItems.map((s) => ({ questionId: s.questionId, nilai: s.nilai }))
    );

    const nextAttemptEntry = {
      attemptNo: nextAttemptNo,
      date: now,
      pelatihId: act.actorId,
      pelatihName: act.actorName,
      totalQuestions: snapshot.length,
      tuntasCount: computed.tuntasCount,
      progressPercent: computed.progressPercent,
      status: computed.status,
      catatan: input.attemptNote ? String(input.attemptNote).trim() : undefined,
    };

    const updatedExam: SktExamSession = {
      ...exam,
      pelatihId: act.actorId || exam.pelatihId,
      pelatihName: act.actorName || exam.pelatihName,
      status: computed.status,
      totalQuestions: snapshot.length,
      tuntasCount: computed.tuntasCount,
      scorePercent: computed.scorePercent,
      progressPercent: computed.progressPercent,
      attemptCount: nextAttemptNo,
      questionSnapshot: snapshot,
      attemptHistory: [...(Array.isArray(exam.attemptHistory) ? exam.attemptHistory : []), nextAttemptEntry],
      startedAt: exam.startedAt || now,
      completedAt: computed.status === 'lulus' || computed.status === 'belum_tuntas' ? now : exam.completedAt,
      lulusAt: computed.status === 'lulus' ? exam.lulusAt || now : exam.lulusAt,
      updatedAt: now,
    };

    bundle.ujian[examIdx] = updatedExam;
    bundle.peserta = bundle.peserta.map((p) =>
      p.id === exam.participantId ? { ...p, status: computed.status, updatedAt: now } : p
    );
    bundle.penilaian = [
      ...bundle.penilaian.filter((s) => s.examId !== exam.id),
      ...updatedScoreItems,
    ];

    appendLocalLog(bundle, actor, {
      action: nextAttemptNo > 1 ? 'REEXAM_ASSESSMENT' : 'SAVE_ASSESSMENT',
      entityType: 'penilaian',
      entityId: exam.id,
      orgCode: exam.orgCode,
      qabilahName: exam.qabilahName,
      summary: `Penilaian percobaan #${nextAttemptNo} ${exam.namaLengkap} (${getSktFullLabel(exam.jenjang, exam.tingkat)}): ${computed.tuntasCount}/${snapshot.length} tuntas (${computed.progressPercent}% - ${computed.status.toUpperCase()})`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('saveSktAssessment', {
      exam: updatedExam,
      penilaian: updatedScoreItems,
      actor: act,
    });
    if (res?.error) {
      return { ok: false, error: String(res.error) };
    }
    return { ok: true, exam: res?.exam || updatedExam };
  },

  async unlockGraduatedExamByAdmin(
    examId: string,
    reason: string,
    actor: User | null
  ): Promise<{ ok: boolean; error?: string }> {
    if (!canManageSktAdmin(actor)) {
      return { ok: false, error: 'Hanya Admin yang dapat membuka kembali ujian peserta yang sudah lulus.' };
    }
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      return { ok: false, error: 'Alasan pembukaan kembali ujian wajib diisi.' };
    }

    const bundle = readLocalBundle();
    const idx = bundle.ujian.findIndex((u) => u.id === examId);
    if (idx === -1) return { ok: false, error: 'Ujian tidak ditemukan.' };

    const now = new Date().toISOString();
    const exam = bundle.ujian[idx];
    const updated: SktExamSession = {
      ...exam,
      status: 'belum_tuntas',
      adminUnlockedReason: cleanReason,
      updatedAt: now,
    };
    bundle.ujian[idx] = updated;
    bundle.peserta = bundle.peserta.map((p) =>
      p.id === exam.participantId ? { ...p, status: 'belum_tuntas', updatedAt: now } : p
    );

    appendLocalLog(bundle, actor, {
      action: 'ADMIN_UNLOCK_EXAM',
      entityType: 'ujian',
      entityId: examId,
      orgCode: exam.orgCode,
      qabilahName: exam.qabilahName,
      summary: `Admin membuka kembali ujian ${exam.namaLengkap} (${cleanReason})`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('unlockSktExamByAdmin', {
      examId,
      reason: cleanReason,
      actor: buildActorPayload(actor),
    });
    if (res?.error) return { ok: false, error: String(res.error) };
    return { ok: true };
  },

  // -------------------------------------------------------------------------
  // 5. PENERBITAN SURAT TANDA LULUS (STL) - IMMUTABLE UNIQUE NUMBER
  // -------------------------------------------------------------------------
  async issueOrGetStl(
    input: IssueStlInput,
    actor: User | null
  ): Promise<{ ok: boolean; error?: string; stl?: SktStlRecord }> {
    const bundle = readLocalBundle();
    const isAdmin = canManageSktAdmin(actor);
    const isPelatih = isPelatihQabilahUser(actor, bundle.pelatihList);
    if (!isAdmin && !isPelatih) {
      return { ok: false, error: 'Anda tidak memiliki hak menerbitkan Surat Tanda Lulus (STL).' };
    }

    const examIdx = bundle.ujian.findIndex((u) => u.id === input.examId);
    if (examIdx === -1) {
      return { ok: false, error: 'Data ujian tidak ditemukan.' };
    }
    const exam = bundle.ujian[examIdx];

    if (exam.status !== 'lulus' || Number(exam.progressPercent) < 100) {
      return {
        ok: false,
        error: 'STL hanya dapat diterbitkan apabila seluruh soal bernilai 5 (Progress 100% & Status LULUS).',
      };
    }

    const now = new Date().toISOString();
    const todayDate = now.slice(0, 10);

    // Check existing STL -> NEVER change stlNumber once issued!
    const existing = bundle.stlList.find((s) => s.examId === exam.id || (exam.stlId && s.id === exam.stlId));

    // Resolve fresh No. KTA HW Jateng from member database if missing
    let resolvedKta = String(input.noKtaOverride || existing?.noKta || exam.noKta || '').trim();
    if (!resolvedKta) {
      try {
        const members = await sheetsService.getMembers(false);
        const member = members.find(
          (m) =>
            String(m.id) === String(exam.memberId) ||
            (exam.email && String(m.email || '').toLowerCase() === exam.email)
        );
        if (member) {
          resolvedKta = extractMemberKtaNumber(member);
        }
      } catch {
        // fallback empty
      }
    }

    const printDate = new Date();
    const existingNumber = existing?.stlNumber || exam.stlNumber;
    const stlNumber = existingNumber
      ? normalizeStlNumberForPrint(existingNumber, printDate)
      : generateUniqueStlNumber(
          exam.orgCode,
          exam.tingkat,
          bundle.stlList.map((s) => s.stlNumber),
          printDate
        );

    const pickValidQab = (...vals: Array<string | undefined | null>) => {
      for (const v of vals) {
        const clean = String(v || '').trim();
        if (clean && clean !== '-') return clean;
      }
      return '';
    };
    const linkedParticipant = bundle.peserta.find((p) => p.id === exam.participantId);
    const matchingPelatih = bundle.pelatihList.find(
      (p) => p.status === 'aktif' && p.orgCode === exam.orgCode && pickValidQab(p.qabilahName)
    );
    const resolvedQabilah = pickValidQab(
      input.qabilahNameOverride,
      linkedParticipant?.qabilahName,
      exam.qabilahName,
      existing?.qabilahName,
      matchingPelatih?.qabilahName
    );

    const record: SktStlRecord = {
      id: existing?.id || `STL-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      stlNumber,
      examId: exam.id,
      participantId: exam.participantId,
      memberId: exam.memberId,
      namaLengkap: exam.namaLengkap,
      noKta: resolvedKta || '-',
      orgCode: exam.orgCode,
      orgName: exam.orgName,
      orgType: exam.orgType,
      qabilahId: exam.qabilahId || '',
      qabilahName: resolvedQabilah || '-',
      jenjang: exam.jenjang,
      tingkat: exam.tingkat,
      tingkatStlLabel: getSktStlNomenclature(exam.tingkat),
      tanggalPelantikan: String(input.tanggalPelantikan || existing?.tanggalPelantikan || todayDate).trim(),
      tanggalPenerbitan: existing?.tanggalPenerbitan || todayDate,
      tempatPenerbitan: String(input.tempatPenerbitan || existing?.tempatPenerbitan || exam.orgName).trim(),
      pemimpinQabilah: String(input.pemimpinQabilah || existing?.pemimpinQabilah || actor?.namaLengkap || 'Pemimpin Qabilah').trim(),
      jabatanPenandatangan: String(input.jabatanPenandatangan || existing?.jabatanPenandatangan || 'Pemimpin Qabilah').trim(),
      issuedById: existing?.issuedById || actor?.id || actor?.uid || '',
      issuedByName: existing?.issuedByName || actor?.namaLengkap || actor?.email || 'Pelatih Qabilah',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    bundle.stlList = [record, ...bundle.stlList.filter((s) => s.id !== record.id)];
    bundle.ujian[examIdx] = {
      ...exam,
      qabilahName: resolvedQabilah || exam.qabilahName,
      noKta: record.noKta !== '-' ? record.noKta : exam.noKta,
      stlId: record.id,
      stlNumber: record.stlNumber,
      updatedAt: now,
    };
    if (resolvedQabilah && linkedParticipant && linkedParticipant.qabilahName !== resolvedQabilah) {
      bundle.peserta = bundle.peserta.map((p) =>
        p.id === linkedParticipant.id ? { ...p, qabilahName: resolvedQabilah, updatedAt: now } : p
      );
    }

    appendLocalLog(bundle, actor, {
      action: existing ? 'DOWNLOAD_STL' : 'ISSUE_STL',
      entityType: 'stl',
      entityId: record.id,
      orgCode: record.orgCode,
      qabilahName: record.qabilahName,
      summary: `${existing ? 'Unduh ulang' : 'Terbitkan'} STL ${record.stlNumber} — ${record.namaLengkap} (${record.tingkatStlLabel})`,
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    const res = await postSktActionWithRetry('issueSktStl', {
      stl: record,
      actor: buildActorPayload(actor),
    });
    if (res?.error) {
      return { ok: false, error: String(res.error) };
    }

    const serverStl: SktStlRecord = res?.stl || record;
    const normalizedFinalNumber = normalizeStlNumberForPrint(
      serverStl.stlNumber || record.stlNumber,
      printDate
    );
    const finalRecord: SktStlRecord = {
      ...serverStl,
      stlNumber: normalizedFinalNumber,
      qabilahName: pickValidQab(input.qabilahNameOverride, serverStl.qabilahName, resolvedQabilah) || '-',
    };
    // Ensure canonical formatted stlNumber & synced qabilahName are mirrored locally
    if (
      finalRecord.stlNumber !== record.stlNumber ||
      finalRecord.stlNumber !== serverStl.stlNumber ||
      finalRecord.qabilahName !== serverStl.qabilahName
    ) {
      const fresh = readLocalBundle();
      fresh.stlList = [finalRecord, ...fresh.stlList.filter((s) => s.examId !== finalRecord.examId)];
      fresh.ujian = fresh.ujian.map((u) =>
        u.id === finalRecord.examId
          ? {
              ...u,
              qabilahName: finalRecord.qabilahName !== '-' ? finalRecord.qabilahName : u.qabilahName,
              stlId: finalRecord.id,
              stlNumber: finalRecord.stlNumber,
            }
          : u
      );
      writeLocalBundle(fresh);
      broadcastChange(false);
    }

    return { ok: true, stl: finalRecord };
  },

  restoreBundle(rawBundle: Partial<SktBundleData>): SktBundleData {
    const next: SktBundleData = {
      pelatihList: Array.isArray(rawBundle?.pelatihList) ? rawBundle.pelatihList : [],
      bankSoal: Array.isArray(rawBundle?.bankSoal) ? rawBundle.bankSoal : [],
      peserta: Array.isArray(rawBundle?.peserta) ? rawBundle.peserta : [],
      ujian: Array.isArray(rawBundle?.ujian) ? rawBundle.ujian : [],
      penilaian: Array.isArray(rawBundle?.penilaian) ? rawBundle.penilaian : [],
      stlList: Array.isArray(rawBundle?.stlList) ? rawBundle.stlList : [],
      logs: Array.isArray(rawBundle?.logs) ? rawBundle.logs : [],
    };
    writeDeletedGuard({ participantIds: [], examIds: [], updatedAt: Date.now() });
    writeLocalBundle(next);
    broadcastChange(false);
    return next;
  },
};
