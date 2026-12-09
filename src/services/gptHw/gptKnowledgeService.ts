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
      if (user && !gptConversationService.hasSessionForUser(user.id, user.email)) {
        await gptConversationService.initSession(user, authToken || null);
      }

      const [allMateri, remoteCustomContents] = await Promise.all([
        sheetsService.getMateri('semua').catch(() => []),
        sheetsService.getContents('gpt_khusus').catch(() => [])
      ]);
      let deletedIds: string[] = [];
      try {
        const rawDeleted = localStorage.getItem('hw_deleted_materi_ids');
        if (rawDeleted) {
          const parsed = JSON.parse(rawDeleted);
          if (Array.isArray(parsed)) deletedIds = parsed.map(String);
        }
      } catch {}

      let localCustom: any[] = [];
      try {
        const rawCustom = localStorage.getItem('hw_gpt_custom_materi');
        if (rawCustom) {
          const parsed = JSON.parse(rawCustom);
          if (Array.isArray(parsed)) localCustom = parsed;
        }
      } catch {}

      const sheetCustom = (Array.isArray(remoteCustomContents) ? remoteCustomContents : [])
        .filter((c: any) => c && (c.field1 || c.judul) && (c.field2 || c.konten))
        .map((c: any) => ({
          id: String(c.id),
          judul: String(c.field1 || c.judul),
          konten: String(c.field2 || c.konten),
          kategori: String(c.field3 || c.kategori || 'umum'),
          pemateri: String(c.field4 || c.pemateri || ''),
          referensiUrl: String(c.field5 || c.referensiUrl || ''),
          active: String(c.field6 || c.status || 'active').toLowerCase() !== 'inactive'
        }));

      const mergedCustomMap = new Map<string, any>();
      [...sheetCustom, ...localCustom].forEach((item) => {
        if (item?.id) mergedCustomMap.set(String(item.id), item);
      });

      return await gptConversationService.syncAdminKnowledge({
        materi: Array.isArray(allMateri) ? allMateri : [],
        deletedIds,
        customMateri: Array.from(mergedCustomMap.values())
      });
    } catch (err) {
      // Non-blocking fallback so normal material operations are never interrupted
      console.warn('[GPTKnowledgeService] Sync skipped/warning:', err);
      return null;
    }
  }
};
