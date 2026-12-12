import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  GptAdminSettings,
  GptAllowedModel,
  GptChatMessage,
  GptConversation,
  GptCustomMateriItem,
  GptKnowledgeDocument,
  GptStoreData
} from './types.ts';

let activeStoreDir = path.resolve(process.cwd(), '.data');
let activeStorePath = path.resolve(activeStoreDir, 'gpt-hw-store.json');
const TMP_STORE_DIR = path.resolve(os.tmpdir(), 'satuhw-gpt-hw');
const TMP_STORE_PATH = path.resolve(TMP_STORE_DIR, 'gpt-hw-store.json');

export const DEFAULT_WELCOME_MESSAGE = `Halo! Saya GPT HW 👋

Saya siap membantu Anda mencari dan memahami informasi langsung dari database GPT HW serta Manajemen Materi SATU HW secara cepat dan akurat.

Silakan tanyakan seputar pengertian HW, sejarah, Janji & Undang-Undang Pandu, materi pelatihan, maupun informasi organisasi Hizbul Wathan.`;

export const DEFAULT_GPT_SETTINGS: GptAdminSettings = {
  enabled: true,
  assistantName: 'GPT HW',
  assistantSubtitle:
    'Asisten Sahabat HW yang menjadi teman belajar, bertanya, dan mencari referensi materi Hizbul Wathan.',
  welcomeMessage: DEFAULT_WELCOME_MESSAGE,
  model: 'gemini-4-hydrogen',
  thinkingLevel: 'LOW',
  enableGoogleSearch: false,
  maxContextChunks: 7,
  maxQuestionLength: 1500,
  rateLimitMaxRequests: 20,
  rateLimitWindowSeconds: 60,
  updatedAt: new Date().toISOString()
};

function normalizeAllowedModel(raw?: unknown): GptAllowedModel {
  if (raw === 'gemini-3.5-flash-lite' || raw === 'gemini-3.1-flash-lite') {
    return 'gemini-3.5-flash-lite';
  }
  return 'gemini-4-hydrogen';
}

function createEmptyStore(): GptStoreData {
  return {
    settings: { ...DEFAULT_GPT_SETTINGS },
    conversations: {},
    stats: {
      totalQuestions: 0,
      totalAnswersFound: 0,
      totalAnswersNotFound: 0,
      uniqueUserIds: [],
      lastQuestionAt: null
    },
    syncedMateri: [],
    syncedArticles: [],
    customMateri: [],
    deletedMateriIds: [],
    lastKnowledgeSyncAt: null
  };
}

let cachedStore: GptStoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function loadStore(): Promise<GptStoreData> {
  if (cachedStore) return cachedStore;
  const candidatePaths = [activeStorePath, TMP_STORE_PATH];
  for (const candidate of candidatePaths) {
    try {
      const raw = await fs.readFile(candidate, 'utf8');
      const parsed = JSON.parse(raw) as Partial<GptStoreData>;
      const empty = createEmptyStore();
      const rawSettings: Partial<GptAdminSettings> = parsed.settings || {};
      const migratedSubtitle =
        !rawSettings.assistantSubtitle ||
        rawSettings.assistantSubtitle === 'Asisten Pengetahuan Hizbul Wathan'
          ? empty.settings.assistantSubtitle
          : rawSettings.assistantSubtitle;

      cachedStore = {
        settings: {
          ...empty.settings,
          ...rawSettings,
          assistantSubtitle: migratedSubtitle,
          model: normalizeAllowedModel(rawSettings.model),
          thinkingLevel: rawSettings.thinkingLevel === 'MEDIUM' ? 'MEDIUM' : 'LOW',
          enableGoogleSearch:
            typeof rawSettings.enableGoogleSearch === 'boolean'
              ? rawSettings.enableGoogleSearch
              : true
        },
        conversations:
          parsed.conversations && typeof parsed.conversations === 'object' ? parsed.conversations : {},
        stats: {
          ...empty.stats,
          ...(parsed.stats || {}),
          uniqueUserIds: Array.isArray(parsed.stats?.uniqueUserIds) ? parsed.stats.uniqueUserIds : []
        },
        syncedMateri: Array.isArray(parsed.syncedMateri) ? parsed.syncedMateri : [],
        syncedArticles: Array.isArray(parsed.syncedArticles) ? parsed.syncedArticles : [],
        customMateri: Array.isArray(parsed.customMateri) ? parsed.customMateri : [],
        deletedMateriIds: Array.isArray(parsed.deletedMateriIds) ? parsed.deletedMateriIds : [],
        lastKnowledgeSyncAt: parsed.lastKnowledgeSyncAt || null
      };
      return cachedStore;
    } catch {
      // try next path
    }
  }
  cachedStore = createEmptyStore();
  return cachedStore;
}

async function persistStore(store: GptStoreData): Promise<void> {
  cachedStore = store;
  writeQueue = writeQueue
    .then(async () => {
      try {
        await fs.mkdir(activeStoreDir, { recursive: true });
        const tmpPath = `${activeStorePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
        await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf8');
        await fs.rename(tmpPath, activeStorePath);
      } catch (primaryErr: any) {
        if (activeStorePath !== TMP_STORE_PATH) {
          activeStoreDir = TMP_STORE_DIR;
          activeStorePath = TMP_STORE_PATH;
          await fs.mkdir(activeStoreDir, { recursive: true });
          const tmpPath = `${activeStorePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
          await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf8');
          await fs.rename(tmpPath, activeStorePath);
        } else {
          throw primaryErr;
        }
      }
    })
    .catch((err) => {
      console.warn('[GPT HW Store] Persist warning:', err?.message || err);
    });
  await writeQueue;
}

export async function getGptSettings(): Promise<GptAdminSettings> {
  const store = await loadStore();
  return store.settings;
}

export async function updateGptSettings(patch: Partial<GptAdminSettings>): Promise<GptAdminSettings> {
  const store = await loadStore();
  const next: GptAdminSettings = {
    ...store.settings,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : store.settings.enabled,
    assistantName:
      typeof patch.assistantName === 'string' && patch.assistantName.trim()
        ? patch.assistantName.trim().slice(0, 60)
        : store.settings.assistantName,
    assistantSubtitle:
      typeof patch.assistantSubtitle === 'string' && patch.assistantSubtitle.trim()
        ? patch.assistantSubtitle.trim().slice(0, 220)
        : store.settings.assistantSubtitle,
    welcomeMessage:
      typeof patch.welcomeMessage === 'string' && patch.welcomeMessage.trim()
        ? patch.welcomeMessage.trim().slice(0, 2000)
        : store.settings.welcomeMessage,
    model: patch.model ? normalizeAllowedModel(patch.model) : store.settings.model,
    thinkingLevel:
      patch.thinkingLevel === 'MEDIUM' || patch.thinkingLevel === 'LOW'
        ? patch.thinkingLevel
        : store.settings.thinkingLevel,
    enableGoogleSearch:
      typeof patch.enableGoogleSearch === 'boolean'
        ? patch.enableGoogleSearch
        : store.settings.enableGoogleSearch,
    maxContextChunks:
      typeof patch.maxContextChunks === 'number' && Number.isFinite(patch.maxContextChunks)
        ? Math.min(12, Math.max(3, Math.round(patch.maxContextChunks)))
        : store.settings.maxContextChunks,
    maxQuestionLength:
      typeof patch.maxQuestionLength === 'number' && Number.isFinite(patch.maxQuestionLength)
        ? Math.min(3000, Math.max(200, Math.round(patch.maxQuestionLength)))
        : store.settings.maxQuestionLength,
    rateLimitMaxRequests:
      typeof patch.rateLimitMaxRequests === 'number' && Number.isFinite(patch.rateLimitMaxRequests)
        ? Math.min(100, Math.max(3, Math.round(patch.rateLimitMaxRequests)))
        : store.settings.rateLimitMaxRequests,
    rateLimitWindowSeconds:
      typeof patch.rateLimitWindowSeconds === 'number' && Number.isFinite(patch.rateLimitWindowSeconds)
        ? Math.min(600, Math.max(10, Math.round(patch.rateLimitWindowSeconds)))
        : store.settings.rateLimitWindowSeconds,
    updatedAt: new Date().toISOString()
  };

  store.settings = next;
  await persistStore(store);
  return next;
}

export async function listUserConversations(
  userId: string
): Promise<Array<Pick<GptConversation, 'id' | 'title' | 'createdAt' | 'updatedAt'> & { messageCount: number }>> {
  const store = await loadStore();
  return Object.values(store.conversations)
    .filter((c) => c.ownerId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 40)
    .map((c) => ({
      id: c.id,
      title: c.title,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      messageCount: c.messages.length
    }));
}

export async function getUserConversation(
  userId: string,
  conversationId: string
): Promise<GptConversation | null> {
  const store = await loadStore();
  const conv = store.conversations[conversationId];
  if (!conv || conv.ownerId !== userId) return null;
  return conv;
}

export async function createUserConversation(
  userId: string,
  title?: string
): Promise<GptConversation> {
  const store = await loadStore();
  const now = new Date().toISOString();
  const id = `gptc-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const conv: GptConversation = {
    id,
    ownerId: userId,
    title: (title || 'Percakapan Baru').trim().slice(0, 80),
    createdAt: now,
    updatedAt: now,
    messages: []
  };
  store.conversations[id] = conv;
  await persistStore(store);
  return conv;
}

export async function appendConversationMessages(
  userId: string,
  conversationId: string,
  userMessage: GptChatMessage,
  assistantMessage: GptChatMessage
): Promise<GptConversation> {
  const store = await loadStore();
  let conv = store.conversations[conversationId];
  if (!conv || conv.ownerId !== userId) {
    const now = new Date().toISOString();
    conv = {
      id:
        conversationId && conversationId.startsWith('gptc-')
          ? conversationId
          : `gptc-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: userId,
      title: userMessage.content.trim().slice(0, 60) || 'Percakapan GPT HW',
      createdAt: now,
      updatedAt: now,
      messages: []
    };
  }

  if (conv.messages.length === 0 && (conv.title === 'Percakapan Baru' || !conv.title)) {
    conv.title = userMessage.content.trim().replace(/\s+/g, ' ').slice(0, 60) || 'Percakapan GPT HW';
  }

  conv.messages = [...conv.messages, userMessage, assistantMessage].slice(-80);
  conv.updatedAt = new Date().toISOString();
  store.conversations[conv.id] = conv;

  // Update usage statistics cleanly without storing PII
  store.stats.totalQuestions += 1;
  if (assistantMessage.notFound) {
    store.stats.totalAnswersNotFound += 1;
  } else {
    store.stats.totalAnswersFound += 1;
  }
  if (!store.stats.uniqueUserIds.includes(userId)) {
    store.stats.uniqueUserIds.push(userId);
  }
  store.stats.lastQuestionAt = new Date().toISOString();

  await persistStore(store);
  return conv;
}

export async function deleteUserConversation(
  userId: string,
  conversationId: string
): Promise<boolean> {
  const store = await loadStore();
  const conv = store.conversations[conversationId];
  if (!conv || conv.ownerId !== userId) return false;
  delete store.conversations[conversationId];
  await persistStore(store);
  return true;
}

export async function getGptUsageStats() {
  const store = await loadStore();
  const allConvs = Object.values(store.conversations);
  return {
    totalQuestions: store.stats.totalQuestions,
    totalAnswersFound: store.stats.totalAnswersFound,
    totalAnswersNotFound: store.stats.totalAnswersNotFound,
    uniqueUsersCount: store.stats.uniqueUserIds.length,
    totalConversations: allConvs.length,
    lastQuestionAt: store.stats.lastQuestionAt,
    lastKnowledgeSyncAt: store.lastKnowledgeSyncAt
  };
}

export async function getSyncedKnowledgeSnapshot(): Promise<{
  syncedMateri: GptKnowledgeDocument[];
  syncedArticles: GptKnowledgeDocument[];
  deletedMateriIds: string[];
}> {
  const store = await loadStore();
  return {
    syncedMateri: store.syncedMateri || [],
    syncedArticles: store.syncedArticles || [],
    deletedMateriIds: store.deletedMateriIds || []
  };
}

export async function saveSyncedKnowledgeSnapshot(
  docs: GptKnowledgeDocument[],
  deletedIds: string[],
  articles?: GptKnowledgeDocument[]
): Promise<void> {
  const store = await loadStore();
  store.syncedMateri = docs;
  if (Array.isArray(articles)) {
    store.syncedArticles = articles;
  }
  store.deletedMateriIds = Array.from(new Set(deletedIds.map(String)));
  store.lastKnowledgeSyncAt = new Date().toISOString();
  await persistStore(store);
}

export async function markKnowledgeSyncedNow(): Promise<string> {
  const store = await loadStore();
  const now = new Date().toISOString();
  store.lastKnowledgeSyncAt = now;
  await persistStore(store);
  return now;
}

function sanitizeSafeHttpUrl(raw?: unknown): string | undefined {
  const str = String(raw || '').trim();
  if (!str) return undefined;
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 1000);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function listCustomMateri(): Promise<GptCustomMateriItem[]> {
  const store = await loadStore();
  return [...(store.customMateri || [])].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function upsertCustomMateri(input: {
  id?: unknown;
  judul?: unknown;
  konten?: unknown;
  kategori?: unknown;
  pemateri?: unknown;
  referensiUrl?: unknown;
  active?: unknown;
}): Promise<GptCustomMateriItem> {
  const store = await loadStore();
  const now = new Date().toISOString();
  const judul = String(input.judul || '').trim().slice(0, 220);
  const konten = String(input.konten || '').trim().slice(0, 100000);
  if (!judul || !konten) {
    throw new Error('Judul dan isi materi khusus wajib diisi.');
  }

  const requestedId = String(input.id || '').trim().slice(0, 96);
  const existingIdx = requestedId
    ? store.customMateri.findIndex((item) => item.id === requestedId)
    : -1;

  const item: GptCustomMateriItem = {
    id:
      existingIdx >= 0
        ? store.customMateri[existingIdx].id
        : requestedId && /^[a-zA-Z0-9_-]{3,80}$/.test(requestedId)
          ? requestedId
          : `gptk-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    judul,
    konten,
    kategori: String(input.kategori || 'umum').trim().slice(0, 40) || 'umum',
    pemateri: String(input.pemateri || '').trim().slice(0, 120) || undefined,
    referensiUrl: sanitizeSafeHttpUrl(input.referensiUrl),
    active: typeof input.active === 'boolean' ? input.active : true,
    createdAt: existingIdx >= 0 ? store.customMateri[existingIdx].createdAt : now,
    updatedAt: now
  };

  if (existingIdx >= 0) {
    store.customMateri[existingIdx] = item;
  } else {
    store.customMateri.unshift(item);
  }

  store.deletedMateriIds = store.deletedMateriIds.filter((dId) => dId !== item.id);
  await persistStore(store);
  return item;
}

export async function deleteCustomMateri(id: string): Promise<boolean> {
  const store = await loadStore();
  const cleanId = String(id || '').trim();
  const before = store.customMateri.length;
  store.customMateri = store.customMateri.filter((item) => item.id !== cleanId);
  if (cleanId && !store.deletedMateriIds.includes(cleanId)) {
    store.deletedMateriIds.push(cleanId);
  }
  await persistStore(store);
  return store.customMateri.length !== before;
}

export async function mergeCustomMateriFromClient(
  items: Array<Record<string, unknown>>
): Promise<void> {
  if (!Array.isArray(items) || items.length === 0) return;
  const store = await loadStore();
  const deletedSet = new Set(store.deletedMateriIds.map(String));
  let changed = false;
  for (const raw of items.slice(0, 150)) {
    const id = String(raw?.id || '').trim();
    const judul = String(raw?.judul || '').trim().slice(0, 220);
    const konten = String(raw?.konten || '').trim().slice(0, 100000);
    if (!id || !judul || !konten || deletedSet.has(id)) continue;
    const now = new Date().toISOString();
    const incoming: GptCustomMateriItem = {
      id: id.slice(0, 96),
      judul,
      konten,
      kategori: String(raw?.kategori || 'umum').trim().slice(0, 40) || 'umum',
      pemateri: String(raw?.pemateri || '').trim().slice(0, 120) || undefined,
      referensiUrl: sanitizeSafeHttpUrl(raw?.referensiUrl),
      active: raw?.active !== false,
      createdAt: String(raw?.createdAt || now),
      updatedAt: String(raw?.updatedAt || now)
    };
    const existingIdx = store.customMateri.findIndex((c) => c.id === id);
    if (existingIdx < 0) {
      store.customMateri.push(incoming);
      changed = true;
    } else {
      const existingTime = new Date(store.customMateri[existingIdx].updatedAt || 0).getTime();
      const incomingTime = new Date(incoming.updatedAt || 0).getTime();
      if (incomingTime > existingTime) {
        store.customMateri[existingIdx] = incoming;
        changed = true;
      }
    }
  }
  if (changed) {
    await persistStore(store);
  }
}
