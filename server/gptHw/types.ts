export type GptSourceType =
  | 'khusus_gpt'
  | 'materi'
  | 'kwarda_ptma'
  | 'artikel'
  | 'kurikulum'
  | 'profil';

export interface GptMateriSourceRef {
  id: string;
  judul: string;
  kategori: string;
  kategoriLabel: string;
  pemateri?: string;
  penulis?: string;
  tanggalPublikasi?: string;
  slug?: string;
  driveUrl?: string;
  linkExternal?: string;
  internalRoute: string;
  sourceType: GptSourceType;
}

export interface GptWebSourceRef {
  title: string;
  url: string;
  siteName: string;
  snippet?: string;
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
  rawBody: string;
  substantiveLength: number;
  kategori: string;
  kategoriLabel: string;
  pemateri?: string;
  penulis?: string;
  slug?: string;
  orgCode?: string;
  kategoriMateri?: string;
  driveUrl?: string;
  linkExternal?: string;
  tanggal?: string;
  sourceType: GptSourceType;
  active: boolean;
}

export interface GptKnowledgeChunk {
  chunkId: string;
  docId: string;
  contentHash: string;
  judul: string;
  kategori: string;
  kategoriLabel: string;
  pemateri?: string;
  penulis?: string;
  slug?: string;
  tanggal?: string;
  driveUrl?: string;
  linkExternal?: string;
  sourceType: GptSourceType;
  substantiveLength: number;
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
  isKwardaPtma?: boolean;
  hasKta: boolean;
  allowedCategories: string[];
}

export type GptConversationIntent =
  | 'GREETING'
  | 'GRATITUDE'
  | 'FAREWELL'
  | 'APOLOGY'
  | 'COMPLIMENT'
  | 'CASUAL_CONVERSATION'
  | 'EMOTIONAL_RESPONSE'
  | 'KNOWLEDGE_QUESTION'
  | 'FOLLOW_UP_QUESTION'
  | 'OTHER_REQUEST';

export type GptSocialPrefixType =
  | 'salam_islam'
  | 'pagi'
  | 'siang'
  | 'sore'
  | 'malam'
  | 'greeting'
  | 'gratitude'
  | 'apology';

export type GptIntentRouteMode =
  | 'direct_social'
  | 'lightweight_chat'
  | 'knowledge_rag';

export interface GptConversationClassification {
  intent: GptConversationIntent;
  routeMode: GptIntentRouteMode;
  originalMessage: string;
  coreQuestion: string;
  socialPrefixType: GptSocialPrefixType | null;
  directReply?: string;
}

export interface GptChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  sources?: GptMateriSourceRef[];
  webSources?: GptWebSourceRef[];
  usedGoogleSearch?: boolean;
  notFound?: boolean;
  intent?: GptConversationIntent;
}

export interface GptConversation {
  id: string;
  ownerId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: GptChatMessage[];
}

export type GptAllowedModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
export type GptThinkingLevel = 'LOW' | 'MEDIUM';

export interface GptAdminSettings {
  enabled: boolean;
  assistantName: string;
  assistantSubtitle: string;
  welcomeMessage: string;
  model: GptAllowedModel;
  thinkingLevel: GptThinkingLevel;
  enableGoogleSearch: boolean;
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
  syncedArticles: GptKnowledgeDocument[];
  customMateri: GptCustomMateriItem[];
  deletedMateriIds: string[];
  lastKnowledgeSyncAt: string | null;
}

export type GptQueryIntent =
  | 'definition'
  | 'factual'
  | 'procedure'
  | 'history'
  | 'comparison'
  | 'news'
  | 'catalog'
  | 'deep'
  | 'quiz'
  | 'general';

export interface GptQueryAnalysis {
  originalQuery: string;
  effectiveQuery: string;
  intent: GptQueryIntent;
  isFollowUp: boolean;
  needsLatestInfo: boolean;
  isCatalogIntent: boolean;
  isQuizRequest: boolean;
  conversationIntent?: GptConversationIntent;
  socialPrefixType?: GptSocialPrefixType | null;
}
