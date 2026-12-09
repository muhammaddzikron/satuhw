import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  GptAdminSettings,
  GptChatMessage,
  GptConversation,
  GptKnowledgeDocument,
  GptStoreData
} from './types.ts';

const STORE_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(STORE_DIR, 'gpt-hw-store.json');

export const DEFAULT_WELCOME_MESSAGE = `Halo! Saya GPT HW 👋

Saya siap membantu Anda mempelajari Gerakan Kepanduan Hizbul Wathan.

Silakan tanyakan apa saja seputar materi, sejarah, organisasi, kepanduan, keterampilan, pendidikan, dan pengetahuan Hizbul Wathan yang tersedia di SATU HW.`;

export const DEFAULT_GPT_SETTINGS: GptAdminSettings = {
  enabled: true,
  assistantName: 'GPT HW',
  assistantSubtitle:
    'Asisten Sahabat HW yang menjadi teman belajar, bertanya, dan mencari referensi materi Hizbul Wathan.',
  welcomeMessage: DEFAULT_WELCOME_MESSAGE,
  model: 'gemini-4-hydrogen',
  thinkingLevel: 'LOW',
  maxContextChunks: 6,
  maxQuestionLength: 1500,
  rateLimitMaxRequests: 20,
  rateLimitWindowSeconds: 60,
  updatedAt: new Date().toISOString()
};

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
    deletedMateriIds: [],
    lastKnowledgeSyncAt: null
  };
}

let cachedStore: GptStoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function loadStore(): Promise<GptStoreData> {
  if (cachedStore) return cachedStore;
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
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
        model:
          rawSettings.model === 'gemini-3.1-flash-lite' || rawSettings.model === 'gemini-4-hydrogen'
            ? rawSettings.model
            : 'gemini-4-hydrogen',
        thinkingLevel: rawSettings.thinkingLevel === 'MEDIUM' ? 'MEDIUM' : 'LOW'
      },
      conversations:
        parsed.conversations && typeof parsed.conversations === 'object' ? parsed.conversations : {},
      stats: {
        ...empty.stats,
        ...(parsed.stats || {}),
        uniqueUserIds: Array.isArray(parsed.stats?.uniqueUserIds) ? parsed.stats.uniqueUserIds : []
      },
      syncedMateri: Array.isArray(parsed.syncedMateri) ? parsed.syncedMateri : [],
      deletedMateriIds: Array.isArray(parsed.deletedMateriIds) ? parsed.deletedMateriIds : [],
      lastKnowledgeSyncAt: parsed.lastKnowledgeSyncAt || null
    };
    return cachedStore;
  } catch {
    cachedStore = createEmptyStore();
    return cachedStore;
  }
}

async function persistStore(store: GptStoreData): Promise<void> {
  cachedStore = store;
  writeQueue = writeQueue
    .then(async () => {
      await fs.mkdir(STORE_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf8');
      await fs.rename(tmpPath, STORE_PATH);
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
    model:
      patch.model === 'gemini-3.1-flash-lite' || patch.model === 'gemini-4-hydrogen'
        ? patch.model
        : store.settings.model,
    thinkingLevel: patch.thinkingLevel === 'MEDIUM' || patch.thinkingLevel === 'LOW'
      ? patch.thinkingLevel
      : store.settings.thinkingLevel,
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

export async function listUserConversations(userId: string): Promise<Array<Pick<GptConversation, 'id' | 'title' | 'createdAt' | 'updatedAt'> & { messageCount: number }>> {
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

export async function getUserConversation(userId: string, conversationId: string): Promise<GptConversation | null> {
  const store = await loadStore();
  const conv = store.conversations[conversationId];
  if (!conv || conv.ownerId !== userId) return null;
  return conv;
}

export async function createUserConversation(userId: string, title?: string): Promise<GptConversation> {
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
      id: conversationId && conversationId.startsWith('gptc-') ? conversationId : `gptc-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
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

export async function deleteUserConversation(userId: string, conversationId: string): Promise<boolean> {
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
  deletedMateriIds: string[];
}> {
  const store = await loadStore();
  return {
    syncedMateri: store.syncedMateri,
    deletedMateriIds: store.deletedMateriIds
  };
}

export async function saveSyncedKnowledgeSnapshot(
  docs: GptKnowledgeDocument[],
  deletedIds: string[]
): Promise<void> {
  const store = await loadStore();
  store.syncedMateri = docs;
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
