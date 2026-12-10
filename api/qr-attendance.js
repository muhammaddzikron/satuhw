/* Auto-generated standalone Vercel Serverless bundle for /api/qr-attendance */

// server/qrAttendance/vercelHandler.ts
import express2 from "express";

// server/qrAttendance/router.ts
import express from "express";

// server/gptHw/accessControl.ts
import crypto from "node:crypto";

// server/articleSeo.ts
var ALLOWED_GSCRIPT_HOSTS = /* @__PURE__ */ new Set([
  "script.google.com",
  "script.googleusercontent.com"
]);
function getValidatedAppsScriptUrl() {
  const raw = (process.env.VITE_GSHEET_API_URL || process.env.GSHEET_API_URL || "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_GSCRIPT_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

// server/gptHw/accessControl.ts
var EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");
var SESSION_TTL_SECONDS = 60 * 60 * 12;
function getSessionSecret() {
  const configured = (process.env.GPT_HW_SESSION_SECRET || "").trim();
  if (configured) return configured;
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (geminiKey) {
    return crypto.createHash("sha256").update(`satuhw-gpt-session:${geminiKey}`).digest("hex");
  }
  return EPHEMERAL_FALLBACK_SECRET;
}
var TRAINING_ALIASES = {
  umum: "umum",
  umumpandu: "umum_pandu",
  umum_pandu: "umum_pandu",
  jati1: "jati1",
  jayamelati1: "jati1",
  jm1: "jati1",
  jati2: "jati2",
  jayamelati2: "jati2",
  jm2: "jati2",
  jari1: "jari1",
  jayamatahari1: "jari1",
  jari2: "jari2",
  jayamatahari2: "jari2",
  jawi: "jawi",
  jayapertiwi: "jawi",
  sugli: "sugli",
  dewansugli: "sugli",
  suglidaerah: "sugli",
  sugliwilayah: "sugli",
  kwarda: "kwarda",
  adminkwarda: "kwarda",
  ptma: "ptma",
  qabilahptma: "ptma"
};
function normalizeCategoryKey(raw) {
  if (!raw) return "";
  const cleaned = String(raw).toLowerCase().trim().replace(/[\s_-]+/g, "");
  if (TRAINING_ALIASES[cleaned]) return TRAINING_ALIASES[cleaned];
  if (cleaned.includes("jayamelati1") || cleaned.includes("jati1")) return "jati1";
  if (cleaned.includes("jayamelati2") || cleaned.includes("jati2")) return "jati2";
  if (cleaned.includes("jayamatahari2") || cleaned.includes("jari2")) return "jari2";
  if (cleaned.includes("jayamatahari1") || cleaned.includes("jari1")) return "jari1";
  if (cleaned.includes("jayapertiwi") || cleaned.includes("jawi")) return "jawi";
  if (cleaned.includes("umumpandu")) return "umum_pandu";
  if (cleaned.includes("sugli")) return "sugli";
  if (cleaned.includes("ptma")) return "ptma";
  if (cleaned.includes("kwarda")) return "kwarda";
  if (cleaned.includes("umum")) return "umum";
  return String(raw).toLowerCase().trim();
}
function getFieldCI(u, keys) {
  if (!u || typeof u !== "object") return void 0;
  for (const k of keys) {
    const v = u[k];
    if (v !== void 0 && v !== null && String(v).trim() !== "") return v;
  }
  const rawKeys = Object.keys(u);
  for (const target of keys) {
    const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, "");
    const matchedKey = rawKeys.find((rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanTarget);
    if (matchedKey) {
      const v = u[matchedKey];
      if (v !== void 0 && v !== null && String(v).trim() !== "") return v;
    }
  }
  return void 0;
}
function parseListField(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((r) => String(r || "").trim().toLowerCase()).filter(Boolean);
  const str = String(val).trim();
  if (!str) return [];
  if (str.startsWith("[") && str.endsWith("]")) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map((r) => String(r || "").trim().toLowerCase()).filter(Boolean);
      }
    } catch {
    }
  }
  return str.split(/[,;|]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
}
function hasValidKtaNumber(u) {
  if (!u) return false;
  const rawVal = getFieldCI(u, ["noKta", "nomorKta", "nomorKtaHwJateng", "Nomor KTA HW Jateng", "Nomor KTA", "nbm", "noNbm"]);
  const raw = String(rawVal ?? "").trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  return raw !== "-" && lower !== "null" && lower !== "undefined";
}
function isAdminUserRecord(u) {
  if (!u) return { isAdmin: false, isSuperAdmin: false };
  const role = String(getFieldCI(u, ["role"]) || "").trim().toLowerCase();
  const activeRole = String(getFieldCI(u, ["activeRole"]) || "").trim().toLowerCase();
  const adminType = String(getFieldCI(u, ["adminType"]) || "").trim().toLowerCase();
  const roles = parseListField(getFieldCI(u, ["roles", "hakAkses", "Hak Akses"]));
  const isSuperAdmin = role === "superadmin" || activeRole === "superadmin" || roles.includes("superadmin");
  const isAdmin = isSuperAdmin || role === "admin" || role === "diklat" || role === "admin_diklat" || activeRole === "admin" || roles.includes("admin") || roles.includes("diklat") || roles.includes("admin_diklat") || ["admin", "diklat", "materi", "medkom"].includes(adminType);
  return { isAdmin, isSuperAdmin };
}
function resolveAllowedCategories(userRecord, trainingApps = []) {
  const { isAdmin } = isAdminUserRecord(userRecord);
  if (isAdmin) {
    return ["umum", "umum_pandu", "jati1", "jati2", "jari1", "jari2", "jawi", "sugli", "kwarda", "ptma"];
  }
  const categories = /* @__PURE__ */ new Set(["umum"]);
  if (hasValidKtaNumber(userRecord)) {
    categories.add("umum_pandu");
  }
  const addCat = (val) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(addCat);
      return;
    }
    const str = String(val).trim();
    if (!str) return;
    if (str.includes(",")) {
      str.split(",").forEach((part) => addCat(part));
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
  const userEmail = String(userRecord.email || "").trim().toLowerCase();
  const userId = String(userRecord.id || "").trim();
  for (const app2 of trainingApps) {
    if (!app2) continue;
    const appEmail = String(app2.email || "").trim().toLowerCase();
    const appUserId = String(app2.userId || "").trim();
    const match = userEmail && appEmail === userEmail || userId && appUserId === userId;
    if (!match) continue;
    const normKey = normalizeCategoryKey(app2.pelatihanAkanDiikuti || app2.jenisPelatihan);
    const status = String(app2.status || "").toLowerCase();
    const pay = String(app2.statusPembayaran || "").toLowerCase();
    const grad = String(app2.statusKelulusan || "").toLowerCase();
    if (normKey === "jati1" || status === "approved" || status === "terverifikasi" || status === "disetujui" || pay === "lunas" || grad === "lulus") {
      if (normKey) categories.add(normKey);
    }
  }
  if (categories.has("jari2")) categories.add("jari1");
  if (categories.has("kwarda") || categories.has("ptma")) {
    categories.add("kwarda");
    categories.add("ptma");
  }
  return Array.from(categories);
}
var cachedMembersLookup = null;
async function fetchMembersFromSheetForAuth(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedMembersLookup && now - cachedMembersLookup.fetchedAt < 12e4) {
    return cachedMembersLookup.members;
  }
  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return [];
  try {
    const reqUrl = new URL(baseUrl);
    reqUrl.searchParams.set("action", "getMembers");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    try {
      const res = await fetch(reqUrl.toString(), {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      if (!res.ok) return cachedMembersLookup?.members || [];
      const data = await res.json();
      const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.members) ? data.members : [];
      cachedMembersLookup = { fetchedAt: now, members: list };
      return list;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return cachedMembersLookup?.members || [];
  }
}
function findMatchingSheetMember(members, resolvedId, email) {
  return members.find((m) => {
    const mId = String(getFieldCI(m, ["id", "userId"]) || "").trim();
    const mEmail = String(getFieldCI(m, ["email", "alamatEmail", "E-mail"]) || "").trim().toLowerCase();
    return mId && mId === resolvedId || email && mEmail === email;
  });
}
function stripUnverifiedAdminClaims(record) {
  const adminRoles = /* @__PURE__ */ new Set(["superadmin", "admin", "diklat", "admin_diklat"]);
  const filteredRoles = parseListField(record.roles).filter((r) => !adminRoles.has(r));
  const rawRole = String(record.role || "").trim().toLowerCase();
  const rawActive = String(record.activeRole || "").trim().toLowerCase();
  const safePrimary = adminRoles.has(rawRole) ? filteredRoles[0] || "umum" : record.role || "umum";
  const safeActive = adminRoles.has(rawActive) ? safePrimary : record.activeRole || safePrimary;
  const copy = {
    ...record,
    role: safePrimary,
    activeRole: safeActive,
    roles: filteredRoles.length > 0 ? filteredRoles : ["umum"]
  };
  delete copy.adminType;
  return copy;
}
async function resolveVerifiedUserFromLoginPayload(body) {
  const rawUser = body?.user && typeof body.user === "object" ? body.user : null;
  if (!rawUser) return null;
  const userId = String(rawUser.id || "").trim().slice(0, 128);
  const email = String(rawUser.email || "").trim().toLowerCase().slice(0, 160);
  if (!userId && !email) return null;
  const resolvedId = userId || `user-${email.replace(/[^a-zA-Z0-9]/g, "_")}`;
  const rawAuthToken = String(body?.authToken || "").trim();
  const authToken = (rawAuthToken || `sheets-token-${resolvedId}`).slice(0, 2048);
  const displayName = String(rawUser.namaLengkap || rawUser.nama || "Anggota HW").trim().slice(0, 100);
  if (resolvedId === "super-admin") {
    if (authToken !== "super-admin-token") return null;
    return {
      userId: "super-admin",
      email: email || "admin@hw.org",
      displayName: displayName || "Super Admin HW",
      isAdmin: true,
      isSuperAdmin: true,
      hasKta: true,
      allowedCategories: ["umum", "umum_pandu", "jati1", "jati2", "jari1", "jari2", "jawi", "sugli", "kwarda", "ptma"]
    };
  }
  if (resolvedId === "admin-diklat-1") {
    if (authToken !== "diklat-admin-token") return null;
    return {
      userId: "admin-diklat-1",
      email: email || "diklat@hwjateng.com",
      displayName: displayName || "Admin Diklat HW",
      isAdmin: true,
      isSuperAdmin: false,
      hasKta: true,
      allowedCategories: ["umum", "umum_pandu", "jati1", "jati2", "jari1", "jari2", "jawi", "sugli", "kwarda", "ptma"]
    };
  }
  if (resolvedId === "1777209184010") {
    if (authToken !== "medkom-admin-token") return null;
    return {
      userId: "1777209184010",
      email: email || "medkom@hwjateng.com",
      displayName: displayName || "User Medkom",
      isAdmin: true,
      isSuperAdmin: false,
      hasKta: true,
      allowedCategories: ["umum", "umum_pandu", "jati1", "jati2", "jari1", "jari2", "jawi", "sugli", "kwarda", "ptma"]
    };
  }
  let authoritativeRecord = { ...rawUser };
  let sheetMembers = await fetchMembersFromSheetForAuth(false);
  let matched = sheetMembers.length > 0 ? findMatchingSheetMember(sheetMembers, resolvedId, email) : void 0;
  if (sheetMembers.length > 0 && !matched) {
    sheetMembers = await fetchMembersFromSheetForAuth(true);
    matched = findMatchingSheetMember(sheetMembers, resolvedId, email);
  }
  if (matched) {
    authoritativeRecord = {
      ...rawUser,
      ...matched,
      id: getFieldCI(matched, ["id", "userId"]) || resolvedId,
      email: getFieldCI(matched, ["email", "alamatEmail", "E-mail"]) || email,
      role: getFieldCI(matched, ["role"]) ?? rawUser.role,
      roles: getFieldCI(matched, ["roles", "hakAkses", "Hak Akses"]) ?? rawUser.roles,
      noKta: getFieldCI(matched, ["noKta", "nomorKta", "nomorKtaHwJateng", "Nomor KTA HW Jateng", "Nomor KTA", "nbm"]) ?? rawUser.noKta
    };
  } else {
    authoritativeRecord = stripUnverifiedAdminClaims(rawUser);
  }
  const { isAdmin, isSuperAdmin } = isAdminUserRecord(authoritativeRecord);
  const hasKta = isAdmin || hasValidKtaNumber(authoritativeRecord);
  const trainingApps = Array.isArray(body?.trainingApps) ? body.trainingApps : [];
  const allowedCategories = resolveAllowedCategories(authoritativeRecord, trainingApps);
  return {
    userId: resolvedId,
    email,
    displayName,
    isAdmin,
    isSuperAdmin,
    hasKta,
    allowedCategories
  };
}
function signSessionToken(user) {
  const payload = {
    ...user,
    exp: Math.floor(Date.now() / 1e3) + SESSION_TTL_SECONDS
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!decoded?.userId || typeof decoded.exp !== "number") return null;
    if (decoded.exp < Math.floor(Date.now() / 1e3)) return null;
    return {
      userId: String(decoded.userId),
      email: String(decoded.email || ""),
      displayName: String(decoded.displayName || "Anggota HW"),
      isAdmin: Boolean(decoded.isAdmin),
      isSuperAdmin: Boolean(decoded.isSuperAdmin),
      hasKta: Boolean(decoded.hasKta),
      allowedCategories: Array.isArray(decoded.allowedCategories) ? decoded.allowedCategories : ["umum"]
    };
  } catch {
    return null;
  }
}
function requireGptAuth(req, res, next) {
  const authHeader = String(req.headers.authorization || "");
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({
      error: "Sesi GPT HW tidak valid atau telah berakhir. Silakan muat ulang atau login kembali."
    });
    return;
  }
  req.gptUser = session;
  next();
}
function requireGptAdmin(req, res, next) {
  if (!req.gptUser || !req.gptUser.isAdmin) {
    res.status(403).json({
      error: "Akses ditolak. Pengaturan GPT HW hanya tersedia untuk Admin yang berwenang."
    });
    return;
  }
  next();
}
var userRateBuckets = /* @__PURE__ */ new Map();
function checkUserRateLimit(userId, maxRequests, windowSeconds) {
  const now = Date.now();
  const windowMs = Math.max(10, windowSeconds) * 1e3;
  const max = Math.max(1, maxRequests);
  const history = (userRateBuckets.get(userId) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= max) {
    const oldest = history[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1e3));
    userRateBuckets.set(userId, history);
    return { allowed: false, retryAfterSeconds };
  }
  history.push(now);
  userRateBuckets.set(userId, history);
  return { allowed: true, retryAfterSeconds: 0 };
}

// server/qrAttendance/store.ts
import crypto2 from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
var LOCAL_STATE_PATH = path.resolve(process.cwd(), "server/qrAttendance/.qr-attendance-state.json");
var TMP_STATE_PATH = path.join(os.tmpdir(), "satuhw-qr-attendance-state.json");
var memoryState = null;
var loadedFromDisk = false;
var sheetPullTimestamp = 0;
var activeLocks = /* @__PURE__ */ new Map();
async function withAtomicLock(key, fn) {
  const prev = activeLocks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => current);
  activeLocks.set(key, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (activeLocks.get(key) === tail) {
      activeLocks.delete(key);
    }
  }
}
function generateOpaqueQrToken() {
  const raw = crypto2.randomBytes(16).toString("base64url").replace(/[-_]/g, "").toUpperCase().slice(0, 20);
  return `HWJTG-${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10, 15)}-${raw.slice(15, 20)}`;
}
function isValidKtaValue(raw) {
  const val = String(raw ?? "").trim();
  if (!val) return false;
  const lower = val.toLowerCase();
  if (val === "-" || lower === "null" || lower === "undefined" || lower === "belum ada" || lower === "n/a") {
    return false;
  }
  return val.length >= 3;
}
function normalizeKtaValue(raw) {
  return String(raw ?? "").trim().slice(0, 80);
}
function formatMembershipLabel(userLike) {
  const roleMap = {
    superadmin: "Super Admin",
    admin: "Admin Kwarwil",
    diklat: "Admin Diklat",
    umum: "Anggota HW",
    umum_pandu: "Anggota Pandu HW",
    jati1: "Pelatih Jaya Melati 1",
    jayamelati1: "Pelatih Jaya Melati 1",
    jati2: "Pelatih Jaya Melati 2",
    jayamelati2: "Pelatih Jaya Melati 2",
    jari1: "Pelatih Jaya Matahari 1",
    jayamatahari1: "Pelatih Jaya Matahari 1",
    jari2: "Pelatih Jaya Matahari 2",
    jayamatahari2: "Pelatih Jaya Matahari 2",
    jawi: "Pelatih Jaya Pertiwi",
    jayapertiwi: "Pelatih Jaya Pertiwi",
    sugli: "Dewan Sugli",
    kwarda: "Pengurus Kwarda",
    ptma: "Qabilah PTMA",
    pelatih: "Pelatih HW"
  };
  const golongan = String(userLike.golongan || "").trim();
  const activeRole = String(userLike.activeRole || userLike.role || "").trim().toLowerCase();
  const roleLabel = roleMap[activeRole] || (activeRole ? activeRole.toUpperCase() : "Anggota Pandu HW");
  if (golongan && golongan.toLowerCase() !== "dewasa" && golongan.toLowerCase() !== "umum") {
    return `${roleLabel} \xB7 ${golongan}`;
  }
  return roleLabel;
}
function isMemberAccountActive(memberRecord) {
  if (!memberRecord) return false;
  const statusFields = [
    memberRecord.status,
    memberRecord.statusAktivasi,
    memberRecord.accountStatus
  ].map((v) => String(v ?? "").trim().toLowerCase()).filter(Boolean);
  const blockedTokens = [
    "nonaktif",
    "non-aktif",
    "non aktif",
    "inactive",
    "suspended",
    "dibekukan",
    "blokir",
    "blocked",
    "ditolak",
    "rejected",
    "revoked",
    "deleted",
    "dihapus"
  ];
  for (const s of statusFields) {
    if (blockedTokens.some((b) => s === b || s.includes(b))) {
      return false;
    }
  }
  if (memberRecord.isActive === false) return false;
  return true;
}
function isEventActiveStatus(eventRecord) {
  if (!eventRecord) return false;
  const raw = String(eventRecord.status || "Buka").trim().toLowerCase();
  const inactiveTokens = [
    "tutup",
    "closed",
    "selesai",
    "finished",
    "nonaktif",
    "non-aktif",
    "inactive",
    "draft",
    "belum aktif",
    "dibatalkan",
    "cancelled"
  ];
  return !inactiveTokens.some((t) => raw === t || raw.includes(t));
}
function emptyState() {
  return {
    memberQrs: [],
    attendances: [],
    notifications: [],
    logs: []
  };
}
async function readDiskState() {
  for (const filePath of [LOCAL_STATE_PATH, TMP_STATE_PATH]) {
    try {
      const raw = await fs.readFile(filePath, "utf8");
      const parsed = JSON.parse(raw);
      return {
        memberQrs: Array.isArray(parsed.memberQrs) ? parsed.memberQrs : [],
        attendances: Array.isArray(parsed.attendances) ? parsed.attendances : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : []
      };
    } catch {
    }
  }
  return emptyState();
}
async function writeDiskState(state) {
  const payload = JSON.stringify(state, null, 2);
  try {
    await fs.mkdir(path.dirname(LOCAL_STATE_PATH), { recursive: true });
    await fs.writeFile(LOCAL_STATE_PATH, payload, "utf8");
    return;
  } catch {
  }
  try {
    await fs.writeFile(TMP_STATE_PATH, payload, "utf8");
  } catch {
  }
}
async function callAppsScriptGet(action, params = {}) {
  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return null;
  try {
    const reqUrl = new URL(baseUrl);
    reqUrl.searchParams.set("action", action);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== void 0 && v !== null && v !== "") {
        reqUrl.searchParams.set(k, v);
      }
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    try {
      const res = await fetch(reqUrl.toString(), {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && typeof data === "object" && typeof data.error === "string") {
        return null;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
async function callAppsScriptPost(action, payload) {
  const baseUrl = getValidatedAppsScriptUrl();
  if (!baseUrl) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(baseUrl, {
        method: "POST",
        redirect: "follow",
        signal: controller.signal,
        headers: { "Content-Type": "text/plain;charset=utf-8", Accept: "application/json" },
        body: JSON.stringify({ action, ...payload })
      });
      if (!res.ok) return null;
      const text = await res.text();
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed.error === "string" && parsed.error.includes("Action not found")) {
          return null;
        }
        return parsed;
      } catch {
        return null;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
function mergeByKey(base, incoming, getKey, preferIncoming = false) {
  const map = /* @__PURE__ */ new Map();
  for (const item of base) {
    const k = getKey(item);
    if (k) map.set(k, item);
  }
  for (const item of incoming) {
    const k = getKey(item);
    if (!k) continue;
    if (preferIncoming || !map.has(k)) {
      map.set(k, item);
    }
  }
  return Array.from(map.values());
}
async function getQrAttendanceState(forceRemoteRefresh = false) {
  if (!loadedFromDisk || !memoryState) {
    memoryState = await readDiskState();
    loadedFromDisk = true;
  }
  const now = Date.now();
  const shouldPull = forceRemoteRefresh || now - sheetPullTimestamp > 2e4;
  if (shouldPull) {
    sheetPullTimestamp = now;
    const [remoteQrs, remoteAtt, remoteNotifs, remoteLogs] = await Promise.all([
      callAppsScriptGet("getAllMemberQrs"),
      callAppsScriptGet("getEventAttendance"),
      callAppsScriptGet("getAttendanceNotifications"),
      callAppsScriptGet("getAttendanceLogs")
    ]);
    let changed = false;
    if (Array.isArray(remoteQrs) && remoteQrs.length > 0) {
      memoryState.memberQrs = mergeByKey(memoryState.memberQrs, remoteQrs, (q) => q.memberId, true);
      changed = true;
    }
    if (Array.isArray(remoteAtt) && remoteAtt.length > 0) {
      memoryState.attendances = mergeByKey(
        memoryState.attendances,
        remoteAtt,
        (a) => `${a.eventId}::${a.memberId}`,
        true
      );
      changed = true;
    }
    if (Array.isArray(remoteNotifs) && remoteNotifs.length > 0) {
      memoryState.notifications = mergeByKey(
        memoryState.notifications,
        remoteNotifs,
        (n) => n.notificationId,
        true
      );
      changed = true;
    }
    if (Array.isArray(remoteLogs) && remoteLogs.length > 0) {
      memoryState.logs = mergeByKey(memoryState.logs, remoteLogs, (l) => l.logId, true);
      changed = true;
    }
    if (changed) {
      await writeDiskState(memoryState);
    }
  }
  return memoryState;
}
async function saveQrAttendanceState(state) {
  memoryState = state;
  loadedFromDisk = true;
  await writeDiskState(state);
}
var directoryCache = null;
async function fetchSatuHwDirectory(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && directoryCache && now - directoryCache.fetchedAt < 3e4) {
    return {
      members: directoryCache.members,
      activities: directoryCache.activities,
      activityApps: directoryCache.activityApps
    };
  }
  const [rawMembers, rawActivities, rawApps] = await Promise.all([
    callAppsScriptGet("getMembers"),
    callAppsScriptGet("getActivities"),
    callAppsScriptGet("getActivityApplications")
  ]);
  const toArray = (v) => {
    if (Array.isArray(v)) return v;
    if (v && Array.isArray(v.data)) return v.data;
    if (v && Array.isArray(v.members)) return v.members;
    if (v && Array.isArray(v.activities)) return v.activities;
    return [];
  };
  const members = toArray(rawMembers);
  const activities = toArray(rawActivities);
  const activityApps = toArray(rawApps);
  directoryCache = {
    fetchedAt: now,
    members: members.length > 0 ? members : directoryCache?.members || [],
    activities: activities.length > 0 ? activities : directoryCache?.activities || [],
    activityApps: activityApps.length > 0 ? activityApps : directoryCache?.activityApps || []
  };
  return {
    members: directoryCache.members,
    activities: directoryCache.activities,
    activityApps: directoryCache.activityApps
  };
}
async function upsertMemberQrRecord(input) {
  return withAtomicLock(`qr:${input.memberId}`, async () => {
    const state = await getQrAttendanceState(false);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const cleanEmail = input.memberEmail.trim().toLowerCase();
    const existingIdx = state.memberQrs.findIndex(
      (q) => q.memberId === input.memberId || cleanEmail && q.memberEmail.toLowerCase() === cleanEmail
    );
    const existing = existingIdx >= 0 ? state.memberQrs[existingIdx] : null;
    if (input.isAccountActive === false) {
      if (existing) {
        const updated = {
          ...existing,
          memberName: input.memberName || existing.memberName,
          membershipType: input.membershipType || existing.membershipType,
          kwarda: input.kwarda || existing.kwarda,
          qabilah: input.qabilah || existing.qabilah,
          qrStatus: "NONAKTIF",
          updatedAt: nowIso
        };
        state.memberQrs[existingIdx] = updated;
        await saveQrAttendanceState(state);
        void callAppsScriptPost("upsertMemberQr", updated);
        return { record: updated, status: "NONAKTIF", isNewlyGenerated: false };
      }
      return { record: null, status: "NONAKTIF", isNewlyGenerated: false };
    }
    if (!isValidKtaValue(input.ktaNumber)) {
      if (existing) {
        return { record: existing, status: "BELUM_AKTIF", isNewlyGenerated: false };
      }
      return { record: null, status: "BELUM_AKTIF", isNewlyGenerated: false };
    }
    const cleanKta = normalizeKtaValue(input.ktaNumber);
    if (existing) {
      const effectiveStatus = existing.qrStatus === "NONAKTIF" ? "NONAKTIF" : "AKTIF";
      const updated = {
        ...existing,
        memberId: input.memberId || existing.memberId,
        memberEmail: cleanEmail || existing.memberEmail,
        memberName: input.memberName || existing.memberName,
        ktaNumber: cleanKta,
        membershipType: input.membershipType || existing.membershipType,
        kwarda: input.kwarda || existing.kwarda,
        qabilah: input.qabilah || existing.qabilah,
        qrStatus: effectiveStatus,
        updatedAt: nowIso
      };
      state.memberQrs[existingIdx] = updated;
      await saveQrAttendanceState(state);
      void callAppsScriptPost("upsertMemberQr", updated);
      return { record: updated, status: effectiveStatus, isNewlyGenerated: false };
    }
    let token = generateOpaqueQrToken();
    const existingTokens = new Set(state.memberQrs.map((q) => q.qrToken));
    while (existingTokens.has(token)) {
      token = generateOpaqueQrToken();
    }
    const created = {
      memberId: input.memberId,
      memberEmail: cleanEmail,
      memberName: input.memberName,
      ktaNumber: cleanKta,
      qrToken: token,
      qrStatus: "AKTIF",
      membershipType: input.membershipType,
      kwarda: input.kwarda,
      qabilah: input.qabilah,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    state.memberQrs.push(created);
    const logItem = {
      logId: `LOG-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
      eventId: "",
      eventName: "",
      memberId: created.memberId,
      memberName: created.memberName,
      ktaNumber: created.ktaNumber,
      qrToken: created.qrToken,
      action: "QR_GENERATED",
      result: "SUCCESS",
      reason: "Kartu Anggota Digital aktif otomatis setelah Nomor KTA HW Jateng valid.",
      scannerAdminId: created.memberId,
      scannerAdminName: created.memberName,
      scannerDevice: "SATU HW Portal",
      createdAt: nowIso
    };
    state.logs.unshift(logItem);
    state.logs = state.logs.slice(0, 1e3);
    await saveQrAttendanceState(state);
    void callAppsScriptPost("upsertMemberQr", created);
    void callAppsScriptPost("logQrScanAttempt", logItem);
    return { record: created, status: "AKTIF", isNewlyGenerated: true };
  });
}
async function updateMemberQrStatusBySuperAdmin(input) {
  return withAtomicLock(`qr:${input.memberId}`, async () => {
    const state = await getQrAttendanceState(false);
    const idx = state.memberQrs.findIndex((q) => q.memberId === input.memberId);
    if (idx === -1) return null;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const prev = state.memberQrs[idx];
    let nextToken = prev.qrToken;
    if (input.regenerateToken) {
      const existingTokens = new Set(state.memberQrs.map((q) => q.qrToken));
      nextToken = generateOpaqueQrToken();
      while (existingTokens.has(nextToken)) {
        nextToken = generateOpaqueQrToken();
      }
    }
    const nextStatus = input.qrStatus || prev.qrStatus;
    const updated = {
      ...prev,
      qrToken: nextToken,
      qrStatus: nextStatus,
      updatedAt: nowIso
    };
    state.memberQrs[idx] = updated;
    const action = input.regenerateToken ? "QR_REGENERATED" : nextStatus === "NONAKTIF" ? "QR_DEACTIVATED" : "QR_ACTIVATED";
    const logItem = {
      logId: `LOG-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
      eventId: "",
      eventName: "",
      memberId: updated.memberId,
      memberName: updated.memberName,
      ktaNumber: updated.ktaNumber,
      qrToken: updated.qrToken,
      action,
      result: "SUCCESS",
      reason: action === "QR_REGENERATED" ? "Token QR diperbarui oleh Super Admin." : nextStatus === "NONAKTIF" ? "QR Anggota dinonaktifkan oleh Super Admin." : "QR Anggota diaktifkan kembali oleh Super Admin.",
      scannerAdminId: input.adminId,
      scannerAdminName: input.adminName,
      scannerDevice: input.device,
      createdAt: nowIso
    };
    state.logs.unshift(logItem);
    state.logs = state.logs.slice(0, 1e3);
    await saveQrAttendanceState(state);
    void callAppsScriptPost("setMemberQrStatus", {
      memberId: updated.memberId,
      qrToken: updated.qrToken,
      qrStatus: updated.qrStatus,
      updatedAt: updated.updatedAt
    });
    void callAppsScriptPost("logQrScanAttempt", logItem);
    return updated;
  });
}
async function appendScanAuditLog(log) {
  const state = await getQrAttendanceState(false);
  const entry = {
    ...log,
    logId: `LOG-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  state.logs.unshift(entry);
  state.logs = state.logs.slice(0, 1e3);
  await saveQrAttendanceState(state);
  void callAppsScriptPost("logQrScanAttempt", entry);
  return entry;
}
async function recordAtomicQrAttendance(input) {
  const lockKey = `checkin:${input.eventId}::${input.qrRecord.memberId}`;
  return withAtomicLock(lockKey, async () => {
    const state = await getQrAttendanceState(false);
    const existing = state.attendances.find(
      (a) => a.eventId === input.eventId && a.memberId === input.qrRecord.memberId && a.attendanceStatus === "HADIR"
    );
    if (existing) {
      return { duplicate: true, existing };
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const attendance = {
      attendanceId: `ATT-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
      eventId: input.eventId,
      eventName: input.eventName,
      eventDate: input.eventDate,
      eventLocation: input.eventLocation,
      memberId: input.qrRecord.memberId,
      memberEmail: input.qrRecord.memberEmail,
      memberName: input.qrRecord.memberName,
      ktaNumber: input.qrRecord.ktaNumber,
      membershipType: input.qrRecord.membershipType,
      kwarda: input.qrRecord.kwarda,
      qabilah: input.qrRecord.qabilah,
      attendanceStatus: "HADIR",
      checkInTime: nowIso,
      scannerAdminId: input.scannerAdminId,
      scannerAdminName: input.scannerAdminName,
      scannerDevice: input.scannerDevice,
      createdAt: nowIso
    };
    const formattedWib = new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "Asia/Jakarta"
    }).format(new Date(nowIso));
    const notification = {
      notificationId: `NOTIF-ATT-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
      memberId: input.qrRecord.memberId,
      memberEmail: input.qrRecord.memberEmail,
      eventId: input.eventId,
      eventName: input.eventName,
      eventDate: input.eventDate,
      checkInTime: nowIso,
      title: "Alhamdulillah, presensi Anda berhasil!",
      message: `Kehadiran Anda pada kegiatan "${input.eventName}"${input.eventDate ? ` (${input.eventDate})` : ""} telah tercatat pada ${formattedWib} WIB.`,
      notificationStatus: "unread",
      createdAt: nowIso
    };
    const remoteRes = await callAppsScriptPost("recordQrAttendance", {
      attendance,
      notification
    });
    if (remoteRes && remoteRes.code === "ALREADY_CHECKED_IN" && remoteRes.existing) {
      const remoteExisting = remoteRes.existing;
      state.attendances.push(remoteExisting);
      await saveQrAttendanceState(state);
      return { duplicate: true, existing: remoteExisting };
    }
    state.attendances.unshift(attendance);
    state.notifications.unshift(notification);
    state.logs.unshift({
      logId: `LOG-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
      eventId: input.eventId,
      eventName: input.eventName,
      memberId: input.qrRecord.memberId,
      memberName: input.qrRecord.memberName,
      ktaNumber: input.qrRecord.ktaNumber,
      qrToken: input.qrRecord.qrToken,
      action: "SCAN_CHECKIN",
      result: "SUCCESS",
      reason: "Presensi berhasil dicatat.",
      scannerAdminId: input.scannerAdminId,
      scannerAdminName: input.scannerAdminName,
      scannerDevice: input.scannerDevice,
      createdAt: nowIso
    });
    state.logs = state.logs.slice(0, 1e3);
    await saveQrAttendanceState(state);
    return { duplicate: false, attendance, notification };
  });
}
async function markMemberNotificationRead(notificationId, memberId, memberEmail) {
  const state = await getQrAttendanceState(false);
  const cleanEmail = memberEmail.trim().toLowerCase();
  const target = state.notifications.find(
    (n) => n.notificationId === notificationId && (n.memberId === memberId || cleanEmail && n.memberEmail.toLowerCase() === cleanEmail)
  );
  if (!target) return false;
  target.notificationStatus = "read";
  await saveQrAttendanceState(state);
  void callAppsScriptPost("markAttendanceNotificationRead", { notificationId });
  return true;
}

// server/qrAttendance/router.ts
var EMPTY_KTA_MESSAGE = "Lengkapi Nomor KTA HW Jawa Tengah untuk mengaktifkan Kartu Anggota Digital Anda.";
function extractFieldCI(obj, keys) {
  if (!obj) return "";
  for (const k of keys) {
    const val = obj[k];
    if (val !== void 0 && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  const lowerKeys = Object.keys(obj);
  for (const target of keys) {
    const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, "");
    const found = lowerKeys.find((rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanTarget);
    if (found) {
      const val = obj[found];
      if (val !== void 0 && val !== null && String(val).trim() !== "") {
        return String(val).trim();
      }
    }
  }
  return "";
}
function getScannerDeviceLabel(req, bodyDevice) {
  const fromBody = String(bodyDevice || "").trim().slice(0, 140);
  if (fromBody) return fromBody;
  const ua = String(req.headers["user-agent"] || "").trim();
  if (!ua) return "Browser Perangkat Admin";
  if (/android/i.test(ua)) return "Android Browser Scanner";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS Browser Scanner";
  if (/windows/i.test(ua)) return "Windows Desktop Scanner";
  if (/macintosh|mac os/i.test(ua)) return "macOS Desktop Scanner";
  return ua.slice(0, 100);
}
function extractOpaqueTokenFromScan(rawScan) {
  const trimmed = String(rawScan ?? "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.token === "string") return parsed.token.trim().slice(0, 120);
      if (parsed && typeof parsed.qrToken === "string") return parsed.qrToken.trim().slice(0, 120);
    } catch {
    }
  }
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const u = new URL(trimmed);
      const qToken = u.searchParams.get("token") || u.searchParams.get("qr") || "";
      if (qToken) return qToken.trim().slice(0, 120);
    }
  } catch {
  }
  return trimmed.slice(0, 120);
}
function createQrAttendanceRouter() {
  const router = express.Router();
  router.use(express.json({ limit: "2mb" }));
  router.post("/session", async (req, res) => {
    try {
      const verifiedUser = await resolveVerifiedUserFromLoginPayload(req.body || {});
      if (!verifiedUser) {
        res.status(401).json({ error: "Autentikasi anggota diperlukan untuk mengakses layanan Kartu Digital & Presensi QR." });
        return;
      }
      const sessionToken = signSessionToken(verifiedUser);
      res.json({
        sessionToken,
        user: {
          userId: verifiedUser.userId,
          email: verifiedUser.email,
          displayName: verifiedUser.displayName,
          isAdmin: verifiedUser.isAdmin,
          isSuperAdmin: verifiedUser.isSuperAdmin,
          hasKta: verifiedUser.hasKta
        }
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal menginisialisasi sesi QR." });
    }
  });
  router.post("/my-card", requireGptAuth, async (req, res) => {
    try {
      const sessionUser = req.gptUser;
      const profile = req.body?.profile && typeof req.body.profile === "object" ? req.body.profile : {};
      const { members } = await fetchSatuHwDirectory(false);
      const matchedSheet = members.find((m) => {
        const mId = extractFieldCI(m, ["id", "userId"]);
        const mEmail = extractFieldCI(m, ["email", "alamatEmail", "E-mail"]).toLowerCase();
        return mId && mId === sessionUser.userId || sessionUser.email && mEmail === sessionUser.email.toLowerCase();
      });
      const mergedMember = {
        ...profile,
        ...matchedSheet || {}
      };
      const profileKta = extractFieldCI(profile, ["noKta", "nomorKta", "nbm"]);
      const sheetKta = extractFieldCI(matchedSheet, ["noKta", "nomorKta", "nomorKtaHwJateng", "Nomor KTA HW Jateng", "nbm"]);
      const effectiveKta = normalizeKtaValue(profileKta || sheetKta);
      const memberName = extractFieldCI(profile, ["namaLengkap", "nama"]) || extractFieldCI(matchedSheet, ["namaLengkap", "nama"]) || sessionUser.displayName;
      const kwarda = extractFieldCI(profile, ["asalKwarda", "kwarda"]) || extractFieldCI(matchedSheet, ["asalKwarda", "kwarda"]);
      const qabilah = extractFieldCI(profile, ["qabilah", "qabilahPtma", "asalQabilah"]) || extractFieldCI(matchedSheet, ["qabilah", "qabilahPtma", "asalQabilah"]);
      const membershipType = formatMembershipLabel({
        ...mergedMember,
        role: profile.role || mergedMember.role,
        activeRole: profile.activeRole || mergedMember.activeRole,
        golongan: profile.golongan || mergedMember.golongan
      });
      const accountActive = matchedSheet ? isMemberAccountActive(matchedSheet) : isMemberAccountActive(profile);
      if (!accountActive) {
        await upsertMemberQrRecord({
          memberId: sessionUser.userId,
          memberEmail: sessionUser.email,
          memberName,
          ktaNumber: effectiveKta,
          membershipType,
          kwarda,
          qabilah,
          isAccountActive: false
        });
        res.json({
          status: "NONAKTIF",
          message: "Status keanggotaan Anda saat ini nonaktif. Hubungi Admin Kwarwil HW Jawa Tengah.",
          record: null
        });
        return;
      }
      if (!isValidKtaValue(effectiveKta)) {
        res.json({
          status: "BELUM_AKTIF",
          message: EMPTY_KTA_MESSAGE,
          record: null
        });
        return;
      }
      const result = await upsertMemberQrRecord({
        memberId: sessionUser.userId,
        memberEmail: sessionUser.email,
        memberName,
        ktaNumber: effectiveKta,
        membershipType,
        kwarda,
        qabilah,
        isAccountActive: true
      });
      res.json({
        status: result.status,
        isNewlyGenerated: result.isNewlyGenerated,
        message: result.status === "AKTIF" ? "Kartu Anggota Digital HW Jawa Tengah aktif dan siap digunakan untuk presensi kegiatan." : result.status === "NONAKTIF" ? "QR Code keanggotaan Anda sedang dinonaktifkan oleh Admin. Hubungi Admin Kwarwil HW Jawa Tengah." : EMPTY_KTA_MESSAGE,
        record: result.record
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memuat Kartu Anggota Digital." });
    }
  });
  router.get("/my-history", requireGptAuth, async (req, res) => {
    try {
      const sessionUser = req.gptUser;
      const cleanEmail = sessionUser.email.trim().toLowerCase();
      const [state, directory] = await Promise.all([
        getQrAttendanceState(req.query.refresh === "1"),
        fetchSatuHwDirectory(false)
      ]);
      const myAttendances = state.attendances.filter(
        (a) => a.memberId === sessionUser.userId || cleanEmail && a.memberEmail.toLowerCase() === cleanEmail
      );
      const historyMap = /* @__PURE__ */ new Map();
      for (const att of myAttendances) {
        historyMap.set(att.eventId, {
          eventId: att.eventId,
          eventName: att.eventName,
          eventDate: att.eventDate,
          eventLocation: att.eventLocation,
          attendanceStatus: att.attendanceStatus,
          checkInTime: att.checkInTime,
          attendanceId: att.attendanceId
        });
      }
      const activityById = /* @__PURE__ */ new Map();
      for (const act of directory.activities) {
        const id = extractFieldCI(act, ["id"]);
        if (id) activityById.set(id, act);
      }
      for (const app2 of directory.activityApps) {
        const appUserId = extractFieldCI(app2, ["userId", "memberId"]);
        const appEmail = extractFieldCI(app2, ["email"]).toLowerCase();
        const isMine = appUserId && appUserId === sessionUser.userId || cleanEmail && appEmail && appEmail === cleanEmail;
        if (!isMine) continue;
        const eventId = extractFieldCI(app2, ["activityId", "eventId"]);
        if (!eventId || historyMap.has(eventId)) continue;
        const act = activityById.get(eventId);
        historyMap.set(eventId, {
          eventId,
          eventName: extractFieldCI(act, ["namaKegiatan", "title"]) || extractFieldCI(app2, ["namaKegiatan", "activityTitle"]) || "Kegiatan HW Jateng",
          eventDate: extractFieldCI(act, ["tanggal"]) || extractFieldCI(app2, ["tanggalDaftar"]),
          eventLocation: extractFieldCI(act, ["lokasi"]) || "-",
          attendanceStatus: "BELUM_HADIR",
          checkInTime: ""
        });
      }
      const items = Array.from(historyMap.values()).sort((a, b) => {
        const ta = a.checkInTime ? new Date(a.checkInTime).getTime() : 0;
        const tb = b.checkInTime ? new Date(b.checkInTime).getTime() : 0;
        return tb - ta;
      });
      res.json({ items });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memuat riwayat presensi." });
    }
  });
  router.get("/my-notifications", requireGptAuth, async (req, res) => {
    try {
      const sessionUser = req.gptUser;
      const cleanEmail = sessionUser.email.trim().toLowerCase();
      const state = await getQrAttendanceState(req.query.refresh === "1");
      const items = state.notifications.filter((n) => n.memberId === sessionUser.userId || cleanEmail && n.memberEmail.toLowerCase() === cleanEmail).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      res.json({ items });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memuat notifikasi presensi." });
    }
  });
  router.post("/my-notifications/:id/read", requireGptAuth, async (req, res) => {
    try {
      const sessionUser = req.gptUser;
      const notifId = String(req.params.id || "").trim();
      if (!notifId) {
        res.status(400).json({ error: "ID notifikasi tidak valid." });
        return;
      }
      const updated = await markMemberNotificationRead(notifId, sessionUser.userId, sessionUser.email);
      res.json({ success: updated });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memperbarui status notifikasi." });
    }
  });
  router.post("/scan", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const adminUser = req.gptUser;
      const rateLimitKey = `qr-scan:${adminUser.userId}:${req.ip || "local"}`;
      const rl = checkUserRateLimit(rateLimitKey, 45, 60);
      if (!rl.allowed) {
        const payload2 = {
          ok: false,
          code: "RATE_LIMITED",
          title: "TERLALU BANYAK PEMINDAIAN",
          message: `Batas pemindaian tercapai. Silakan coba kembali dalam ${rl.retryAfterSeconds} detik.`
        };
        res.status(429).json(payload2);
        return;
      }
      const rawToken = extractOpaqueTokenFromScan(req.body?.qrToken);
      const eventId = String(req.body?.eventId || "").trim().slice(0, 128);
      const eventPayload = req.body?.event && typeof req.body.event === "object" ? req.body.event : {};
      const scannerDevice = getScannerDeviceLabel(req, req.body?.scannerDevice);
      if (!rawToken || !eventId) {
        const payload2 = {
          ok: false,
          code: "INVALID_INPUT",
          title: "DATA SCAN TIDAK LENGKAP",
          message: "QR Code atau kegiatan tujuan tidak valid."
        };
        res.status(400).json(payload2);
        return;
      }
      const [state, directory] = await Promise.all([
        getQrAttendanceState(false),
        fetchSatuHwDirectory(false)
      ]);
      const sheetEvent = directory.activities.find((a) => extractFieldCI(a, ["id"]) === eventId);
      const effectiveEvent = sheetEvent || eventPayload;
      const eventName = extractFieldCI(effectiveEvent, ["namaKegiatan", "title"]) || extractFieldCI(eventPayload, ["namaKegiatan", "title"]) || "Kegiatan HW Jateng";
      const eventDate = extractFieldCI(effectiveEvent, ["tanggal"]) || extractFieldCI(eventPayload, ["tanggal"]);
      const eventLocation = extractFieldCI(effectiveEvent, ["lokasi"]) || extractFieldCI(eventPayload, ["lokasi"]);
      if (!effectiveEvent || Object.keys(effectiveEvent).length === 0 || !isEventActiveStatus(effectiveEvent)) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: "",
          memberName: "",
          ktaNumber: "",
          qrToken: rawToken,
          action: "SCAN_CHECKIN",
          result: "REJECTED",
          reason: "KEGIATAN SUDAH DITUTUP ATAU BELUM AKTIF",
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload2 = {
          ok: false,
          code: "EVENT_INACTIVE",
          title: "KEGIATAN SUDAH DITUTUP ATAU BELUM AKTIF",
          message: `Presensi untuk "${eventName}" tidak dapat diproses karena status kegiatan tidak aktif / sudah ditutup.`,
          event: { eventId, eventName, eventDate, eventLocation }
        };
        res.status(400).json(payload2);
        return;
      }
      const qrRecord = state.memberQrs.find((q) => q.qrToken === rawToken);
      if (!qrRecord) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: "",
          memberName: "",
          ktaNumber: "",
          qrToken: rawToken,
          action: "SCAN_CHECKIN",
          result: "REJECTED",
          reason: "QR CODE TIDAK TERDAFTAR",
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload2 = {
          ok: false,
          code: "QR_NOT_FOUND",
          title: "QR CODE TIDAK TERDAFTAR",
          message: "QR Code yang dipindai tidak dikenali dalam database Kartu Anggota Digital HW Jawa Tengah."
        };
        res.status(404).json(payload2);
        return;
      }
      if (qrRecord.qrStatus !== "AKTIF") {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: qrRecord.memberId,
          memberName: qrRecord.memberName,
          ktaNumber: qrRecord.ktaNumber,
          qrToken: rawToken,
          action: "SCAN_CHECKIN",
          result: "REJECTED",
          reason: "STATUS KEANGGOTAAN TIDAK AKTIF (QR NONAKTIF)",
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload2 = {
          ok: false,
          code: "QR_REVOKED",
          title: "STATUS KEANGGOTAAN TIDAK AKTIF",
          message: `Kartu Anggota Digital milik ${qrRecord.memberName} saat ini berstatus NONAKTIF.`,
          member: {
            memberId: qrRecord.memberId,
            memberName: qrRecord.memberName,
            ktaNumber: qrRecord.ktaNumber,
            membershipType: qrRecord.membershipType,
            kwarda: qrRecord.kwarda,
            qabilah: qrRecord.qabilah
          }
        };
        res.status(403).json(payload2);
        return;
      }
      const sheetMember = directory.members.find((m) => {
        const mId = extractFieldCI(m, ["id", "userId"]);
        const mEmail = extractFieldCI(m, ["email", "alamatEmail", "E-mail"]).toLowerCase();
        return mId && mId === qrRecord.memberId || qrRecord.memberEmail && mEmail === qrRecord.memberEmail.toLowerCase();
      });
      if (sheetMember && !isMemberAccountActive(sheetMember)) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: qrRecord.memberId,
          memberName: qrRecord.memberName,
          ktaNumber: qrRecord.ktaNumber,
          qrToken: rawToken,
          action: "SCAN_CHECKIN",
          result: "REJECTED",
          reason: "STATUS KEANGGOTAAN TIDAK AKTIF",
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload2 = {
          ok: false,
          code: "MEMBER_INACTIVE",
          title: "STATUS KEANGGOTAAN TIDAK AKTIF",
          message: `Akun anggota ${qrRecord.memberName} sedang nonaktif di database keanggotaan.`,
          member: {
            memberId: qrRecord.memberId,
            memberName: qrRecord.memberName,
            ktaNumber: qrRecord.ktaNumber,
            membershipType: qrRecord.membershipType,
            kwarda: qrRecord.kwarda,
            qabilah: qrRecord.qabilah
          }
        };
        res.status(403).json(payload2);
        return;
      }
      if (!isValidKtaValue(qrRecord.ktaNumber)) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: qrRecord.memberId,
          memberName: qrRecord.memberName,
          ktaNumber: qrRecord.ktaNumber,
          qrToken: rawToken,
          action: "SCAN_CHECKIN",
          result: "REJECTED",
          reason: "NOMOR KTA TIDAK VALID",
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload2 = {
          ok: false,
          code: "INVALID_KTA",
          title: "NOMOR KTA TIDAK VALID",
          message: "Nomor KTA HW Jawa Tengah anggota belum valid."
        };
        res.status(400).json(payload2);
        return;
      }
      const enrichedQr = sheetMember ? {
        ...qrRecord,
        memberName: extractFieldCI(sheetMember, ["namaLengkap", "nama"]) || qrRecord.memberName,
        ktaNumber: normalizeKtaValue(extractFieldCI(sheetMember, ["noKta", "nomorKta", "nbm"]) || qrRecord.ktaNumber),
        kwarda: extractFieldCI(sheetMember, ["asalKwarda", "kwarda"]) || qrRecord.kwarda,
        qabilah: extractFieldCI(sheetMember, ["qabilah", "qabilahPtma"]) || qrRecord.qabilah,
        membershipType: formatMembershipLabel(sheetMember) || qrRecord.membershipType
      } : qrRecord;
      const result = await recordAtomicQrAttendance({
        eventId,
        eventName,
        eventDate,
        eventLocation,
        qrRecord: enrichedQr,
        scannerAdminId: adminUser.userId,
        scannerAdminName: adminUser.displayName,
        scannerDevice
      });
      if ("existing" in result) {
        await appendScanAuditLog({
          eventId,
          eventName,
          memberId: enrichedQr.memberId,
          memberName: enrichedQr.memberName,
          ktaNumber: enrichedQr.ktaNumber,
          qrToken: rawToken,
          action: "SCAN_CHECKIN",
          result: "REJECTED",
          reason: `ANGGOTA SUDAH MELAKUKAN PRESENSI (${result.existing.checkInTime})`,
          scannerAdminId: adminUser.userId,
          scannerAdminName: adminUser.displayName,
          scannerDevice
        });
        const payload2 = {
          ok: false,
          code: "ALREADY_CHECKED_IN",
          title: "ANGGOTA SUDAH MELAKUKAN PRESENSI",
          message: `${enrichedQr.memberName} telah melakukan presensi pada kegiatan ini sebelumnya.`,
          previousCheckInTime: result.existing.checkInTime,
          attendance: result.existing,
          member: {
            memberId: enrichedQr.memberId,
            memberName: enrichedQr.memberName,
            ktaNumber: enrichedQr.ktaNumber,
            membershipType: enrichedQr.membershipType,
            kwarda: enrichedQr.kwarda,
            qabilah: enrichedQr.qabilah
          },
          event: { eventId, eventName, eventDate, eventLocation }
        };
        res.status(409).json(payload2);
        return;
      }
      const payload = {
        ok: true,
        code: "SUCCESS",
        title: "PRESENSI BERHASIL",
        message: `Kehadiran ${result.attendance.memberName} berhasil dicatat dengan status HADIR.`,
        attendance: result.attendance,
        member: {
          memberId: result.attendance.memberId,
          memberName: result.attendance.memberName,
          ktaNumber: result.attendance.ktaNumber,
          membershipType: result.attendance.membershipType,
          kwarda: result.attendance.kwarda,
          qabilah: result.attendance.qabilah
        },
        event: { eventId, eventName, eventDate, eventLocation }
      };
      res.status(200).json(payload);
    } catch (err) {
      res.status(500).json({
        ok: false,
        code: "INVALID_INPUT",
        title: "GAGAL MEMPROSES PRESENSI",
        message: err?.message || "Terjadi kesalahan server saat memproses pemindaian QR."
      });
    }
  });
  router.get("/admin/recap", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const eventId = String(req.query.eventId || "").trim();
      const forceRefresh = req.query.refresh === "1";
      const [state, directory] = await Promise.all([
        getQrAttendanceState(forceRefresh),
        fetchSatuHwDirectory(forceRefresh)
      ]);
      const filteredAttendances = eventId && eventId !== "semua" ? state.attendances.filter((a) => a.eventId === eventId) : state.attendances;
      const memberLookup = /* @__PURE__ */ new Map();
      for (const m of directory.members) {
        const mId = extractFieldCI(m, ["id", "userId"]);
        const mEmail = extractFieldCI(m, ["email", "alamatEmail"]).toLowerCase();
        if (mId) memberLookup.set(`id:${mId}`, m);
        if (mEmail) memberLookup.set(`email:${mEmail}`, m);
      }
      const registeredForEvent = eventId && eventId !== "semua" ? directory.activityApps.filter((app2) => extractFieldCI(app2, ["activityId", "eventId"]) === eventId) : directory.activityApps;
      const rowMap = /* @__PURE__ */ new Map();
      const registeredKeySet = /* @__PURE__ */ new Set();
      for (const app2 of registeredForEvent) {
        const appEventId = extractFieldCI(app2, ["activityId", "eventId"]);
        const appUserId = extractFieldCI(app2, ["userId", "memberId"]);
        const appEmail = extractFieldCI(app2, ["email"]).toLowerCase();
        const memberKey = appUserId || appEmail || extractFieldCI(app2, ["id"]);
        if (!memberKey) continue;
        const composite = `${appEventId}::${memberKey}`;
        registeredKeySet.add(composite);
        if (appEmail) registeredKeySet.add(`${appEventId}::${appEmail}`);
        const matchedMember = (appUserId ? memberLookup.get(`id:${appUserId}`) : void 0) || (appEmail ? memberLookup.get(`email:${appEmail}`) : void 0);
        rowMap.set(composite, {
          attendanceId: "",
          eventId: appEventId,
          eventName: extractFieldCI(app2, ["namaKegiatan", "activityTitle"]),
          memberId: appUserId || extractFieldCI(matchedMember, ["id"]) || memberKey,
          memberEmail: appEmail,
          memberName: extractFieldCI(app2, ["namaLengkap", "nama"]) || extractFieldCI(matchedMember, ["namaLengkap", "nama"]) || "-",
          ktaNumber: extractFieldCI(matchedMember, ["noKta", "nomorKta", "nbm"]) || "-",
          membershipType: matchedMember ? formatMembershipLabel(matchedMember) : extractFieldCI(app2, ["unsur"]) || "Peserta Kegiatan",
          kwarda: extractFieldCI(app2, ["asalKwarda", "utusan"]) || extractFieldCI(matchedMember, ["asalKwarda"]) || "-",
          qabilah: extractFieldCI(app2, ["qabilah", "qabilahPtma"]) || extractFieldCI(matchedMember, ["qabilah"]) || "-",
          checkInTime: "",
          attendanceStatus: "BELUM_HADIR",
          scannerAdminName: "",
          scannerDevice: "",
          isRegistered: true
        });
      }
      for (const att of filteredAttendances) {
        const keyById = `${att.eventId}::${att.memberId}`;
        const keyByEmail = att.memberEmail ? `${att.eventId}::${att.memberEmail.toLowerCase()}` : "";
        const existingKey = rowMap.has(keyById) ? keyById : keyByEmail && rowMap.has(keyByEmail) ? keyByEmail : keyById;
        const isReg = registeredKeySet.has(keyById) || (keyByEmail ? registeredKeySet.has(keyByEmail) : false);
        rowMap.set(existingKey, {
          attendanceId: att.attendanceId,
          eventId: att.eventId,
          eventName: att.eventName,
          memberId: att.memberId,
          memberEmail: att.memberEmail,
          memberName: att.memberName,
          ktaNumber: att.ktaNumber,
          membershipType: att.membershipType,
          kwarda: att.kwarda || "-",
          qabilah: att.qabilah || "-",
          checkInTime: att.checkInTime,
          attendanceStatus: att.attendanceStatus,
          scannerAdminName: att.scannerAdminName,
          scannerDevice: att.scannerDevice,
          isRegistered: isReg
        });
      }
      const rows = Array.from(rowMap.values());
      const totalPresent = rows.filter((r) => r.attendanceStatus === "HADIR").length;
      const totalAbsent = rows.filter((r) => r.attendanceStatus !== "HADIR").length;
      const totalParticipants = rows.length;
      const attendancePercentage = totalParticipants > 0 ? Number((totalPresent / totalParticipants * 100).toFixed(1)) : 0;
      res.json({
        eventId: eventId || "semua",
        stats: {
          totalRegistered: registeredForEvent.length,
          totalParticipants,
          totalPresent,
          totalAbsent,
          attendancePercentage
        },
        rows,
        attendances: filteredAttendances
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memuat rekap presensi." });
    }
  });
  router.get("/admin/qr-list", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const state = await getQrAttendanceState(req.query.refresh === "1");
      res.json({
        items: state.memberQrs,
        canManageStatus: Boolean(req.gptUser?.isSuperAdmin)
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memuat daftar QR anggota." });
    }
  });
  router.post("/admin/qr-status", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const adminUser = req.gptUser;
      if (!adminUser.isSuperAdmin) {
        res.status(403).json({ error: "Hanya Super Admin yang berwenang mengubah status atau mencabut QR Anggota." });
        return;
      }
      const memberId = String(req.body?.memberId || "").trim();
      const rawStatus = String(req.body?.qrStatus || "").trim().toUpperCase();
      const regenerateToken = Boolean(req.body?.regenerateToken);
      if (!memberId) {
        res.status(400).json({ error: "memberId wajib diisi." });
        return;
      }
      const qrStatus = rawStatus === "AKTIF" || rawStatus === "NONAKTIF" ? rawStatus : void 0;
      const updated = await updateMemberQrStatusBySuperAdmin({
        memberId,
        qrStatus,
        regenerateToken,
        adminId: adminUser.userId,
        adminName: adminUser.displayName,
        device: getScannerDeviceLabel(req)
      });
      if (!updated) {
        res.status(404).json({ error: "Data QR Anggota tidak ditemukan." });
        return;
      }
      res.json({ success: true, record: updated });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memperbarui status QR Anggota." });
    }
  });
  router.get("/admin/logs", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const state = await getQrAttendanceState(req.query.refresh === "1");
      const eventId = String(req.query.eventId || "").trim();
      const items = eventId && eventId !== "semua" ? state.logs.filter((l) => l.eventId === eventId) : state.logs;
      res.json({ items: items.slice(0, 200) });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Gagal memuat log presensi." });
    }
  });
  return router;
}

// server/qrAttendance/vercelHandler.ts
var app = express2();
app.disable("x-powered-by");
app.use("/api/qr-attendance", createQrAttendanceRouter());
app.use("/", createQrAttendanceRouter());
function handler(req, res) {
  try {
    const rawSubPath = req?.query?.__path;
    if (rawSubPath !== void 0) {
      const subPath = Array.isArray(rawSubPath) ? rawSubPath.join("/") : String(rawSubPath || "");
      const cleanPath = subPath.replace(/^\/+/, "");
      const u = new URL(req.url || "/", "http://localhost");
      u.searchParams.delete("__path");
      const qs = u.searchParams.toString();
      req.url = `/${cleanPath}${qs ? `?${qs}` : ""}`;
    }
  } catch {
  }
  if (req && req.body !== void 0) {
    if (typeof req.body === "string") {
      try {
        req.body = req.body ? JSON.parse(req.body) : {};
      } catch {
      }
    }
    req._body = true;
  }
  return app(req, res);
}
export {
  handler as default
};
