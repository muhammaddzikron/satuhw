export interface GptMateriSourceRef {
  id: string;
  judul: string;
  kategori: string;
  kategoriLabel: string;
  pemateri?: string;
  driveUrl?: string;
  linkExternal?: string;
  internalRoute: string;
  sourceType: 'khusus_gpt' | 'materi' | 'kwarda_ptma' | 'kurikulum' | 'profil';
}

export interface GptCustomMateriItem {
  id: string;
  judul: string;
  konten: string;
  kategori: string;
  pemateri?: string;
  referensiUrl?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GptKnowledgeDocument {
  id: string;
  judul: string;
  konten: string;
  kategori: string;
  kategoriLabel: string;
  pemateri?: string;
  orgCode?: string;
  kategoriMateri?: string;
  driveUrl?: string;
  linkExternal?: string;
  tanggal?: string;
  sourceType: 'khusus_gpt' | 'materi' | 'kwarda_ptma' | 'kurikulum' | 'profil';
  active: boolean;
}

export interface GptKnowledgeChunk {
  chunkId: string;
  docId: string;
  judul: string;
  kategori: string;
  kategoriLabel: string;
  pemateri?: string;
  driveUrl?: string;
  linkExternal?: string;
  sourceType: 'khusus_gpt' | 'materi' | 'kwarda_ptma' | 'kurikulum' | 'profil';
  text: string;
  tokens: string[];
  titleTokens: string[];
  searchableLower: string;
}

export interface GptSessionUser {
  userId: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  hasKta: boolean;
  allowedCategories: string[];
}

export interface GptChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  sources?: GptMateriSourceRef[];
  notFound?: boolean;
}

export interface GptConversation {
  id: string;
  ownerId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: GptChatMessage[];
}

export type GptAllowedModel = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
export type GptThinkingLevel = 'LOW' | 'MEDIUM';

export interface GptAdminSettings {
  enabled: boolean;
  assistantName: string;
  assistantSubtitle: string;
  welcomeMessage: string;
  model: GptAllowedModel;
  thinkingLevel: GptThinkingLevel;
  maxContextChunks: number;
  maxQuestionLength: number;
  rateLimitMaxRequests: number;
  rateLimitWindowSeconds: number;
  updatedAt: string;
}

export interface GptUsageStats {
  totalQuestions: number;
  totalAnswersFound: number;
  totalAnswersNotFound: number;
  uniqueUserIds: string[];
  lastQuestionAt: string | null;
}

export interface GptStoreData {
  settings: GptAdminSettings;
  conversations: Record<string, GptConversation>;
  stats: GptUsageStats;
  syncedMateri: GptKnowledgeDocument[];
  customMateri: GptCustomMateriItem[];
  deletedMateriIds: string[];
  lastKnowledgeSyncAt: string | null;
}
