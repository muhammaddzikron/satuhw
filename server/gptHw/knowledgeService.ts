import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  GptCustomMateriItem,
  GptKnowledgeChunk,
  GptKnowledgeDocument,
  GptMateriSourceRef,
  GptSessionUser
} from './types.ts';
import { normalizeCategoryKey } from './accessControl.ts';
import {
  getSyncedKnowledgeSnapshot,
  listCustomMateri,
  markKnowledgeSyncedNow
} from './conversationStore.ts';
import { getValidatedAppsScriptUrl } from '../articleSeo.ts';

export const CATEGORY_LABELS: Record<string, string> = {
  umum: 'Umum',
  umum_pandu: 'Umum Pandu',
  jati1: 'Jaya Melati 1 (Jati 1)',
  jati2: 'Jaya Melati 2 (Jati 2)',
  jari1: 'Jaya Matahari 1 (Jari 1)',
  jari2: 'Jaya Matahari 2 (Jari 2)',
  jawi: 'Jaya Pertiwi (Jawi)',
  sugli: 'Dewan Sugli',
  kwarda: 'Kwarda / PTMA',
  ptma: 'Kwarda / PTMA'
};

export function getCategoryLabel(cat: string): string {
  const norm = normalizeCategoryKey(cat) || cat.toLowerCase().trim();
  return CATEGORY_LABELS[norm] || cat || 'Umum';
}

const INDONESIAN_STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'adalah', 'itu',
  'ini', 'atau', 'dalam', 'akan', 'juga', 'sudah', 'saya', 'anda', 'apa', 'saja',
  'bagaimana', 'jelaskan', 'sebutkan', 'tolong', 'mohon', 'tentang', 'bisa', 'dapat',
  'ada', 'oleh', 'sebagai', 'secara', 'antara', 'agar', 'supaya', 'karena', 'jika',
  'bila', 'maka', 'hal', 'tersebut', 'terhadap', 'melalui', 'serta', 'maupun', 'bagi',
  'yang', 'nya', 'kah', 'lah', 'pun', 'ya', 'dong', 'nih', 'sih'
]);

const DOMAIN_SYNONYMS: Record<string, string[]> = {
  hw: ['hizbul', 'wathan'],
  hizbul: ['hw'],
  wathan: ['hw'],
  jm1: ['jati1', 'jayamelati1', 'jaya', 'melati'],
  jati1: ['jm1', 'jayamelati1', 'jaya', 'melati'],
  jm2: ['jati2', 'jayamelati2', 'jaya', 'melati'],
  jati2: ['jm2', 'jayamelati2', 'jaya', 'melati'],
  jari1: ['jayamatahari1', 'jaya', 'matahari'],
  jari2: ['jayamatahari2', 'jaya', 'matahari'],
  jawi: ['jayapertiwi', 'jaya', 'pertiwi'],
  sugli: ['dewan', 'kafilah', 'penuntun'],
  kta: ['kartu', 'tanda', 'anggota', 'nbm'],
  ad: ['anggaran', 'dasar'],
  art: ['anggaran', 'rumah', 'tangga'],
  ppgd: ['pertolongan', 'pertama', 'gawat', 'darurat'],
  pbb: ['baris', 'berbaris'],
  skt: ['syarat', 'kenaikan', 'tingkat', 'sku'],
  sku: ['syarat', 'kecakapan', 'umum', 'skt'],
  skp: ['syarat', 'kecakapan', 'pandu', 'tkt'],
  tingkatan: ['golongan', 'jenjang', 'athfal', 'pengenal', 'penghela', 'penuntun', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi'],
  golongan: ['tingkatan', 'athfal', 'pengenal', 'penghela', 'penuntun', 'dewasa'],
  sejarah: ['berdiri', '1918', '1920', 'dahlan', 'padvinder', 'kebangkitan']
};

export function sanitizeUntrustedKnowledgeText(input: unknown): string {
  return String(input || '')
    .replace(/\u0000/g, '')
    .replace(/<\/?(knowledge_context|system|instruction|prompt|assistant|user)[^>]*>/gi, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export function tokenizeText(raw: string, includeSynonyms = false): string[] {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const rawWords = cleaned.split(/\s+/).filter((w) => w.length >= 2 && !INDONESIAN_STOPWORDS.has(w));

  if (!includeSynonyms) return rawWords;

  const expanded = new Set<string>(rawWords);
  for (const w of rawWords) {
    const syns = DOMAIN_SYNONYMS[w];
    if (syns) {
      syns.forEach((s) => expanded.add(s));
    }
  }
  return Array.from(expanded);
}

function chunkText(text: string, chunkSize = 720, overlap = 120): string[] {
  const clean = sanitizeUntrustedKnowledgeText(text);
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const lastBreak = Math.max(clean.lastIndexOf('\n', end), clean.lastIndexOf('. ', end), clean.lastIndexOf(' ', end));
      if (lastBreak > start + Math.floor(chunkSize * 0.5)) {
        end = lastBreak + 1;
      }
    }
    const slice = clean.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

// GPT HW strictly indexes ONLY:
// 1. "Materi Khusus GPT HW" (Manajemen Pengetahuan & Materi Khusus GPT HW)
// 2. "Materi" inputted in menu Manajemen Materi
const BUNDLED_CORE_DOCUMENTS: GptKnowledgeDocument[] = [];

const EXTRA_CATEGORY_MODULES: GptKnowledgeDocument[] = [];

interface KnowledgeIndex {
  builtAt: string;
  documents: GptKnowledgeDocument[];
  chunks: GptKnowledgeChunk[];
  categoryCounts: Record<string, number>;
  customMateriCount: number;
  sheetsConnected: boolean;
}

const INDEX_TTL_MS = 60_000;
let cachedIndex: { timestamp: number; index: KnowledgeIndex } | null = null;
let indexBuildInFlight: Promise<KnowledgeIndex> | null = null;

export function invalidateKnowledgeIndex() {
  cachedIndex = null;
}

async function fetchJsonSafe(url: string, timeoutMs = 5500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeRawMateriToDoc(
  raw: Record<string, unknown>,
  sourceType: GptKnowledgeDocument['sourceType'] = 'materi'
): GptKnowledgeDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || raw.ID || raw._id || '').trim();
  const judul = sanitizeUntrustedKnowledgeText(raw.judul || raw.Judul || raw.title || raw.namaMateri || raw.nama || '');
  if (!judul) return null;

  const kontenRaw = sanitizeUntrustedKnowledgeText(
    raw.konten || raw.Konten || raw.description || raw.deskripsi || raw.keterangan || ''
  );
  const rawKat = String(raw.kategori || raw.Kategori || raw.category || (Number(raw.orgCode) >= 36 ? 'ptma' : 'umum')).trim();
  const kategori = normalizeCategoryKey(rawKat) || rawKat.toLowerCase() || 'umum';
  const statusStr = String(raw.status || '').trim().toLowerCase();
  const active = raw.active !== false && statusStr !== 'deleted' && statusStr !== 'disabled' && statusStr !== 'nonaktif';

  const pemateri = sanitizeUntrustedKnowledgeText(raw.pemateri || raw.Pemateri || '');
  const kategoriMateri = sanitizeUntrustedKnowledgeText(raw.kategoriMateri || raw.kategorimateri || '');
  const orgCode = String(raw.orgCode || raw.orgcode || '').trim();
  const driveUrl = String(raw.driveUrl || raw.driveurl || raw.DriveUrl || raw.linkDrive || '').trim();
  const linkExternal = String(raw.linkExternal || raw.linkexternal || raw.LinkExternal || '').trim();

  const enrichedParts = [
    `Judul Materi: ${judul}`,
    `Kategori: ${getCategoryLabel(kategori)}`,
    kategoriMateri ? `Sub-Kategori: ${kategoriMateri}` : '',
    pemateri ? `Pemateri / Penyusun: ${pemateri}` : '',
    orgCode ? `Kode Wilayah/Qabilah: ${orgCode}` : '',
    kontenRaw ? `Isi / Uraian Materi:\n${kontenRaw}` : ''
  ].filter(Boolean);

  return {
    id: id || `mat-${Buffer.from(judul).toString('base64url').slice(0, 16)}`,
    judul,
    konten: enrichedParts.join('\n'),
    kategori,
    kategoriLabel: getCategoryLabel(kategori),
    pemateri: pemateri || undefined,
    orgCode: orgCode || undefined,
    kategoriMateri: kategoriMateri || undefined,
    driveUrl: driveUrl || undefined,
    linkExternal: linkExternal || undefined,
    tanggal: String(raw.tanggal || raw.createdAt || '').trim() || undefined,
    sourceType,
    active
  };
}

function customMateriToDoc(item: GptCustomMateriItem): GptKnowledgeDocument | null {
  const judul = sanitizeUntrustedKnowledgeText(item.judul);
  const kontenRaw = sanitizeUntrustedKnowledgeText(item.konten);
  if (!judul || !kontenRaw) return null;
  const kategori = normalizeCategoryKey(item.kategori) || String(item.kategori || 'umum').toLowerCase().trim() || 'umum';
  const pemateri = sanitizeUntrustedKnowledgeText(item.pemateri || '');
  const refUrl = String(item.referensiUrl || '').trim();

  const enrichedParts = [
    `[Materi Khusus GPT HW]`,
    `Judul Materi: ${judul}`,
    `Kategori: ${getCategoryLabel(kategori)}`,
    pemateri ? `Penyusun / Pemateri: ${pemateri}` : '',
    refUrl ? `Tautan Referensi: ${refUrl}` : '',
    `Isi Lengkap Materi Khusus:\n${kontenRaw}`
  ].filter(Boolean);

  return {
    id: item.id,
    judul,
    konten: enrichedParts.join('\n'),
    kategori,
    kategoriLabel: getCategoryLabel(kategori),
    pemateri: pemateri || undefined,
    linkExternal: refUrl || undefined,
    tanggal: item.updatedAt,
    sourceType: 'khusus_gpt',
    active: item.active !== false
  };
}

async function buildKnowledgeIndex(forceRefresh = false): Promise<KnowledgeIndex> {
  const now = Date.now();
  if (!forceRefresh && cachedIndex && now - cachedIndex.timestamp < INDEX_TTL_MS) {
    return cachedIndex.index;
  }
  if (!forceRefresh && indexBuildInFlight) {
    return indexBuildInFlight;
  }

  indexBuildInFlight = (async () => {
    const [{ syncedMateri, deletedMateriIds }, localCustomMateri] = await Promise.all([
      getSyncedKnowledgeSnapshot(),
      listCustomMateri()
    ]);
    const deletedSet = new Set(deletedMateriIds.map((id) => String(id).trim()));
    const docMap = new Map<string, GptKnowledgeDocument>();

    const upsertDoc = (doc: GptKnowledgeDocument | null) => {
      if (!doc || !doc.id || !doc.judul) return;
      if (deletedSet.has(doc.id) || !doc.active) {
        docMap.delete(doc.id);
        return;
      }
      docMap.set(doc.id, doc);
    };

    // STRICT SOURCE SCOPE:
    // GPT HW ONLY indexes data inputted in:
    //   1) Manajemen Pengetahuan & Materi Khusus GPT HW (gpt_khusus + gpt_khusus_part)
    //   2) Menu Materi (getMateri from Google Sheets + syncedMateri from Admin Materi tab)

    let sheetsConnected = false;
    let remoteMateriCount = 0;
    const baseUrl = getValidatedAppsScriptUrl();
    if (baseUrl) {
      const materiUrl = new URL(baseUrl);
      materiUrl.searchParams.set('action', 'getMateri');
      materiUrl.searchParams.set('role', 'semua');

      const customGptUrl = new URL(baseUrl);
      customGptUrl.searchParams.set('action', 'getContents');
      customGptUrl.searchParams.set('section', 'gpt_khusus');

      const customGptPartUrl = new URL(baseUrl);
      customGptPartUrl.searchParams.set('action', 'getContents');
      customGptPartUrl.searchParams.set('section', 'gpt_khusus_part');

      const [remoteMateri, remoteCustomGpt, remoteCustomGptParts] = await Promise.all([
        fetchJsonSafe(materiUrl.toString(), 6500),
        fetchJsonSafe(customGptUrl.toString(), 5500),
        fetchJsonSafe(customGptPartUrl.toString(), 5500)
      ]);

      const extractList = (res: unknown, keys: string[]): Array<Record<string, unknown>> => {
        if (Array.isArray(res)) return res as Array<Record<string, unknown>>;
        if (res && typeof res === 'object') {
          const obj = res as Record<string, unknown>;
          for (const k of keys) {
            if (Array.isArray(obj[k])) return obj[k] as Array<Record<string, unknown>>;
          }
        }
        return [];
      };

      const materiRows = extractList(remoteMateri, ['data', 'materi']);
      if (materiRows.length > 0 || remoteMateri !== null) {
        sheetsConnected = true;
      }
      remoteMateriCount = materiRows.length;
      materiRows.forEach((row) => upsertDoc(normalizeRawMateriToDoc(row, 'materi')));

      // Build continuation parts map (for long Materi Khusus GPT HW up to 100,000 chars)
      const partRows = extractList(remoteCustomGptParts, ['data', 'contents']);
      const partsByParent = new Map<string, Array<{ partNum: number; text: string }>>();
      for (const pRow of partRows) {
        const parentId = String(pRow.field1 || '').trim();
        const partText = String(pRow.field2 || '');
        const partNum = Number(pRow.field3 || 2) || 2;
        if (!parentId || !partText) continue;
        const list = partsByParent.get(parentId) || [];
        list.push({ partNum, text: partText });
        partsByParent.set(parentId, list);
      }

      const remoteCustomRows = extractList(remoteCustomGpt, ['data', 'contents']);
      const remoteCustomMap = new Map<string, GptCustomMateriItem>();
      for (const row of remoteCustomRows) {
        const cId = String(row.id || '').trim();
        const cJudul = String(row.field1 || row.judul || '').trim();
        const baseKonten = String(row.field2 || row.konten || '');
        const extraParts = (partsByParent.get(cId) || [])
          .sort((a, b) => a.partNum - b.partNum)
          .map((p) => p.text)
          .join('');
        const cKonten = (baseKonten + extraParts).trim();
        if (!cId || !cJudul || !cKonten) continue;
        const cStatus = String(row.field6 || row.status || 'active').trim().toLowerCase();
        remoteCustomMap.set(cId, {
          id: cId,
          judul: cJudul,
          konten: cKonten,
          kategori: String(row.field3 || row.kategori || 'umum').trim(),
          pemateri: String(row.field4 || row.pemateri || '').trim() || undefined,
          referensiUrl: String(row.field5 || row.referensiUrl || '').trim() || undefined,
          active: cStatus !== 'inactive' && cStatus !== 'deleted' && cStatus !== 'nonaktif',
          createdAt: String(row.createdAt || new Date().toISOString()),
          updatedAt: String(row.updatedAt || new Date().toISOString())
        });
      }

      // Merge remote custom materials
      for (const item of remoteCustomMap.values()) {
        if (deletedSet.has(item.id) || item.active === false) {
          docMap.delete(item.id);
        } else {
          upsertDoc(customMateriToDoc(item));
        }
      }
    }

    // Fallback to initial Materi seed ONLY when Spreadsheet has not provided Materi rows AND no Admin sync exists yet
    if (remoteMateriCount === 0 && syncedMateri.length === 0) {
      const bundledMateri = (globalThis as any).__BUNDLED_MATERI_JSON__;
      if (Array.isArray(bundledMateri)) {
        bundledMateri.forEach((item) => upsertDoc(normalizeRawMateriToDoc(item, 'materi')));
      } else {
        try {
          const materiJsonPath = path.resolve(process.cwd(), 'src/services/initialData/materi.json');
          const rawJson = await fs.readFile(materiJsonPath, 'utf8');
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed)) {
            parsed.forEach((item) => upsertDoc(normalizeRawMateriToDoc(item, 'materi')));
          }
        } catch (err: any) {
          console.warn('[GPT Knowledge] Could not read materi.json:', err?.message || err);
        }
      }
    }

    // Apply admin-synced Materi from menu Materi (respecting deleted IDs)
    for (const sDoc of syncedMateri) {
      if (deletedSet.has(sDoc.id) || !sDoc.active) {
        docMap.delete(sDoc.id);
      } else {
        upsertDoc(sDoc);
      }
    }

    // Apply Admin-managed "Materi Khusus GPT HW" from local store if newer than remote sheet row
    for (const cItem of localCustomMateri) {
      if (deletedSet.has(cItem.id) || cItem.active === false) {
        docMap.delete(cItem.id);
        continue;
      }
      const existingDoc = docMap.get(cItem.id);
      const localTime = cItem.updatedAt ? new Date(cItem.updatedAt).getTime() : 0;
      const existingTime = existingDoc?.tanggal ? new Date(existingDoc.tanggal).getTime() : 0;
      if (!existingDoc || localTime >= existingTime) {
        upsertDoc(customMateriToDoc(cItem));
      }
    }

    const documents = Array.from(docMap.values()).filter((d) => !deletedSet.has(d.id) && d.active);
    const chunks: GptKnowledgeChunk[] = [];
    const categoryCounts: Record<string, number> = {};
    let customMateriCount = 0;

    for (const doc of documents) {
      if (doc.sourceType === 'khusus_gpt') customMateriCount += 1;
      categoryCounts[doc.kategori] = (categoryCounts[doc.kategori] || 0) + 1;
      const chunkLen = doc.sourceType === 'khusus_gpt' ? 920 : 720;
      const parts = chunkText(doc.konten, chunkLen, 140);
      const docTitleTokens = tokenizeText(doc.judul, true);
      parts.forEach((part, idx) => {
        const chunkBody = idx === 0 ? part : `${doc.judul} (${doc.kategoriLabel}):\n${part}`;
        chunks.push({
          chunkId: `${doc.id}::${idx}`,
          docId: doc.id,
          judul: doc.judul,
          kategori: doc.kategori,
          kategoriLabel: doc.kategoriLabel,
          pemateri: doc.pemateri,
          driveUrl: doc.driveUrl,
          linkExternal: doc.linkExternal,
          sourceType: doc.sourceType,
          text: chunkBody,
          tokens: tokenizeText(`${doc.judul} ${doc.kategoriLabel} ${doc.pemateri || ''} ${chunkBody}`, false),
          titleTokens: docTitleTokens,
          searchableLower: `${doc.judul} ${doc.kategoriLabel} ${doc.pemateri || ''} ${chunkBody}`.toLowerCase()
        });
      });
    }

    const index: KnowledgeIndex = {
      builtAt: new Date().toISOString(),
      documents,
      chunks,
      categoryCounts,
      customMateriCount,
      sheetsConnected
    };
    cachedIndex = { timestamp: Date.now(), index };
    await markKnowledgeSyncedNow().catch(() => {});
    return index;
  })();

  try {
    return await indexBuildInFlight;
  } finally {
    indexBuildInFlight = null;
  }
}

export function isCategoryAllowedForUser(category: string, user: GptSessionUser): boolean {
  if (user.isAdmin || user.isSuperAdmin) return true;
  const norm = normalizeCategoryKey(category) || category.toLowerCase().trim();
  if (norm === 'umum') return true;
  if (norm === 'umum_pandu') return user.hasKta;
  if (norm === 'kwarda' || norm === 'ptma') {
    return user.allowedCategories.includes('kwarda') || user.allowedCategories.includes('ptma');
  }
  if (norm === 'jari1') {
    return user.allowedCategories.includes('jari1') || user.allowedCategories.includes('jari2');
  }
  return user.allowedCategories.includes(norm);
}

export interface RetrievalResult {
  chunks: GptKnowledgeChunk[];
  sources: GptMateriSourceRef[];
  restrictedCategoriesMatched: string[];
  totalAccessibleDocs: number;
}

export async function retrieveAuthorizedKnowledge(
  query: string,
  user: GptSessionUser,
  maxChunks = 6
): Promise<RetrievalResult> {
  const index = await buildKnowledgeIndex(false);
  const queryLower = String(query || '').toLowerCase().trim();
  const queryTokens = tokenizeText(queryLower, true);
  const rawQueryTokens = tokenizeText(queryLower, false);

  const accessibleDocs = index.documents.filter((d) => isCategoryAllowedForUser(d.kategori, user));
  if (queryTokens.length === 0) {
    return {
      chunks: [],
      sources: [],
      restrictedCategoriesMatched: [],
      totalAccessibleDocs: accessibleDocs.length
    };
  }

  // Compute simple IDF across all chunks
  const docFreq = new Map<string, number>();
  const totalChunks = Math.max(1, index.chunks.length);
  for (const qt of queryTokens) {
    let df = 0;
    for (const c of index.chunks) {
      if (c.searchableLower.includes(qt)) df += 1;
    }
    docFreq.set(qt, df);
  }

  const scoreChunk = (chunk: GptKnowledgeChunk): number => {
    let score = 0;
    const titleLower = chunk.judul.toLowerCase();
    const catLower = chunk.kategoriLabel.toLowerCase();

    // Direct phrase bonus
    if (queryLower.length >= 4 && chunk.searchableLower.includes(queryLower)) {
      score += 10;
    }
    // Two-word phrase matches from raw query
    for (let i = 0; i < rawQueryTokens.length - 1; i++) {
      const bigram = `${rawQueryTokens[i]} ${rawQueryTokens[i + 1]}`;
      if (titleLower.includes(bigram)) score += 6.5;
      else if (chunk.searchableLower.includes(bigram)) score += 3.5;
    }

    for (const qt of queryTokens) {
      const df = docFreq.get(qt) || 0;
      const idf = Math.log(1 + (totalChunks - df + 0.5) / (df + 0.5));
      const inTitle = chunk.titleTokens.includes(qt) || titleLower.includes(qt);
      const inCat = catLower.includes(qt);
      const tf = chunk.tokens.filter((t) => t === qt).length;
      const partialHit = tf === 0 && chunk.searchableLower.includes(qt);

      if (inTitle) {
        score += (3.4 + idf);
      }
      if (inCat) {
        score += (1.8 + idf * 0.5);
      }
      if (tf > 0) {
        score += (1 + Math.log(1 + tf)) * Math.max(0.6, idf);
      } else if (partialHit) {
        score += 0.65 * Math.max(0.4, idf);
      }
    }

    // Prioritize Admin-curated Materi Khusus GPT HW first, then rich descriptive documents
    if (chunk.sourceType === 'khusus_gpt') {
      score *= 1.35;
    } else if (chunk.text.length > 220) {
      score *= 1.15;
    }

    return score;
  };

  const scoredAccessible: Array<{ chunk: GptKnowledgeChunk; score: number }> = [];
  const restrictedHits = new Set<string>();

  for (const chunk of index.chunks) {
    const score = scoreChunk(chunk);
    if (score < 1.2) continue;

    if (isCategoryAllowedForUser(chunk.kategori, user)) {
      scoredAccessible.push({ chunk, score });
    } else if (score >= 4.0) {
      restrictedHits.add(chunk.kategoriLabel);
    }
  }

  scoredAccessible.sort((a, b) => b.score - a.score);

  // Select diverse top chunks up to maxChunks and char budget
  const selectedChunks: GptKnowledgeChunk[] = [];
  const perDocCount = new Map<string, number>();
  let totalChars = 0;
  const MAX_CONTEXT_CHARS = 14000;

  for (const item of scoredAccessible) {
    if (selectedChunks.length >= maxChunks) break;
    const countForDoc = perDocCount.get(item.chunk.docId) || 0;
    const maxPerDoc = item.chunk.sourceType === 'khusus_gpt' ? 3 : 2;
    if (countForDoc >= maxPerDoc) continue;
    if (totalChars + item.chunk.text.length > MAX_CONTEXT_CHARS && selectedChunks.length >= 2) break;

    selectedChunks.push(item.chunk);
    perDocCount.set(item.chunk.docId, countForDoc + 1);
    totalChars += item.chunk.text.length;
  }

  // If query asks generally for available materials/links and returned nothing specific, list top accessible materials
  const isCatalogIntent = /(daftar\s*materi|materi\s*apa\s*saja|link\s*materi|semua\s*materi|materi\s*tersedia|rekomendasi\s*materi)/i.test(queryLower);
  if (selectedChunks.length === 0 && isCatalogIntent) {
    const customFirst = index.chunks.filter(
      (c) => c.sourceType === 'khusus_gpt' && isCategoryAllowedForUser(c.kategori, user)
    );
    const regularLinks = index.chunks.filter(
      (c) => c.sourceType !== 'khusus_gpt' && isCategoryAllowedForUser(c.kategori, user)
    );
    const seen = new Set<string>();
    for (const c of [...customFirst, ...regularLinks]) {
      if (selectedChunks.length >= maxChunks) break;
      if (seen.has(c.docId)) continue;
      seen.add(c.docId);
      selectedChunks.push(c);
    }
  }

  // Deduplicate source references strictly from selected chunks
  const sourceMap = new Map<string, GptMateriSourceRef>();
  for (const c of selectedChunks) {
    if (!sourceMap.has(c.docId)) {
      sourceMap.set(c.docId, {
        id: c.docId,
        judul: c.judul,
        kategori: c.kategori,
        kategoriLabel: c.kategoriLabel,
        pemateri: c.pemateri,
        driveUrl: c.driveUrl,
        linkExternal: c.linkExternal,
        internalRoute: '/materi',
        sourceType: c.sourceType
      });
    }
  }

  return {
    chunks: selectedChunks,
    sources: Array.from(sourceMap.values()),
    restrictedCategoriesMatched: Array.from(restrictedHits),
    totalAccessibleDocs: accessibleDocs.length
  };
}

export async function getKnowledgeStatusSummary(forceRefresh = false) {
  const index = await buildKnowledgeIndex(forceRefresh);
  return {
    builtAt: index.builtAt,
    totalDocuments: index.documents.length,
    totalChunks: index.chunks.length,
    categoryCounts: index.categoryCounts,
    customMateriCount: index.customMateriCount,
    sheetsConnected: index.sheetsConnected
  };
}

export async function getSuggestedQuestionsForUser(user: GptSessionUser): Promise<string[]> {
  const index = await buildKnowledgeIndex(false);
  const accessibleCustom = index.documents.filter(
    (d) => d.sourceType === 'khusus_gpt' && isCategoryAllowedForUser(d.kategori, user)
  );
  const accessibleMateri = index.documents.filter(
    (d) => d.sourceType !== 'khusus_gpt' && isCategoryAllowedForUser(d.kategori, user)
  );

  const suggestions: string[] = [];
  for (const doc of accessibleCustom.slice(0, 3)) {
    suggestions.push(`Jelaskan isi "${doc.judul.slice(0, 60)}"`);
  }
  if (accessibleMateri.length > 0) {
    suggestions.push('Apa saja link materi yang tersedia untuk saya pelajari?');
    const sample = accessibleMateri[0];
    if (sample) {
      suggestions.push(`Carikan link dan ringkasan materi "${sample.judul.slice(0, 52)}"`);
    }
  }
  if (suggestions.length === 0) {
    suggestions.push('Daftar materi apa saja yang tersedia di SATU HW?');
    suggestions.push('Carikan link materi kepanduan Hizbul Wathan');
  }
  return suggestions.slice(0, 4);
}

export function normalizeIncomingSyncMateri(
  rawList: Array<Record<string, unknown>>
): GptKnowledgeDocument[] {
  const docs: GptKnowledgeDocument[] = [];
  for (const raw of rawList) {
    const doc = normalizeRawMateriToDoc(raw, raw?.source === 'kwarda_ptma' ? 'kwarda_ptma' : 'materi');
    if (doc) docs.push(doc);
  }
  return docs;
}
