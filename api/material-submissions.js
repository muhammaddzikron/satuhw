/* Auto-generated standalone Vercel Serverless bundle for /api/material-submissions */

// server/materialSubmissions/vercelHandler.ts
import express2 from "express";

// server/materialSubmissions/router.ts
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
  const isAdmin = isSuperAdmin || role === "admin" || role === "diklat" || role === "admin_diklat" || role === "admin_pandu" || activeRole === "admin" || activeRole === "admin_pandu" || roles.includes("admin") || roles.includes("diklat") || roles.includes("admin_diklat") || roles.includes("admin_pandu") || ["admin", "diklat", "materi", "medkom", "pandu", "admin_pandu"].includes(adminType);
  return { isAdmin, isSuperAdmin };
}
function isKwardaPtmaUserRecord(u) {
  if (!u) return false;
  const role = String(getFieldCI(u, ["role"]) || "").trim().toLowerCase();
  const activeRole = String(getFieldCI(u, ["activeRole"]) || "").trim().toLowerCase();
  const roles = parseListField(getFieldCI(u, ["roles", "hakAkses", "Hak Akses"]));
  const kwardaKeys = /* @__PURE__ */ new Set(["kwarda", "admin_kwarda", "ptma", "qabilah", "qabilah_ptma"]);
  if (kwardaKeys.has(role) || kwardaKeys.has(activeRole)) return true;
  return roles.some((r) => kwardaKeys.has(r));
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
  const adminRoles = /* @__PURE__ */ new Set(["superadmin", "admin", "diklat", "admin_diklat", "admin_pandu", "admin_bendahara"]);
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
  const isKwardaPtma = isKwardaPtmaUserRecord(authoritativeRecord);
  const hasKta = isAdmin || hasValidKtaNumber(authoritativeRecord);
  const trainingApps = Array.isArray(body?.trainingApps) ? body.trainingApps : [];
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
      isKwardaPtma: Boolean(decoded.isKwardaPtma),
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

// server/materialSubmissions/store.ts
import crypto2 from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
var ALLOWED_MATERIAL_CATEGORIES = /* @__PURE__ */ new Set(["umum"]);
var DEFAULT_MATERI_COVER_URL = "https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png";
var LOCAL_STATE_PATH = path.resolve(
  process.cwd(),
  "server/materialSubmissions/.material-submissions-state.json"
);
var TMP_STATE_PATH = path.join(os.tmpdir(), "satuhw-material-submissions-state.json");
var memoryState = null;
var loadedFromDisk = false;
var activeLocks = /* @__PURE__ */ new Map();
async function withSubmissionLock(key, fn) {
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
function createEmptyState() {
  return {
    version: 1,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    submissions: []
  };
}
async function readStateFile(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.submissions)) return null;
    return {
      version: Number(parsed.version || 1),
      updatedAt: String(parsed.updatedAt || (/* @__PURE__ */ new Date()).toISOString()),
      submissions: parsed.submissions
    };
  } catch {
    return null;
  }
}
async function writeStateFile(filePath, state) {
  try {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), "utf8");
    await fs.rename(tmpPath, filePath);
    return true;
  } catch {
    return false;
  }
}
async function loadMaterialSubmissionState() {
  if (memoryState && loadedFromDisk) {
    return memoryState;
  }
  const fromLocal = await readStateFile(LOCAL_STATE_PATH);
  if (fromLocal) {
    memoryState = fromLocal;
    loadedFromDisk = true;
    return memoryState;
  }
  const fromTmp = await readStateFile(TMP_STATE_PATH);
  if (fromTmp) {
    memoryState = fromTmp;
    loadedFromDisk = true;
    return memoryState;
  }
  memoryState = createEmptyState();
  loadedFromDisk = true;
  return memoryState;
}
async function saveMaterialSubmissionState(state) {
  state.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  memoryState = state;
  loadedFromDisk = true;
  const savedLocal = await writeStateFile(LOCAL_STATE_PATH, state);
  if (!savedLocal) {
    await writeStateFile(TMP_STATE_PATH, state);
  }
}
function generateSubmissionId() {
  const rand = crypto2.randomBytes(6).toString("hex");
  return `MSUB-${Date.now()}-${rand}`;
}
function isSafeHttpUrl(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2e3) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
var ALLOWED_DOCUMENT_DATA_MIMES = /* @__PURE__ */ new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "application/rtf",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.presentation"
]);
var ALLOWED_IMAGE_DATA_MIMES = /* @__PURE__ */ new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp"
]);
function isSafeUploadedDocument(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (isSafeHttpUrl(trimmed)) return true;
  if (!trimmed.startsWith("data:")) return false;
  if (trimmed.length > 16e5) return false;
  const match = trimmed.match(/^data:([a-zA-Z0-9.+/-]+);base64,/);
  if (!match) return false;
  const mime = match[1].toLowerCase();
  return ALLOWED_DOCUMENT_DATA_MIMES.has(mime);
}
function isSafeCoverImage(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (isSafeHttpUrl(trimmed)) return true;
  if (!trimmed.startsWith("data:image/")) return false;
  if (trimmed.length > 12e5) return false;
  const match = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  if (!match) return false;
  const mime = match[1].toLowerCase();
  return ALLOWED_IMAGE_DATA_MIMES.has(mime);
}
function sanitizeText(raw, maxLen) {
  if (typeof raw !== "string") return "";
  return raw.replace(/\u0000/g, "").trim().slice(0, maxLen);
}
function sortSubmissionsNewestFirst(list) {
  return [...list].sort((a, b) => {
    const tA = new Date(a.updatedAt || a.submittedAt || 0).getTime();
    const tB = new Date(b.updatedAt || b.submittedAt || 0).getTime();
    return tB - tA;
  });
}
function mergeSubmissionRecords(existing, incoming) {
  const map = /* @__PURE__ */ new Map();
  for (const item of existing) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
      continue;
    }
    const prevTime = new Date(prev.updatedAt || prev.submittedAt || 0).getTime();
    const nextTime = new Date(item.updatedAt || item.submittedAt || 0).getTime();
    if (nextTime >= prevTime) {
      map.set(item.id, item);
    }
  }
  return sortSubmissionsNewestFirst(Array.from(map.values()));
}

// server/materialSubmissions/router.ts
function isSubmissionOwner(record, req) {
  const user = req.gptUser;
  if (!user) return false;
  const uid = String(user.userId || "").trim();
  const email = String(user.email || "").trim().toLowerCase();
  const recId = String(record.submittedById || "").trim();
  const recEmail = String(record.submittedByEmail || "").trim().toLowerCase();
  return Boolean(uid && recId && uid === recId || email && recEmail && email === recEmail);
}
function validateSubmissionInput(body) {
  const judul = sanitizeText(body.judul, 200);
  if (judul.length < 3) {
    return { ok: false, error: "Judul Materi / Modul wajib diisi (minimal 3 karakter)." };
  }
  const kategoriRaw = sanitizeText(body.kategori, 40).toLowerCase();
  if (!ALLOWED_MATERIAL_CATEGORIES.has(kategoriRaw)) {
    return { ok: false, error: "Kategori / Tingkat Materi tidak valid. Gunakan kategori resmi aplikasi." };
  }
  const driveUrl = sanitizeText(body.driveUrl, 2e3);
  const uploadedFileUrl = typeof body.uploadedFileUrl === "string" ? body.uploadedFileUrl.trim() : "";
  const uploadedFileName = sanitizeText(body.uploadedFileName, 200);
  const uploadedFileMime = sanitizeText(body.uploadedFileMime, 120);
  if (!driveUrl && !uploadedFileUrl) {
    return {
      ok: false,
      error: "Harap isi Link Google Drive / berkas materi atau unggah file dokumen terlebih dahulu."
    };
  }
  if (driveUrl && !isSafeHttpUrl(driveUrl)) {
    return {
      ok: false,
      error: "Format Link Google Drive / berkas materi tidak valid. Pastikan diawali http:// atau https://."
    };
  }
  if (uploadedFileUrl && !isSafeUploadedDocument(uploadedFileUrl)) {
    return {
      ok: false,
      error: "Format berkas dokumen tidak didukung atau ukuran file melebihi batas (maksimal ~1MB untuk unggah langsung). Gunakan Link Google Drive untuk berkas berukuran besar."
    };
  }
  const linkExternal = sanitizeText(body.linkExternal, 2e3);
  if (linkExternal && !isSafeHttpUrl(linkExternal)) {
    return {
      ok: false,
      error: "Format Link Eksternal / Video YouTube tidak valid. Pastikan diawali http:// atau https://."
    };
  }
  const rawCover = typeof body.coverImage === "string" ? body.coverImage.trim() : "";
  let coverImage = DEFAULT_MATERI_COVER_URL;
  if (rawCover) {
    if (isSafeCoverImage(rawCover)) {
      coverImage = rawCover;
    } else {
      coverImage = DEFAULT_MATERI_COVER_URL;
    }
  }
  const konten = sanitizeText(body.konten, 1e4);
  const submittedByNoKta = sanitizeText(body.submittedByNoKta, 80);
  const submittedByKwarda = sanitizeText(body.submittedByKwarda, 160);
  const submittedByQabilah = sanitizeText(body.submittedByQabilah, 160);
  const clientRequestId = sanitizeText(body.clientRequestId, 120);
  return {
    ok: true,
    data: {
      judul,
      kategori: kategoriRaw,
      driveUrl,
      uploadedFileUrl,
      uploadedFileName,
      uploadedFileMime,
      konten,
      coverImage,
      linkExternal,
      submittedByNoKta,
      submittedByKwarda,
      submittedByQabilah,
      clientRequestId
    }
  };
}
function createMaterialSubmissionsRouter() {
  const router = express.Router();
  router.use(express.json({ limit: "4mb" }));
  router.post("/session", async (req, res) => {
    try {
      const verified = await resolveVerifiedUserFromLoginPayload(req.body || {});
      if (!verified) {
        res.status(401).json({ error: "Sesi pengguna tidak valid. Silakan login kembali." });
        return;
      }
      const token = signSessionToken(verified);
      res.status(200).json({ token, user: verified });
    } catch {
      res.status(500).json({ error: "Gagal memverifikasi sesi pengiriman materi." });
    }
  });
  router.get("/mine", requireGptAuth, async (req, res) => {
    try {
      const state = await loadMaterialSubmissionState();
      const mine = sortSubmissionsNewestFirst(
        state.submissions.filter((item) => isSubmissionOwner(item, req))
      );
      res.status(200).json({ submissions: mine });
    } catch {
      res.status(500).json({ error: "Gagal memuat riwayat kiriman materi Anda." });
    }
  });
  router.post("/", requireGptAuth, async (req, res) => {
    try {
      const user = req.gptUser;
      const rate = checkUserRateLimit(`material-submit:${user.userId}`, 10, 60);
      if (!rate.allowed) {
        res.status(429).json({
          error: `Terlalu banyak pengiriman dalam waktu singkat. Coba lagi dalam ${rate.retryAfterSeconds} detik.`
        });
        return;
      }
      const validated = validateSubmissionInput(req.body || {});
      if (validated.ok === false) {
        res.status(400).json({ error: validated.error });
        return;
      }
      const lockKey = validated.data.clientRequestId ? `create:${user.userId}:${validated.data.clientRequestId}` : `create:${user.userId}`;
      const result = await withSubmissionLock(lockKey, async () => {
        const state = await loadMaterialSubmissionState();
        if (validated.data.clientRequestId) {
          const dup = state.submissions.find(
            (s) => s.clientRequestId && s.clientRequestId === validated.data.clientRequestId && isSubmissionOwner(s, req)
          );
          if (dup) {
            return { duplicate: true, submission: dup };
          }
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const record = {
          id: generateSubmissionId(),
          judul: validated.data.judul,
          kategori: validated.data.kategori,
          driveUrl: validated.data.driveUrl || void 0,
          uploadedFileUrl: validated.data.uploadedFileUrl || void 0,
          uploadedFileName: validated.data.uploadedFileName || void 0,
          uploadedFileMime: validated.data.uploadedFileMime || void 0,
          konten: validated.data.konten,
          coverImage: validated.data.coverImage,
          linkExternal: validated.data.linkExternal || void 0,
          // Strictly enforce PENDING on server regardless of client payload
          status: "PENDING",
          submittedById: user.userId,
          submittedByName: user.displayName || "Anggota HW",
          submittedByEmail: user.email || "",
          submittedByNoKta: validated.data.submittedByNoKta || void 0,
          submittedByKwarda: validated.data.submittedByKwarda || void 0,
          submittedByQabilah: validated.data.submittedByQabilah || void 0,
          submittedAt: now,
          updatedAt: now,
          clientRequestId: validated.data.clientRequestId || void 0,
          statusHistory: [
            {
              status: "PENDING",
              actorId: user.userId,
              actorName: user.displayName || "Anggota HW",
              actorRole: "member",
              note: "Materi dikirim oleh anggota dan menunggu review Admin.",
              timestamp: now
            }
          ]
        };
        state.submissions = sortSubmissionsNewestFirst([record, ...state.submissions]);
        await saveMaterialSubmissionState(state);
        return { duplicate: false, submission: record };
      });
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch {
      res.status(500).json({ error: "Terjadi kesalahan saat menyimpan kiriman materi." });
    }
  });
  router.put("/:id", requireGptAuth, async (req, res) => {
    try {
      const user = req.gptUser;
      const submissionId = sanitizeText(req.params.id, 120);
      if (!submissionId) {
        res.status(400).json({ error: "ID kiriman materi tidak valid." });
        return;
      }
      const validated = validateSubmissionInput(req.body || {});
      if (validated.ok === false) {
        res.status(400).json({ error: validated.error });
        return;
      }
      const outcome = await withSubmissionLock(`edit:${submissionId}`, async () => {
        const state = await loadMaterialSubmissionState();
        const idx = state.submissions.findIndex((s) => s.id === submissionId);
        if (idx === -1) {
          return { statusCode: 404, error: "Data kiriman materi tidak ditemukan." };
        }
        const existing = state.submissions[idx];
        if (!isSubmissionOwner(existing, req)) {
          return { statusCode: 403, error: "Anda tidak memiliki akses untuk mengubah kiriman materi ini." };
        }
        if (existing.status !== "NEEDS_REVISION") {
          return {
            statusCode: 400,
            error: "Hanya materi berstatus Perlu Perbaikan yang dapat diperbaiki dan dikirim ulang."
          };
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const updated = {
          ...existing,
          judul: validated.data.judul,
          kategori: validated.data.kategori,
          driveUrl: validated.data.driveUrl || void 0,
          uploadedFileUrl: validated.data.uploadedFileUrl || void 0,
          uploadedFileName: validated.data.uploadedFileName || void 0,
          uploadedFileMime: validated.data.uploadedFileMime || void 0,
          konten: validated.data.konten,
          coverImage: validated.data.coverImage,
          linkExternal: validated.data.linkExternal || void 0,
          status: "PENDING",
          updatedAt: now,
          statusHistory: [
            ...Array.isArray(existing.statusHistory) ? existing.statusHistory : [],
            {
              status: "PENDING",
              actorId: user.userId,
              actorName: user.displayName || "Anggota HW",
              actorRole: "member",
              note: "Anggota memperbaiki dan mengirim ulang materi untuk ditinjau kembali.",
              timestamp: now
            }
          ]
        };
        state.submissions[idx] = updated;
        state.submissions = sortSubmissionsNewestFirst(state.submissions);
        await saveMaterialSubmissionState(state);
        return { statusCode: 200, submission: updated };
      });
      if ("error" in outcome) {
        res.status(outcome.statusCode).json({ error: outcome.error });
        return;
      }
      res.status(200).json({ submission: outcome.submission });
    } catch {
      res.status(500).json({ error: "Gagal mengirim ulang perbaikan materi." });
    }
  });
  router.get("/admin", requireGptAuth, requireGptAdmin, async (_req, res) => {
    try {
      const state = await loadMaterialSubmissionState();
      const submissions = sortSubmissionsNewestFirst(state.submissions);
      const counts = {
        total: submissions.length,
        pending: submissions.filter((s) => s.status === "PENDING").length,
        approved: submissions.filter((s) => s.status === "APPROVED").length,
        needsRevision: submissions.filter((s) => s.status === "NEEDS_REVISION").length,
        rejected: submissions.filter((s) => s.status === "REJECTED").length
      };
      res.status(200).json({ submissions, counts });
    } catch {
      res.status(500).json({ error: "Gagal memuat daftar materi kiriman anggota." });
    }
  });
  router.post("/admin/sync", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const incoming = Array.isArray(req.body?.submissions) ? req.body.submissions : [];
      const merged = await withSubmissionLock("admin-sync", async () => {
        const state = await loadMaterialSubmissionState();
        state.submissions = mergeSubmissionRecords(state.submissions, incoming);
        await saveMaterialSubmissionState(state);
        return state.submissions;
      });
      res.status(200).json({ submissions: merged });
    } catch {
      res.status(500).json({ error: "Gagal menyinkronkan antrean materi." });
    }
  });
  router.post(
    "/admin/:id/review",
    requireGptAuth,
    requireGptAdmin,
    async (req, res) => {
      try {
        const admin = req.gptUser;
        const submissionId = sanitizeText(req.params.id, 120);
        const action = sanitizeText(req.body?.action, 32).toUpperCase();
        const adminNotes = sanitizeText(req.body?.adminNotes, 2e3);
        if (!submissionId) {
          res.status(400).json({ error: "ID kiriman materi tidak valid." });
          return;
        }
        if (!["APPROVE", "NEEDS_REVISION", "REJECT"].includes(action)) {
          res.status(400).json({ error: "Aksi review tidak valid." });
          return;
        }
        if ((action === "NEEDS_REVISION" || action === "REJECT") && adminNotes.length < 3) {
          res.status(400).json({
            error: action === "NEEDS_REVISION" ? "Catatan perbaikan untuk anggota wajib diisi." : "Alasan penolakan materi wajib diisi."
          });
          return;
        }
        const outcome = await withSubmissionLock(`review:${submissionId}`, async () => {
          const state = await loadMaterialSubmissionState();
          let idx = state.submissions.findIndex((s) => s.id === submissionId);
          if (idx === -1 && req.body?.fallbackRecord && typeof req.body.fallbackRecord === "object") {
            const fb = req.body.fallbackRecord;
            if (fb.id === submissionId && fb.judul && ALLOWED_MATERIAL_CATEGORIES.has(String(fb.kategori || "").toLowerCase())) {
              state.submissions.unshift(fb);
              idx = 0;
            }
          }
          if (idx === -1) {
            return { statusCode: 404, error: "Data kiriman materi tidak ditemukan." };
          }
          const existing = state.submissions[idx];
          if (action === "APPROVE" && existing.status === "APPROVED") {
            return {
              statusCode: 200,
              alreadyApproved: true,
              submission: existing,
              publishedMateriId: existing.publishedMateriId || `MAT-SUB-${existing.id}`
            };
          }
          const now = (/* @__PURE__ */ new Date()).toISOString();
          const nextStatus = action === "APPROVE" ? "APPROVED" : action === "NEEDS_REVISION" ? "NEEDS_REVISION" : "REJECTED";
          const publishedMateriId = action === "APPROVE" ? existing.publishedMateriId || `MAT-SUB-${existing.id}` : existing.publishedMateriId;
          const updated = {
            ...existing,
            status: nextStatus,
            reviewedById: admin.userId,
            reviewedByName: admin.displayName || "Admin HW",
            reviewedAt: now,
            updatedAt: now,
            adminNotes: adminNotes || (action === "APPROVE" ? "Disetujui dan dipublikasikan ke katalog materi SATU HW JATENG." : ""),
            publishedMateriId,
            statusHistory: [
              ...Array.isArray(existing.statusHistory) ? existing.statusHistory : [],
              {
                status: nextStatus,
                actorId: admin.userId,
                actorName: admin.displayName || "Admin HW",
                actorRole: "admin",
                note: adminNotes || (action === "APPROVE" ? "Materi disetujui dan diterbitkan ke perpustakaan materi." : ""),
                timestamp: now
              }
            ]
          };
          state.submissions[idx] = updated;
          state.submissions = sortSubmissionsNewestFirst(state.submissions);
          await saveMaterialSubmissionState(state);
          return {
            statusCode: 200,
            alreadyApproved: false,
            submission: updated,
            publishedMateriId
          };
        });
        if ("error" in outcome) {
          res.status(outcome.statusCode).json({ error: outcome.error });
          return;
        }
        res.status(200).json(outcome);
      } catch {
        res.status(500).json({ error: "Gagal memproses keputusan review materi." });
      }
    }
  );
  return router;
}

// server/materialSubmissions/vercelHandler.ts
var app = express2();
app.disable("x-powered-by");
app.use("/api/material-submissions", createMaterialSubmissionsRouter());
app.use("/", createMaterialSubmissionsRouter());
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
