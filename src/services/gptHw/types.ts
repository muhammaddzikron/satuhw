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

export interface GptChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  sources?: GptMateriSourceRef[];
  webSources?: GptWebSourceRef[];
  usedGoogleSearch?: boolean;
  notFound?: boolean;
}

export interface GptConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface GptConversation {
  id: string;
  ownerId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: GptChatMessage[];
}

export interface GptSessionConfig {
  enabled: boolean;
  assistantName: string;
  assistantSubtitle: string;
  welcomeMessage: string;
  maxQuestionLength: number;
  suggestedQuestions: string[];
  googleSearchEnabled?: boolean;
}

export interface GptSessionState {
  user: {
    userId: string;
    displayName: string;
    isAdmin: boolean;
    isSuperAdmin: boolean;
    hasKta: boolean;
    allowedCategories: string[];
  };
  config: GptSessionConfig;
}

export interface GptAdminSettingsData {
  enabled: boolean;
  assistantName: string;
  assistantSubtitle: string;
  welcomeMessage: string;
  model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  thinkingLevel: 'LOW' | 'MEDIUM';
  enableGoogleSearch: boolean;
  maxContextChunks: number;
  maxQuestionLength: number;
  rateLimitMaxRequests: number;
  rateLimitWindowSeconds: number;
  updatedAt: string;
}

export interface GptUsageStatsData {
  totalQuestions: number;
  totalAnswersFound: number;
  totalAnswersNotFound: number;
  uniqueUsersCount: number;
  totalConversations: number;
  lastQuestionAt: string | null;
  lastKnowledgeSyncAt: string | null;
}

export interface GptKnowledgeStatusData {
  builtAt: string;
  totalDocuments: number;
  totalChunks: number;
  categoryCounts: Record<string, number>;
  customMateriCount?: number;
  materiCount?: number;
  articleCount?: number;
  semanticSearchReady?: boolean;
  googleSearchReady?: boolean;
  sheetsConnected: boolean;
}
