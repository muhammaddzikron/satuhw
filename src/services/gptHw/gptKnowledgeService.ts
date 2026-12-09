import { sheetsService } from '../sheetsService';
import { gptConversationService } from './gptConversationService';
import { User } from '../../types';

export const GPTKnowledgeService = {
  /**
   * Collects latest active materials & deleted IDs from SATU HW sources
   * and pushes an updated knowledge snapshot to GPT HW backend when authorized as Admin.
   */
  async syncKnowledgeIndex(user?: User | null, authToken?: string | null) {
    try {
      if (user && !gptConversationService.hasSessionForUser(user.id)) {
        await gptConversationService.initSession(user, authToken || null);
      }

      const allMateri = await sheetsService.getMateri('semua').catch(() => []);
      let deletedIds: string[] = [];
      try {
        const rawDeleted = localStorage.getItem('hw_deleted_materi_ids');
        if (rawDeleted) {
          const parsed = JSON.parse(rawDeleted);
          if (Array.isArray(parsed)) deletedIds = parsed.map(String);
        }
      } catch {}

      return await gptConversationService.syncAdminKnowledge({
        materi: Array.isArray(allMateri) ? allMateri : [],
        deletedIds
      });
    } catch (err) {
      // Non-blocking fallback so normal material operations are never interrupted
      console.warn('[GPTKnowledgeService] Sync skipped/warning:', err);
      return null;
    }
  }
};
