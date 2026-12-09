export interface GptMateriSourceRef {
  id: string;
  judul: string;
  kategori: string;
  kategoriLabel: string;
  pemateri?: string;
  driveUrl?: string;
  linkExternal?: string;
  internalRoute: string;
  sourceType: 'materi' | 'kwarda_ptma' | 'kurikulum' | 'profil';
}

export interface GptChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  sources?: GptMateriSourceRef[];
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
  model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  thinkingLevel: 'LOW' | 'MEDIUM';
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
  sheetsConnected: boolean;
}
