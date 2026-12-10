import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import type {
  GptChatMessage,
  GptConversationClassification,
  GptCustomMateriItem,
  GptKnowledgeChunk,
  GptKnowledgeDocument,
  GptMateriSourceRef,
  GptQueryAnalysis,
  GptQueryIntent,
  GptSessionUser
} from './types.ts';
import { normalizeCategoryKey } from './accessControl.ts';
import {
  getSyncedKnowledgeSnapshot,
  listCustomMateri,
  markKnowledgeSyncedNow
} from './conversationStore.ts';
import {
  fetchPublishedArticlesFromSheet,
  getValidatedAppsScriptUrl
} from '../articleSeo.ts';
import { getGoogleSearchCapabilityStatus } from './googleSearchService.ts';
import {
  PURE_SOCIAL_INTENTS,
  isPureSocialMessageHeuristic
} from './conversationIntent.ts';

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
  ptma: 'Kwarda / PTMA',
  artikel: 'Artikel & Berita'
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
  'nya', 'kah', 'lah', 'pun', 'ya', 'dong', 'nih', 'sih', 'dimaksud', 'merupakan',
  'yaitu', 'yakni', 'berapa', 'kapan', 'dimana', 'siapa', 'mengapa', 'kenapa'
]);

const DOMAIN_SYNONYMS: Record<string, string[]> = {
  hw: ['hizbul', 'wathan', 'kepanduan'],
  hizbul: ['hw', 'wathan'],
  wathan: ['hw', 'hizbul'],
  pengertian: ['definisi', 'jati', 'diri', 'sejarah', 'arti', 'makna'],
  definisi: ['pengertian', 'jati', 'diri', 'arti'],
  organisasi: ['ortom', 'muhammadiyah', 'qaidah', 'struktur', 'qabilah', 'kwarda'],
  tujuan: ['visi', 'misi', 'anggaran', 'dasar', 'ad', 'art', 'jati', 'diri'],
  janji: ['kode', 'kehormatan', 'undang', 'pandu', 'berjanji', 'sungguh', 'kewajiban', 'ad', 'art', 'tanfidz'],
  undang: ['kode', 'kehormatan', 'janji', 'pandu', 'dipercaya', 'setia', 'teguh', 'menolong', 'perdamaian', 'sopan', 'perwira', 'menyayangi', 'sabar', 'pemaaf', 'teliti', 'hemat', 'suci', 'ad', 'art', 'tanfidz'],
  uu: ['undang', 'kode', 'kehormatan', 'pandu', 'dipercaya', 'setia'],
  pendiri: ['sejarah', 'ahmad', 'dahlan', '1918', '1920', 'padvinder', 'muhammadiyah'],
  dahlan: ['ahmad', 'pendiri', 'sejarah', '1918', 'muhammadiyah'],
  sejarah: ['berdiri', '1918', '1920', 'dahlan', 'padvinder', 'kebangkitan', 'sk', '1999'],
  kebangkitan: ['sejarah', 'sk', '1999', 'muhammadiyah'],
  muktamar: ['tanfidz', 'keputusan', 'ad', 'art', '2023', '2016'],
  tanfidz: ['muktamar', 'keputusan', 'ad', 'art'],
  jm1: ['jati1', 'jayamelati1', 'jaya', 'melati'],
  jati1: ['jm1', 'jayamelati1', 'jaya', 'melati'],
  jm2: ['jati2', 'jayamelati2', 'jaya', 'melati'],
  jati2: ['jm2', 'jayamelati2', 'jaya', 'melati'],
  melati: ['jati1', 'jati2', 'jayamelati1', 'jayamelati2'],
  jari1: ['jayamatahari1', 'jaya', 'matahari'],
  jari2: ['jayamatahari2', 'jaya', 'matahari'],
  matahari: ['jari1', 'jari2', 'jayamatahari1', 'jayamatahari2'],
  jawi: ['jayapertiwi', 'jaya', 'pertiwi'],
  pertiwi: ['jawi', 'jayapertiwi'],
  sugli: ['dewan', 'kafilah', 'penuntun'],
  kta: ['kartu', 'tanda', 'anggota', 'nbm'],
  ad: ['anggaran', 'dasar', 'art'],
  art: ['anggaran', 'rumah', 'tangga', 'ad'],
  ppgd: ['pertolongan', 'pertama', 'gawat', 'darurat', 'kesehatan'],
  pbb: ['baris', 'berbaris', 'upacara'],
  skt: ['syarat', 'kenaikan', 'tingkat', 'sku', 'tkt'],
  sku: ['syarat', 'kecakapan', 'umum', 'skt'],
  skp: ['syarat', 'kecakapan', 'pandu', 'tkt'],
  tingkatan: ['golongan', 'jenjang', 'athfal', 'pengenal', 'penghela', 'penuntun', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi'],
  golongan: ['tingkatan', 'athfal', 'pengenal', 'penghela', 'penuntun', 'dewasa'],
  kode: ['kehormatan', 'janji', 'undang'],
  berita: ['artikel', 'kabar', 'kegiatan', 'liputan', 'terbaru', 'info'],
  artikel: ['berita', 'tulisan', 'kabar', 'liputan'],
  terbaru: ['terkini', 'berita', 'artikel', 'kegiatan', 'update']
};

// Generic short placeholder strings that exist in default materi.json (not substantive content)
const GENERIC_STUB_CONTENT_RE = /^(materi\s+umum|materi\s+jaya\s+melati\s*1\s+sesuai\s+kurikulum|materi\s*)$/i;

// Supplementary default modules matching SATU HW Manajemen Materi defaults (Jati 2, Jari, Jawi, Sugli, Kwarda, PTMA)
const SUPPLEMENTARY_DEFAULT_MATERI: Array<Record<string, unknown>> = [
  {
    id: 'mat-jati2-modul-1',
    judul: 'Kurikulum Lanjutan Jaya Melati 2: Dinamika Kelompok & Manajemen Konflik',
    konten: 'Modul pendalaman kepemimpinan pembina lanjutan, supervisi qabilah, fasilitasi dinamika kelompok, dan teknik resolusi konflik.',
    kategori: 'jati2',
    tanggal: '2025-01-15T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jati2-modul-2',
    judul: 'Kurikulum Jaya Melati 2: Desain Instruksional & Praktik Micro-Teaching',
    konten: 'Penyusunan kurikulum pelatihan kepanduan, silabus pembinaan satuan, dan teknik pengajaran kepanduan interaktif.',
    kategori: 'jati2',
    tanggal: '2025-01-16T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jari1-modul-1',
    judul: 'Buku Panduan Jaya Matahari 1: Kepemimpinan Dewan Pasukan & Regu Kerja',
    konten: 'Kajian metode kepanduan bagi remaja penuntun, dinamika regu kerja, etika kepemimpinan Pratama dan Pinru.',
    kategori: 'jari1',
    tanggal: '2025-01-18T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU'
  },
  {
    id: 'mat-jari1-modul-2',
    judul: 'Buku Panduan Jaya Matahari 1: Survival Lapangan, Peta Kompas & PPGD',
    konten: 'Navigasi darat, membaca peta pita, teknik survival alam terbuka, serta pertolongan pertama gawat darurat (PPGD).',
    kategori: 'jari1',
    tanggal: '2025-01-19T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU'
  },
  {
    id: 'mat-jari2-modul-1',
    judul: 'Kurikulum Jaya Matahari 2: Kepelatihan Kader Utama & Penggerak Qabilah',
    konten: 'Pembekalan kader instruktur muda Hizbul Wathan untuk penguatan qabilah berbasis sekolah dan pesantren Muhammadiyah.',
    kategori: 'jari2',
    tanggal: '2025-01-20T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jawi-modul-1',
    judul: 'Kurikulum Jaya Pertiwi: Pembinaan Khusus Kepanduan Putri Hizbul Wathan',
    konten: 'Panduan pembinaan kepanduan putri, etika keislaman, tata boga kepanduan, dan kepemimpinan kader putri Aisyiyah/HW.',
    kategori: 'jawi',
    tanggal: '2025-01-20T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-sugli-modul-1',
    judul: 'Petunjuk Teknis Dewan Sugli: Tata Kerja & Manajemen Kafilah Penuntun HW',
    konten: 'Pedoman penyelenggaraan dewan kerja penuntun (Dewan Sugli) tingkat Kwarda dan Kwarwil se-Jawa Tengah.',
    kategori: 'sugli',
    tanggal: '2025-01-20T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1bAvtgUjiSSbq5YYN9UYHQvW_JZZ6N78J'
  },
  {
    id: 'mat-kwarda-modul-1',
    judul: 'Pedoman Standarisasi Administrasi & Keorganisasian Kwarda HW se-Jawa Tengah',
    konten: 'Buku pedoman baku persuratan, pengarsipan berkas administrasi, akreditasi qabilah, dan koordinasi program kerja Kwartir Wilayah.',
    kategori: 'kwarda',
    tanggal: '2025-01-22T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1mR0e9iYJb0pT9_O1Qk8lq9f_SAMPLE'
  },
  {
    id: 'mat-ptma-modul-1',
    judul: 'Diktat Pembinaan Kepanduan HW di Perguruan Tinggi Muhammadiyah & Aisyiyah',
    konten: 'Panduan tata kelola Kafilah Penuntun di PTMA, integrasi Al-Islam Kemuhammadiyahan dan pengabdian masyarakat Pandu HW.',
    kategori: 'ptma',
    tanggal: '2025-01-25T00:00:00.000Z',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  }
];

export function sanitizeUntrustedKnowledgeText(input: unknown): string {
  return String(input || '')
    .replace(/\u0000/g, '')
    .replace(
      /<\/?(internal_knowledge_data|web_search_data|knowledge_context|conversation_history|system|instruction|prompt|assistant|user)[^>]*>/gi,
      ''
    )
    .replace(/\r\n/g, '\n')
    .trim();
}

export function htmlToCleanPlainText(html: unknown): string {
  const raw = String(html || '');
  if (!raw) return '';
  return sanitizeUntrustedKnowledgeText(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n')
      .replace(/<\s*li[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim()
  );
}

function computeSubstantiveLength(rawBody: string): number {
  const cleaned = String(rawBody || '').trim();
  if (!cleaned || GENERIC_STUB_CONTENT_RE.test(cleaned)) return 0;
  return cleaned.length;
}

export function tokenizeText(raw: string, includeSynonyms = false): string[] {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/jaya\s+melati\s*1/g, 'jati1 jaya melati 1')
    .replace(/jaya\s+melati\s*2/g, 'jati2 jaya melati 2')
    .replace(/jaya\s+matahari\s*1/g, 'jari1 jaya matahari 1')
    .replace(/jaya\s+matahari\s*2/g, 'jari2 jaya matahari 2')
    .replace(/jaya\s+pertiwi/g, 'jawi jaya pertiwi')
    .replace(/undang\s*[-–]\s*undang/g, 'undang undang')
    .replace(/ad\s*\/\s*art/g, 'ad art anggaran dasar anggaran rumah tangga')
    .replace(/[^a-z0-9\s]/g, ' ');

  const rawWords = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !INDONESIAN_STOPWORDS.has(w));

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

function chunkText(text: string, chunkSize = 850, overlap = 150): string[] {
  const clean = sanitizeUntrustedKnowledgeText(text);
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const lastBreak = Math.max(
        clean.lastIndexOf('\n\n', end),
        clean.lastIndexOf('\n', end),
        clean.lastIndexOf('. ', end),
        clean.lastIndexOf(' ', end)
      );
      if (lastBreak > start + Math.floor(chunkSize * 0.45)) {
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

function hashText(text: string): string {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);
}

/**
 * Analyzes user query intent and resolves follow-up pronouns using substantive conversation history
 * (ignoring intermediate pure social turns like "Terima kasih" or "Selamat pagi").
 */
export function analyzeUserQuery(
  question: string,
  history: GptChatMessage[] = [],
  classification?: GptConversationClassification
): GptQueryAnalysis {
  const originalQuery = String(question || '').trim();
  const lower = originalQuery.toLowerCase();

  const isQuizRequest = /(latihan\s*soal|buatkan\s*soal|contoh\s*soal|kuis|quiz|pre\s*test|post\s*test)/i.test(
    lower
  );
  const isCatalogIntent =
    /(daftar\s*materi|materi\s*apa\s*saja|apa\s*saja\s*materi|link\s*materi|semua\s*materi|materi\s*tersedia|rekomendasi\s*materi|kurikulum\s*jaya\s*melati)/i.test(
      lower
    );
  const needsLatestInfo =
    /(terbaru|terkini|berita|update|hari\s*ini|tahun\s*202[4-9]|muktamar\s*(ke-?4|terbaru|2023)|kegiatan\s*terbaru|perkembangan\s*terbaru|baru-?baru\s*ini)/i.test(
      lower
    );

  // Filter out pure social turns so context carries cleanly across e.g.:
  // "Apa itu Hizbul Wathan?" -> "Terima kasih" -> "Siapa pendirinya?"
  const substantiveUserMessages: GptChatMessage[] = [];
  const substantiveAssistantMessages: GptChatMessage[] = [];
  let lastUserWasSocial = false;
  for (const m of history) {
    if (m.role === 'user') {
      const isSocial = Boolean(
        (m.intent && PURE_SOCIAL_INTENTS.has(m.intent)) ||
          (!m.intent && isPureSocialMessageHeuristic(m.content))
      );
      lastUserWasSocial = isSocial;
      if (!isSocial) substantiveUserMessages.push(m);
    } else if (m.role === 'assistant') {
      const isSocial = Boolean(
        (m.intent && PURE_SOCIAL_INTENTS.has(m.intent)) || (!m.intent && lastUserWasSocial)
      );
      if (!isSocial) substantiveAssistantMessages.push(m);
    }
  }

  const hasSubstantiveHistory = substantiveUserMessages.length > 0;
  const followUpCueRe =
    /(\bitu\b|\btersebut\b|\bsebelumnya\b|\btadi\b|lebih\s*lanjut|lebih\s*detail|lanjutkan|jelaskan\s*lagi|uraikan\s*lagi|bagaimana\s*caranya|contohnya|maksudnya|poin\s*(ke|nomor|\d+)|bagian\s*(itu|tersebut|tadi)|materi\s*sebelumnya|siapa\s+pendirinya|kapan\s+berdirinya|apa\s+tujuannya|apa\s+syaratnya|apa\s+manfaatnya|bagaimana\s+sejarahnya|apa\s+contohnya)/i;
  const hasExplicitHwSubject =
    /(hizbul|wathan|\bhw\b|muhammadiyah|athfal|pengenal|penghela|penuntun|melati|matahari|pertiwi|sugli|qabilah|kwarda|janji|undang)/i.test(
      lower
    );
  const isPossessiveFollowUp =
    originalQuery.split(/\s+/).length <= 5 && /\b\w+nya\b/i.test(lower) && !hasExplicitHwSubject;

  const isShortPronounFollowUp =
    hasSubstantiveHistory &&
    (classification?.intent === 'FOLLOW_UP_QUESTION' ||
      followUpCueRe.test(lower) ||
      isPossessiveFollowUp ||
      (originalQuery.split(/\s+/).length <= 5 && !hasExplicitHwSubject));

  let effectiveQuery = originalQuery;
  if (isShortPronounFollowUp && hasSubstantiveHistory) {
    const recentUserContext = substantiveUserMessages
      .slice(-2)
      .map((m) => m.content)
      .join(' ');
    const lastAssistantSnippet = substantiveAssistantMessages
      .slice(-1)
      .map((m) => m.content.slice(0, 260))
      .join(' ');
    const contextTerms = tokenizeText(`${recentUserContext} ${lastAssistantSnippet}`, false).slice(
      0,
      12
    );
    if (contextTerms.length > 0) {
      effectiveQuery = `${originalQuery} ${contextTerms.join(' ')}`.trim();
    }
  }

  let intent: GptQueryIntent = 'general';
  if (isQuizRequest) {
    intent = 'quiz';
  } else if (/(perbedaan|bedanya|bandingkan|perbandingan|versus|\bvs\b)/i.test(lower)) {
    intent = 'comparison';
  } else if (needsLatestInfo) {
    intent = 'news';
  } else if (isCatalogIntent) {
    intent = 'catalog';
  } else if (/(sejarah|kapan\s*berdiri|asal\s*usul|kronologi|awal\s*mula|kebangkitan)/i.test(lower)) {
    intent = 'history';
  } else if (/(bagaimana\s*cara|langkah|prosedur|tata\s*cara|tahapan|syarat\s*dan\s*cara|proses)/i.test(lower)) {
    intent = 'procedure';
  } else if (
    /(apa\s*itu|pengertian|definisi|apa\s*yang\s*dimaksud|arti\s*dari|makna\s*dari|organisasi\s*apa)/i.test(
      lower
    )
  ) {
    intent = 'definition';
  } else if (
    /(lebih\s*lanjut|mendalam|lengkap|uraikan\s*secara|jelaskan\s*secara\s*rinci|pembahasan\s*lengkap)/i.test(
      lower
    )
  ) {
    intent = 'deep';
  } else if (/(siapa|apa\s*isi|apa\s*tujuan|berapa|sebutkan|butir)/i.test(lower)) {
    intent = 'factual';
  }

  return {
    originalQuery,
    effectiveQuery,
    intent,
    isFollowUp: isShortPronounFollowUp,
    needsLatestInfo,
    isCatalogIntent,
    isQuizRequest,
    conversationIntent: classification?.intent,
    socialPrefixType: classification?.socialPrefixType ?? null
  };
}

interface KnowledgeIndex {
  builtAt: string;
  documents: GptKnowledgeDocument[];
  chunks: GptKnowledgeChunk[];
  categoryCounts: Record<string, number>;
  customMateriCount: number;
  materiCount: number;
  articleCount: number;
  sheetsConnected: boolean;
}

const INDEX_TTL_MS = 60_000;
let cachedIndex: { timestamp: number; index: KnowledgeIndex } | null = null;
let indexBuildInFlight: Promise<KnowledgeIndex> | null = null;

// Semantic embedding cache keyed by `${chunkId}::${contentHash}`
const chunkEmbeddingCache = new Map<string, number[]>();
const MAX_EMBEDDING_CACHE_ENTRIES = 600;
let lastEmbeddingAttemptFailedAt = 0;

export function invalidateKnowledgeIndex() {
  cachedIndex = null;
}

function getEmbeddingGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Computes semantic similarity scores for candidate chunks using gemini-embedding-2
 * with content-hash caching so repeated queries are instant and quota-safe.
 */
async function computeSemanticScoresForChunks(
  query: string,
  candidateChunks: GptKnowledgeChunk[]
): Promise<Map<string, number> | null> {
  if (candidateChunks.length === 0) return null;
  // Back off for 2 minutes if embedding API recently errored
  if (Date.now() - lastEmbeddingAttemptFailedAt < 120_000) return null;

  const ai = getEmbeddingGeminiClient();
  if (!ai) return null;

  try {
    // 1. Embed query
    const queryRes = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: [query.slice(0, 1200)]
    });
    const queryVec = queryRes?.embeddings?.[0]?.values;
    if (!Array.isArray(queryVec) || queryVec.length === 0) return null;

    // 2. Identify uncached chunks (limit per request to keep latency snappy)
    const missingChunks: Array<{ chunk: GptKnowledgeChunk; cacheKey: string }> = [];
    for (const chunk of candidateChunks) {
      const cacheKey = `${chunk.chunkId}::${chunk.contentHash}`;
      if (!chunkEmbeddingCache.has(cacheKey)) {
        missingChunks.push({ chunk, cacheKey });
      }
    }

    if (missingChunks.length > 0) {
      const batchSize = 20;
      const toCompute = missingChunks.slice(0, 40);
      for (let i = 0; i < toCompute.length; i += batchSize) {
        const slice = toCompute.slice(i, i + batchSize);
        const texts = slice.map((item) => item.chunk.text.slice(0, 1400));
        const res = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: texts
        });
        const embeddings = res?.embeddings || [];
        slice.forEach((item, idx) => {
          const vec = embeddings[idx]?.values;
          if (Array.isArray(vec) && vec.length > 0) {
            if (chunkEmbeddingCache.size >= MAX_EMBEDDING_CACHE_ENTRIES) {
              const oldestKey = chunkEmbeddingCache.keys().next().value;
              if (oldestKey) chunkEmbeddingCache.delete(oldestKey);
            }
            chunkEmbeddingCache.set(item.cacheKey, vec);
          }
        });
      }
    }

    // 3. Score candidate chunks via cosine similarity
    const scores = new Map<string, number>();
    for (const chunk of candidateChunks) {
      const cacheKey = `${chunk.chunkId}::${chunk.contentHash}`;
      const vec = chunkEmbeddingCache.get(cacheKey);
      if (vec) {
        scores.set(chunk.chunkId, Math.max(0, cosineSimilarity(queryVec, vec)));
      }
    }
    return scores.size > 0 ? scores : null;
  } catch {
    lastEmbeddingAttemptFailedAt = Date.now();
    return null;
  }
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
  const judul = sanitizeUntrustedKnowledgeText(
    raw.judul || raw.Judul || raw.title || raw.namaMateri || raw.nama || ''
  );
  if (!judul) return null;

  const kontenRaw = htmlToCleanPlainText(
    raw.konten || raw.Konten || raw.isi || raw.description || raw.deskripsi || raw.keterangan || ''
  );
  const rawKat = String(
    raw.kategori || raw.Kategori || raw.category || (Number(raw.orgCode) >= 36 ? 'ptma' : 'umum')
  ).trim();
  const kategori = normalizeCategoryKey(rawKat) || rawKat.toLowerCase() || 'umum';
  const statusStr = String(raw.status || '').trim().toLowerCase();
  const active =
    raw.active !== false &&
    statusStr !== 'deleted' &&
    statusStr !== 'disabled' &&
    statusStr !== 'nonaktif';

  const pemateri = sanitizeUntrustedKnowledgeText(raw.pemateri || raw.Pemateri || '');
  const kategoriMateri = sanitizeUntrustedKnowledgeText(
    raw.kategoriMateri || raw.kategorimateri || ''
  );
  const orgCode = String(raw.orgCode || raw.orgcode || '').trim();
  const driveUrl = String(
    raw.driveUrl || raw.driveurl || raw.DriveUrl || raw.linkDrive || raw.fileUrl || raw.pdfUrl || ''
  ).trim();
  const linkExternal = String(
    raw.linkExternal || raw.linkexternal || raw.LinkExternal || raw.externalLink || ''
  ).trim();

  const substantiveLength = computeSubstantiveLength(kontenRaw);
  const enrichedParts = [
    `Judul Materi: ${judul}`,
    `Kategori: ${getCategoryLabel(kategori)}`,
    kategoriMateri ? `Sub-Kategori: ${kategoriMateri}` : '',
    pemateri ? `Pemateri / Penyusun: ${pemateri}` : '',
    orgCode ? `Kode Wilayah/Qabilah: ${orgCode}` : '',
    kontenRaw ? `Isi / Deskripsi Materi:\n${kontenRaw}` : ''
  ].filter(Boolean);

  return {
    id: id || `mat-${Buffer.from(judul).toString('base64url').slice(0, 16)}`,
    judul,
    konten: enrichedParts.join('\n'),
    rawBody: kontenRaw,
    substantiveLength,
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
  const kontenRaw = htmlToCleanPlainText(item.konten);
  if (!judul || !kontenRaw) return null;
  const kategori =
    normalizeCategoryKey(item.kategori) ||
    String(item.kategori || 'umum').toLowerCase().trim() ||
    'umum';
  const pemateri = sanitizeUntrustedKnowledgeText(item.pemateri || '');
  const refUrl = String(item.referensiUrl || '').trim();

  const enrichedParts = [
    `[Materi Khusus GPT HW]`,
    `Judul Materi: ${judul}`,
    `Kategori: ${getCategoryLabel(kategori)}`,
    pemateri ? `Penyusun / Pemateri: ${pemateri}` : '',
    refUrl ? `Tautan Referensi: ${refUrl}` : '',
    `Isi Lengkap:\n${kontenRaw}`
  ].filter(Boolean);

  return {
    id: item.id,
    judul,
    konten: enrichedParts.join('\n'),
    rawBody: kontenRaw,
    substantiveLength: kontenRaw.length,
    kategori,
    kategoriLabel: getCategoryLabel(kategori),
    pemateri: pemateri || undefined,
    linkExternal: refUrl || undefined,
    tanggal: item.updatedAt,
    sourceType: 'khusus_gpt',
    active: item.active !== false
  };
}

export function normalizeRawArticleToDoc(
  raw: Record<string, unknown>
): GptKnowledgeDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const status = String(raw.status || 'draft').trim().toLowerCase();
  // STRICT SECURITY: Only index published articles (never expose drafts or archived articles!)
  if (status !== 'published' && status !== 'publish' && status !== 'publikasi') return null;

  const judul = sanitizeUntrustedKnowledgeText(raw.judul || raw.title || '');
  const slug = String(raw.slug || '').trim();
  if (!judul || !slug) return null;

  const id = String(raw.id || `art-${slug}`).trim();
  const cuplikan = htmlToCleanPlainText(raw.cuplikan || raw.excerpt || raw.meta_description || '');
  const isiPlain = htmlToCleanPlainText(
    raw.isi_artikel || raw.isiArtikel || raw.content || raw.rawBody || ''
  );
  const bodyCombined = isiPlain || cuplikan;
  if (!bodyCombined) return null;

  const penulis = sanitizeUntrustedKnowledgeText(
    raw.created_by || raw.createdBy || raw.penulis || 'Redaksi SATU HW'
  );
  const tanggalPub = String(
    raw.tanggal_publikasi || raw.tanggalPublikasi || raw.tanggal_dibuat || raw.tanggal || ''
  ).trim();

  const enrichedParts = [
    `[Artikel & Berita SATU HW]`,
    `Judul Artikel: ${judul}`,
    tanggalPub ? `Tanggal Publikasi: ${tanggalPub}` : '',
    penulis ? `Penulis / Sumber: ${penulis}` : '',
    cuplikan && isiPlain && !isiPlain.startsWith(cuplikan.slice(0, 60))
      ? `Ringkasan: ${cuplikan}`
      : '',
    `Isi Artikel:\n${bodyCombined}`
  ].filter(Boolean);

  return {
    id: id.startsWith('art-') ? id : `art-${id}`,
    judul,
    konten: enrichedParts.join('\n'),
    rawBody: bodyCombined,
    substantiveLength: bodyCombined.length,
    kategori: 'umum',
    kategoriLabel: 'Artikel & Berita',
    penulis: penulis || 'Redaksi SATU HW',
    slug,
    tanggal: tanggalPub || undefined,
    sourceType: 'artikel',
    active: true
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
    const [{ syncedMateri, syncedArticles, deletedMateriIds }, localCustomMateri] =
      await Promise.all([getSyncedKnowledgeSnapshot(), listCustomMateri()]);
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

    // UNIFIED MULTI-SOURCE INDEXING:
    // Source 1: Manajemen Pengetahuan & Materi Khusus GPT HW (gpt_khusus + gpt_khusus_part + localCustomMateri)
    // Source 2: Manajemen Materi (getMateri + getKwardaPtmaData?type=materi + syncedMateri + bundled defaults)
    // Source 3: Manajemen Artikel & Berita (published ARTIKEL_BERITA + syncedArticles)

    let sheetsConnected = false;
    let remoteMateriCount = 0;
    const baseUrl = getValidatedAppsScriptUrl();

    if (baseUrl) {
      const materiUrl = new URL(baseUrl);
      materiUrl.searchParams.set('action', 'getMateri');
      materiUrl.searchParams.set('role', 'semua');

      const kwardaMateriUrl = new URL(baseUrl);
      kwardaMateriUrl.searchParams.set('action', 'getKwardaPtmaData');
      kwardaMateriUrl.searchParams.set('type', 'materi');

      const customGptUrl = new URL(baseUrl);
      customGptUrl.searchParams.set('action', 'getContents');
      customGptUrl.searchParams.set('section', 'gpt_khusus');

      const customGptPartUrl = new URL(baseUrl);
      customGptPartUrl.searchParams.set('action', 'getContents');
      customGptPartUrl.searchParams.set('section', 'gpt_khusus_part');

      const [remoteMateri, remoteKwardaMateri, remoteCustomGpt, remoteCustomGptParts, remoteArticles] =
        await Promise.all([
          fetchJsonSafe(materiUrl.toString(), 6500),
          fetchJsonSafe(kwardaMateriUrl.toString(), 5500),
          fetchJsonSafe(customGptUrl.toString(), 5500),
          fetchJsonSafe(customGptPartUrl.toString(), 5500),
          fetchPublishedArticlesFromSheet().catch(() => [])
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

      const kwardaRows = extractList(remoteKwardaMateri, ['data', 'materi']).filter((row) => {
        const st = String(row.approvalStatus ?? row.approvalstatus ?? 'approved').trim().toLowerCase();
        return !st || st === 'approved';
      });
      kwardaRows.forEach((row) => upsertDoc(normalizeRawMateriToDoc(row, 'kwarda_ptma')));

      // Source 3: Published Articles from ARTIKEL_BERITA sheet
      if (Array.isArray(remoteArticles) && remoteArticles.length > 0) {
        sheetsConnected = true;
        remoteArticles.forEach((art) =>
          upsertDoc(normalizeRawArticleToDoc(art as unknown as Record<string, unknown>))
        );
      }

      // Source 1: Build continuation parts map for long Materi Khusus GPT HW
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
        const item: GptCustomMateriItem = {
          id: cId,
          judul: cJudul,
          konten: cKonten,
          kategori: String(row.field3 || row.kategori || 'umum').trim(),
          pemateri: String(row.field4 || row.pemateri || '').trim() || undefined,
          referensiUrl: String(row.field5 || row.referensiUrl || '').trim() || undefined,
          active: cStatus !== 'inactive' && cStatus !== 'deleted' && cStatus !== 'nonaktif',
          createdAt: String(row.createdAt || new Date().toISOString()),
          updatedAt: String(row.updatedAt || new Date().toISOString())
        };
        if (deletedSet.has(item.id) || item.active === false) {
          docMap.delete(item.id);
        } else {
          upsertDoc(customMateriToDoc(item));
        }
      }
    }

    // Fallback to initial Materi seed + supplementary curriculum modules when Sheets did not supply them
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
      SUPPLEMENTARY_DEFAULT_MATERI.forEach((item) =>
        upsertDoc(normalizeRawMateriToDoc(item, 'materi'))
      );
    }

    // Apply admin-synced Materi from menu Materi
    for (const sDoc of syncedMateri) {
      if (deletedSet.has(sDoc.id) || !sDoc.active) {
        docMap.delete(sDoc.id);
      } else {
        // Ensure backward compatibility with previously stored docs missing rawBody/substantiveLength
        const rawBody =
          typeof sDoc.rawBody === 'string' ? sDoc.rawBody : sDoc.konten;
        const substantiveLength =
          typeof sDoc.substantiveLength === 'number'
            ? sDoc.substantiveLength
            : computeSubstantiveLength(rawBody);
        upsertDoc({ ...sDoc, rawBody, substantiveLength });
      }
    }

    // Apply admin-synced Published Articles (merge newest by id)
    for (const artDoc of syncedArticles) {
      if (deletedSet.has(artDoc.id) || !artDoc.active || !artDoc.slug) continue;
      if (!docMap.has(artDoc.id)) {
        upsertDoc(artDoc);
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
    let materiCount = 0;
    let articleCount = 0;

    for (const doc of documents) {
      if (doc.sourceType === 'khusus_gpt') customMateriCount += 1;
      else if (doc.sourceType === 'artikel') articleCount += 1;
      else materiCount += 1;

      const countKey = doc.sourceType === 'artikel' ? 'artikel' : doc.kategori;
      categoryCounts[countKey] = (categoryCounts[countKey] || 0) + 1;

      const chunkLen =
        doc.sourceType === 'khusus_gpt' || doc.sourceType === 'artikel' ? 950 : 760;
      const parts = chunkText(doc.konten, chunkLen, 160);
      const docTitleTokens = tokenizeText(doc.judul, true);

      parts.forEach((part, idx) => {
        const chunkBody = idx === 0 ? part : `${doc.judul} (${doc.kategoriLabel}):\n${part}`;
        chunks.push({
          chunkId: `${doc.id}::${idx}`,
          docId: doc.id,
          contentHash: hashText(chunkBody),
          judul: doc.judul,
          kategori: doc.kategori,
          kategoriLabel: doc.kategoriLabel,
          pemateri: doc.pemateri,
          penulis: doc.penulis,
          slug: doc.slug,
          tanggal: doc.tanggal,
          driveUrl: doc.driveUrl,
          linkExternal: doc.linkExternal,
          sourceType: doc.sourceType,
          substantiveLength: doc.substantiveLength,
          text: chunkBody,
          tokens: tokenizeText(
            `${doc.judul} ${doc.kategoriLabel} ${doc.pemateri || ''} ${doc.penulis || ''} ${chunkBody}`,
            false
          ),
          titleTokens: docTitleTokens,
          searchableLower: `${doc.judul} ${doc.kategoriLabel} ${doc.pemateri || ''} ${doc.penulis || ''} ${chunkBody}`.toLowerCase()
        });
      });
    }

    const index: KnowledgeIndex = {
      builtAt: new Date().toISOString(),
      documents,
      chunks,
      categoryCounts,
      customMateriCount,
      materiCount,
      articleCount,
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
  if (norm === 'umum' || norm === 'artikel') return true;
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
  hasSubstantiveInternalContent: boolean;
  topScore: number;
  queryAnalysis: GptQueryAnalysis;
  semanticUsed: boolean;
}

export async function retrieveAuthorizedKnowledge(
  query: string,
  user: GptSessionUser,
  maxChunks = 7,
  history: GptChatMessage[] = [],
  classification?: GptConversationClassification
): Promise<RetrievalResult> {
  const index = await buildKnowledgeIndex(false);
  const queryAnalysis = analyzeUserQuery(query, history, classification);

  const effectiveLower = queryAnalysis.effectiveQuery.toLowerCase().trim();
  const originalLower = queryAnalysis.originalQuery.toLowerCase().trim();
  const queryTokens = tokenizeText(effectiveLower, true);
  const rawQueryTokens = tokenizeText(effectiveLower, false);

  const accessibleDocs = index.documents.filter((d) =>
    d.sourceType === 'artikel' ? true : isCategoryAllowedForUser(d.kategori, user)
  );
  const accessibleChunks = index.chunks.filter((c) =>
    c.sourceType === 'artikel' ? true : isCategoryAllowedForUser(c.kategori, user)
  );

  if (queryTokens.length === 0) {
    return {
      chunks: [],
      sources: [],
      restrictedCategoriesMatched: [],
      totalAccessibleDocs: accessibleDocs.length,
      hasSubstantiveInternalContent: false,
      topScore: 0,
      queryAnalysis,
      semanticUsed: false
    };
  }

  // Compute IDF across all chunks for lexical BM25-like scoring
  const docFreq = new Map<string, number>();
  const totalChunks = Math.max(1, index.chunks.length);
  const avgChunkTokens =
    index.chunks.reduce((acc, c) => acc + c.tokens.length, 0) / totalChunks || 50;

  for (const qt of queryTokens) {
    let df = 0;
    for (const c of index.chunks) {
      if (c.searchableLower.includes(qt)) df += 1;
    }
    docFreq.set(qt, df);
  }

  const scoreLexical = (chunk: GptKnowledgeChunk): number => {
    let score = 0;
    const titleLower = chunk.judul.toLowerCase();
    const catLower = chunk.kategoriLabel.toLowerCase();
    const dl = Math.max(1, chunk.tokens.length);
    const k1 = 1.2;
    const b = 0.75;

    // Direct phrase bonus
    if (originalLower.length >= 4 && chunk.searchableLower.includes(originalLower)) {
      score += 11;
    }

    // Bigram phrase matches from raw query
    for (let i = 0; i < rawQueryTokens.length - 1; i++) {
      const bigram = `${rawQueryTokens[i]} ${rawQueryTokens[i + 1]}`;
      if (titleLower.includes(bigram)) score += 7.0;
      else if (chunk.searchableLower.includes(bigram)) score += 3.8;
    }

    // BM25-style token scoring
    for (const qt of queryTokens) {
      const df = docFreq.get(qt) || 0;
      const idf = Math.log(1 + (totalChunks - df + 0.5) / (df + 0.5));
      const inTitle = chunk.titleTokens.includes(qt) || titleLower.includes(qt);
      const inCat = catLower.includes(qt);
      const tf = chunk.tokens.filter((t) => t === qt).length;
      const partialHit = tf === 0 && chunk.searchableLower.includes(qt);

      if (inTitle) {
        score += 3.6 + idf;
      }
      if (inCat) {
        score += 2.2 + idf * 0.5;
      }
      if (tf > 0) {
        const bm25Tf = (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dl) / avgChunkTokens));
        score += bm25Tf * Math.max(0.6, idf) * 1.6;
      } else if (partialHit) {
        score += 0.65 * Math.max(0.4, idf);
      }
    }

    // Source priority & richness weighting:
    // 1. Admin-curated Materi Khusus GPT HW (substantive rich text)
    // 2. Published Articles (boost extra for news/history queries)
    // 3. Rich Manajemen Materi descriptions
    if (chunk.sourceType === 'khusus_gpt') {
      score *= 1.38;
    } else if (chunk.sourceType === 'artikel') {
      score *= queryAnalysis.intent === 'news' || queryAnalysis.intent === 'history' ? 1.45 : 1.22;
    } else if (chunk.substantiveLength >= 120) {
      score *= 1.18;
    }

    return score;
  };

  // Detect explicit training level focus so e.g. "materi Jaya Melati 1" does not pull Jaya Melati 2 docs
  const mentionsJati1 = /\b(jaya\s*melati\s*1|jati\s*1|jm\s*1|jm1|jati1)\b/i.test(effectiveLower);
  const mentionsJati2 = /\b(jaya\s*melati\s*2|jati\s*2|jm\s*2|jm2|jati2)\b/i.test(effectiveLower);
  const mentionsJari1 = /\b(jaya\s*matahari\s*1|jari\s*1|jari1)\b/i.test(effectiveLower);
  const mentionsJari2 = /\b(jaya\s*matahari\s*2|jari\s*2|jari2)\b/i.test(effectiveLower);
  const singleFocusCategory =
    queryAnalysis.intent !== 'comparison'
      ? mentionsJati1 && !mentionsJati2
        ? 'jati1'
        : mentionsJati2 && !mentionsJati1
          ? 'jati2'
          : mentionsJari1 && !mentionsJari2
            ? 'jari1'
            : mentionsJari2 && !mentionsJari1
              ? 'jari2'
              : null
      : null;

  const siblingCategoryPenalty: Record<string, string> = {
    jati1: 'jati2',
    jati2: 'jati1',
    jari1: 'jari2',
    jari2: 'jari1'
  };

  // First pass: lexical scoring across all chunks (also identifies restricted categories)
  const lexicalAccessible: Array<{ chunk: GptKnowledgeChunk; lexical: number }> = [];
  const restrictedHits = new Set<string>();

  for (const chunk of index.chunks) {
    let lexical = scoreLexical(chunk);
    if (singleFocusCategory) {
      if (chunk.kategori === singleFocusCategory) {
        lexical += 6.5;
      } else if (chunk.kategori === siblingCategoryPenalty[singleFocusCategory]) {
        lexical = Math.max(0, lexical - 10.0);
      }
    }
    const allowed = chunk.sourceType === 'artikel' || isCategoryAllowedForUser(chunk.kategori, user);
    if (allowed) {
      lexicalAccessible.push({ chunk, lexical });
    } else if (lexical >= 5.0) {
      restrictedHits.add(chunk.kategoriLabel);
    }
  }

  lexicalAccessible.sort((a, b) => b.lexical - a.lexical);

  // Second pass: Hybrid Semantic Embedding rerank on top lexical candidates + substantive docs
  const semanticCandidatesMap = new Map<string, GptKnowledgeChunk>();
  lexicalAccessible.slice(0, 28).forEach((x) => semanticCandidatesMap.set(x.chunk.chunkId, x.chunk));
  // Also include substantive Khusus/Artikel chunks that may use completely different wording
  accessibleChunks
    .filter((c) => c.sourceType === 'khusus_gpt' || c.sourceType === 'artikel')
    .slice(0, 16)
    .forEach((c) => semanticCandidatesMap.set(c.chunkId, c));

  const semanticScores = await computeSemanticScoresForChunks(
    queryAnalysis.effectiveQuery,
    Array.from(semanticCandidatesMap.values())
  );
  const semanticUsed = Boolean(semanticScores && semanticScores.size > 0);

  // Combine lexical + semantic into hybrid score with strict off-topic floor
  const hybridScored: Array<{ chunk: GptKnowledgeChunk; score: number }> = [];
  for (const entry of lexicalAccessible) {
    const sem = semanticScores?.get(entry.chunk.chunkId) ?? 0;
    // Calibrated semantic floor for Indonesian embeddings: unrelated topics (~0.50-0.68 cosine with 0 lexical match) are excluded
    const semanticBoost = sem >= 0.68 ? ((sem - 0.68) / 0.32) * 14.0 : 0;
    const isGenuinelyRelevant =
      entry.lexical >= 1.8 ||
      (entry.lexical >= 0.4 && sem >= 0.72) ||
      sem >= 0.78;
    if (!isGenuinelyRelevant) continue;

    // If user focused on a single training level (e.g., Jaya Melati 1), never leak sibling level docs
    if (singleFocusCategory && entry.chunk.kategori === siblingCategoryPenalty[singleFocusCategory]) {
      continue;
    }

    const combinedScore = semanticUsed
      ? entry.lexical * 0.72 + semanticBoost
      : entry.lexical;

    if (combinedScore >= 1.8) {
      hybridScored.push({ chunk: entry.chunk, score: combinedScore });
    }
  }

  hybridScored.sort((a, b) => b.score - a.score);

  // For news intent, also ensure newest published articles are represented if available
  if (queryAnalysis.intent === 'news' && hybridScored.filter((x) => x.chunk.sourceType === 'artikel').length === 0) {
    const latestArticles = accessibleChunks
      .filter((c) => c.sourceType === 'artikel' && c.chunkId.endsWith('::0'))
      .sort(
        (a, b) =>
          new Date(b.tanggal || 0).getTime() - new Date(a.tanggal || 0).getTime()
      )
      .slice(0, 3);
    latestArticles.forEach((c) => hybridScored.unshift({ chunk: c, score: 6.0 }));
  }

  // Build quick chunk lookup for adjacent continuation stitching (prevents multi-point lists like UU Pandu HW from being sliced across chunks)
  const chunkById = new Map<string, GptKnowledgeChunk>();
  for (const c of accessibleChunks) {
    chunkById.set(c.chunkId, c);
  }

  // Select diverse top chunks up to maxChunks and char budget
  const selectedChunks: GptKnowledgeChunk[] = [];
  const selectedScores: number[] = [];
  const selectedIds = new Set<string>();
  const perDocCount = new Map<string, number>();
  let totalChars = 0;
  const MAX_CONTEXT_CHARS = 18000;

  // For catalog queries like "Apa saja materi Jaya Melati 1?", allow showing more items from matching category
  const effectiveMaxChunks = queryAnalysis.isCatalogIntent
    ? Math.max(maxChunks, 14)
    : maxChunks;

  let stitchedNeighbors = 0;

  for (const item of hybridScored) {
    if (selectedChunks.length >= effectiveMaxChunks) break;
    if (selectedIds.has(item.chunk.chunkId)) continue;
    const countForDoc = perDocCount.get(item.chunk.docId) || 0;
    const maxPerDoc =
      item.chunk.sourceType === 'khusus_gpt' || item.chunk.sourceType === 'artikel' ? 3 : 2;
    if (countForDoc >= maxPerDoc) continue;
    if (totalChars + item.chunk.text.length > MAX_CONTEXT_CHARS && selectedChunks.length >= 2) break;

    let finalChunk = item.chunk;

    // Stitch immediate next chunk for the top 2 long-form matches so lists/pasal never get cut mid-way
    if (
      stitchedNeighbors < 2 &&
      (item.chunk.sourceType === 'khusus_gpt' || item.chunk.sourceType === 'artikel')
    ) {
      const idParts = item.chunk.chunkId.split('::');
      const idxNum = Number(idParts[idParts.length - 1]);
      if (Number.isInteger(idxNum)) {
        const nextId = `${item.chunk.docId}::${idxNum + 1}`;
        const nextChunk = chunkById.get(nextId);
        if (nextChunk && !selectedIds.has(nextId)) {
          const nextBody = nextChunk.text.replace(/^[^:\n]+:\n/, '');
          finalChunk = {
            ...item.chunk,
            text: `${item.chunk.text}\n${nextBody}`
          };
          selectedIds.add(nextId);
          stitchedNeighbors += 1;
        }
      }
    }

    selectedChunks.push(finalChunk);
    selectedScores.push(item.score);
    selectedIds.add(item.chunk.chunkId);
    perDocCount.set(item.chunk.docId, countForDoc + 1);
    totalChars += finalChunk.text.length;
  }

  // Fallback for general catalog queries if nothing specific matched
  if (selectedChunks.length === 0 && queryAnalysis.isCatalogIntent) {
    const seen = new Set<string>();
    const ordered = [
      ...accessibleChunks.filter((c) => c.sourceType === 'khusus_gpt'),
      ...accessibleChunks.filter((c) => c.sourceType === 'materi' || c.sourceType === 'kwarda_ptma'),
      ...accessibleChunks.filter((c) => c.sourceType === 'artikel')
    ];
    for (const c of ordered) {
      if (selectedChunks.length >= effectiveMaxChunks) break;
      if (seen.has(c.docId)) continue;
      seen.add(c.docId);
      selectedChunks.push(c);
      selectedScores.push(3.0);
    }
  }

  const topScore = selectedScores[0] || 0;
  const hasSubstantiveInternalContent = selectedChunks.some(
    (c, idx) => c.substantiveLength >= 140 && (selectedScores[idx] || 0) >= 4.0
  );

  // Build deduplicated, strictly verified internal references (max 4 most relevant)
  const sourceMap = new Map<string, GptMateriSourceRef>();
  for (let i = 0; i < selectedChunks.length; i++) {
    const c = selectedChunks[i];
    const s = selectedScores[i] || 0;
    // Skip weak tail references so we only cite genuinely used/relevant sources
    if (sourceMap.size > 0 && topScore > 4 && s < topScore * 0.35) continue;
    if (sourceMap.size >= 4) break;
    if (!sourceMap.has(c.docId)) {
      const internalRoute =
        c.sourceType === 'artikel' && c.slug
          ? `/artikel/${encodeURIComponent(c.slug)}`
          : c.sourceType === 'khusus_gpt'
            ? ''
            : '/materi';

      sourceMap.set(c.docId, {
        id: c.docId,
        judul: c.judul,
        kategori: c.kategori,
        kategoriLabel: c.kategoriLabel,
        pemateri: c.pemateri,
        penulis: c.penulis,
        tanggalPublikasi: c.tanggal,
        slug: c.slug,
        driveUrl: c.driveUrl,
        linkExternal: c.linkExternal,
        internalRoute,
        sourceType: c.sourceType
      });
    }
  }

  return {
    chunks: selectedChunks,
    sources: Array.from(sourceMap.values()),
    restrictedCategoriesMatched: Array.from(restrictedHits),
    totalAccessibleDocs: accessibleDocs.length,
    hasSubstantiveInternalContent,
    topScore,
    queryAnalysis,
    semanticUsed
  };
}

export async function getKnowledgeStatusSummary(forceRefresh = false) {
  const index = await buildKnowledgeIndex(forceRefresh);
  const searchCaps = getGoogleSearchCapabilityStatus();
  return {
    builtAt: index.builtAt,
    totalDocuments: index.documents.length,
    totalChunks: index.chunks.length,
    categoryCounts: index.categoryCounts,
    customMateriCount: index.customMateriCount,
    materiCount: index.materiCount,
    articleCount: index.articleCount,
    semanticSearchReady: Boolean(
      (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
    ),
    googleSearchReady: searchCaps.available,
    sheetsConnected: index.sheetsConnected
  };
}

export async function getSuggestedQuestionsForUser(user: GptSessionUser): Promise<string[]> {
  const index = await buildKnowledgeIndex(false);
  const hasJati1 = isCategoryAllowedForUser('jati1', user);
  const hasArticles = index.articleCount > 0;

  const suggestions: string[] = [
    'Apa itu Hizbul Wathan?',
    'Apa isi Undang-Undang Pandu HW?'
  ];

  if (hasJati1) {
    suggestions.push('Apa saja materi Jaya Melati 1?');
  } else {
    suggestions.push('Apa tujuan Gerakan Kepanduan Hizbul Wathan?');
  }

  if (hasArticles) {
    suggestions.push('Apa berita terbaru tentang Hizbul Wathan?');
  } else {
    suggestions.push('Bagaimana sejarah berdirinya Hizbul Wathan?');
  }

  return suggestions.slice(0, 4);
}

export function normalizeIncomingSyncMateri(
  rawList: Array<Record<string, unknown>>
): GptKnowledgeDocument[] {
  const docs: GptKnowledgeDocument[] = [];
  for (const raw of rawList) {
    const doc = normalizeRawMateriToDoc(
      raw,
      raw?.source === 'kwarda_ptma' ? 'kwarda_ptma' : 'materi'
    );
    if (doc) docs.push(doc);
  }
  return docs;
}

export function normalizeIncomingSyncArticles(
  rawList: Array<Record<string, unknown>>
): GptKnowledgeDocument[] {
  const docs: GptKnowledgeDocument[] = [];
  for (const raw of rawList) {
    const doc = normalizeRawArticleToDoc(raw);
    if (doc) docs.push(doc);
  }
  return docs;
}
