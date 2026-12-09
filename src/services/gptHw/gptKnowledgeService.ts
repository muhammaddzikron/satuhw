import { sheetsService } from '../sheetsService';
import { gptConversationService } from './gptConversationService';
import { User } from '../../types';

export const GPTKnowledgeService = {
  /**
   * Collects latest active materials & deleted IDs from SATU HW sources
   * and pushes a compacted knowledge snapshot to GPT HW backend when authorized as Admin.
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

      let deletedContentIds: string[] = [];
      try {
        const rawSettings = localStorage.getItem('hw_settings');
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (Array.isArray(parsed?.deletedContentIds)) {
            deletedContentIds = parsed.deletedContentIds.map(String);
          }
        }
      } catch {}

      const mergedDeletedIds = Array.from(new Set([...deletedIds, ...deletedContentIds]));
      const deletedSet = new Set(mergedDeletedIds);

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
          active: String(c.field6 || c.status || 'active').toLowerCase() !== 'inactive',
          createdAt: String(c.createdAt || new Date().toISOString()),
          updatedAt: String(c.updatedAt || new Date().toISOString())
        }));

      const mergedCustomMap = new Map<string, any>();
      const mergeByTimestamp = (item: any) => {
        if (!item?.id || deletedSet.has(String(item.id))) return;
        const id = String(item.id);
        const prev = mergedCustomMap.get(id);
        if (!prev) {
          mergedCustomMap.set(id, item);
          return;
        }
        const prevTs = prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
        const nextTs = item.updatedAt ? new Date(item.updatedAt).getTime() : 0;
        if (nextTs >= prevTs) {
          mergedCustomMap.set(id, item);
        }
      };

      sheetCustom.forEach(mergeByTimestamp);
      localCustom.forEach(mergeByTimestamp);

      // Compact materi payload (strip heavy coverImage / base64 fields to keep sync fast)
      const compactMateri = (Array.isArray(allMateri) ? allMateri : []).map((m: any) => ({
        id: m.id,
        judul: m.judul,
        konten: typeof m.konten === 'string' ? m.konten.slice(0, 12000) : '',
        kategori: m.kategori,
        kategoriMateri: m.kategoriMateri,
        pemateri: m.pemateri,
        orgCode: m.orgCode,
        driveUrl: m.driveUrl,
        linkExternal: m.linkExternal,
        tanggal: m.tanggal,
        status: m.status,
        source: m.source
      }));

      return await gptConversationService.syncAdminKnowledge({
        materi: compactMateri,
        deletedIds: mergedDeletedIds,
        customMateri: Array.from(mergedCustomMap.values())
      });
    } catch (err) {
      // Non-blocking fallback so normal material operations are never interrupted
      console.warn('[GPTKnowledgeService] Sync skipped/warning:', err);
      return null;
    }
  }
};
