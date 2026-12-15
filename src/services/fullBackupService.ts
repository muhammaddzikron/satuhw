import { safeStorageSet } from '../utils/safeStorage';
import { postSheetsApi, IS_API_VALID, updateApiUrlFromStorage } from '../utils/sheetsClient';
import { sheetsService, clearSheetsCache } from './sheetsService';
import { kwardaPtmaService } from './kwardaPtmaService';
import { kwardaKeuanganService } from './kwardaKeuanganService';
import { sktService } from './sktService';
import { articleService, clearArticlesCache } from './articleService';
import { profilPengurusService } from './profilPengurusService';
import { qrAttendanceService } from './qrAttendanceService';
import { stitchCustomMateriFromSheetRows } from './gptHw/gptKnowledgeService';
import type { Article, FinanceBundleData, ProfilPengurus, SktBundleData, User } from '../types';

export interface FullAppBackupPayload {
  schemaVersion: 'satuhw-backup-v2';
  exportedAt: string;
  exportedBy: string;
  appName: string;
  counts: {
    members: number;
    trainingApplications: number;
    activities: number;
    activityCategories: number;
    activityApplications: number;
    materi: number;
    contents: number;
    kwardaPtmaTotal: number;
    keuanganFeeTypes: number;
    keuanganBills: number;
    keuanganPayments: number;
    sktTotal: number;
    articles: number;
    profilPengurus: number;
    gptCustomMateri: number;
    qrRecords: number;
    qrAttendances: number;
    localStorageKeys: number;
  };
  data: {
    settings: any;
    members: any[];
    trainingApplications: any[];
    activities: any[];
    activityCategories: string[];
    activityApplications: any[];
    materi: any[];
    contents: any[];
    kwardaPtma: {
      profil: any[];
      pengurus: any[];
      sugli: any[];
      qabilah: any[];
      kegiatan: any[];
      materi: any[];
    };
    keuangan: FinanceBundleData;
    skt: SktBundleData;
    articles: Article[];
    profilPengurus: {
      profiles: ProfilPengurus[];
      jenjangOptions: string[];
    };
    gptCustomMateri: any[];
    qrAttendance: {
      memberQrs: any[];
      attendances: any[];
      notifications: any[];
      logs: any[];
    } | null;
    localStorageSnapshot: Record<string, string>;
  };
}

export interface BackupPreviewInfo {
  valid: boolean;
  error?: string;
  payload?: FullAppBackupPayload;
  warnings: string[];
}

const EXCLUDED_AUTH_STORAGE_KEYS = new Set<string>([
  'auth-storage',
  'hw_auth_user',
  'hw_auth_token',
  'hw_qr_session_token',
  'hw_gpt_session_token',
  'hw_firestore_quota_paused_until',
]);

function isSatuHwStorageKey(key: string): boolean {
  if (!key || EXCLUDED_AUTH_STORAGE_KEYS.has(key)) return false;
  return (
    key.startsWith('hw_') ||
    key.startsWith('satuhw_') ||
    key === 'mock_members' ||
    key === 'training_applications' ||
    key === 'activity_applications' ||
    key === 'materi' ||
    key === 'contents' ||
    key === 'member_custom_edits' ||
    key === 'activity_app_custom_edits' ||
    key === 'deleted_activity_app_ids' ||
    key === 'galeri' ||
    key === 'contents_initialized' ||
    key === 'materi_initialized' ||
    key === 'training_applications_initialized'
  );
}

function captureLocalStorageSnapshot(): Record<string, string> {
  const snapshot: Record<string, string> = {};
  if (typeof localStorage === 'undefined') return snapshot;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && isSatuHwStorageKey(k)) {
        const val = localStorage.getItem(k);
        if (val !== null) {
          snapshot[k] = val;
        }
      }
    }
  } catch (err) {
    console.warn('[FullBackup] localStorage snapshot warning:', err);
  }
  return snapshot;
}

function readJsonLocalArray(key: string): any[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function formatBackupFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `satuhw-full-backup-${y}-${m}-${d}_${hh}${mm}${ss}.json`;
}

export async function buildFullAppBackup(options: {
  actor?: User | null;
  onProgress?: (label: string, pct: number) => void;
} = {}): Promise<{ payload: FullAppBackupPayload; filename: string; jsonString: string }> {
  const { actor, onProgress } = options;
  onProgress?.('Mengambil pengaturan, anggota, pelatihan, kegiatan, dan materi...', 15);

  const [
    settings,
    members,
    trainingApplications,
    activities,
    activityCategories,
    activityApplications,
    materi,
    contents,
  ] = await Promise.all([
    sheetsService.getSettings().catch(() => ({})),
    sheetsService.getMembers(false).catch(() => readJsonLocalArray('mock_members')),
    sheetsService.getTrainingApplications(false).catch(() => readJsonLocalArray('training_applications')),
    sheetsService.getActivities(false).catch(() => readJsonLocalArray('hw_activities')),
    sheetsService.getActivityCategories(false).catch(() => readJsonLocalArray('hw_activity_categories')),
    sheetsService.getActivityApplications(false).catch(() => readJsonLocalArray('activity_applications')),
    sheetsService.getMateri('semua').catch(() => readJsonLocalArray('materi')),
    sheetsService.getContents(undefined, false).catch(() => readJsonLocalArray('contents')),
  ]);

  onProgress?.('Mengambil data Kwarda/PTMA, Keuangan, SKT HW, Artikel, dan Pengurus...', 55);

  const [
    kwardaPtma,
    keuangan,
    skt,
    articles,
    profilRes,
    qrAttendance,
  ] = await Promise.all([
    kwardaPtmaService.exportAllCollections(false).catch(() => ({
      profil: readJsonLocalArray('hw_kwarda_ptma_profil'),
      pengurus: readJsonLocalArray('hw_kwarda_ptma_pengurus'),
      sugli: readJsonLocalArray('hw_kwarda_ptma_sugli'),
      qabilah: readJsonLocalArray('hw_kwarda_ptma_qabilah'),
      kegiatan: readJsonLocalArray('hw_kwarda_ptma_kegiatan'),
      materi: readJsonLocalArray('hw_kwarda_ptma_materi'),
    })),
    kwardaKeuanganService.getBundle({ forceRefresh: false, actor: actor || null }).catch(() =>
      kwardaKeuanganService.getLocalSnapshot()
    ),
    sktService.getBundle({ forceRefresh: false, actor: actor || null }).catch(() => ({
      pelatihList: [],
      bankSoal: [],
      peserta: [],
      ujian: [],
      penilaian: [],
      stlList: [],
      logs: [],
    })),
    articleService.getAllArticles({ includeAll: true, forceRefresh: false }).catch(() => []),
    profilPengurusService
      .getAllProfiles(actor || null, false)
      .catch(() => ({
        profiles: profilPengurusService.getLocalSnapshot(),
        jenjangOptions: profilPengurusService.getLocalJenjangOptions(),
      })),
    qrAttendanceService.exportBackupState().catch(() => null),
  ]);

  onProgress?.('Menyusun paket backup JSON lengkap...', 85);

  // Merge GPT custom materi from localStorage + contents sheet rows
  const gptLocal = readJsonLocalArray('hw_gpt_custom_materi');
  const gptMainRows = (Array.isArray(contents) ? contents : []).filter(
    (c: any) => String(c?.section || '').toLowerCase() === 'gpt_khusus'
  );
  const gptPartRows = (Array.isArray(contents) ? contents : []).filter(
    (c: any) => String(c?.section || '').toLowerCase() === 'gpt_khusus_part'
  );
  const gptStitched = stitchCustomMateriFromSheetRows(gptMainRows, gptPartRows);
  const gptMap = new Map<string, any>();
  [...gptStitched, ...gptLocal].forEach((item: any) => {
    if (item?.id) gptMap.set(String(item.id), item);
  });
  const gptCustomMateri = Array.from(gptMap.values());

  const localStorageSnapshot = captureLocalStorageSnapshot();

  const kwardaPtmaTotal =
    (kwardaPtma.profil?.length || 0) +
    (kwardaPtma.pengurus?.length || 0) +
    (kwardaPtma.sugli?.length || 0) +
    (kwardaPtma.qabilah?.length || 0) +
    (kwardaPtma.kegiatan?.length || 0) +
    (kwardaPtma.materi?.length || 0);

  const sktTotal =
    (skt.pelatihList?.length || 0) +
    (skt.bankSoal?.length || 0) +
    (skt.peserta?.length || 0) +
    (skt.ujian?.length || 0) +
    (skt.penilaian?.length || 0) +
    (skt.stlList?.length || 0);

  const payload: FullAppBackupPayload = {
    schemaVersion: 'satuhw-backup-v2',
    exportedAt: new Date().toISOString(),
    exportedBy: actor?.namaLengkap || actor?.email || 'Super Admin',
    appName: String(settings?.appName || 'SATU HW Jawa Tengah'),
    counts: {
      members: Array.isArray(members) ? members.length : 0,
      trainingApplications: Array.isArray(trainingApplications) ? trainingApplications.length : 0,
      activities: Array.isArray(activities) ? activities.length : 0,
      activityCategories: Array.isArray(activityCategories) ? activityCategories.length : 0,
      activityApplications: Array.isArray(activityApplications) ? activityApplications.length : 0,
      materi: Array.isArray(materi) ? materi.length : 0,
      contents: Array.isArray(contents) ? contents.length : 0,
      kwardaPtmaTotal,
      keuanganFeeTypes: Array.isArray(keuangan?.feeTypes) ? keuangan.feeTypes.length : 0,
      keuanganBills: Array.isArray(keuangan?.bills) ? keuangan.bills.length : 0,
      keuanganPayments: Array.isArray(keuangan?.payments) ? keuangan.payments.length : 0,
      sktTotal,
      articles: Array.isArray(articles) ? articles.length : 0,
      profilPengurus: Array.isArray(profilRes?.profiles) ? profilRes.profiles.length : 0,
      gptCustomMateri: gptCustomMateri.length,
      qrRecords: Array.isArray(qrAttendance?.memberQrs) ? qrAttendance.memberQrs.length : 0,
      qrAttendances: Array.isArray(qrAttendance?.attendances) ? qrAttendance.attendances.length : 0,
      localStorageKeys: Object.keys(localStorageSnapshot).length,
    },
    data: {
      settings: settings || {},
      members: Array.isArray(members) ? members : [],
      trainingApplications: Array.isArray(trainingApplications) ? trainingApplications : [],
      activities: Array.isArray(activities) ? activities : [],
      activityCategories: Array.isArray(activityCategories) ? activityCategories : [],
      activityApplications: Array.isArray(activityApplications) ? activityApplications : [],
      materi: Array.isArray(materi) ? materi : [],
      contents: Array.isArray(contents) ? contents : [],
      kwardaPtma,
      keuangan,
      skt,
      articles: Array.isArray(articles) ? articles : [],
      profilPengurus: {
        profiles: Array.isArray(profilRes?.profiles) ? profilRes.profiles : [],
        jenjangOptions: Array.isArray(profilRes?.jenjangOptions) ? profilRes.jenjangOptions : [],
      },
      gptCustomMateri,
      qrAttendance,
      localStorageSnapshot,
    },
  };

  onProgress?.('Backup siap diunduh!', 100);
  return {
    payload,
    filename: formatBackupFilename(),
    jsonString: JSON.stringify(payload, null, 2),
  };
}

export function parseFullAppBackupFile(rawText: string): BackupPreviewInfo {
  const warnings: string[] = [];
  if (!rawText || !rawText.trim()) {
    return { valid: false, error: 'File JSON kosong.', warnings };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      error: 'Format JSON tidak valid. Pastikan file berasal dari hasil backup SATU HW.',
      warnings,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, error: 'Struktur file backup JSON tidak dikenali.', warnings };
  }

  // Support both structured satuhw-backup-v2 and legacy flat object backups
  const dataRoot = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  const hasKnownKey =
    'settings' in dataRoot ||
    'members' in dataRoot ||
    'activities' in dataRoot ||
    'keuangan' in dataRoot ||
    'kwardaPtma' in dataRoot ||
    'skt' in dataRoot ||
    'articles' in dataRoot ||
    'localStorageSnapshot' in dataRoot;

  if (!hasKnownKey) {
    return {
      valid: false,
      error: 'File JSON tidak mengandung koleksi data aplikasi SATU HW yang valid.',
      warnings,
    };
  }

  if (parsed.schemaVersion !== 'satuhw-backup-v2') {
    warnings.push('File menggunakan format lama/parsial; sistem akan mengonversi bagian yang tersedia secara aman.');
  }

  const members = Array.isArray(dataRoot.members) ? dataRoot.members : [];
  const trainingApplications = Array.isArray(dataRoot.trainingApplications) ? dataRoot.trainingApplications : [];
  const activities = Array.isArray(dataRoot.activities) ? dataRoot.activities : [];
  const activityCategories = Array.isArray(dataRoot.activityCategories) ? dataRoot.activityCategories : [];
  const activityApplications = Array.isArray(dataRoot.activityApplications) ? dataRoot.activityApplications : [];
  const materi = Array.isArray(dataRoot.materi) ? dataRoot.materi : [];
  const contents = Array.isArray(dataRoot.contents) ? dataRoot.contents : [];
  const kwardaPtma = {
    profil: Array.isArray(dataRoot.kwardaPtma?.profil) ? dataRoot.kwardaPtma.profil : [],
    pengurus: Array.isArray(dataRoot.kwardaPtma?.pengurus) ? dataRoot.kwardaPtma.pengurus : [],
    sugli: Array.isArray(dataRoot.kwardaPtma?.sugli) ? dataRoot.kwardaPtma.sugli : [],
    qabilah: Array.isArray(dataRoot.kwardaPtma?.qabilah) ? dataRoot.kwardaPtma.qabilah : [],
    kegiatan: Array.isArray(dataRoot.kwardaPtma?.kegiatan) ? dataRoot.kwardaPtma.kegiatan : [],
    materi: Array.isArray(dataRoot.kwardaPtma?.materi) ? dataRoot.kwardaPtma.materi : [],
  };
  const keuangan: FinanceBundleData = {
    feeTypes: Array.isArray(dataRoot.keuangan?.feeTypes) ? dataRoot.keuangan.feeTypes : [],
    bills: Array.isArray(dataRoot.keuangan?.bills) ? dataRoot.keuangan.bills : [],
    payments: Array.isArray(dataRoot.keuangan?.payments) ? dataRoot.keuangan.payments : [],
    treasurer: dataRoot.keuangan?.treasurer || null,
    auditLogs: Array.isArray(dataRoot.keuangan?.auditLogs) ? dataRoot.keuangan.auditLogs : [],
  };
  const skt: SktBundleData = {
    pelatihList: Array.isArray(dataRoot.skt?.pelatihList) ? dataRoot.skt.pelatihList : [],
    bankSoal: Array.isArray(dataRoot.skt?.bankSoal) ? dataRoot.skt.bankSoal : [],
    peserta: Array.isArray(dataRoot.skt?.peserta) ? dataRoot.skt.peserta : [],
    ujian: Array.isArray(dataRoot.skt?.ujian) ? dataRoot.skt.ujian : [],
    penilaian: Array.isArray(dataRoot.skt?.penilaian) ? dataRoot.skt.penilaian : [],
    stlList: Array.isArray(dataRoot.skt?.stlList) ? dataRoot.skt.stlList : [],
    logs: Array.isArray(dataRoot.skt?.logs) ? dataRoot.skt.logs : [],
  };
  const articles = Array.isArray(dataRoot.articles) ? dataRoot.articles : [];
  const profilPengurus = {
    profiles: Array.isArray(dataRoot.profilPengurus?.profiles) ? dataRoot.profilPengurus.profiles : [],
    jenjangOptions: Array.isArray(dataRoot.profilPengurus?.jenjangOptions) ? dataRoot.profilPengurus.jenjangOptions : [],
  };
  const gptCustomMateri = Array.isArray(dataRoot.gptCustomMateri) ? dataRoot.gptCustomMateri : [];
  const qrAttendance =
    dataRoot.qrAttendance && typeof dataRoot.qrAttendance === 'object'
      ? {
          memberQrs: Array.isArray(dataRoot.qrAttendance.memberQrs) ? dataRoot.qrAttendance.memberQrs : [],
          attendances: Array.isArray(dataRoot.qrAttendance.attendances) ? dataRoot.qrAttendance.attendances : [],
          notifications: Array.isArray(dataRoot.qrAttendance.notifications) ? dataRoot.qrAttendance.notifications : [],
          logs: Array.isArray(dataRoot.qrAttendance.logs) ? dataRoot.qrAttendance.logs : [],
        }
      : null;
  const localStorageSnapshot =
    dataRoot.localStorageSnapshot && typeof dataRoot.localStorageSnapshot === 'object'
      ? dataRoot.localStorageSnapshot
      : {};

  const normalizedPayload: FullAppBackupPayload = {
    schemaVersion: 'satuhw-backup-v2',
    exportedAt: String(parsed.exportedAt || ''),
    exportedBy: String(parsed.exportedBy || 'Super Admin'),
    appName: String(parsed.appName || dataRoot.settings?.appName || 'SATU HW Jawa Tengah'),
    counts: {
      members: members.length,
      trainingApplications: trainingApplications.length,
      activities: activities.length,
      activityCategories: activityCategories.length,
      activityApplications: activityApplications.length,
      materi: materi.length,
      contents: contents.length,
      kwardaPtmaTotal:
        kwardaPtma.profil.length +
        kwardaPtma.pengurus.length +
        kwardaPtma.sugli.length +
        kwardaPtma.qabilah.length +
        kwardaPtma.kegiatan.length +
        kwardaPtma.materi.length,
      keuanganFeeTypes: keuangan.feeTypes.length,
      keuanganBills: keuangan.bills.length,
      keuanganPayments: keuangan.payments.length,
      sktTotal:
        skt.pelatihList.length +
        skt.bankSoal.length +
        skt.peserta.length +
        skt.ujian.length +
        skt.penilaian.length +
        skt.stlList.length,
      articles: articles.length,
      profilPengurus: profilPengurus.profiles.length,
      gptCustomMateri: gptCustomMateri.length,
      qrRecords: qrAttendance?.memberQrs.length || 0,
      qrAttendances: qrAttendance?.attendances.length || 0,
      localStorageKeys: Object.keys(localStorageSnapshot).length,
    },
    data: {
      settings: dataRoot.settings && typeof dataRoot.settings === 'object' ? dataRoot.settings : {},
      members,
      trainingApplications,
      activities,
      activityCategories,
      activityApplications,
      materi,
      contents,
      kwardaPtma,
      keuangan,
      skt,
      articles,
      profilPengurus,
      gptCustomMateri,
      qrAttendance,
      localStorageSnapshot,
    },
  };

  return { valid: true, payload: normalizedPayload, warnings };
}

export async function restoreFullAppBackup(options: {
  payload: FullAppBackupPayload;
  actor?: User | null;
  syncToCloud?: boolean;
  onProgress?: (label: string, pct: number) => void;
}): Promise<{
  restoredDomains: string[];
  firestoreSynced: boolean;
  sheetsSynced: boolean;
  qrRestored: boolean;
  warnings: string[];
}> {
  const { payload, actor, syncToCloud = true, onProgress } = options;
  const { data } = payload;
  const restoredDomains: string[] = [];
  const warnings: string[] = [];

  onProgress?.('Memulihkan snapshot penyimpanan lokal...', 10);

  // 1. Restore localStorage snapshot (protecting auth tokens)
  if (data.localStorageSnapshot && typeof localStorage !== 'undefined') {
    Object.entries(data.localStorageSnapshot).forEach(([k, v]) => {
      if (isSatuHwStorageKey(k) && typeof v === 'string') {
        try {
          localStorage.setItem(k, v);
        } catch (err) {
          console.warn(`[FullRestore] Gagal menulis key lokal ${k}:`, err);
        }
      }
    });
    restoredDomains.push('Snapshot Lokal');
  }

  // 2. Restore core caches explicitly from structured payload so partial or edited JSON always wins
  onProgress?.('Memulihkan pengaturan, anggota, kegiatan, pelatihan, dan materi...', 25);
  clearSheetsCache();

  if (data.settings && Object.keys(data.settings).length > 0) {
    safeStorageSet('hw_settings', data.settings);
    restoredDomains.push('Pengaturan Aplikasi');
  }
  if (Array.isArray(data.members) && data.members.length > 0) {
    safeStorageSet('mock_members', data.members);
    safeStorageSet('hw_deleted_member_ids', []);
    restoredDomains.push(`Anggota (${data.members.length})`);
  }
  if (Array.isArray(data.trainingApplications)) {
    safeStorageSet('training_applications', data.trainingApplications);
    safeStorageSet('training_applications_initialized', 'true');
    safeStorageSet('hw_deleted_training_ids', []);
    restoredDomains.push(`Peserta Pelatihan (${data.trainingApplications.length})`);
  }
  if (Array.isArray(data.activities)) {
    safeStorageSet('hw_activities', data.activities);
    safeStorageSet('hw_deleted_activities', []);
    safeStorageSet('hw_deleted_activity_titles', []);
    restoredDomains.push(`Kegiatan & Pelatihan (${data.activities.length})`);
  }
  if (Array.isArray(data.activityCategories)) {
    safeStorageSet('hw_activity_categories', data.activityCategories);
    safeStorageSet('hw_deleted_activity_categories', []);
  }
  if (Array.isArray(data.activityApplications)) {
    safeStorageSet('activity_applications', data.activityApplications);
    safeStorageSet('deleted_activity_app_ids', []);
    restoredDomains.push(`Peserta Kegiatan (${data.activityApplications.length})`);
  }
  if (Array.isArray(data.materi)) {
    safeStorageSet('materi', data.materi);
    safeStorageSet('materi_initialized', 'true');
    safeStorageSet('hw_deleted_materi_ids', []);
    restoredDomains.push(`Materi (${data.materi.length})`);
  }
  if (Array.isArray(data.contents)) {
    safeStorageSet('contents', data.contents);
    safeStorageSet('contents_initialized', 'true');
    restoredDomains.push(`Konten (${data.contents.length})`);
  }
  if (Array.isArray(data.gptCustomMateri)) {
    safeStorageSet('hw_gpt_custom_materi', data.gptCustomMateri);
    if (data.gptCustomMateri.length > 0) {
      restoredDomains.push(`GPT HW Khusus (${data.gptCustomMateri.length})`);
    }
  }

  // 3. Restore Articles & Profil Pengurus & SKT
  onProgress?.('Memulihkan Artikel, Profil Pengurus, dan SKT HW...', 42);
  if (Array.isArray(data.articles)) {
    safeStorageSet('satuhw_articles_cache_v1', data.articles);
    clearArticlesCache();
    window.dispatchEvent(new Event('articles_updated'));
    restoredDomains.push(`Artikel (${data.articles.length})`);
  }
  if (data.profilPengurus) {
    if (Array.isArray(data.profilPengurus.profiles)) {
      safeStorageSet('hw_profil_pengurus_v1', JSON.stringify(data.profilPengurus.profiles));
      restoredDomains.push(`Profil Pengurus (${data.profilPengurus.profiles.length})`);
    }
    if (Array.isArray(data.profilPengurus.jenjangOptions) && data.profilPengurus.jenjangOptions.length > 0) {
      safeStorageSet('hw_profil_pengurus_jenjang_v1', JSON.stringify(data.profilPengurus.jenjangOptions));
    }
    window.dispatchEvent(new Event('profil_pengurus_updated'));
  }
  if (data.skt) {
    sktService.restoreBundle(data.skt);
    restoredDomains.push('SKT HW');
  }

  // 4. Restore Kwarda / PTMA collections (+ Spreadsheet if enabled)
  onProgress?.('Memulihkan data Monitoring Kwarda & PTMA...', 56);
  if (data.kwardaPtma) {
    await kwardaPtmaService.restoreAllCollections(data.kwardaPtma, { syncToCloud });
    restoredDomains.push('Monitoring Kwarda / PTMA');
  }

  // 5. Restore Keuangan Kwarda (Local + Firestore + Spreadsheet)
  onProgress?.('Memulihkan Keuangan Kwarda ke Firestore & Cloud...', 70);
  let firestoreSynced = false;
  let sheetsSynced = false;
  if (data.keuangan) {
    const finRes = await kwardaKeuanganService.restoreBundleFromBackup(data.keuangan, {
      syncToCloud,
      actor: actor || null,
    });
    firestoreSynced = finRes.firestoreSynced;
    sheetsSynced = finRes.sheetsSynced;
    restoredDomains.push(`Keuangan Kwarda (${finRes.localCount} entri)`);
  }

  // 6. Restore QR Attendance server state
  onProgress?.('Memulihkan data QR Presensi pada server...', 82);
  let qrRestored = false;
  if (data.qrAttendance) {
    try {
      await qrAttendanceService.restoreBackupState(data.qrAttendance);
      qrRestored = true;
      restoredDomains.push(`QR Presensi (${data.qrAttendance.attendances?.length || 0} hadir)`);
    } catch (err: any) {
      warnings.push(`QR Presensi server: ${err?.message || 'tidak tersinkron ke server'}`);
    }
  }

  // 7. Sync Core Settings & Activities / Contents to Google Spreadsheet if enabled & configured
  if (syncToCloud) {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      onProgress?.('Menyinkronkan pengaturan, kegiatan & kategori ke Google Spreadsheet...', 92);
      try {
        if (data.settings && Object.keys(data.settings).length > 0) {
          await sheetsService.saveSettings(data.settings).catch(() => {});
        }
        for (const cat of (data.activityCategories || []).slice(0, 40)) {
          await sheetsService.saveActivityCategory(cat).catch(() => {});
        }
        for (const act of (data.activities || []).slice(0, 80)) {
          await postSheetsApi({ action: 'saveActivity', ...act }).catch(() => {});
        }
        for (const app of (data.activityApplications || []).slice(0, 150)) {
          await postSheetsApi({ action: 'registerActivity', ...app }).catch(() => {});
        }
        sheetsSynced = true;
      } catch (err: any) {
        warnings.push(`Sinkronisasi Google Spreadsheet sebagian tertunda: ${err?.message || 'Cek koneksi'}`);
      }
    }
  }

  clearSheetsCache();
  onProgress?.('Restore selesai!', 100);
  return {
    restoredDomains,
    firestoreSynced,
    sheetsSynced,
    qrRestored,
    warnings,
  };
}
