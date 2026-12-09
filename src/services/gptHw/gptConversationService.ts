import { User } from '../../types';
import {
  GptAdminSettingsData,
  GptChatMessage,
  GptConversation,
  GptConversationSummary,
  GptKnowledgeStatusData,
  GptSessionState,
  GptUsageStatsData
} from './types';

// Ephemeral in-memory Bearer token (never persisted to localStorage/sessionStorage)
let memorySessionToken: string | null = null;
let memorySessionUserId: string | null = null;

async function parseJsonResponse(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Terjadi kesalahan (${res.status}).`);
  }
  return data;
}

function getAuthHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (memorySessionToken) {
    headers.Authorization = `Bearer ${memorySessionToken}`;
  }
  return headers;
}

export const gptConversationService = {
  clearSession() {
    memorySessionToken = null;
    memorySessionUserId = null;
  },

  hasSessionForUser(userId?: string): boolean {
    return Boolean(memorySessionToken && userId && memorySessionUserId === userId);
  },

  async initSession(
    user: User,
    authToken: string | null,
    trainingApps: Array<Record<string, unknown>> = []
  ): Promise<GptSessionState> {
    const res = await fetch('/api/gpt-hw/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user,
        authToken: authToken || `sheets-token-${user.id}`,
        trainingApps: trainingApps.slice(0, 25)
      })
    });
    const data = await parseJsonResponse(res);
    memorySessionToken = data.sessionToken;
    memorySessionUserId = data.user?.userId || user.id;
    return {
      user: data.user,
      config: data.config
    };
  },

  async listConversations(): Promise<GptConversationSummary[]> {
    const res = await fetch('/api/gpt-hw/conversations', {
      method: 'GET',
      headers: getAuthHeaders()
    });
    const data = await parseJsonResponse(res);
    return Array.isArray(data.conversations) ? data.conversations : [];
  },

  async createConversation(title?: string): Promise<GptConversation> {
    const res = await fetch('/api/gpt-hw/conversations', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ title })
    });
    const data = await parseJsonResponse(res);
    return data.conversation;
  },

  async getConversation(id: string): Promise<GptConversation> {
    const res = await fetch(`/api/gpt-hw/conversations/${encodeURIComponent(id)}`, {
      method: 'GET',
      headers: getAuthHeaders()
    });
    const data = await parseJsonResponse(res);
    return data.conversation;
  },

  async deleteConversation(id: string): Promise<void> {
    const res = await fetch(`/api/gpt-hw/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    await parseJsonResponse(res);
  },

  async sendMessage(params: {
    question: string;
    conversationId?: string | null;
  }): Promise<{
    conversationId: string;
    conversationTitle: string;
    userMessage: GptChatMessage;
    assistantMessage: GptChatMessage;
  }> {
    const res = await fetch('/api/gpt-hw/chat', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        question: params.question,
        conversationId: params.conversationId || undefined
      })
    });
    return await parseJsonResponse(res);
  },

  async getAdminOverview(): Promise<{
    settings: GptAdminSettingsData;
    stats: GptUsageStatsData;
    knowledge: GptKnowledgeStatusData;
  }> {
    const res = await fetch('/api/gpt-hw/admin/overview', {
      method: 'GET',
      headers: getAuthHeaders()
    });
    return await parseJsonResponse(res);
  },

  async updateAdminSettings(
    patch: Partial<GptAdminSettingsData>
  ): Promise<{ settings: GptAdminSettingsData }> {
    const res = await fetch('/api/gpt-hw/admin/settings', {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(patch)
    });
    return await parseJsonResponse(res);
  },

  async syncAdminKnowledge(payload?: {
    materi?: any[];
    deletedIds?: string[];
  }): Promise<{
    success: boolean;
    knowledge: GptKnowledgeStatusData;
    stats: GptUsageStatsData;
  }> {
    const res = await fetch('/api/gpt-hw/admin/sync', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload || {})
    });
    return await parseJsonResponse(res);
  }
};
