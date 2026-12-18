import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc
} from 'firebase/firestore';
import { db, isFirestoreQuotaPaused } from '../lib/firebase';
import { useAuthStore } from '../store/useAuthStore';
import type { Materi, MaterialSubmission, MaterialSubmissionStatus, User } from '../types';
import { sheetsService } from './sheetsService';
import { GPTKnowledgeService } from './gptHw/gptKnowledgeService';
import { formatDocumentUrl } from '../utils/documentUtils';

export const DEFAULT_MATERI_COVER =
  'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';

export const MATERIAL_SUBMISSION_CATEGORIES: Array<{
  value: string;
  label: string;
  shortLabel: string;
}> = [
  { value: 'umum', label: 'Umum (Semua Tingkat)', shortLabel: 'Umum' }
];

const LEGACY_CATEGORY_LABELS: Record<string, { label: string; shortLabel: string }> = {
  umum: { label: 'Umum (Semua Tingkat)', shortLabel: 'Umum' },
  umum_pandu: {
    label: 'Umum Pandu (Khusus anggota dengan Nomor KTA HW Jateng)',
    shortLabel: 'Umum Pandu'
  },
  jati1: { label: 'Jaya Melati 1 (Jati 1)', shortLabel: 'Jati 1' },
  jati2: { label: 'Jaya Melati 2 (Jati 2)', shortLabel: 'Jati 2' },
  jari1: { label: 'Jaya Matahari 1 (Jari 1)', shortLabel: 'Jari 1' },
  jawi: { label: 'Jaya Pertiwi (Jawi)', shortLabel: 'Jawi' },
  sugli: { label: 'Dewan Sugli', shortLabel: 'Dewan Sugli' },
  kwarda: { label: 'Kwarda / PTMA', shortLabel: 'Kwarda / PTMA' },
  ptma: { label: 'Kwarda / PTMA', shortLabel: 'Kwarda / PTMA' }
};

export function getMaterialCategoryLabel(key?: string): string {
  const norm = String(key || '').trim().toLowerCase();
  return LEGACY_CATEGORY_LABELS[norm]?.label || key || 'Umum (Semua Tingkat)';
}

export function getMaterialCategoryShortLabel(key?: string): string {
  const norm = String(key || '').trim().toLowerCase();
  return LEGACY_CATEGORY_LABELS[norm]?.shortLabel || key || 'Umum';
}

export function isValidHttpUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractYoutubeThumbnail(url?: string): string | null {
  if (!url || !isValidHttpUrl(url)) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    let videoId = '';
    if (host.includes('youtu.be')) {
      videoId = parsed.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (host.includes('youtube.com')) {
      videoId = parsed.searchParams.get('v') || '';
      if (!videoId && parsed.pathname.includes('/embed/')) {
        videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
      }
      if (!videoId && parsed.pathname.includes('/shorts/')) {
        videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0] || '';
      }
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    }
  } catch {
    return null;
  }
  return null;
}

export function extractDriveThumbnail(url?: string): string | null {
  if (!url || !isValidHttpUrl(url)) return null;
  try {
    const trimmed = url.trim();
    if (!trimmed.includes('drive.google.com') && !trimmed.includes('docs.google.com')) {
      return null;
    }
    const match =
      trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/) ||
      trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w800`;
    }
  } catch {
    return null;
  }
  return null;
}

const FIRESTORE_COLLECTION = 'material_submissions';
const LOCAL_CACHE_KEY = 'satuhw_material_submissions_cache_v1';

let cachedSessionToken: string | null = null;
let cachedSessionUserKey: string | null = null;

function getUserSessionKey(user: User): string {
  return `${user.id || ''}::${user.email || ''}::${user.role || ''}::${user.activeRole || ''}`;
}

export function clearMaterialSubmissionSession(): void {
  cachedSessionToken = null;
  cachedSessionUserKey = null;
}

function stripUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      out[key] = val;
    }
  }
  return out;
}

function sortNewestFirst(list: MaterialSubmission[]): MaterialSubmission[] {
  return [...list].sort((a, b) => {
    const tA = new Date(a.updatedAt || a.submittedAt || 0).getTime();
    const tB = new Date(b.updatedAt || b.submittedAt || 0).getTime();
    return tB - tA;
  });
}

function mergeLists(a: MaterialSubmission[], b: MaterialSubmission[]): MaterialSubmission[] {
  const map = new Map<string, MaterialSubmission>();
  for (const item of a) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of b) {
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
  return sortNewestFirst(Array.from(map.values()));
}

export function getCachedMaterialSubmissions(): MaterialSubmission[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sortNewestFirst(parsed) : [];
  } catch {
    return [];
  }
}

function writeCachedMaterialSubmissions(items: MaterialSubmission[]): void {
  try {
    // Store lightweight cache (avoid huge inline document base64 strings exhausting localStorage quota)
    const compact = sortNewestFirst(items).map((item) => ({
      ...item,
      uploadedFileUrl:
        item.uploadedFileUrl && item.uploadedFileUrl.length > 200_000
          ? ''
          : item.uploadedFileUrl
    }));
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors cleanly
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('material_submissions_updated'));
    window.dispatchEvent(new Event('notifications_read_updated'));
  }
}

function upsertCachedSubmission(item: MaterialSubmission): void {
  const current = getCachedMaterialSubmissions();
  writeCachedMaterialSubmissions(mergeLists(current, [item]));
}

async function ensureSessionToken(forceRefresh = false): Promise<string> {
  const state = useAuthStore.getState();
  const user = state.user;
  if (!user) {
    throw new Error('Silakan login terlebih dahulu untuk menggunakan fitur Kirim Materi.');
  }
  const key = getUserSessionKey(user);
  if (!forceRefresh && cachedSessionToken && cachedSessionUserKey === key) {
    return cachedSessionToken;
  }

  const res = await fetch('/api/material-submissions/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user,
      authToken: state.token || null
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    throw new Error(data?.error || 'Gagal memverifikasi sesi pengguna.');
  }
  cachedSessionToken = String(data.token);
  cachedSessionUserKey = key;
  return cachedSessionToken;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let token = await ensureSessionToken(false);
  const doFetch = async (bearer: string) =>
    fetch(`/api/material-submissions${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers || {}),
        Authorization: `Bearer ${bearer}`
      }
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    token = await ensureSessionToken(true);
    res = await doFetch(token);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Permintaan gagal diproses.');
  }
  return data as T;
}

async function mirrorToFirestore(record: MaterialSubmission): Promise<void> {
  if (isFirestoreQuotaPaused()) return;
  try {
    // Respect Firestore 1MB document limit by keeping inline data URLs within safe bounds
    const safeRecord: MaterialSubmission = {
      ...record,
      uploadedFileUrl:
        record.uploadedFileUrl && record.uploadedFileUrl.length > 750_000
          ? ''
          : record.uploadedFileUrl,
      coverImage:
        record.coverImage && record.coverImage.length > 350_000
          ? DEFAULT_MATERI_COVER
          : record.coverImage
    };
    await setDoc(doc(db, FIRESTORE_COLLECTION, record.id), stripUndefined(safeRecord), {
      merge: true
    });
  } catch {
    // Firestore mirror is best-effort; server state remains authoritative
  }
}

async function fetchFromFirestore(): Promise<MaterialSubmission[]> {
  if (isFirestoreQuotaPaused()) return [];
  try {
    const snap = await getDocs(collection(db, FIRESTORE_COLLECTION));
    const list: MaterialSubmission[] = [];
    snap.forEach((d) => {
      const data = d.data() as MaterialSubmission;
      if (data?.id && data?.judul) {
        list.push(data);
      }
    });
    return sortNewestFirst(list);
  } catch {
    return [];
  }
}

export interface SubmitMaterialInput {
  judul: string;
  kategori: string;
  driveUrl?: string;
  uploadedFileUrl?: string;
  uploadedFileName?: string;
  uploadedFileMime?: string;
  konten: string;
  coverImage?: string;
  linkExternal?: string;
  clientRequestId?: string;
}

export interface ReviewSubmissionResult {
  submission: MaterialSubmission;
  alreadyApproved?: boolean;
  publishedMateri?: Materi;
}

function isOwnedByUser(item: MaterialSubmission, user: User | null): boolean {
  if (!user) return false;
  const uid = String(user.id || '').trim();
  const email = String(user.email || '').trim().toLowerCase();
  const recId = String(item.submittedById || '').trim();
  const recEmail = String(item.submittedByEmail || '').trim().toLowerCase();
  return Boolean((uid && recId && uid === recId) || (email && recEmail && email === recEmail));
}

export const materialSubmissionService = {
  async submitMaterial(input: SubmitMaterialInput): Promise<MaterialSubmission> {
    const user = useAuthStore.getState().user;
    if (!user) {
      throw new Error('Silakan login terlebih dahulu untuk mengirim materi.');
    }

    const payload = {
      ...input,
      submittedByNoKta: user.noKta || user.nomorKta || user.nbm || '',
      submittedByKwarda: user.asalKwarda || '',
      submittedByQabilah: user.qabilah || user.asalQabilah || '',
      clientRequestId:
        input.clientRequestId ||
        `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    };

    const res = await apiRequest<{ submission: MaterialSubmission; duplicate?: boolean }>('/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    const saved = res.submission;
    upsertCachedSubmission(saved);
    void mirrorToFirestore(saved);
    return saved;
  },

  async resubmitMaterial(id: string, input: SubmitMaterialInput): Promise<MaterialSubmission> {
    const res = await apiRequest<{ submission: MaterialSubmission }>(
      `/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input)
      }
    );
    const saved = res.submission;
    upsertCachedSubmission(saved);
    void mirrorToFirestore(saved);
    return saved;
  },

  async fetchMySubmissions(): Promise<MaterialSubmission[]> {
    const user = useAuthStore.getState().user;
    if (!user) return [];

    const [apiResult, firestoreResult] = await Promise.allSettled([
      apiRequest<{ submissions: MaterialSubmission[] }>('/mine', { method: 'GET' }),
      fetchFromFirestore()
    ]);

    const fromApi =
      apiResult.status === 'fulfilled' && Array.isArray(apiResult.value?.submissions)
        ? apiResult.value.submissions
        : [];
    const fromFs =
      firestoreResult.status === 'fulfilled'
        ? firestoreResult.value.filter((item) => isOwnedByUser(item, user))
        : [];

    const mergedMine = mergeLists(fromFs, fromApi);
    // Merge into local cache without wiping other items if admin also uses same browser
    const existingCache = getCachedMaterialSubmissions();
    writeCachedMaterialSubmissions(mergeLists(existingCache, mergedMine));
    return mergedMine;
  },

  async fetchAdminSubmissions(): Promise<MaterialSubmission[]> {
    const [apiResult, firestoreResult] = await Promise.allSettled([
      apiRequest<{ submissions: MaterialSubmission[] }>('/admin', { method: 'GET' }),
      fetchFromFirestore()
    ]);

    const fromApi =
      apiResult.status === 'fulfilled' && Array.isArray(apiResult.value?.submissions)
        ? apiResult.value.submissions
        : [];
    const fromFs = firestoreResult.status === 'fulfilled' ? firestoreResult.value : [];

    const merged = mergeLists(fromFs, fromApi);

    // If Firestore had records not yet in server memory/disk (e.g., fresh container), sync back to server
    if (fromFs.length > 0 && fromFs.some((f) => !fromApi.some((a) => a.id === f.id))) {
      void apiRequest('/admin/sync', {
        method: 'POST',
        body: JSON.stringify({ submissions: merged })
      }).catch(() => {});
    }

    writeCachedMaterialSubmissions(merged);
    return merged;
  },

  async reviewSubmission(
    submission: MaterialSubmission,
    action: 'APPROVE' | 'NEEDS_REVISION' | 'REJECT',
    adminNotes = ''
  ): Promise<ReviewSubmissionResult> {
    const res = await apiRequest<{
      submission: MaterialSubmission;
      alreadyApproved?: boolean;
      publishedMateriId?: string;
    }>(`/admin/${encodeURIComponent(submission.id)}/review`, {
      method: 'POST',
      body: JSON.stringify({
        action,
        adminNotes,
        fallbackRecord: submission
      })
    });

    const updated = res.submission;
    upsertCachedSubmission(updated);
    void mirrorToFirestore(updated);

    let publishedMateri: Materi | undefined;

    if (action === 'APPROVE') {
      const deterministicId =
        res.publishedMateriId || updated.publishedMateriId || `MAT-SUB-${updated.id}`;
      const primaryDocLink = updated.driveUrl
        ? formatDocumentUrl(updated.driveUrl)
        : updated.uploadedFileUrl || '';

      const todayIso = new Date().toISOString().split('T')[0];
      const materiPayload: Materi = {
        id: deterministicId,
        judul: updated.judul,
        kategori: updated.kategori || 'umum',
        konten:
          updated.konten?.trim() ||
          `Materi kontribusi anggota (${updated.submittedByName}) untuk perpustakaan SATU HW JATENG.`,
        driveUrl: primaryDocLink,
        coverImage: updated.coverImage || DEFAULT_MATERI_COVER,
        linkExternal: updated.linkExternal || '',
        pemateri: updated.submittedByName,
        tanggal: todayIso,
        source: 'member_submission',
        approvalStatus: 'approved',
        approvedAt: updated.reviewedAt || new Date().toISOString(),
        approvedBy: updated.reviewedByName || 'Admin HW'
      };

      // Idempotent save into existing Materi catalog (keyed by deterministic ID)
      await sheetsService.saveMateri(materiPayload);
      publishedMateri = materiPayload;

      // Sync into GPT HW Knowledge index silently in background
      try {
        const authState = useAuthStore.getState();
        if (authState.user) {
          void GPTKnowledgeService.syncKnowledgeIndex(authState.user, authState.token).catch(() => {});
        }
      } catch {
        // Non-blocking
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('materi_updated'));
      }
    }

    return {
      submission: updated,
      alreadyApproved: Boolean(res.alreadyApproved),
      publishedMateri
    };
  },

  subscribeSubmissions(onChange: (items: MaterialSubmission[]) => void): () => void {
    const emitCache = () => {
      onChange(getCachedMaterialSubmissions());
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('material_submissions_updated', emitCache);
    }

    let unsubFs: (() => void) | null = null;
    if (!isFirestoreQuotaPaused()) {
      try {
        unsubFs = onSnapshot(
          collection(db, FIRESTORE_COLLECTION),
          (snap) => {
            const list: MaterialSubmission[] = [];
            snap.forEach((d) => {
              const data = d.data() as MaterialSubmission;
              if (data?.id && data?.judul) list.push(data);
            });
            if (list.length > 0) {
              const merged = mergeLists(getCachedMaterialSubmissions(), list);
              writeCachedMaterialSubmissions(merged);
              onChange(merged);
            }
          },
          () => {
            // Silently ignore listener permission/quota issues; API polling still works
          }
        );
      } catch {
        unsubFs = null;
      }
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('material_submissions_updated', emitCache);
      }
      if (unsubFs) unsubFs();
    };
  }
};

export function getSubmissionStatusMeta(status: MaterialSubmissionStatus): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'APPROVED':
      return {
        label: 'DISETUJUI',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dotClass: 'bg-emerald-500'
      };
    case 'NEEDS_REVISION':
      return {
        label: 'PERLU PERBAIKAN',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        dotClass: 'bg-blue-500'
      };
    case 'REJECTED':
      return {
        label: 'DITOLAK',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        dotClass: 'bg-rose-500'
      };
    case 'PENDING':
    default:
      return {
        label: 'MENUNGGU REVIEW',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
        dotClass: 'bg-amber-500'
      };
  }
}
