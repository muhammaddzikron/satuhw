import { sheetsService } from '../sheetsService';
import { articleService } from '../articleService';
import { gptConversationService } from './gptConversationService';
import { User } from '../../types';

export const GPT_CUSTOM_MATERI_MAX_CHARS = 100000;
export const GPT_SHEET_PART_CHUNK_SIZE = 42000;

export function stitchCustomMateriFromSheetRows(
  mainRows: any[],
  partRows: any[]
): Array<{
  id: string;
  judul: string;
  konten: string;
  kategori: string;
  pemateri?: string;
  referensiUrl?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}> {
  const partsByParent = new Map<string, Array<{ partNum: number; text: string }>>();
  (Array.isArray(partRows) ? partRows : []).forEach((p: any) => {
    const parentId = String(p?.field1 || '').trim();
    const text = String(p?.field2 || '');
    const partNum = Number(p?.field3 || 2) || 2;
    if (!parentId || !text) return;
    const list = partsByParent.get(parentId) || [];
    list.push({ partNum, text });
    partsByParent.set(parentId, list);
  });

  return (Array.isArray(mainRows) ? mainRows : [])
    .filter((c: any) => c && (c.field1 || c.judul) && (c.field2 || c.konten))
    .map((c: any) => {
      const id = String(c.id);
      const baseText = String(c.field2 || c.konten || '');
      const extraText = (partsByParent.get(id) || [])
        .sort((a, b) => a.partNum - b.partNum)
        .map((p) => p.text)
        .join('');
      return {
        id,
        judul: String(c.field1 || c.judul),
        konten: (baseText + extraText).slice(0, GPT_CUSTOM_MATERI_MAX_CHARS),
        kategori: String(c.field3 || c.kategori || 'umum'),
        pemateri: String(c.field4 || c.pemateri || '') || undefined,
        referensiUrl: String(c.field5 || c.referensiUrl || '') || undefined,
        active: String(c.field6 || c.status || 'active').toLowerCase() !== 'inactive',
        createdAt: String(c.createdAt || new Date().toISOString()),
        updatedAt: String(c.updatedAt || new Date().toISOString())
      };
    });
}

export async function saveCustomMateriToSheets(
  item: {
    id: string;
    judul: string;
    konten: string;
    kategori: string;
    pemateri?: string;
    referensiUrl?: string;
    active: boolean;
    updatedAt: string;
  },
  previousKontenLength = 0
): Promise<{ spreadsheetSynced: boolean }> {
  const fullText = String(item.konten || '').slice(0, GPT_CUSTOM_MATERI_MAX_CHARS);
  const part1 = fullText.slice(0, GPT_SHEET_PART_CHUNK_SIZE);
  const part2 = fullText.slice(GPT_SHEET_PART_CHUNK_SIZE, GPT_SHEET_PART_CHUNK_SIZE * 2);
  const part3 = fullText.slice(GPT_SHEET_PART_CHUNK_SIZE * 2, GPT_CUSTOM_MATERI_MAX_CHARS);

  const mainRes = await sheetsService.saveContent({
    id: item.id,
    section: 'gpt_khusus',
    type: 'article',
    field1: item.judul,
    field2: part1,
    field3: item.kategori,
    field4: item.pemateri || '',
    field5: item.referensiUrl || '',
    field6: item.active ? 'active' : 'inactive',
    updatedAt: item.updatedAt
  });

  let synced = Boolean(mainRes?.spreadsheetSynced);

  if (part2) {
    const p2Res = await sheetsService.saveContent({
      id: `${item.id}__part2`,
      section: 'gpt_khusus_part',
      type: 'article',
      field1: item.id,
      field2: part2,
      field3: '2',
      field4: '',
      field5: '',
      field6: item.active ? 'active' : 'inactive',
      updatedAt: item.updatedAt
    });
    synced = synced && Boolean(p2Res?.spreadsheetSynced);
  } else if (previousKontenLength > GPT_SHEET_PART_CHUNK_SIZE) {
    await sheetsService.deleteContent(`${item.id}__part2`, { section: 'gpt_khusus_part' }).catch(() => {});
  }

  if (part3) {
    const p3Res = await sheetsService.saveContent({
      id: `${item.id}__part3`,
      section: 'gpt_khusus_part',
      type: 'article',
      field1: item.id,
      field2: part3,
      field3: '3',
      field4: '',
      field5: '',
      field6: item.active ? 'active' : 'inactive',
      updatedAt: item.updatedAt
    });
    synced = synced && Boolean(p3Res?.spreadsheetSynced);
  } else if (previousKontenLength > GPT_SHEET_PART_CHUNK_SIZE * 2) {
    await sheetsService.deleteContent(`${item.id}__part3`, { section: 'gpt_khusus_part' }).catch(() => {});
  }

  return { spreadsheetSynced: synced };
}

export async function deleteCustomMateriFromSheets(
  id: string,
  kontenLength = 0
): Promise<{ spreadsheetSynced: boolean }> {
  const mainRes = await sheetsService.deleteContent(id, { section: 'gpt_khusus' });
  if (kontenLength > GPT_SHEET_PART_CHUNK_SIZE) {
    await sheetsService.deleteContent(`${id}__part2`, { section: 'gpt_khusus_part' }).catch(() => {});
  }
  if (kontenLength > GPT_SHEET_PART_CHUNK_SIZE * 2) {
    await sheetsService.deleteContent(`${id}__part3`, { section: 'gpt_khusus_part' }).catch(() => {});
  }
  return { spreadsheetSynced: Boolean(mainRes?.spreadsheetSynced) };
}

export const GPTKnowledgeService = {
  /**
   * Collects latest active materials, published articles & deleted IDs from SATU HW sources
   * (Materi Khusus GPT HW + Menu Materi + Artikel & Berita) and pushes a compacted snapshot to GPT HW backend.
   */
  async syncKnowledgeIndex(user?: User | null, authToken?: string | null) {
    try {
      if (user && !gptConversationService.hasSessionForUser(user.id, user.email)) {
        await gptConversationService.initSession(user, authToken || null);
      }

      const [allMateri, remoteCustomContents, remoteCustomParts, publishedArticles] = await Promise.all([
        sheetsService.getMateri('semua').catch(() => []),
        sheetsService.getContents('gpt_khusus').catch(() => []),
        sheetsService.getContents('gpt_khusus_part').catch(() => []),
        articleService.getPublishedArticles(false).catch(() => [])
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

      const sheetCustom = stitchCustomMateriFromSheetRows(remoteCustomContents, remoteCustomParts);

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

      // Compact published articles payload (strictly published only; strip thumbnail/image data)
      const compactArticles = (Array.isArray(publishedArticles) ? publishedArticles : [])
        .filter((a: any) => a && a.status === 'published' && a.judul)
        .map((a: any) => ({
          id: a.id,
          judul: a.judul,
          slug: a.slug,
          cuplikan: typeof a.cuplikan === 'string' ? a.cuplikan.slice(0, 800) : '',
          isi_artikel: typeof a.isi_artikel === 'string' ? a.isi_artikel.slice(0, 24000) : '',
          status: 'published',
          tanggal_publikasi: a.tanggal_publikasi || a.tanggal_dibuat || '',
          created_by: a.created_by || 'Redaksi SATU HW'
        }));

      return await gptConversationService.syncAdminKnowledge({
        materi: compactMateri,
        deletedIds: mergedDeletedIds,
        customMateri: Array.from(mergedCustomMap.values()),
        articles: compactArticles
      });
    } catch (err) {
      // Non-blocking fallback so normal material operations are never interrupted
      console.warn('[GPTKnowledgeService] Sync skipped/warning:', err);
      return null;
    }
  }
};
