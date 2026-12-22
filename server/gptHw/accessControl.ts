import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { GptSessionUser } from './types.ts';
import { getValidatedAppsScriptUrl } from '../articleSeo.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function getSessionSecret(): string {
  const configured = (process.env.GPT_HW_SESSION_SECRET || '').trim();
  if (configured) return configured;
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    return crypto.createHash('sha256').update(`satuhw-gpt-session:${geminiKey}`).digest('hex');
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

const TRAINING_ALIASES: Record<string, string> = {
  umum: 'umum',
  umumpandu: 'umum_pandu',
  umum_pandu: 'umum_pandu',
  jati1: 'jati1',
  jayamelati1: 'jati1',
  jm1: 'jati1',
  jati2: 'jati2',
  jayamelati2: 'jati2',
  jm2: 'jati2',
  jari1: 'jari1',
  jayamatahari1: 'jari1',
  jari2: 'jari2',
  jayamatahari2: 'jari2',
  jawi: 'jawi',
  jayapertiwi: 'jawi',
  sugli: 'sugli',
  dewansugli: 'sugli',
  suglidaerah: 'sugli',
  sugliwilayah: 'sugli',
  kwarda: 'kwarda',
  adminkwarda: 'kwarda',
  ptma: 'ptma',
  qabilahptma: 'ptma'
};

export function normalizeCategoryKey(raw?: unknown): string {
  if (!raw) return '';
  const cleaned = String(raw)
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, '');
  if (TRAINING_ALIASES[cleaned]) return TRAINING_ALIASES[cleaned];
  if (cleaned.includes('jayamelati1') || cleaned.includes('jati1')) return 'jati1';
  if (cleaned.includes('jayamelati2') || cleaned.includes('jati2')) return 'jati2';
  if (cleaned.includes('jayamatahari2') || cleaned.includes('jari2')) return 'jari2';
  if (cleaned.includes('jayamatahari1') || cleaned.includes('jari1')) return 'jari1';
  if (cleaned.includes('jayapertiwi') || cleaned.includes('jawi')) return 'jawi';
  if (cleaned.includes('umumpandu')) return 'umum_pandu';
  if (cleaned.includes('sugli')) return 'sugli';
  if (cleaned.includes('ptma')) return 'ptma';
  if (cleaned.includes('kwarda')) return 'kwarda';
  if (cleaned.includes('umum')) return 'umum';
  return String(raw).toLowerCase().trim();
}

function getFieldCI(u: Record<string, unknown> | null | undefined, keys: string[]): unknown {
  if (!u || typeof u !== 'object') return undefined;
  for (const k of keys) {
    const v = u[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  }
  const rawKeys = Object.keys(u);
  for (const target of keys) {
    const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matchedKey = rawKeys.find((rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanTarget);
    if (matchedKey) {
      const v = u[matchedKey];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
  }
  return undefined;
}

function parseListField(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((r) => String(r || '').trim().toLowerCase()).filter(Boolean);
  const str = String(val).trim();
  if (!str) return [];
  if (str.startsWith('[') && str.endsWith(']')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map((r) => String(r || '').trim().toLowerCase()).filter(Boolean);
      }
    } catch {
      // fallback to split
    }
  }
  return str
    .split(/[,;|]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function hasValidKtaNumber(u: Record<string, unknown> | null | undefined): boolean {
  if (!u) return false;
  const rawVal = getFieldCI(u, ['noKta', 'nomorKta', 'nomorKtaHwJateng', 'Nomor KTA HW Jateng', 'Nomor KTA', 'nbm', 'noNbm']);
  const raw = String(rawVal ?? '').trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  return raw !== '-' && lower !== 'null' && lower !== 'undefined';
}

export function isAdminUserRecord(u: Record<string, unknown> | null | undefined): { isAdmin: boolean; isSuperAdmin: boolean } {
  if (!u) return { isAdmin: false, isSuperAdmin: false };
  const role = String(getFieldCI(u, ['role']) || '').trim().toLowerCase();
  const activeRole = String(getFieldCI(u, ['activeRole']) || '').trim().toLowerCase();
  const adminType = String(getFieldCI(u, ['adminType']) || '').trim().toLowerCase();
  const roles = parseListField(getFieldCI(u, ['roles', 'hakAkses', 'Hak Akses']));

  const isSuperAdmin =
    role === 'superadmin' ||
    activeRole === 'superadmin' ||
    roles.includes('superadmin');

  const isAdmin =
    isSuperAdmin ||
    role === 'admin' ||
    role === 'diklat' ||
    role === 'admin_diklat' ||
    role === 'admin_pandu' ||
    activeRole === 'admin' ||
    activeRole === 'admin_pandu' ||
    roles.includes('admin') ||
    roles.includes('diklat') ||
    roles.includes('admin_diklat') ||
    roles.includes('admin_pandu') ||
    ['admin', 'diklat', 'materi', 'medkom', 'pandu', 'admin_pandu'].includes(adminType);

  return { isAdmin, isSuperAdmin };
}

export function isKwardaPtmaUserRecord(u: Record<string, unknown> | null | undefined): boolean {
  if (!u) return false;
  const role = String(getFieldCI(u, ['role']) || '').trim().toLowerCase();
  const activeRole = String(getFieldCI(u, ['activeRole']) || '').trim().toLowerCase();
  const roles = parseListField(getFieldCI(u, ['roles', 'hakAkses', 'Hak Akses']));
  const kwardaKeys = new Set(['kwarda', 'admin_kwarda', 'ptma', 'qabilah', 'qabilah_ptma']);
  if (kwardaKeys.has(role) || kwardaKeys.has(activeRole)) return true;
  return roles.some((r) => kwardaKeys.has(r));
}

export function resolveAllowedCategories(
  userRecord: Record<string, unknown>,
  trainingApps: Array<Record<string, unknown>> = []
): string[] {
  const { isAdmin } = isAdminUserRecord(userRecord);
  if (isAdmin) {
    return ['umum', 'umum_pandu', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi', 'sugli', 'kwarda', 'ptma'];
  }

  const categories = new Set<string>(['umum']);
  if (hasValidKtaNumber(userRecord)) {
    categories.add('umum_pandu');
  }

  const addCat = (val?: unknown) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(addCat);
      return;
    }
    const str = String(val).trim();
    if (!str) return;
    if (str.includes(',')) {
      str.split(',').forEach((part) => addCat(part));
      return;
    }
    const norm = normalizeCategoryKey(str);
    if (norm) categories.add(norm);
  };

  addCat(userRecord.role);
  addCat(userRecord.activeRole);
  addCat(userRecord.roles);
  addCat(userRecord.pelatihan);
  addCat(userRecord.golongan);
  addCat(userRecord.golonganPelatih);

  const userEmail = String(userRecord.email || '').trim().toLowerCase();
  const userId = String(userRecord.id || '').trim();
  for (const app of trainingApps) {
    if (!app) continue;
    const appEmail = String(app.email || '').trim().toLowerCase();
    const appUserId = String(app.userId || '').trim();
    const match = (userEmail && appEmail === userEmail) || (userId && appUserId === userId);
    if (!match) continue;
    const normKey = normalizeCategoryKey(app.pelatihanAkanDiikuti || app.jenisPelatihan);
    const status = String(app.status || '').toLowerCase();
    const pay = String(app.statusPembayaran || '').toLowerCase();
    const grad = String(app.statusKelulusan || '').toLowerCase();
    if (normKey === 'jati1' || status === 'approved' || status === 'terverifikasi' || status === 'disetujui' || pay === 'lunas' || grad === 'lulus') {
      if (normKey) categories.add(normKey);
    }
  }

  if (categories.has('jari2')) categories.add('jari1');
  if (categories.has('kwarda') || categories.has('ptma')) {
    categories.add('kwarda');
    categories.add('ptma');
  }

  return Array.from(categories);
}

// Short cache for member verification against Google Sheets
let cachedMembersLookup: { fetchedAt: number; members: Array<Record<string, unknown>> } | null = null;

async function fetchMembersFromSheetForAuth(forceRefresh = false): Promise<Array<Record<string, unknown>>> {
  const now = Date.now();
  if (!forceRefresh && cachedMembersLookup && now - cachedMembersLookup.fetchedAt < 120_000) {
    return cachedMembersLookup.members;
  }
  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return [];
  try {
    const reqUrl = new URL(baseUrl);
    reqUrl.searchParams.set('action', 'getMembers');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(reqUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) return cachedMembersLookup?.members || [];
      const data = (await res.json()) as Record<string, unknown> | unknown[];
      const list = Array.isArray(data)
        ? data
        : Array.isArray((data as any)?.data)
          ? (data as any).data
          : Array.isArray((data as any)?.members)
            ? (data as any).members
            : [];
      cachedMembersLookup = { fetchedAt: now, members: list };
      return list;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return cachedMembersLookup?.members || [];
  }
}

function findMatchingSheetMember(
  members: Array<Record<string, unknown>>,
  resolvedId: string,
  email: string
): Record<string, unknown> | undefined {
  return members.find((m) => {
    const mId = String(getFieldCI(m, ['id', 'userId']) || '').trim();
    const mEmail = String(getFieldCI(m, ['email', 'alamatEmail', 'E-mail']) || '')
      .trim()
      .toLowerCase();
    return (mId && mId === resolvedId) || (email && mEmail === email);
  });
}

function stripUnverifiedAdminClaims(record: Record<string, unknown>): Record<string, unknown> {
  const adminRoles = new Set(['superadmin', 'admin', 'diklat', 'admin_diklat', 'admin_pandu', 'admin_bendahara']);
  const filteredRoles = parseListField(record.roles).filter((r) => !adminRoles.has(r));
  const rawRole = String(record.role || '').trim().toLowerCase();
  const rawActive = String(record.activeRole || '').trim().toLowerCase();
  const safePrimary = adminRoles.has(rawRole) ? (filteredRoles[0] || 'umum') : (record.role || 'umum');
  const safeActive = adminRoles.has(rawActive) ? safePrimary : (record.activeRole || safePrimary);
  const copy: Record<string, unknown> = {
    ...record,
    role: safePrimary,
    activeRole: safeActive,
    roles: filteredRoles.length > 0 ? filteredRoles : ['umum']
  };
  delete copy.adminType;
  return copy;
}

export async function resolveVerifiedUserFromLoginPayload(body: Record<string, unknown>): Promise<GptSessionUser | null> {
  const rawUser = (body?.user && typeof body.user === 'object' ? body.user : null) as Record<string, unknown> | null;
  if (!rawUser) return null;

  const userId = String(rawUser.id || '').trim().slice(0, 128);
  const email = String(rawUser.email || '').trim().toLowerCase().slice(0, 160);
  if (!userId && !email) return null;

  const resolvedId = userId || `user-${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
  const rawAuthToken = String(body?.authToken || '').trim();
  const authToken = (rawAuthToken || `sheets-token-${resolvedId}`).slice(0, 2048);
  const displayName = String(rawUser.namaLengkap || rawUser.nama || 'Anggota HW').trim().slice(0, 100);

  // Built-in administrative accounts must present matching built-in token
  if (resolvedId === 'super-admin') {
    if (authToken !== 'super-admin-token') return null;
    return {
      userId: 'super-admin',
      email: email || 'admin@hw.org',
      displayName: displayName || 'Super Admin HW',
      isAdmin: true,
      isSuperAdmin: true,
      hasKta: true,
      allowedCategories: ['umum', 'umum_pandu', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi', 'sugli', 'kwarda', 'ptma']
    };
  }
  if (resolvedId === 'admin-diklat-1') {
    if (authToken !== 'diklat-admin-token') return null;
    return {
      userId: 'admin-diklat-1',
      email: email || 'diklat@hwjateng.com',
      displayName: displayName || 'Admin Diklat HW',
      isAdmin: true,
      isSuperAdmin: false,
      hasKta: true,
      allowedCategories: ['umum', 'umum_pandu', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi', 'sugli', 'kwarda', 'ptma']
    };
  }
  if (resolvedId === '1777209184010') {
    if (authToken !== 'medkom-admin-token') return null;
    return {
      userId: '1777209184010',
      email: email || 'medkom@hwjateng.com',
      displayName: displayName || 'User Medkom',
      isAdmin: true,
      isSuperAdmin: false,
      hasKta: true,
      allowedCategories: ['umum', 'umum_pandu', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi', 'sugli', 'kwarda', 'ptma']
    };
  }

  // Verify against Google Spreadsheet directory if configured
  let authoritativeRecord: Record<string, unknown> = { ...rawUser };
  let sheetMembers = await fetchMembersFromSheetForAuth(false);
  let matched = sheetMembers.length > 0 ? findMatchingSheetMember(sheetMembers, resolvedId, email) : undefined;

  if (sheetMembers.length > 0 && !matched) {
    sheetMembers = await fetchMembersFromSheetForAuth(true);
    matched = findMatchingSheetMember(sheetMembers, resolvedId, email);
  }

  if (matched) {
    authoritativeRecord = {
      ...rawUser,
      ...matched,
      id: getFieldCI(matched, ['id', 'userId']) || resolvedId,
      email: getFieldCI(matched, ['email', 'alamatEmail', 'E-mail']) || email,
      role: getFieldCI(matched, ['role']) ?? rawUser.role,
      roles: getFieldCI(matched, ['roles', 'hakAkses', 'Hak Akses']) ?? rawUser.roles,
      noKta: getFieldCI(matched, ['noKta', 'nomorKta', 'nomorKtaHwJateng', 'Nomor KTA HW Jateng', 'Nomor KTA', 'nbm']) ?? rawUser.noKta
    };
  } else {
    // Member could not be verified in the remote directory (e.g., offline/local cache token or newly registered):
    // allow member session safely while stripping any unverified administrative claims.
    authoritativeRecord = stripUnverifiedAdminClaims(rawUser);
  }

  const { isAdmin, isSuperAdmin } = isAdminUserRecord(authoritativeRecord);
  const isKwardaPtma = isKwardaPtmaUserRecord(authoritativeRecord);
  const hasKta = isAdmin || hasValidKtaNumber(authoritativeRecord);
  const trainingApps = Array.isArray(body?.trainingApps) ? (body.trainingApps as Array<Record<string, unknown>>) : [];
  const allowedCategories = resolveAllowedCategories(authoritativeRecord, trainingApps);

  return {
    userId: resolvedId,
    email,
    displayName,
    isAdmin,
    isSuperAdmin,
    isKwardaPtma,
    hasKta,
    allowedCategories
  };
}

export function signSessionToken(user: GptSessionUser): string {
  const payload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): GptSessionUser | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as GptSessionUser & { exp?: number };
    if (!decoded?.userId || typeof decoded.exp !== 'number') return null;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      userId: String(decoded.userId),
      email: String(decoded.email || ''),
      displayName: String(decoded.displayName || 'Anggota HW'),
      isAdmin: Boolean(decoded.isAdmin),
      isSuperAdmin: Boolean(decoded.isSuperAdmin),
      isKwardaPtma: Boolean(decoded.isKwardaPtma),
      hasKta: Boolean(decoded.hasKta),
      allowedCategories: Array.isArray(decoded.allowedCategories) ? decoded.allowedCategories : ['umum']
    };
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  gptUser?: GptSessionUser;
}

export function requireGptAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({
      error: 'Sesi GPT HW tidak valid atau telah berakhir. Silakan muat ulang atau login kembali.'
    });
    return;
  }
  req.gptUser = session;
  next();
}

export function requireGptAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.gptUser || !req.gptUser.isAdmin) {
    res.status(403).json({
      error: 'Akses ditolak. Pengaturan GPT HW hanya tersedia untuk Admin yang berwenang.'
    });
    return;
  }
  next();
}

// Per-user sliding window rate limiter
const userRateBuckets = new Map<string, number[]>();

export function checkUserRateLimit(
  userId: string,
  maxRequests: number,
  windowSeconds: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const windowMs = Math.max(10, windowSeconds) * 1000;
  const max = Math.max(1, maxRequests);

  const history = (userRateBuckets.get(userId) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= max) {
    const oldest = history[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    userRateBuckets.set(userId, history);
    return { allowed: false, retryAfterSeconds };
  }

  history.push(now);
  userRateBuckets.set(userId, history);
  return { allowed: true, retryAfterSeconds: 0 };
}
