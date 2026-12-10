import { User } from '../../types';
import {
  GptAdminSettingsData,
  GptChatMessage,
  GptConversation,
  GptConversationSummary,
  GptCustomMateriItem,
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

  hasSessionForUser(userId?: string, email?: string): boolean {
    if (!memorySessionToken || !memorySessionUserId) return false;
    const candidateId =
      String(userId || '').trim() ||
      (email ? `user-${String(email).trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '_')}` : '');
    return Boolean(candidateId && memorySessionUserId === candidateId);
  },

  async initSession(
    user: User,
    authToken: string | null,
    trainingApps: Array<Record<string, unknown>> = []
  ): Promise<GptSessionState> {
    const cleanId = String(user.id || '').trim();
    const cleanEmail = String(user.email || '').trim().toLowerCase();
    const resolvedFallbackId =
      cleanId || (cleanEmail ? `user-${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}` : '');

    // Send only lightweight identity & role metadata (avoid large base64 photo strings causing HTTP 413)
    const sanitizedUser = {
      id: cleanId || resolvedFallbackId,
      email: cleanEmail,
      namaLengkap: user.namaLengkap,
      nama: (user as any).nama,
      role: user.role,
      roles: user.roles,
      activeRole: user.activeRole,
      adminType: user.adminType,
      noKta: user.noKta,
      nomorKta: user.nomorKta,
      nbm: user.nbm,
      pelatihan: user.pelatihan,
      golongan: user.golongan,
      golonganPelatih: (user as any).golonganPelatih,
      isVerified: user.isVerified,
      status: user.status
    };

    const compactApps = (Array.isArray(trainingApps) ? trainingApps : [])
      .filter((app) => {
        if (!app || typeof app !== 'object') return false;
        const appUid = String(app.userId || '').trim();
        const appMail = String(app.email || '').trim().toLowerCase();
        return (cleanId && appUid === cleanId) || (cleanEmail && appMail === cleanEmail);
      })
      .slice(0, 15)
      .map((app) => ({
        userId: app.userId,
        email: app.email,
        pelatihanAkanDiikuti: app.pelatihanAkanDiikuti,
        jenisPelatihan: app.jenisPelatihan,
        status: app.status,
        statusPembayaran: app.statusPembayaran,
        statusKelulusan: app.statusKelulusan
      }));

    const res = await fetch('/api/gpt-hw/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user: sanitizedUser,
        authToken: (authToken || `sheets-token-${resolvedFallbackId}`).slice(0, 1024),
        trainingApps: compactApps
      })
    });
    const data = await parseJsonResponse(res);
    memorySessionToken = data.sessionToken;
    memorySessionUserId = data.user?.userId || resolvedFallbackId;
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
    customMateri?: any[];
    articles?: any[];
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
  },

  async listCustomMateri(): Promise<GptCustomMateriItem[]> {
    const res = await fetch('/api/gpt-hw/admin/custom-materi', {
      method: 'GET',
      headers: getAuthHeaders()
    });
    const data = await parseJsonResponse(res);
    return Array.isArray(data.items) ? data.items : [];
  },

  async saveCustomMateri(payload: {
    id?: string;
    judul: string;
    konten: string;
    kategori: string;
    pemateri?: string;
    referensiUrl?: string;
    active?: boolean;
  }): Promise<{ item: GptCustomMateriItem; knowledge?: GptKnowledgeStatusData }> {
    const isEdit = Boolean(payload.id);
    const url = isEdit
      ? `/api/gpt-hw/admin/custom-materi/${encodeURIComponent(payload.id!)}`
      : '/api/gpt-hw/admin/custom-materi';
    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    return await parseJsonResponse(res);
  },

  async deleteCustomMateri(id: string): Promise<{ success: boolean; knowledge?: GptKnowledgeStatusData }> {
    const res = await fetch(`/api/gpt-hw/admin/custom-materi/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    return await parseJsonResponse(res);
  }
};
