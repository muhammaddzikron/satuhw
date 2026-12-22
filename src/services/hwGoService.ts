import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  db,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  markFirestoreQuotaExceeded,
} from '../lib/firebase';
import { sheetsService } from './sheetsService';
import { User } from '../types';
import {
  HW_GO_POINTS_BY_QUALITY,
  HwGoAccessStatus,
  HwGoBadge,
  HwGoInventoryItem,
  HwGoLeaderboardEntry,
  HwGoLevel,
  HwGoMission,
  HwGoPlayer,
  HwGoScenario,
  HwGoSession,
  HwGoSessionAnswerRecord,
  HwGoTransaction,
  maskKtaNumber,
  normalizeKtaForCompare,
  resolveHwGoRank,
} from '../types/hwGo';
import {
  HW_GO_SEED_BADGES,
  HW_GO_SEED_INVENTORY,
  HW_GO_SEED_LEVELS,
  HW_GO_SEED_MISSIONS,
  HW_GO_SEED_SCENARIOS,
} from '../data/hwGoSeed';
import { resolveHwGoLevelImage } from '../data/hwGoAssets';

export const HW_GO_COLLECTIONS = {
  PLAYERS: 'hwGoPlayers',
  LEVELS: 'hwGoLevels',
  SCENARIOS: 'hwGoScenarios',
  INVENTORY: 'hwGoInventory',
  MISSIONS: 'hwGoMissions',
  SESSIONS: 'hwGoSessions',
  TRANSACTIONS: 'hwGoTransactions',
  BADGES: 'hwGoBadges',
  LEADERBOARD: 'hwGoLeaderboard',
} as const;

export const HW_GO_ACCESS_MESSAGES = {
  UNAUTHENTICATED:
    'Silakan login menggunakan akun anggota satuhw.com terlebih dahulu untuk memainkan HW GO.',
  MISSING_KTA:
    'Maaf, permainan HW GO hanya dapat diakses oleh anggota yang telah memiliki KTA HW Jawa Tengah.',
  UNVERIFIED_KTA:
    'Status verifikasi KTA HW Jawa Tengah Anda belum dapat dipastikan saat ini. Silakan periksa koneksi atau coba kembali beberapa saat lagi.',
} as const;

const LOCAL_CACHE_PREFIX = 'hw_go_cache_v1_';

function readLocalCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function handleQuotaOrRethrow(err: unknown): boolean {
  if (isFirestoreQuotaError(err)) {
    markFirestoreQuotaExceeded();
    return true;
  }
  return false;
}

/**
 * Recursively strips `undefined` properties and non-finite numbers so Firestore
 * SDK serialization (`setDoc` / `tx.set` / `batch.set`) never fails on `undefined`.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeHwGoId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 124);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function clampNumber(value: unknown, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const text = String(value ?? '').trim();
  if (!text) return fallback.slice(0, maxLen);
  return text.slice(0, maxLen);
}

export function getCurrentWeekKey(date = new Date()): string {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = target.getTime() - firstThursday.getTime();
  const week = 1 + Math.round(diff / (7 * 24 * 3600 * 1000));
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getCurrentMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function resolveHwGoUserId(user: Partial<User> | null | undefined): string {
  if (!user) return '';
  const candidate = String(
    user.id || (user as any).uid || user.email || ''
  )
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return candidate.slice(0, 120);
}

function pickUserKtaRaw(record: any): string {
  if (!record) return '';
  return String(
    record.noKta ||
      record.nomorKta ||
      record.kta ||
      record.nbm ||
      ''
  ).trim();
}

function isValidKtaFormat(raw: string): boolean {
  const normalized = normalizeKtaForCompare(raw);
  if (normalized.length < 5) return false;
  if (['NONE', 'NULL', 'BELUM', 'BELUMADA', 'TIDAKADA'].includes(normalized)) return false;
  return true;
}

/**
 * Validasi akses HW GO secara ketat terhadap database anggota satuhw.com yang sudah berjalan.
 * Tidak pernah mengubah data anggota maupun skema KTA yang ada.
 */
export async function verifyHwGoAccess(
  user: User | null | undefined,
  isAuthenticated: boolean
): Promise<HwGoAccessStatus> {
  if (!isAuthenticated || !user) {
    return {
      allowed: false,
      reason: 'unauthenticated',
      message: HW_GO_ACCESS_MESSAGES.UNAUTHENTICATED,
      verifiedKtaMasked: '',
      memberId: '',
    };
  }

  const userId = resolveHwGoUserId(user);
  const userEmail = String(user.email || '').trim().toLowerCase();
  const userKtaRaw = pickUserKtaRaw(user);

  // Cross-verify against member directory so client cannot spoof KTA
  let directoryLoaded = false;
  let matchedMember: User | null = null;
  try {
    const members = await sheetsService.getMembers(false);
    if (Array.isArray(members) && members.length > 0) {
      directoryLoaded = true;
      matchedMember =
        members.find((m) => {
          const mId = resolveHwGoUserId(m);
          const mEmail = String(m.email || '').trim().toLowerCase();
          return (
            (userId && mId && mId === userId) ||
            (userEmail && mEmail && mEmail === userEmail)
          );
        }) || null;
    }
  } catch {
    directoryLoaded = false;
  }

  if (matchedMember) {
    const verifiedKta = pickUserKtaRaw(matchedMember);
    if (!isValidKtaFormat(verifiedKta)) {
      return {
        allowed: false,
        reason: 'missing_kta',
        message: HW_GO_ACCESS_MESSAGES.MISSING_KTA,
        verifiedKtaMasked: '',
        memberId: resolveHwGoUserId(matchedMember) || userId,
      };
    }

    return {
      allowed: true,
      reason: 'ok',
      message: 'Akses HW GO terverifikasi.',
      verifiedKtaMasked: maskKtaNumber(verifiedKta),
      memberId: resolveHwGoUserId(matchedMember) || userId,
    };
  }

  // If member directory loaded cleanly and user record was NOT found with valid KTA
  if (directoryLoaded) {
    if (!isValidKtaFormat(userKtaRaw)) {
      return {
        allowed: false,
        reason: 'missing_kta',
        message: HW_GO_ACCESS_MESSAGES.MISSING_KTA,
        verifiedKtaMasked: '',
        memberId: userId,
      };
    }
    return {
      allowed: false,
      reason: 'unverified_kta',
      message: HW_GO_ACCESS_MESSAGES.UNVERIFIED_KTA,
      verifiedKtaMasked: maskKtaNumber(userKtaRaw),
      memberId: userId,
    };
  }

  // Fallback when offline/failed to fetch member directory
  if (!isValidKtaFormat(userKtaRaw)) {
    return {
      allowed: false,
      reason: 'missing_kta',
      message: HW_GO_ACCESS_MESSAGES.MISSING_KTA,
      verifiedKtaMasked: '',
      memberId: userId,
    };
  }

  return {
    allowed: false,
    reason: 'unverified_kta',
    message: HW_GO_ACCESS_MESSAGES.UNVERIFIED_KTA,
    verifiedKtaMasked: maskKtaNumber(userKtaRaw),
    memberId: userId,
  };
}

export interface HwGoCatalog {
  levels: HwGoLevel[];
  scenarios: HwGoScenario[];
  inventory: HwGoInventoryItem[];
  missions: HwGoMission[];
  badges: HwGoBadge[];
  source: 'firestore' | 'seed' | 'hybrid';
}

function hydrateLevelThumbnail(level: HwGoLevel): HwGoLevel {
  return {
    ...level,
    thumbnail: resolveHwGoLevelImage(level.key, level.thumbnail),
  };
}

function getSeedCatalog(): HwGoCatalog {
  return {
    levels: HW_GO_SEED_LEVELS.map(hydrateLevelThumbnail),
    scenarios: [...HW_GO_SEED_SCENARIOS],
    inventory: [...HW_GO_SEED_INVENTORY],
    missions: [...HW_GO_SEED_MISSIONS],
    badges: [...HW_GO_SEED_BADGES],
    source: 'seed',
  };
}

/**
 * Memuat katalog game dari Firestore dengan fallback aman ke data bawaan jika koleksi masih kosong.
 * Tidak melakukan penulisan otomatis ke Firestore saat mount demi efisiensi kuota.
 */
export async function loadHwGoCatalog(options?: { includeInactive?: boolean }): Promise<HwGoCatalog> {
  const includeInactive = Boolean(options?.includeInactive);

  if (isFirestoreQuotaPaused()) {
    const cached = readLocalCache<HwGoCatalog>('catalog');
    const base = cached || getSeedCatalog();
    return filterCatalog(base, includeInactive);
  }

  try {
    const [lvlSnap, scnSnap, invSnap, msnSnap, bdgSnap] = await Promise.all([
      getDocs(query(collection(db, HW_GO_COLLECTIONS.LEVELS), limit(50))),
      getDocs(query(collection(db, HW_GO_COLLECTIONS.SCENARIOS), limit(250))),
      getDocs(query(collection(db, HW_GO_COLLECTIONS.INVENTORY), limit(100))),
      getDocs(query(collection(db, HW_GO_COLLECTIONS.MISSIONS), limit(100))),
      getDocs(query(collection(db, HW_GO_COLLECTIONS.BADGES), limit(100))),
    ]);

    const fsLevels = lvlSnap.docs.map((d) => hydrateLevelThumbnail(d.data() as HwGoLevel));
    const fsScenarios = scnSnap.docs.map((d) => d.data() as HwGoScenario);
    const fsInventory = invSnap.docs.map((d) => d.data() as HwGoInventoryItem);
    const fsMissions = msnSnap.docs.map((d) => d.data() as HwGoMission);
    const fsBadges = bdgSnap.docs.map((d) => d.data() as HwGoBadge);

    const anyFromFs =
      fsLevels.length > 0 ||
      fsScenarios.length > 0 ||
      fsInventory.length > 0 ||
      fsMissions.length > 0 ||
      fsBadges.length > 0;
    const allFromFs =
      fsLevels.length > 0 &&
      fsScenarios.length > 0 &&
      fsInventory.length > 0 &&
      fsMissions.length > 0 &&
      fsBadges.length > 0;

    const catalog: HwGoCatalog = {
      levels: (fsLevels.length > 0 ? fsLevels : HW_GO_SEED_LEVELS.map(hydrateLevelThumbnail)).sort(
        (a, b) => Number(a.order || 0) - Number(b.order || 0)
      ),
      scenarios: (fsScenarios.length > 0 ? fsScenarios : [...HW_GO_SEED_SCENARIOS]).sort(
        (a, b) => Number(a.order || 0) - Number(b.order || 0)
      ),
      inventory: fsInventory.length > 0 ? fsInventory : [...HW_GO_SEED_INVENTORY],
      missions: fsMissions.length > 0 ? fsMissions : [...HW_GO_SEED_MISSIONS],
      badges: fsBadges.length > 0 ? fsBadges : [...HW_GO_SEED_BADGES],
      source: allFromFs ? 'firestore' : anyFromFs ? 'hybrid' : 'seed',
    };

    writeLocalCache('catalog', catalog);
    return filterCatalog(catalog, includeInactive);
  } catch (err) {
    handleQuotaOrRethrow(err);
    const cached = readLocalCache<HwGoCatalog>('catalog');
    return filterCatalog(cached || getSeedCatalog(), includeInactive);
  }
}

function filterCatalog(catalog: HwGoCatalog, includeInactive: boolean): HwGoCatalog {
  if (includeInactive) return catalog;
  return {
    ...catalog,
    levels: catalog.levels.filter((l) => l.isActive !== false),
    scenarios: catalog.scenarios.filter((s) => s.isActive !== false),
    inventory: catalog.inventory.filter((i) => i.isActive !== false),
    missions: catalog.missions.filter((m) => m.isActive !== false),
    badges: catalog.badges.filter((b) => b.isActive !== false),
  };
}

function buildDefaultPlayer(user: User, maskedKta: string, memberId: string): HwGoPlayer {
  const now = new Date().toISOString();
  const uid = resolveHwGoUserId(user);
  return {
    uid,
    memberReference: memberId || uid,
    displayName: String(user.namaLengkap || user.email || 'Anggota HW').trim(),
    photoUrl: String(user.photo || '').trim(),
    maskedKta,
    asalKwarda: String(user.asalKwarda || 'Belum Tercatat').trim() || 'Belum Tercatat',
    qabilah: String(user.qabilah || 'Belum Tercatat').trim() || 'Belum Tercatat',
    totalXP: 0,
    totalScore: 0,
    currentLevel: 1,
    completedLevels: [],
    badges: [],
    ownedItems: HW_GO_SEED_INVENTORY.map((i) => i.itemId),
    totalSessions: 0,
    totalSafeDecisions: 0,
    totalCorrectAnswers: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadOrCreateHwGoPlayer(
  user: User,
  maskedKta: string,
  memberId: string
): Promise<HwGoPlayer> {
  const uid = resolveHwGoUserId(user);
  const fallback = readLocalCache<HwGoPlayer>(`player_${uid}`) || buildDefaultPlayer(user, maskedKta, memberId);

  if (!uid || isFirestoreQuotaPaused()) {
    return fallback;
  }

  try {
    const ref = doc(db, HW_GO_COLLECTIONS.PLAYERS, uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as HwGoPlayer;
      const merged: HwGoPlayer = {
        ...existing,
        displayName: String(user.namaLengkap || existing.displayName || 'Anggota HW').trim(),
        photoUrl: String(user.photo || existing.photoUrl || '').trim(),
        maskedKta: maskedKta || existing.maskedKta,
        asalKwarda: String(user.asalKwarda || existing.asalKwarda || 'Belum Tercatat').trim(),
        qabilah: String(user.qabilah || existing.qabilah || 'Belum Tercatat').trim(),
      };
      writeLocalCache(`player_${uid}`, merged);
      return merged;
    }

    const created = stripUndefinedDeep(buildDefaultPlayer(user, maskedKta, memberId));
    await setDoc(ref, created);
    writeLocalCache(`player_${uid}`, created);
    return created;
  } catch (err) {
    handleQuotaOrRethrow(err);
    return fallback;
  }
}

export async function loadHwGoPlayerSessions(uid: string): Promise<HwGoSession[]> {
  if (!uid) return [];
  const cached = readLocalCache<HwGoSession[]>(`sessions_${uid}`) || [];
  if (isFirestoreQuotaPaused()) return cached;

  try {
    const q = query(
      collection(db, HW_GO_COLLECTIONS.SESSIONS),
      where('uid', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => d.data() as HwGoSession)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    writeLocalCache(`sessions_${uid}`, list);
    return list;
  } catch (err) {
    handleQuotaOrRethrow(err);
    return cached;
  }
}

export async function startHwGoSession(params: {
  player: HwGoPlayer;
  level: HwGoLevel;
  selectedItems: string[];
}): Promise<HwGoSession> {
  const now = new Date().toISOString();
  const safeUid = sanitizeHwGoId(params.player.uid, 'usr');
  const safeLevelId = sanitizeHwGoId(params.level.levelId, 'lvl');
  const sessionId = sanitizeHwGoId(
    `ses_${safeUid.slice(0, 16)}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    'ses'
  );

  const session: HwGoSession = stripUndefinedDeep({
    sessionId,
    uid: safeUid,
    displayName: clampString(params.player.displayName, 160, 'Anggota HW'),
    maskedKta: clampString(params.player.maskedKta, 64, ''),
    asalKwarda: clampString(params.player.asalKwarda, 140, 'Belum Tercatat'),
    qabilah: clampString(params.player.qabilah, 140, 'Belum Tercatat'),
    levelId: safeLevelId,
    levelTitle: clampString(params.level.title, 180, 'Petualangan HW GO'),
    selectedItems: Array.from(new Set(params.selectedItems.filter(Boolean))).slice(0, 30),
    answers: [],
    startedAt: now,
    completedAt: '',
    durationSeconds: 0,
    status: 'berjalan',
    score: 0,
    xpEarned: 0,
    correctCount: 0,
    safeCount: 0,
    missionsCompleted: [],
    unlockedBadges: [],
    gearReadinessScore: 0,
    createdAt: now,
    updatedAt: now,
  });

  if (!isFirestoreQuotaPaused()) {
    try {
      await setDoc(doc(db, HW_GO_COLLECTIONS.SESSIONS, sessionId), session);
    } catch (err) {
      console.warn('[HW GO] startHwGoSession write skipped, continuing locally:', err);
      handleQuotaOrRethrow(err);
    }
  }
  return session;
}

export interface HwGoSessionEvaluationResult {
  session: HwGoSession;
  player: HwGoPlayer;
  transaction: HwGoTransaction;
  newlyUnlockedBadges: HwGoBadge[];
  completedMissions: HwGoMission[];
  alreadyRewarded: boolean;
  savedLocallyOnly?: boolean;
}

export function computeGearReadiness(
  level: HwGoLevel,
  selectedItems: string[],
  inventory: HwGoInventoryItem[]
): { readinessPercent: number; totalWeightKg: number; overweight: boolean; matchedCount: number } {
  const selectedSet = new Set(selectedItems);
  const invMap = new Map(inventory.map((i) => [i.itemId, i]));
  let totalWeightKg = 0;
  selectedSet.forEach((id) => {
    const item = invMap.get(id);
    if (item) totalWeightKg += Number(item.weight || 0);
  });
  totalWeightKg = Math.round(totalWeightKg * 100) / 100;

  const recommended = (level.recommendedItems || []).filter((id) => invMap.has(id));
  const targetCount = Math.max(1, Math.min(recommended.length || 6, 8));
  const matchedCount = recommended.filter((id) => selectedSet.has(id)).length;
  const overweight = totalWeightKg > Number(level.maxWeightKg || 10);

  let percent = Math.round((matchedCount / targetCount) * 100);
  if (overweight) percent = Math.max(0, percent - 20);
  percent = Math.max(0, Math.min(100, percent));

  return { readinessPercent: percent, totalWeightKg, overweight, matchedCount };
}

/**
 * Menyelesaikan sesi permainan dan menghitung skor, misi, lencana, serta XP secara otoritatif
 * dari katalog resmi menggunakan Firestore Transaction + ID transaksi deterministik (anti-duplikat).
 */
export async function completeHwGoSession(params: {
  session: HwGoSession;
  player: HwGoPlayer;
  level: HwGoLevel;
  catalog: HwGoCatalog;
  rawAnswers: Array<{ scenarioId: string; optionId: string; usedItemId?: string }>;
  startedAtMs: number;
}): Promise<HwGoSessionEvaluationResult> {
  const nowIso = new Date().toISOString();
  const durationSeconds = Math.max(5, Math.min(7200, Math.round((Date.now() - params.startedAtMs) / 1000)));
  const selectedSet = new Set(params.session.selectedItems);
  const scenarioMap = new Map(params.catalog.scenarios.map((s) => [s.scenarioId, s]));
  const inventoryMap = new Map(params.catalog.inventory.map((i) => [i.itemId, i]));

  // Recompute answers strictly from authoritative scenario definitions
  const evaluatedAnswers: HwGoSessionAnswerRecord[] = [];
  let score = 0;
  let correctCount = 0;
  let safeCount = 0;
  let emergencySafeHandled = 0;
  const seenScenarios = new Set<string>();

  for (const raw of params.rawAnswers) {
    if (seenScenarios.has(raw.scenarioId)) continue;
    const scenario = scenarioMap.get(raw.scenarioId);
    if (!scenario) continue;
    const option = scenario.options.find((o) => o.id === raw.optionId);
    if (!option) continue;
    seenScenarios.add(raw.scenarioId);

    const basePts = HW_GO_POINTS_BY_QUALITY[option.quality] ?? 0;
    const hasSynergyItem = Boolean(option.bonusWithItemId && selectedSet.has(option.bonusWithItemId));
    const bonusPts = hasSynergyItem && (option.quality === 'sangat_tepat' || option.quality === 'tepat') ? 20 : 0;
    const totalPts = basePts + bonusPts;

    score += totalPts;
    if (option.quality === 'sangat_tepat') correctCount += 1;
    if (option.quality === 'sangat_tepat' || option.quality === 'tepat') {
      safeCount += 1;
      if (scenario.isEmergencyEvent) emergencySafeHandled += 1;
    }

    const answerRecord: HwGoSessionAnswerRecord = {
      scenarioId: scenario.scenarioId,
      scenarioTitle: scenario.title,
      optionId: option.id,
      quality: option.quality,
      points: totalPts,
      isEmergency: Boolean(scenario.isEmergencyEvent),
    };
    if (raw.usedItemId && selectedSet.has(raw.usedItemId)) {
      answerRecord.usedItemId = raw.usedItemId;
    }
    evaluatedAnswers.push(answerRecord);
  }

  const gearEval = computeGearReadiness(params.level, params.session.selectedItems, params.catalog.inventory);
  const essentialPackedCount = params.session.selectedItems.filter(
    (id) => inventoryMap.get(id)?.isEssential
  ).length;

  // Evaluate missions strictly from recomputed stats
  const completedMissions: HwGoMission[] = [];
  for (const mission of params.catalog.missions) {
    if (mission.isActive === false) continue;
    if (mission.levelId && mission.levelId !== params.level.levelId) continue;

    let met = false;
    switch (mission.conditionType) {
      case 'pack_essentials':
        met = essentialPackedCount >= mission.conditionTarget && !gearEval.overweight;
        break;
      case 'safe_decisions':
        met = safeCount >= mission.conditionTarget;
        break;
      case 'emergency_handled':
        met = emergencySafeHandled >= mission.conditionTarget;
        break;
      case 'complete_level':
        met = evaluatedAnswers.length >= 1;
        break;
      case 'perfect_run':
        met = evaluatedAnswers.length > 0 && correctCount >= evaluatedAnswers.length;
        break;
      default:
        met = false;
    }
    if (met) {
      completedMissions.push(mission);
      score += 100;
    }
  }

  // Base XP derived server-like from level reward + answer quality + missions (capped)
  const missionXP = completedMissions.reduce((acc, m) => acc + Math.max(0, Number(m.xpReward || 0)), 0);
  const qualityXP = Math.round(score * 0.25);
  const gearBonusXP = gearEval.readinessPercent >= 80 ? 40 : gearEval.readinessPercent >= 50 ? 20 : 0;

  // Compute badges preview & finalize inside transaction against latest player doc
  const safeUid = sanitizeHwGoId(params.player.uid, 'usr');
  const safeSessionId = sanitizeHwGoId(params.session.sessionId, 'ses');
  const safeLevelId = sanitizeHwGoId(params.level.levelId, 'lvl');
  const txId = sanitizeHwGoId(`tx_${safeSessionId}`, 'tx');
  const weekKey = getCurrentWeekKey();
  const monthKey = getCurrentMonthKey();

  const evaluateBadgesForPlayer = (basePlayer: HwGoPlayer) => {
    const nextCompletedLevels = Array.from(new Set([...(basePlayer.completedLevels || []), safeLevelId]));
    const nextTotalSafe = Number(basePlayer.totalSafeDecisions || 0) + safeCount;
    const existingBadges = new Set(basePlayer.badges || []);
    const activeLevels = params.catalog.levels.filter((l) => l.isActive !== false);
    const levelKeyById = new Map(params.catalog.levels.map((l) => [l.levelId, l.key]));
    const completedKeys = new Set(nextCompletedLevels.map((lid) => levelKeyById.get(lid)).filter(Boolean));

    const unlocked: HwGoBadge[] = [];
    for (const badge of params.catalog.badges) {
      if (badge.isActive === false || existingBadges.has(badge.badgeId)) continue;
      let earned = false;
      switch (badge.ruleType) {
        case 'first_level':
          earned = nextCompletedLevels.length >= 1;
          break;
        case 'master_gear':
          earned = gearEval.readinessPercent >= 80;
          break;
        case 'complete_level_key':
          earned = Boolean(badge.ruleValue && completedKeys.has(badge.ruleValue as any));
          break;
        case 'safe_expert':
          earned = nextTotalSafe >= 10;
          break;
        case 'complete_all_levels':
          earned =
            activeLevels.length > 0 &&
            activeLevels.every((lvl) => nextCompletedLevels.includes(lvl.levelId));
          break;
        default:
          earned = false;
      }
      if (earned) {
        unlocked.push(badge);
        existingBadges.add(badge.badgeId);
      }
    }
    return {
      nextCompletedLevels,
      nextBadges: Array.from(existingBadges),
      newlyUnlocked: unlocked,
      badgeBonusXP: unlocked.reduce((acc, b) => acc + Math.max(0, Number(b.xpBonus || 0)), 0),
    };
  };

  const buildSanitizedRecords = (
    basePlayer: HwGoPlayer,
    prevBoard: HwGoLeaderboardEntry | null
  ) => {
    const badgeEval = evaluateBadgesForPlayer(basePlayer);
    const isFirstClear = !(basePlayer.completedLevels || []).includes(safeLevelId);
    const levelBaseXP = isFirstClear
      ? Number(params.level.rewardXP || 200)
      : Math.round(Number(params.level.rewardXP || 200) * 0.45);
    const rawXP = levelBaseXP + qualityXP + missionXP + gearBonusXP + badgeEval.badgeBonusXP;
    const xpEarned = Math.round(clampNumber(rawXP, 25, 2500));
    const cappedScore = Math.round(clampNumber(score, 0, 3000));

    const totalXP = Math.round(clampNumber(Number(basePlayer.totalXP || 0) + xpEarned, 0, 10000000));
    const totalScore = Math.round(clampNumber(Number(basePlayer.totalScore || 0) + cappedScore, 0, 20000000));
    const rank = resolveHwGoRank(totalXP).tier;
    const currentLevel = Math.round(clampNumber(rank.level, 1, 10));

    const displayName = clampString(params.player.displayName || basePlayer.displayName, 160, 'Anggota HW');
    const photoUrl = clampString(params.player.photoUrl || basePlayer.photoUrl, 1000, '');
    const maskedKta = clampString(params.player.maskedKta || basePlayer.maskedKta, 64, '');
    const asalKwarda = clampString(params.player.asalKwarda || basePlayer.asalKwarda, 140, 'Belum Tercatat');
    const qabilah = clampString(params.player.qabilah || basePlayer.qabilah, 140, 'Belum Tercatat');

    const updatedPlayer: HwGoPlayer = stripUndefinedDeep({
      ...basePlayer,
      uid: safeUid,
      memberReference: clampString(basePlayer.memberReference || params.player.memberReference || safeUid, 128, safeUid),
      displayName,
      photoUrl,
      maskedKta,
      asalKwarda,
      qabilah,
      totalXP,
      totalScore,
      currentLevel,
      completedLevels: badgeEval.nextCompletedLevels,
      badges: badgeEval.nextBadges,
      ownedItems: Array.isArray(basePlayer.ownedItems) ? basePlayer.ownedItems : [],
      totalSessions: Math.max(0, Number(basePlayer.totalSessions || 0)) + 1,
      totalSafeDecisions: Math.max(0, Number(basePlayer.totalSafeDecisions || 0)) + safeCount,
      totalCorrectAnswers: Math.max(0, Number(basePlayer.totalCorrectAnswers || 0)) + correctCount,
      createdAt: basePlayer.createdAt || nowIso,
      updatedAt: nowIso,
    });

    const completedSession: HwGoSession = stripUndefinedDeep({
      ...params.session,
      sessionId: safeSessionId,
      uid: safeUid,
      displayName,
      maskedKta,
      asalKwarda,
      qabilah,
      levelId: safeLevelId,
      levelTitle: clampString(params.level.title, 180, 'Petualangan HW GO'),
      answers: evaluatedAnswers,
      completedAt: nowIso,
      durationSeconds,
      status: 'selesai',
      score: cappedScore,
      xpEarned,
      correctCount,
      safeCount,
      missionsCompleted: completedMissions.map((m) => m.missionId),
      unlockedBadges: badgeEval.newlyUnlocked.map((b) => b.badgeId),
      gearReadinessScore: Math.round(clampNumber(gearEval.readinessPercent, 0, 100)),
      createdAt: params.session.createdAt || nowIso,
      updatedAt: nowIso,
    });

    const txRecord: HwGoTransaction = stripUndefinedDeep({
      transactionId: txId,
      uid: safeUid,
      sessionId: safeSessionId,
      levelId: safeLevelId,
      scoreAmount: cappedScore,
      xpAmount: xpEarned,
      reason: clampString(`Penyelesaian ${params.level.title}`, 200, 'Penyelesaian Level HW GO'),
      createdAt: nowIso,
    });

    const weeklyXP = Math.max(
      0,
      prevBoard && prevBoard.weekKey === weekKey
        ? Number(prevBoard.weeklyXP || 0) + xpEarned
        : xpEarned
    );
    const monthlyXP = Math.max(
      0,
      prevBoard && prevBoard.monthKey === monthKey
        ? Number(prevBoard.monthlyXP || 0) + xpEarned
        : xpEarned
    );

    const boardEntry: HwGoLeaderboardEntry = stripUndefinedDeep({
      uid: safeUid,
      displayName,
      photoUrl,
      maskedKta,
      asalKwarda,
      qabilah,
      currentLevel,
      totalXP,
      totalScore,
      weeklyXP,
      monthlyXP,
      weekKey,
      monthKey,
      completedCount: updatedPlayer.completedLevels.length,
      badgesCount: updatedPlayer.badges.length,
      updatedAt: nowIso,
    });

    return { badgeEval, updatedPlayer, completedSession, txRecord, boardEntry };
  };

  const persistLocalResult = (
    updatedPlayer: HwGoPlayer,
    completedSession: HwGoSession,
    boardEntry: HwGoLeaderboardEntry
  ) => {
    writeLocalCache(`player_${updatedPlayer.uid}`, updatedPlayer);
    const prevSessions = readLocalCache<HwGoSession[]>(`sessions_${updatedPlayer.uid}`) || [];
    writeLocalCache(
      `sessions_${updatedPlayer.uid}`,
      [completedSession, ...prevSessions.filter((s) => s.sessionId !== completedSession.sessionId)].slice(0, 40)
    );
    const prevBoard = readLocalCache<HwGoLeaderboardEntry[]>('leaderboard') || [];
    writeLocalCache(
      'leaderboard',
      [boardEntry, ...prevBoard.filter((b) => b.uid !== boardEntry.uid)].slice(0, 100)
    );
  };

  if (isFirestoreQuotaPaused()) {
    const built = buildSanitizedRecords(params.player, null);
    persistLocalResult(built.updatedPlayer, built.completedSession, built.boardEntry);
    return {
      session: built.completedSession,
      player: built.updatedPlayer,
      transaction: built.txRecord,
      newlyUnlockedBadges: built.badgeEval.newlyUnlocked,
      completedMissions,
      alreadyRewarded: false,
      savedLocallyOnly: true,
    };
  }

  try {
    const result = await runTransaction(db, async (tx) => {
      const txRef = doc(db, HW_GO_COLLECTIONS.TRANSACTIONS, txId);
      const playerRef = doc(db, HW_GO_COLLECTIONS.PLAYERS, safeUid);
      const sessionRef = doc(db, HW_GO_COLLECTIONS.SESSIONS, safeSessionId);
      const boardRef = doc(db, HW_GO_COLLECTIONS.LEADERBOARD, safeUid);

      const [txSnap, playerSnap, boardSnap] = await Promise.all([
        tx.get(txRef),
        tx.get(playerRef),
        tx.get(boardRef),
      ]);

      const basePlayer: HwGoPlayer = playerSnap.exists()
        ? (playerSnap.data() as HwGoPlayer)
        : params.player;

      if (txSnap.exists()) {
        const existingTx = txSnap.data() as HwGoTransaction;
        return {
          session: stripUndefinedDeep({
            ...params.session,
            sessionId: safeSessionId,
            uid: safeUid,
            answers: evaluatedAnswers,
            completedAt: nowIso,
            durationSeconds,
            status: 'selesai' as const,
            score: existingTx.scoreAmount,
            xpEarned: existingTx.xpAmount,
            correctCount,
            safeCount,
            missionsCompleted: completedMissions.map((m) => m.missionId),
            unlockedBadges: [],
            gearReadinessScore: gearEval.readinessPercent,
            updatedAt: nowIso,
          }),
          player: basePlayer,
          transaction: existingTx,
          newlyUnlockedBadges: [] as HwGoBadge[],
          completedMissions,
          alreadyRewarded: true,
          savedLocallyOnly: false,
          _boardEntry: boardSnap.exists() ? (boardSnap.data() as HwGoLeaderboardEntry) : null,
        };
      }

      const prevBoard = boardSnap.exists() ? (boardSnap.data() as HwGoLeaderboardEntry) : null;
      const built = buildSanitizedRecords(basePlayer, prevBoard);

      tx.set(txRef, built.txRecord);
      tx.set(playerRef, built.updatedPlayer);
      tx.set(sessionRef, built.completedSession);
      tx.set(boardRef, built.boardEntry);

      return {
        session: built.completedSession,
        player: built.updatedPlayer,
        transaction: built.txRecord,
        newlyUnlockedBadges: built.badgeEval.newlyUnlocked,
        completedMissions,
        alreadyRewarded: false,
        savedLocallyOnly: false,
        _boardEntry: built.boardEntry,
      };
    });

    if (result._boardEntry) {
      persistLocalResult(result.player, result.session, result._boardEntry);
    } else {
      writeLocalCache(`player_${result.player.uid}`, result.player);
    }
    const { _boardEntry: _, ...cleanResult } = result;
    return cleanResult;
  } catch (txErr) {
    console.error('[HW GO] Transaction save failed, attempting fallback:', txErr);
    if (handleQuotaOrRethrow(txErr)) {
      const built = buildSanitizedRecords(params.player, null);
      persistLocalResult(built.updatedPlayer, built.completedSession, built.boardEntry);
      return {
        session: built.completedSession,
        player: built.updatedPlayer,
        transaction: built.txRecord,
        newlyUnlockedBadges: built.badgeEval.newlyUnlocked,
        completedMissions,
        alreadyRewarded: false,
        savedLocallyOnly: true,
      };
    }

    // Fallback: atomic writeBatch commit in case transaction contention/network flake occurred
    try {
      const txRef = doc(db, HW_GO_COLLECTIONS.TRANSACTIONS, txId);
      const playerRef = doc(db, HW_GO_COLLECTIONS.PLAYERS, safeUid);
      const sessionRef = doc(db, HW_GO_COLLECTIONS.SESSIONS, safeSessionId);
      const boardRef = doc(db, HW_GO_COLLECTIONS.LEADERBOARD, safeUid);

      const [playerSnap, boardSnap, txSnap] = await Promise.all([
        getDoc(playerRef).catch(() => null),
        getDoc(boardRef).catch(() => null),
        getDoc(txRef).catch(() => null),
      ]);

      const basePlayer: HwGoPlayer =
        playerSnap && playerSnap.exists() ? (playerSnap.data() as HwGoPlayer) : params.player;
      const prevBoard: HwGoLeaderboardEntry | null =
        boardSnap && boardSnap.exists() ? (boardSnap.data() as HwGoLeaderboardEntry) : null;
      const built = buildSanitizedRecords(basePlayer, prevBoard);

      const batch = writeBatch(db);
      if (!txSnap || !txSnap.exists()) {
        batch.set(txRef, built.txRecord);
      }
      batch.set(playerRef, built.updatedPlayer);
      batch.set(sessionRef, built.completedSession);
      batch.set(boardRef, built.boardEntry);
      await batch.commit();

      persistLocalResult(built.updatedPlayer, built.completedSession, built.boardEntry);
      return {
        session: built.completedSession,
        player: built.updatedPlayer,
        transaction: built.txRecord,
        newlyUnlockedBadges: built.badgeEval.newlyUnlocked,
        completedMissions,
        alreadyRewarded: Boolean(txSnap && txSnap.exists()),
        savedLocallyOnly: false,
      };
    } catch (batchErr) {
      console.error('[HW GO] Batch fallback failed, saving locally to prevent data loss:', batchErr);
      handleQuotaOrRethrow(batchErr);
      const built = buildSanitizedRecords(params.player, null);
      persistLocalResult(built.updatedPlayer, built.completedSession, built.boardEntry);
      return {
        session: built.completedSession,
        player: built.updatedPlayer,
        transaction: built.txRecord,
        newlyUnlockedBadges: built.badgeEval.newlyUnlocked,
        completedMissions,
        alreadyRewarded: false,
        savedLocallyOnly: true,
      };
    }
  }
}

export type HwGoLeaderboardScope = 'nasional' | 'kwarda' | 'qabilah' | 'mingguan' | 'bulanan';

export async function loadHwGoLeaderboard(params: {
  scope: HwGoLeaderboardScope;
  asalKwarda?: string;
  qabilah?: string;
}): Promise<HwGoLeaderboardEntry[]> {
  const cached = readLocalCache<HwGoLeaderboardEntry[]>('leaderboard') || [];
  let rows: HwGoLeaderboardEntry[] = cached;

  if (!isFirestoreQuotaPaused()) {
    try {
      const q = query(
        collection(db, HW_GO_COLLECTIONS.LEADERBOARD),
        orderBy('totalXP', 'desc'),
        limit(100)
      );
      const snap = await getDocs(q);
      rows = snap.docs.map((d) => d.data() as HwGoLeaderboardEntry);
      writeLocalCache('leaderboard', rows);
    } catch (err) {
      handleQuotaOrRethrow(err);
      rows = cached;
    }
  }

  const weekKey = getCurrentWeekKey();
  const monthKey = getCurrentMonthKey();
  const normKwarda = String(params.asalKwarda || '').trim().toLowerCase();
  const normQabilah = String(params.qabilah || '').trim().toLowerCase();

  let filtered = [...rows];
  if (params.scope === 'kwarda' && normKwarda) {
    filtered = filtered.filter((r) => String(r.asalKwarda || '').trim().toLowerCase() === normKwarda);
  } else if (params.scope === 'qabilah' && normQabilah) {
    filtered = filtered.filter((r) => String(r.qabilah || '').trim().toLowerCase() === normQabilah);
  } else if (params.scope === 'mingguan') {
    filtered = filtered.filter((r) => r.weekKey === weekKey && Number(r.weeklyXP || 0) > 0);
    filtered.sort((a, b) => Number(b.weeklyXP || 0) - Number(a.weeklyXP || 0));
    return filtered;
  } else if (params.scope === 'bulanan') {
    filtered = filtered.filter((r) => r.monthKey === monthKey && Number(r.monthlyXP || 0) > 0);
    filtered.sort((a, b) => Number(b.monthlyXP || 0) - Number(a.monthlyXP || 0));
    return filtered;
  }

  filtered.sort((a, b) => {
    const xpDiff = Number(b.totalXP || 0) - Number(a.totalXP || 0);
    if (xpDiff !== 0) return xpDiff;
    return Number(b.totalScore || 0) - Number(a.totalScore || 0);
  });
  return filtered;
}

// =========================================================================
// ADMIN CRUD & EXPORT HELPERS
// =========================================================================

export async function seedHwGoCatalogToFirestore(): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  for (const lvl of HW_GO_SEED_LEVELS) {
    batch.set(doc(db, HW_GO_COLLECTIONS.LEVELS, lvl.levelId), stripUndefinedDeep({ ...lvl, updatedAt: now }));
  }
  for (const inv of HW_GO_SEED_INVENTORY) {
    batch.set(doc(db, HW_GO_COLLECTIONS.INVENTORY, inv.itemId), stripUndefinedDeep({ ...inv, updatedAt: now }));
  }
  for (const msn of HW_GO_SEED_MISSIONS) {
    batch.set(doc(db, HW_GO_COLLECTIONS.MISSIONS, msn.missionId), stripUndefinedDeep({ ...msn, updatedAt: now }));
  }
  for (const bdg of HW_GO_SEED_BADGES) {
    batch.set(doc(db, HW_GO_COLLECTIONS.BADGES, bdg.badgeId), stripUndefinedDeep({ ...bdg, updatedAt: now }));
  }
  for (const scn of HW_GO_SEED_SCENARIOS) {
    batch.set(doc(db, HW_GO_COLLECTIONS.SCENARIOS, scn.scenarioId), stripUndefinedDeep({ ...scn, updatedAt: now }));
  }
  await batch.commit();
}

export async function saveHwGoLevel(level: HwGoLevel): Promise<void> {
  const payload: HwGoLevel = stripUndefinedDeep({ ...level, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, HW_GO_COLLECTIONS.LEVELS, level.levelId), payload);
}

export async function deleteHwGoLevel(levelId: string): Promise<void> {
  await deleteDoc(doc(db, HW_GO_COLLECTIONS.LEVELS, levelId));
}

export async function saveHwGoScenario(scenario: HwGoScenario): Promise<void> {
  const payload: HwGoScenario = stripUndefinedDeep({ ...scenario, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, HW_GO_COLLECTIONS.SCENARIOS, scenario.scenarioId), payload);
}

export async function deleteHwGoScenario(scenarioId: string): Promise<void> {
  await deleteDoc(doc(db, HW_GO_COLLECTIONS.SCENARIOS, scenarioId));
}

export async function saveHwGoInventoryItem(item: HwGoInventoryItem): Promise<void> {
  const payload: HwGoInventoryItem = stripUndefinedDeep({ ...item, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, HW_GO_COLLECTIONS.INVENTORY, item.itemId), payload);
}

export async function deleteHwGoInventoryItem(itemId: string): Promise<void> {
  await deleteDoc(doc(db, HW_GO_COLLECTIONS.INVENTORY, itemId));
}

export async function saveHwGoMission(mission: HwGoMission): Promise<void> {
  const payload: HwGoMission = stripUndefinedDeep({ ...mission, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, HW_GO_COLLECTIONS.MISSIONS, mission.missionId), payload);
}

export async function deleteHwGoMission(missionId: string): Promise<void> {
  await deleteDoc(doc(db, HW_GO_COLLECTIONS.MISSIONS, missionId));
}

export async function saveHwGoBadge(badge: HwGoBadge): Promise<void> {
  const payload: HwGoBadge = stripUndefinedDeep({ ...badge, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, HW_GO_COLLECTIONS.BADGES, badge.badgeId), payload);
}

export async function deleteHwGoBadge(badgeId: string): Promise<void> {
  await deleteDoc(doc(db, HW_GO_COLLECTIONS.BADGES, badgeId));
}

export async function loadAllHwGoPlayersForAdmin(): Promise<HwGoPlayer[]> {
  if (isFirestoreQuotaPaused()) return [];
  try {
    const snap = await getDocs(query(collection(db, HW_GO_COLLECTIONS.PLAYERS), limit(300)));
    return snap.docs
      .map((d) => d.data() as HwGoPlayer)
      .sort((a, b) => Number(b.totalXP || 0) - Number(a.totalXP || 0));
  } catch (err) {
    handleQuotaOrRethrow(err);
    return [];
  }
}

export async function loadAllHwGoSessionsForAdmin(): Promise<HwGoSession[]> {
  if (isFirestoreQuotaPaused()) return [];
  try {
    const snap = await getDocs(query(collection(db, HW_GO_COLLECTIONS.SESSIONS), limit(400)));
    return snap.docs
      .map((d) => d.data() as HwGoSession)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  } catch (err) {
    handleQuotaOrRethrow(err);
    return [];
  }
}

function formatDateId(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function exportHwGoRecapExcel(sessions: HwGoSession[], players: HwGoPlayer[]): void {
  const sessionRows = sessions.map((s, idx) => ({
    No: idx + 1,
    'Nama Pemain': s.displayName,
    'Nomor KTA (Tersamarkan)': s.maskedKta || maskKtaNumber(''),
    Kwarda: s.asalKwarda,
    Qabilah: s.qabilah,
    Level: s.levelTitle,
    Skor: s.score,
    'XP Diperoleh': s.xpEarned,
    'Jawaban Tepat': s.correctCount,
    'Keputusan Aman': s.safeCount,
    'Kesiapan Perlengkapan (%)': s.gearReadinessScore,
    'Durasi (Detik)': s.durationSeconds,
    Status: s.status,
    Tanggal: formatDateId(s.completedAt || s.startedAt),
  }));

  const playerRows = players.map((p, idx) => ({
    No: idx + 1,
    'Nama Pemain': p.displayName,
    'Nomor KTA (Tersamarkan)': p.maskedKta || maskKtaNumber(''),
    Kwarda: p.asalKwarda,
    Qabilah: p.qabilah,
    Peringkat: resolveHwGoRank(p.totalXP).tier.name,
    'Total XP': p.totalXP,
    'Total Skor': p.totalScore,
    'Level Selesai': (p.completedLevels || []).length,
    'Jumlah Lencana': (p.badges || []).length,
    'Jumlah Sesi': p.totalSessions,
  }));

  const wb = XLSX.utils.book_new();
  const wsSessions = XLSX.utils.json_to_sheet(
    sessionRows.length ? sessionRows : [{ Keterangan: 'Belum ada data sesi permainan HW GO.' }]
  );
  const wsPlayers = XLSX.utils.json_to_sheet(
    playerRows.length ? playerRows : [{ Keterangan: 'Belum ada data pemain HW GO.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsSessions, 'Rekap Sesi');
  XLSX.utils.book_append_sheet(wb, wsPlayers, 'Rekap Pemain');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_HW_GO_${stamp}.xlsx`);
}

export function exportHwGoRecapPdf(sessions: HwGoSession[]): void {
  const docPdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  docPdf.setFontSize(14);
  docPdf.setTextColor(12, 74, 52);
  docPdf.text('REKAP PERMAINAN HW GO – SURVIVAL ADVENTURE', 40, 42);
  docPdf.setFontSize(9);
  docPdf.setTextColor(71, 85, 105);
  docPdf.text(
    `satuhw.com | Gerakan Kepanduan Hizbul Wathan Jawa Tengah | Dicetak: ${formatDateId(new Date().toISOString())}`,
    40,
    58
  );

  const body = sessions.map((s, idx) => [
    String(idx + 1),
    s.displayName,
    s.maskedKta || '-',
    s.asalKwarda,
    s.qabilah,
    s.levelTitle,
    String(s.score),
    String(s.xpEarned),
    `${s.gearReadinessScore}%`,
    s.status,
    formatDateId(s.completedAt || s.startedAt),
  ]);

  autoTable(docPdf, {
    startY: 74,
    head: [[
      'No',
      'Nama',
      'KTA',
      'Kwarda',
      'Qabilah',
      'Level',
      'Skor',
      'XP',
      'Siap Alat',
      'Status',
      'Tanggal',
    ]],
    body: body.length ? body : [['-', 'Belum ada sesi permainan HW GO', '-', '-', '-', '-', '-', '-', '-', '-', '-']],
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [6, 95, 70], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  docPdf.save(`Rekap_HW_GO_${stamp}.pdf`);
}
