/* Auto-generated standalone Vercel Serverless bundle for /api/emagazine */

// server/emagazine/vercelHandler.ts
import express2 from "express";

// server/emagazine/router.ts
import express from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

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

// server/emagazine/store.ts
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "sim-arafah-556bd",
  appId: "1:528914721991:web:764ae3882e05d075c3e2e2",
  apiKey: "AIzaSyCxsZeFt8DmTA5Vf3vIZjCKKJJg04ttqrc",
  authDomain: "sim-arafah-556bd.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-satuhwsuperapps-4da624f9-37f3-4330-b2db-22b08af00a18",
  storageBucket: "sim-arafah-556bd.firebasestorage.app",
  messagingSenderId: "528914721991",
  measurementId: "",
  oAuthClientId: "528914721991-6c91f4ihjorsmj0jbsoqv6h73j4glchh.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// server/emagazine/store.ts
var DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
var RESOURCE_KEY_RE = /^[a-zA-Z0-9_-]{4,120}$/;
var LOCAL_STATE_PATH = path.resolve(process.cwd(), "server/emagazine/.emagazines-state.json");
var TMP_STATE_PATH = path.join(os.tmpdir(), "satuhw-emagazines-state.json");
var memoryState = null;
var loadedFromDisk = false;
var activeLocks = /* @__PURE__ */ new Map();
async function withEmagazineLock(key, fn) {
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
    magazines: []
  };
}
async function readStateFile(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.magazines)) return null;
    return {
      version: Number(parsed.version || 1),
      updatedAt: String(parsed.updatedAt || (/* @__PURE__ */ new Date()).toISOString()),
      magazines: parsed.magazines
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
async function loadEmagazineState() {
  if (loadedFromDisk && memoryState) return memoryState;
  const localState = await readStateFile(LOCAL_STATE_PATH);
  if (localState) {
    memoryState = localState;
    loadedFromDisk = true;
    return memoryState;
  }
  const tmpState = await readStateFile(TMP_STATE_PATH);
  if (tmpState) {
    memoryState = tmpState;
    loadedFromDisk = true;
    return memoryState;
  }
  memoryState = createEmptyState();
  loadedFromDisk = true;
  return memoryState;
}
async function saveEmagazineState(next) {
  const normalized = {
    version: 1,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    magazines: Array.isArray(next.magazines) ? next.magazines : []
  };
  memoryState = normalized;
  loadedFromDisk = true;
  const wroteLocal = await writeStateFile(LOCAL_STATE_PATH, normalized);
  if (!wroteLocal) {
    await writeStateFile(TMP_STATE_PATH, normalized);
  }
}
function sanitizeText(val, maxLen) {
  return String(val ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}
function sortMagazinesNewestFirst(list) {
  return [...list].sort((a, b) => {
    const tA = new Date(a.published_at || a.updated_at || a.created_at || 0).getTime() || 0;
    const tB = new Date(b.published_at || b.updated_at || b.created_at || 0).getTime() || 0;
    return tB - tA;
  });
}
function mergeEmagazineRecords(existing, incoming) {
  const map = /* @__PURE__ */ new Map();
  for (const item of existing) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item?.id || !DRIVE_FILE_ID_RE.test(String(item.google_drive_file_id || ""))) continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
      continue;
    }
    const prevTime = new Date(prev.updated_at || prev.created_at || 0).getTime() || 0;
    const nextTime = new Date(item.updated_at || item.created_at || 0).getTime() || 0;
    if (nextTime >= prevTime) {
      map.set(item.id, {
        ...item,
        view_count: Math.max(Number(prev.view_count || 0), Number(item.view_count || 0))
      });
    }
  }
  return sortMagazinesNewestFirst(Array.from(map.values()));
}
function parseFirestoreScalar(field) {
  if (!field || typeof field !== "object") return void 0;
  if ("stringValue" in field) return String(field.stringValue);
  if ("booleanValue" in field) return Boolean(field.booleanValue);
  if ("integerValue" in field) return Number(field.integerValue);
  if ("doubleValue" in field) return Number(field.doubleValue);
  return void 0;
}
async function lookupEmagazineById(magazineId) {
  const cleanId = sanitizeText(magazineId, 120);
  if (!cleanId) return null;
  const state = await loadEmagazineState();
  const localMatch = state.magazines.find((m) => m.id === cleanId);
  if (localMatch && localMatch.is_published) return localMatch;
  try {
    const projectId = firebase_applet_config_default.projectId;
    const dbId = firebase_applet_config_default.firestoreDatabaseId || "(default)";
    const apiKeyParam = firebase_applet_config_default.apiKey ? `?key=${encodeURIComponent(firebase_applet_config_default.apiKey)}` : "";
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/e_magazines/${encodeURIComponent(cleanId)}${apiKeyParam}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) return localMatch || null;
      const docJson = await resp.json();
      const f = docJson?.fields;
      if (!f) return localMatch || null;
      const fileId = String(parseFirestoreScalar(f.google_drive_file_id) || "").trim();
      if (!DRIVE_FILE_ID_RE.test(fileId)) return localMatch || null;
      return {
        id: cleanId,
        title: String(parseFirestoreScalar(f.title) || "E-Majalah HW"),
        google_drive_url: String(parseFirestoreScalar(f.google_drive_url) || ""),
        google_drive_file_id: fileId,
        resource_key: String(parseFirestoreScalar(f.resource_key) || "") || void 0,
        cover_url: String(parseFirestoreScalar(f.cover_url) || ""),
        cover_aspect_ratio: Number(parseFirestoreScalar(f.cover_aspect_ratio) || 0) || void 0,
        total_pages: Number(parseFirestoreScalar(f.total_pages) || 1),
        is_published: Boolean(parseFirestoreScalar(f.is_published)),
        view_count: Number(parseFirestoreScalar(f.view_count) || 0),
        created_at: String(parseFirestoreScalar(f.created_at) || (/* @__PURE__ */ new Date()).toISOString()),
        updated_at: String(parseFirestoreScalar(f.updated_at) || (/* @__PURE__ */ new Date()).toISOString()),
        published_at: String(parseFirestoreScalar(f.published_at) || "") || void 0
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return localMatch || null;
  }
}
function isAllowedGoogleDriveHost(hostname) {
  const h = hostname.toLowerCase();
  return h === "drive.google.com" || h === "drive.usercontent.google.com" || h === "docs.google.com" || h === "www.googleapis.com" || /^[a-z0-9-]+\.googleusercontent\.com$/i.test(h);
}

// server/emagazine/router.ts
function decodeHtmlAttr(val) {
  return val.replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");
}
function extractDriveConfirmUrl(html, fallbackFileId, resourceKey) {
  try {
    const formMatch = html.match(/<form[^>]*id=["']?download-form["']?[^>]*>([\s\S]*?)<\/form>/i) || html.match(/<form[^>]*action=["'][^"']*download[^"']*["'][^>]*>([\s\S]*?)<\/form>/i);
    if (formMatch) {
      const openTagEnd = formMatch[0].indexOf(">");
      const openTag = openTagEnd > 0 ? formMatch[0].slice(0, openTagEnd + 1) : "";
      const actionMatch = openTag.match(/action=["']([^"']+)["']/i);
      if (actionMatch?.[1]) {
        const actionUrl = new URL(decodeHtmlAttr(actionMatch[1]), "https://drive.usercontent.google.com");
        if (actionUrl.protocol === "https:" && isAllowedGoogleDriveHost(actionUrl.hostname)) {
          const inputRegex = /<input[^>]+>/gi;
          const formBody = formMatch[1] || "";
          let inputMatch;
          while ((inputMatch = inputRegex.exec(formBody)) !== null) {
            const tag = inputMatch[0];
            const nameM = tag.match(/name=["']([^"']+)["']/i);
            const valM = tag.match(/value=["']([^"']*)["']/i);
            if (nameM && nameM[1]) {
              actionUrl.searchParams.set(nameM[1], decodeHtmlAttr(valM?.[1] || ""));
            }
          }
          if (!actionUrl.searchParams.get("id")) actionUrl.searchParams.set("id", fallbackFileId);
          if (!actionUrl.searchParams.get("export")) actionUrl.searchParams.set("export", "download");
          if (resourceKey && !actionUrl.searchParams.get("resourcekey")) {
            actionUrl.searchParams.set("resourcekey", resourceKey);
          }
          return actionUrl.toString();
        }
      }
    }
    const hrefMatch = html.match(/href=["']([^"']*confirm=[^"']+)["']/i);
    if (hrefMatch?.[1]) {
      const target = new URL(decodeHtmlAttr(hrefMatch[1]), "https://drive.usercontent.google.com");
      if (target.protocol === "https:" && isAllowedGoogleDriveHost(target.hostname)) {
        return target.toString();
      }
    }
    const confirmMatch = html.match(/confirm=([a-zA-Z0-9_-]+)/i) || html.match(/name=["']confirm["'][^>]*value=["']([a-zA-Z0-9_-]+)["']/i);
    const uuidMatch = html.match(/name=["']uuid["'][^>]*value=["']([a-zA-Z0-9_-]+)["']/i);
    if (confirmMatch && confirmMatch[1]) {
      const u = new URL("https://drive.usercontent.google.com/download");
      u.searchParams.set("id", fallbackFileId);
      u.searchParams.set("export", "download");
      u.searchParams.set("confirm", confirmMatch[1]);
      if (uuidMatch && uuidMatch[1]) u.searchParams.set("uuid", uuidMatch[1]);
      if (resourceKey) u.searchParams.set("resourcekey", resourceKey);
      return u.toString();
    }
  } catch {
    return null;
  }
  return null;
}
function mergeCookiesIntoMap(jar, rawSetCookies) {
  for (const sc of rawSetCookies) {
    const firstPart = sc.split(";")[0] || "";
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx > 0) {
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (name) jar.set(name, val);
    }
  }
}
function formatCookieMap(jar) {
  return Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
}
var DRIVE_FETCH_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
async function fetchWithSafeDriveRedirects(initialUrl, extraHeaders, rangeHeader, signal) {
  let currentUrl = initialUrl;
  const cookies = /* @__PURE__ */ new Map();
  if (extraHeaders.Cookie) {
    for (const part of extraHeaders.Cookie.split(";")) {
      const eqIdx = part.indexOf("=");
      if (eqIdx > 0) {
        const k = part.slice(0, eqIdx).trim();
        const v = part.slice(eqIdx + 1).trim();
        if (k) cookies.set(k, v);
      }
    }
  }
  for (let hop = 0; hop < 8; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== "https:" || !isAllowedGoogleDriveHost(parsed.hostname)) {
      if (parsed.hostname.toLowerCase() === "accounts.google.com") {
        return { response: null, isPrivate: true, isNotFound: false, isRateLimited: false, cookieJar: "" };
      }
      return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: "" };
    }
    const headers = {
      "User-Agent": DRIVE_FETCH_UA,
      Accept: "application/pdf,application/octet-stream;q=0.9,*/*;q=0.8",
      ...extraHeaders
    };
    if (rangeHeader) headers.Range = rangeHeader;
    if (cookies.size > 0) headers.Cookie = formatCookieMap(cookies);
    const res = await fetch(currentUrl, {
      method: "GET",
      headers,
      redirect: "manual",
      signal
    });
    const rawSetCookie = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : [];
    mergeCookiesIntoMap(cookies, rawSetCookie);
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
      const nextParsed = new URL(loc, currentUrl);
      if (nextParsed.hostname.toLowerCase() === "accounts.google.com") {
        return { response: null, isPrivate: true, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
      }
      if (nextParsed.protocol !== "https:" || !isAllowedGoogleDriveHost(nextParsed.hostname)) {
        return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
      }
      currentUrl = nextParsed.toString();
      continue;
    }
    return {
      response: res,
      isPrivate: res.status === 401 || res.status === 403,
      isNotFound: res.status === 404,
      isRateLimited: res.status === 429,
      cookieJar: formatCookieMap(cookies)
    };
  }
  return { response: null, isPrivate: false, isNotFound: false, isRateLimited: false, cookieJar: formatCookieMap(cookies) };
}
function hasPdfMagicHeader(chunk) {
  if (chunk.byteLength < 5) return false;
  const searchLimit = Math.min(chunk.byteLength - 4, 1024);
  for (let i = 0; i <= searchLimit; i++) {
    if (chunk[i] === 37 && chunk[i + 1] === 80 && chunk[i + 2] === 68 && chunk[i + 3] === 70 && chunk[i + 4] === 45) {
      return true;
    }
  }
  return false;
}
function extractAdminToken(req) {
  const auth = String(req.headers.authorization || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return typeof req.query.token === "string" ? req.query.token.trim() : "";
}
function createEmagazineRouter() {
  const router = express.Router();
  router.use(express.json({ limit: "6mb" }));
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
      res.status(500).json({ error: "Gagal memverifikasi sesi E-Majalah." });
    }
  });
  router.post("/sync", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const incoming = Array.isArray(req.body?.magazines) ? req.body.magazines : [];
      const synced = await withEmagazineLock("sync", async () => {
        const state = await loadEmagazineState();
        state.magazines = mergeEmagazineRecords(state.magazines, incoming);
        await saveEmagazineState(state);
        return state.magazines;
      });
      res.status(200).json({ magazines: synced });
    } catch {
      res.status(500).json({ error: "Gagal menyinkronkan data E-Majalah." });
    }
  });
  router.post("/upsert", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const item = req.body?.magazine;
      if (!item || !item.id || !DRIVE_FILE_ID_RE.test(String(item.google_drive_file_id || ""))) {
        res.status(400).json({ error: "Data E-Majalah tidak lengkap atau File ID Google Drive tidak valid." });
        return;
      }
      const saved = await withEmagazineLock(`upsert:${item.id}`, async () => {
        const state = await loadEmagazineState();
        const idx = state.magazines.findIndex((m) => m.id === item.id);
        if (idx >= 0) {
          state.magazines[idx] = item;
        } else {
          state.magazines.unshift(item);
        }
        state.magazines = sortMagazinesNewestFirst(state.magazines);
        await saveEmagazineState(state);
        return item;
      });
      res.status(200).json({ magazine: saved });
    } catch {
      res.status(500).json({ error: "Gagal menyimpan cache server E-Majalah." });
    }
  });
  router.delete("/:id", requireGptAuth, requireGptAdmin, async (req, res) => {
    try {
      const id = sanitizeText(req.params.id, 120);
      if (!id) {
        res.status(400).json({ error: "ID E-Majalah tidak valid." });
        return;
      }
      await withEmagazineLock(`delete:${id}`, async () => {
        const state = await loadEmagazineState();
        state.magazines = state.magazines.filter((m) => m.id !== id);
        await saveEmagazineState(state);
      });
      res.status(200).json({ deleted: true, id });
    } catch {
      res.status(500).json({ error: "Gagal menghapus data server E-Majalah." });
    }
  });
  router.get("/list", async (req, res) => {
    try {
      const token = extractAdminToken(req);
      const tokenUser = token ? verifySessionToken(token) : null;
      const includeAll = Boolean(req.query.all === "1" && tokenUser?.isAdmin);
      const state = await loadEmagazineState();
      const magazines = sortMagazinesNewestFirst(
        includeAll ? state.magazines : state.magazines.filter((m) => m.is_published)
      );
      res.status(200).json({ magazines });
    } catch {
      res.status(500).json({ error: "Gagal memuat daftar E-Majalah." });
    }
  });
  router.post("/view/:id", async (req, res) => {
    try {
      const id = sanitizeText(req.params.id, 120);
      if (!id) {
        res.status(400).json({ error: "ID E-Majalah tidak valid." });
        return;
      }
      const nextCount = await withEmagazineLock(`view:${id}`, async () => {
        const state = await loadEmagazineState();
        const idx = state.magazines.findIndex((m) => m.id === id);
        if (idx === -1 || !state.magazines[idx].is_published) return null;
        state.magazines[idx].view_count = Math.max(0, Number(state.magazines[idx].view_count || 0)) + 1;
        await saveEmagazineState(state);
        return state.magazines[idx].view_count;
      });
      res.status(200).json({ view_count: nextCount });
    } catch {
      res.status(500).json({ error: "Gagal memperbarui statistik pembaca." });
    }
  });
  router.get("/cover", async (req, res) => {
    const rawFileId = Array.isArray(req.query.fileId) ? req.query.fileId[0] : req.query.fileId;
    const fileId = sanitizeText(rawFileId, 120);
    if (!DRIVE_FILE_ID_RE.test(fileId)) {
      res.status(400).json({ error: "ID file Google Drive tidak valid." });
      return;
    }
    const rawRk = Array.isArray(req.query.rk) ? req.query.rk[0] : req.query.rk;
    const resourceKey = rawRk && RESOURCE_KEY_RE.test(String(rawRk).trim()) ? String(rawRk).trim() : void 0;
    const rawW = Number(Array.isArray(req.query.w) ? req.query.w[0] : req.query.w);
    const width = Number.isFinite(rawW) ? Math.max(240, Math.min(1200, Math.round(rawW))) : 720;
    const encId = encodeURIComponent(fileId);
    const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : "";
    const candidates = [
      `https://drive.google.com/thumbnail?id=${encId}&sz=w${width}${rkParam}`,
      `https://lh3.googleusercontent.com/d/${encId}=w${width}`
    ];
    const controller = new AbortController();
    const onClientClose = () => controller.abort();
    req.on("close", onClientClose);
    const timeoutTimer = setTimeout(() => controller.abort(), 14e3);
    try {
      for (const candidateUrl of candidates) {
        let currentUrl = candidateUrl;
        let resolved = null;
        for (let hop = 0; hop < 6; hop++) {
          const parsed = new URL(currentUrl);
          if (parsed.protocol !== "https:" || !isAllowedGoogleDriveHost(parsed.hostname)) {
            break;
          }
          const upstream = await fetch(currentUrl, {
            method: "GET",
            redirect: "manual",
            signal: controller.signal,
            headers: {
              "User-Agent": DRIVE_FETCH_UA,
              Accept: "image/webp,image/avif,image/png,image/jpeg,image/*;q=0.8"
            }
          });
          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get("location");
            if (!loc) break;
            currentUrl = new URL(loc, currentUrl).toString();
            continue;
          }
          if (!upstream.ok) break;
          const ct = String(upstream.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
          if (!ct.startsWith("image/")) break;
          const contentLength = Number(upstream.headers.get("content-length") || 0);
          if (Number.isFinite(contentLength) && contentLength > 5 * 1024 * 1024) break;
          const arr = await upstream.arrayBuffer();
          if (arr.byteLength > 0 && arr.byteLength <= 5 * 1024 * 1024) {
            resolved = { buffer: Buffer.from(arr), contentType: ct };
          }
          break;
        }
        if (resolved) {
          clearTimeout(timeoutTimer);
          res.setHeader("Content-Type", resolved.contentType);
          res.setHeader("Content-Length", String(resolved.buffer.byteLength));
          res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.status(200).send(resolved.buffer);
          return;
        }
      }
      clearTimeout(timeoutTimer);
      if (!res.headersSent) {
        res.status(404).json({ error: "Sampul E-Majalah belum tersedia dari Google Drive." });
      }
    } catch (err) {
      clearTimeout(timeoutTimer);
      if (err?.name === "AbortError") return;
      if (!res.headersSent) {
        res.status(502).json({ error: "Gagal memuat sampul E-Majalah." });
      }
    } finally {
      req.off("close", onClientClose);
    }
  });
  router.get("/pdf", async (req, res) => {
    const rawFileId = Array.isArray(req.query.fileId) ? req.query.fileId[0] : req.query.fileId;
    const fileId = sanitizeText(rawFileId, 120);
    if (!DRIVE_FILE_ID_RE.test(fileId)) {
      res.status(400).json({
        code: "DRIVE_INVALID_LINK",
        error: "ID file Google Drive tidak valid. Pastikan link berasal dari Google Drive."
      });
      return;
    }
    const rawRk = Array.isArray(req.query.rk) ? req.query.rk[0] : req.query.rk;
    const resourceKey = rawRk && RESOURCE_KEY_RE.test(String(rawRk).trim()) ? String(rawRk).trim() : void 0;
    const magazineId = sanitizeText(Array.isArray(req.query.magazineId) ? req.query.magazineId[0] : req.query.magazineId, 120);
    const isAdminPreview = String(req.query.preview || "") === "1";
    const token = extractAdminToken(req);
    const sessionUser = token ? verifySessionToken(token) : null;
    const isAdminCaller = Boolean(sessionUser?.isAdmin);
    const callerKey = sessionUser?.userId || String(req.ip || "anon");
    const rate = checkUserRateLimit(`emagazine-pdf:${callerKey}`, 300, 60);
    if (!rate.allowed) {
      res.status(429).json({
        code: "DRIVE_RATE_LIMIT",
        error: `Terlalu banyak permintaan PDF dalam waktu singkat. Coba lagi dalam ${rate.retryAfterSeconds} detik.`
      });
      return;
    }
    if (!magazineId || isAdminPreview) {
      if (!isAdminCaller) {
        res.status(403).json({
          code: "UNAUTHORIZED_ACCESS",
          error: "Pratinjau dokumen sebelum dipublikasikan hanya tersedia untuk Admin."
        });
        return;
      }
    } else {
      const mag = await lookupEmagazineById(magazineId);
      if (mag) {
        if (mag.google_drive_file_id !== fileId) {
          res.status(403).json({
            code: "FILE_MISMATCH",
            error: "ID file Google Drive tidak sesuai dengan data E-Majalah yang terdaftar."
          });
          return;
        }
        if (!mag.is_published && !isAdminCaller) {
          res.status(403).json({
            code: "UNPUBLISHED_ACCESS",
            error: "E-Majalah ini sedang disembunyikan oleh Admin dan belum dapat diakses publik."
          });
          return;
        }
      }
    }
    const isMetaProbe = String(req.query.meta || "") === "1";
    const rangeHeader = isMetaProbe ? "bytes=0-65535" : typeof req.headers.range === "string" && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(req.headers.range.trim()) ? req.headers.range.trim() : void 0;
    const encId = encodeURIComponent(fileId);
    const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : "";
    const driveApiKey = (process.env.GOOGLE_DRIVE_API_KEY || "").trim();
    const candidateRequests = [];
    if (driveApiKey) {
      candidateRequests.push({
        url: `https://www.googleapis.com/drive/v3/files/${encId}?alt=media&key=${encodeURIComponent(driveApiKey)}`,
        headers: resourceKey ? { "X-Goog-Drive-Resource-Keys": `${fileId}/${resourceKey}` } : {}
      });
    }
    candidateRequests.push(
      {
        url: `https://drive.usercontent.google.com/download?id=${encId}&export=download&confirm=t${rkParam}`,
        headers: {}
      },
      {
        url: `https://drive.google.com/uc?export=download&id=${encId}&confirm=t${rkParam}`,
        headers: {}
      },
      {
        url: `https://docs.google.com/uc?export=download&id=${encId}&confirm=t${rkParam}`,
        headers: {}
      }
    );
    const controller = new AbortController();
    const onClientClose = () => controller.abort();
    req.on("close", onClientClose);
    const timeoutTimer = setTimeout(() => controller.abort(), 45e3);
    let sawPrivate = false;
    let sawNotFound = false;
    let sawRateLimit = false;
    let sawNonPdf = false;
    try {
      for (const candidate of candidateRequests) {
        let fetched = await fetchWithSafeDriveRedirects(candidate.url, candidate.headers, rangeHeader, controller.signal);
        if (rangeHeader && fetched.response?.status === 416) {
          fetched = await fetchWithSafeDriveRedirects(candidate.url, candidate.headers, void 0, controller.signal);
        }
        if (fetched.isPrivate) {
          sawPrivate = true;
          continue;
        }
        if (fetched.isNotFound) {
          sawNotFound = true;
          continue;
        }
        if (fetched.isRateLimited) {
          sawRateLimit = true;
          continue;
        }
        let upstream = fetched.response;
        if (!upstream) continue;
        const ct = String(upstream.headers.get("content-type") || "").toLowerCase();
        if ((upstream.ok || upstream.status === 206) && ct.includes("text/html")) {
          const htmlText = (await upstream.text()).slice(0, 2e5);
          if (/accounts\.google\.com|ServiceLogin|Request access|You need access|Minta akses/i.test(htmlText)) {
            sawPrivate = true;
            continue;
          }
          if (/quota exceeded|too many users have viewed|rate limit/i.test(htmlText)) {
            sawRateLimit = true;
            continue;
          }
          const confirmedUrl = extractDriveConfirmUrl(htmlText, fileId, resourceKey);
          if (confirmedUrl) {
            const retryHeaders = {};
            if (fetched.cookieJar) retryHeaders.Cookie = fetched.cookieJar;
            const retry = await fetchWithSafeDriveRedirects(confirmedUrl, retryHeaders, rangeHeader, controller.signal);
            if (retry.isPrivate) {
              sawPrivate = true;
              continue;
            }
            if (retry.isRateLimited) {
              sawRateLimit = true;
              continue;
            }
            upstream = retry.response;
          } else {
            sawNonPdf = true;
            continue;
          }
        }
        if (!upstream || !upstream.ok && upstream.status !== 206) {
          if (upstream?.status === 401 || upstream?.status === 403) sawPrivate = true;
          else if (upstream?.status === 404) sawNotFound = true;
          else if (upstream?.status === 429) sawRateLimit = true;
          continue;
        }
        const finalCt = String(upstream.headers.get("content-type") || "").toLowerCase();
        if (finalCt.includes("text/html")) {
          sawNonPdf = true;
          continue;
        }
        if (finalCt && !finalCt.includes("pdf") && !finalCt.includes("octet-stream") && !finalCt.includes("binary") && !finalCt.includes("download") && !finalCt.includes("unknown")) {
          sawNonPdf = true;
          continue;
        }
        if (!upstream.body) continue;
        const reader = upstream.body.getReader();
        const isStartRange = !rangeHeader || /^bytes=0-/i.test(rangeHeader);
        const minProbeBytes = isStartRange ? 1024 : 1;
        const headChunks = [];
        let headLen = 0;
        while (headLen < minProbeBytes) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            headChunks.push(value);
            headLen += value.byteLength;
          }
        }
        if (headLen === 0) {
          reader.releaseLock();
          continue;
        }
        const initialChunk = headChunks.length === 1 ? headChunks[0] : Buffer.concat(headChunks);
        if (isStartRange && !hasPdfMagicHeader(initialChunk)) {
          const snippet = new TextDecoder("utf-8", { fatal: false }).decode(initialChunk.slice(0, 512));
          if (/ServiceLogin|accounts\.google\.com|Request access|Minta akses/i.test(snippet)) {
            sawPrivate = true;
          } else if (/quota exceeded|rate limit|too many users/i.test(snippet)) {
            sawRateLimit = true;
          } else {
            sawNonPdf = true;
          }
          await reader.cancel().catch(() => {
          });
          reader.releaseLock();
          continue;
        }
        clearTimeout(timeoutTimer);
        const contentLength = upstream.headers.get("content-length");
        const contentRange = upstream.headers.get("content-range");
        if (isMetaProbe) {
          const collected = [initialChunk];
          let collectedLen = initialChunk.byteLength;
          try {
            while (collectedLen < 65536) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength > 0) {
                collected.push(value);
                collectedLen += value.byteLength;
              }
            }
          } finally {
            await reader.cancel().catch(() => {
            });
            reader.releaseLock();
          }
          const headBuf = Buffer.concat(collected).subarray(0, 65536);
          const rangeTotalMatch = contentRange?.match(/\/(\d+)\s*$/);
          const totalSize = rangeTotalMatch ? Number(rangeTotalMatch[1]) : Number(contentLength || 0);
          const acceptsRanges = upstream.status === 206 || Boolean(rangeTotalMatch);
          res.status(200).json({
            ok: true,
            size: Number.isFinite(totalSize) && totalSize > 0 ? totalSize : 0,
            acceptsRanges,
            headBase64: headBuf.toString("base64")
          });
          return;
        }
        res.status(upstream.status === 206 ? 206 : 200);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader(
          "Cache-Control",
          isAdminCaller && isAdminPreview ? "private, no-store" : "public, max-age=1800, stale-while-revalidate=86400"
        );
        if (contentLength) res.setHeader("Content-Length", contentLength);
        if (contentRange) res.setHeader("Content-Range", contentRange);
        if (req.method === "HEAD") {
          await reader.cancel().catch(() => {
          });
          reader.releaseLock();
          res.end();
          return;
        }
        async function* streamWithInitialChunk() {
          yield initialChunk;
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) yield value;
            }
          } finally {
            reader.releaseLock();
          }
        }
        const nodeStream = Readable.from(streamWithInitialChunk());
        await pipeline(nodeStream, res);
        return;
      }
      clearTimeout(timeoutTimer);
      if (!res.headersSent) {
        if (sawRateLimit) {
          res.status(429).json({
            code: "DRIVE_RATE_LIMIT",
            error: "Kuota akses sementara Google Drive tercapai. Silakan coba lagi beberapa saat lagi."
          });
        } else if (sawPrivate) {
          res.status(403).json({
            code: "DRIVE_PERMISSION_DENIED",
            error: 'File PDF Google Drive bersifat privat atau belum dibagikan. Ubah akses Berbagi menjadi "Siapa saja yang memiliki link" (Viewer).'
          });
        } else if (sawNonPdf) {
          res.status(422).json({
            code: "NOT_A_PDF",
            error: "File pada link Google Drive tersebut bukan dokumen PDF yang valid."
          });
        } else if (sawNotFound) {
          res.status(404).json({
            code: "DRIVE_NOT_FOUND",
            error: "File PDF tidak ditemukan di Google Drive atau telah dihapus/dipindahkan."
          });
        } else {
          res.status(404).json({
            code: "DRIVE_NOT_FOUND",
            error: "File PDF Google Drive tidak dapat diakses. Pastikan link valid dan berbagi publik aktif."
          });
        }
      }
    } catch (err) {
      clearTimeout(timeoutTimer);
      if (err?.name === "AbortError" || err?.code === "ERR_STREAM_PREMATURE_CLOSE") {
        return;
      }
      if (!res.headersSent) {
        res.status(502).json({
          code: "DRIVE_UPSTREAM_ERROR",
          error: "Gagal mengambil file PDF dari Google Drive. Periksa koneksi internet dan coba lagi."
        });
      }
    } finally {
      req.off("close", onClientClose);
    }
  });
  return router;
}

// server/emagazine/vercelHandler.ts
var app = express2();
app.disable("x-powered-by");
app.use("/api/emagazine", createEmagazineRouter());
app.use("/", createEmagazineRouter());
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
