import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

export interface EMagazineServerRecord {
  id: string;
  title: string;
  google_drive_url: string;
  google_drive_file_id: string;
  resource_key?: string;
  cover_url: string;
  cover_aspect_ratio?: number;
  total_pages: number;
  is_published: boolean;
  view_count: number;
  created_by?: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
  published_at?: string;
}

interface EMagazineStateFile {
  version: number;
  updatedAt: string;
  magazines: EMagazineServerRecord[];
}

export const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
export const RESOURCE_KEY_RE = /^[a-zA-Z0-9_-]{4,120}$/;

const LOCAL_STATE_PATH = path.resolve(process.cwd(), 'server/emagazine/.emagazines-state.json');
const TMP_STATE_PATH = path.join(os.tmpdir(), 'satuhw-emagazines-state.json');

let memoryState: EMagazineStateFile | null = null;
let loadedFromDisk = false;
const activeLocks = new Map<string, Promise<unknown>>();

export async function withEmagazineLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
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

function createEmptyState(): EMagazineStateFile {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    magazines: []
  };
}

async function readStateFile(filePath: string): Promise<EMagazineStateFile | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<EMagazineStateFile>;
    if (!parsed || !Array.isArray(parsed.magazines)) return null;
    return {
      version: Number(parsed.version || 1),
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
      magazines: parsed.magazines
    };
  } catch {
    return null;
  }
}

async function writeStateFile(filePath: string, state: EMagazineStateFile): Promise<boolean> {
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

export async function loadEmagazineState(): Promise<EMagazineStateFile> {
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

export async function saveEmagazineState(next: EMagazineStateFile): Promise<void> {
  const normalized: EMagazineStateFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    magazines: Array.isArray(next.magazines) ? next.magazines : []
  };
  memoryState = normalized;
  loadedFromDisk = true;
  const wroteLocal = await writeStateFile(LOCAL_STATE_PATH, normalized);
  if (!wroteLocal) {
    await writeStateFile(TMP_STATE_PATH, normalized);
  }
}

export function sanitizeText(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sortMagazinesNewestFirst(list: EMagazineServerRecord[]): EMagazineServerRecord[] {
  return [...list].sort((a, b) => {
    const tA = new Date(a.published_at || a.updated_at || a.created_at || 0).getTime() || 0;
    const tB = new Date(b.published_at || b.updated_at || b.created_at || 0).getTime() || 0;
    return tB - tA;
  });
}

export function mergeEmagazineRecords(
  existing: EMagazineServerRecord[],
  incoming: EMagazineServerRecord[]
): EMagazineServerRecord[] {
  const map = new Map<string, EMagazineServerRecord>();
  for (const item of existing) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item?.id || !DRIVE_FILE_ID_RE.test(String(item.google_drive_file_id || ''))) continue;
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

function parseFirestoreScalar(field: any): any {
  if (!field || typeof field !== 'object') return undefined;
  if ('stringValue' in field) return String(field.stringValue);
  if ('booleanValue' in field) return Boolean(field.booleanValue);
  if ('integerValue' in field) return Number(field.integerValue);
  if ('doubleValue' in field) return Number(field.doubleValue);
  return undefined;
}

export async function lookupEmagazineById(magazineId: string): Promise<EMagazineServerRecord | null> {
  const cleanId = sanitizeText(magazineId, 120);
  if (!cleanId) return null;

  const state = await loadEmagazineState();
  const localMatch = state.magazines.find((m) => m.id === cleanId);
  if (localMatch && localMatch.is_published) return localMatch;

  try {
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const apiKeyParam = firebaseConfig.apiKey ? `?key=${encodeURIComponent(firebaseConfig.apiKey)}` : '';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/e_magazines/${encodeURIComponent(cleanId)}${apiKeyParam}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) return localMatch || null;
      const docJson = (await resp.json()) as { fields?: Record<string, any> };
      const f = docJson?.fields;
      if (!f) return localMatch || null;
      const fileId = String(parseFirestoreScalar(f.google_drive_file_id) || '').trim();
      if (!DRIVE_FILE_ID_RE.test(fileId)) return localMatch || null;
      return {
        id: cleanId,
        title: String(parseFirestoreScalar(f.title) || 'E-Majalah HW'),
        google_drive_url: String(parseFirestoreScalar(f.google_drive_url) || ''),
        google_drive_file_id: fileId,
        resource_key: String(parseFirestoreScalar(f.resource_key) || '') || undefined,
        cover_url: String(parseFirestoreScalar(f.cover_url) || ''),
        cover_aspect_ratio: Number(parseFirestoreScalar(f.cover_aspect_ratio) || 0) || undefined,
        total_pages: Number(parseFirestoreScalar(f.total_pages) || 1),
        is_published: Boolean(parseFirestoreScalar(f.is_published)),
        view_count: Number(parseFirestoreScalar(f.view_count) || 0),
        created_at: String(parseFirestoreScalar(f.created_at) || new Date().toISOString()),
        updated_at: String(parseFirestoreScalar(f.updated_at) || new Date().toISOString()),
        published_at: String(parseFirestoreScalar(f.published_at) || '') || undefined
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return localMatch || null;
  }
}

export function isAllowedGoogleDriveHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'drive.google.com' ||
    h === 'drive.usercontent.google.com' ||
    h === 'docs.google.com' ||
    h === 'www.googleapis.com' ||
    /^[a-z0-9-]+\.googleusercontent\.com$/i.test(h)
  );
}
