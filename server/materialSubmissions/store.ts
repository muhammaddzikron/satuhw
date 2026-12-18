import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export type MaterialSubmissionStatus = 'PENDING' | 'APPROVED' | 'NEEDS_REVISION' | 'REJECTED';

export interface MaterialSubmissionAuditEntry {
  status: MaterialSubmissionStatus;
  actorId: string;
  actorName: string;
  actorRole: 'member' | 'admin';
  note?: string;
  timestamp: string;
}

export interface MaterialSubmissionRecord {
  id: string;
  judul: string;
  kategori: string;
  driveUrl?: string;
  uploadedFileUrl?: string;
  uploadedFileName?: string;
  uploadedFileMime?: string;
  konten: string;
  coverImage: string;
  linkExternal?: string;
  status: MaterialSubmissionStatus;
  submittedById: string;
  submittedByName: string;
  submittedByEmail: string;
  submittedByNoKta?: string;
  submittedByKwarda?: string;
  submittedByQabilah?: string;
  submittedAt: string;
  updatedAt: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  adminNotes?: string;
  publishedMateriId?: string;
  clientRequestId?: string;
  statusHistory: MaterialSubmissionAuditEntry[];
}

interface MaterialSubmissionStateFile {
  version: number;
  updatedAt: string;
  submissions: MaterialSubmissionRecord[];
}

export const ALLOWED_MATERIAL_CATEGORIES = new Set(['umum']);

export const DEFAULT_MATERI_COVER_URL =
  'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';

const LOCAL_STATE_PATH = path.resolve(
  process.cwd(),
  'server/materialSubmissions/.material-submissions-state.json'
);
const TMP_STATE_PATH = path.join(os.tmpdir(), 'satuhw-material-submissions-state.json');

let memoryState: MaterialSubmissionStateFile | null = null;
let loadedFromDisk = false;

const activeLocks = new Map<string, Promise<unknown>>();

export async function withSubmissionLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = activeLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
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

function createEmptyState(): MaterialSubmissionStateFile {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    submissions: []
  };
}

async function readStateFile(filePath: string): Promise<MaterialSubmissionStateFile | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MaterialSubmissionStateFile>;
    if (!parsed || !Array.isArray(parsed.submissions)) return null;
    return {
      version: Number(parsed.version || 1),
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
      submissions: parsed.submissions
    };
  } catch {
    return null;
  }
}

async function writeStateFile(filePath: string, state: MaterialSubmissionStateFile): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    await fs.rename(tmpPath, filePath);
    return true;
  } catch {
    return false;
  }
}

export async function loadMaterialSubmissionState(): Promise<MaterialSubmissionStateFile> {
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

export async function saveMaterialSubmissionState(state: MaterialSubmissionStateFile): Promise<void> {
  state.updatedAt = new Date().toISOString();
  memoryState = state;
  loadedFromDisk = true;
  const savedLocal = await writeStateFile(LOCAL_STATE_PATH, state);
  if (!savedLocal) {
    await writeStateFile(TMP_STATE_PATH, state);
  }
}

export function generateSubmissionId(): string {
  const rand = crypto.randomBytes(6).toString('hex');
  return `MSUB-${Date.now()}-${rand}`;
}

export function isSafeHttpUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const ALLOWED_DOCUMENT_DATA_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/rtf',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.presentation'
]);

const ALLOWED_IMAGE_DATA_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp'
]);

export function isSafeUploadedDocument(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (isSafeHttpUrl(trimmed)) return true;
  if (!trimmed.startsWith('data:')) return false;
  // Cap base64 data URL at ~1.5 MB text length (~1.1 MB binary)
  if (trimmed.length > 1_600_000) return false;
  const match = trimmed.match(/^data:([a-zA-Z0-9.+/-]+);base64,/);
  if (!match) return false;
  const mime = match[1].toLowerCase();
  return ALLOWED_DOCUMENT_DATA_MIMES.has(mime);
}

export function isSafeCoverImage(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (isSafeHttpUrl(trimmed)) return true;
  if (!trimmed.startsWith('data:image/')) return false;
  if (trimmed.length > 1_200_000) return false;
  const match = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  if (!match) return false;
  const mime = match[1].toLowerCase();
  return ALLOWED_IMAGE_DATA_MIMES.has(mime);
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\u0000/g, '').trim().slice(0, maxLen);
}

export function sortSubmissionsNewestFirst(list: MaterialSubmissionRecord[]): MaterialSubmissionRecord[] {
  return [...list].sort((a, b) => {
    const tA = new Date(a.updatedAt || a.submittedAt || 0).getTime();
    const tB = new Date(b.updatedAt || b.submittedAt || 0).getTime();
    return tB - tA;
  });
}

export function mergeSubmissionRecords(
  existing: MaterialSubmissionRecord[],
  incoming: MaterialSubmissionRecord[]
): MaterialSubmissionRecord[] {
  const map = new Map<string, MaterialSubmissionRecord>();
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
