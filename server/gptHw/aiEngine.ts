import type {
  GptAdminSettings,
  GptChatMessage,
  GptConversationIntent,
  GptKnowledgeChunk,
  GptMateriSourceRef,
  GptQueryAnalysis,
  GptSocialPrefixType,
  GptWebSourceRef
} from './types.ts';
import { tokenizeText } from './knowledgeService.ts';

export const NOT_FOUND_RESPONSE =
  'Maaf, saya belum menemukan informasi tersebut di database GPT HW maupun Manajemen Materi yang dapat diakses akun Anda. Silakan coba kata kunci yang lebih singkat atau spesifik, periksa menu **Materi**, atau hubungi admin untuk menambahkannya ke **Materi Khusus GPT HW**.';

export interface GenerateReplyResult {
  reply: string;
  sources: GptMateriSourceRef[];
  webSources: GptWebSourceRef[];
  usedGoogleSearch: boolean;
  notFound: boolean;
}

const META_LINE_RE =
  /^(?:\[Materi Khusus GPT HW\]|\[Artikel & Berita SATU HW\]|Judul Materi:|Judul Artikel:|Kategori:|Sub-Kategori:|Pemateri \/ Penyusun:|Penyusun \/ Pemateri:|Kode Wilayah\/Qabilah:|Tautan Referensi:|Tanggal Publikasi:|Penulis \/ Sumber:|Ringkasan:|Isi Lengkap:|Isi \/ Deskripsi Materi:|Isi Artikel:)\s*/i;

const GENERIC_STUB_BODY_RE =
  /^(materi\s+umum|materi\s+jaya\s+melati\s*1\s+sesuai\s+kurikulum|materi\s*)$/i;

function formatSocialPrefix(prefixType: GptSocialPrefixType | null | undefined): string {
  switch (prefixType) {
    case 'salam_islam':
      return "Wa'alaikumussalam warahmatullahi wabarakatuh.\n\n";
    case 'pagi':
      return 'Selamat pagi! 😊\n\n';
    case 'siang':
      return 'Selamat siang!\n\n';
    case 'sore':
      return 'Selamat sore!\n\n';
    case 'malam':
      return 'Selamat malam!\n\n';
    case 'greeting':
      return 'Halo! 😊\n\n';
    case 'gratitude':
      return 'Sama-sama! 😊\n\n';
    case 'apology':
      return 'Tidak apa-apa, santai saja!\n\n';
    default:
      return '';
  }
}

function stripEnrichedMetadata(chunkText: string, judul: string): string {
  const escapedTitle = judul.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let cleaned = String(chunkText || '')
    .replace(new RegExp(`^${escapedTitle}\\s*\\([^\\n)]{1,80}\\):\\s*\\n+`, 'i'), '')
    .replace(/\r\n/g, '\n')
    .trim();

  const lines = cleaned.split('\n');
  const bodyLines: string[] = [];
  let passedHeader = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!passedHeader) {
      if (!trimmed) continue;
      if (META_LINE_RE.test(trimmed)) {
        const afterLabel = trimmed.replace(META_LINE_RE, '').trim();
        if (
          /^(?:Isi Lengkap:|Isi \/ Deskripsi Materi:|Isi Artikel:)/i.test(trimmed)
        ) {
          passedHeader = true;
          if (afterLabel) bodyLines.push(afterLabel);
        }
        continue;
      }
      passedHeader = true;
    }
    bodyLines.push(rawLine.replace(/[ \t]+$/g, ''));
  }

  cleaned = bodyLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/<[^>]+>/g, '')
    .trim();

  if (GENERIC_STUB_BODY_RE.test(cleaned)) return '';
  return cleaned;
}

function mergeOverlappingTexts(base: string, addition: string): string {
  const left = base.trim();
  const right = addition.trim();
  if (!left) return right;
  if (!right) return left;
  if (left.includes(right)) return left;
  if (right.includes(left)) return right;

  const maxCheck = Math.min(240, left.length, right.length);
  for (let len = maxCheck; len >= 24; len--) {
    const suffix = left.slice(-len);
    if (right.startsWith(suffix)) {
      return `${left}${right.slice(len)}`.trim();
    }
  }
  return `${left}\n\n${right}`.trim();
}

function trimAtReadableBoundary(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  const breakIdx = Math.max(
    slice.lastIndexOf('\n\n'),
    slice.lastIndexOf('\n'),
    slice.lastIndexOf('. '),
    slice.lastIndexOf(' ')
  );
  const cut = breakIdx > Math.floor(maxChars * 0.55) ? slice.slice(0, breakIdx).trim() : slice.trim();
  return `${cut.replace(/[,;:\-]+$/, '')}…`;
}

function splitLogicalBlocks(body: string): string[] {
  const rawParagraphs = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (rawParagraphs.length > 1) return rawParagraphs;

  // Preserve consecutive numbered/bulleted lines together if separated by single newlines
  const lines = body
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 6) return [body.trim()];

  const blocks: string[] = [];
  let buffer: string[] = [];
  for (const line of lines) {
    const isListLine = /^(\d+[.)]|[-•*]|[a-z][.)])\s+/i.test(line);
    if (isListLine) {
      buffer.push(line);
    } else {
      if (buffer.length > 0) {
        blocks.push(buffer.join('\n'));
        buffer = [];
      }
      blocks.push(line);
    }
  }
  if (buffer.length > 0) blocks.push(buffer.join('\n'));
  return blocks.length > 0 ? blocks : [body.trim()];
}

function isStructuredOfficialList(body: string): boolean {
  const listLines = body
    .split('\n')
    .filter((line) => /^(\d+[.)]|[-•*])\s+/.test(line.trim())).length;
  return listLines >= 3 && body.length <= 2600;
}

function extractRelevantExcerpt(
  body: string,
  queryTokens: string[],
  rawQueryTokens: string[],
  intent: GptQueryAnalysis['intent'],
  maxChars: number
): string {
  const clean = body.trim();
  if (!clean) return '';
  if (clean.length <= maxChars || isStructuredOfficialList(clean)) {
    return trimAtReadableBoundary(clean, Math.max(maxChars, 2600));
  }

  const blocks = splitLogicalBlocks(clean);
  if (blocks.length <= 1) {
    return trimAtReadableBoundary(clean, maxChars);
  }

  const scored = blocks.map((block, index) => {
    const lower = block.toLowerCase();
    let score = index === 0 ? 1.2 : 0;

    for (let i = 0; i < rawQueryTokens.length - 1; i++) {
      const bigram = `${rawQueryTokens[i]} ${rawQueryTokens[i + 1]}`;
      if (lower.includes(bigram)) score += 4.5;
    }

    for (const qt of rawQueryTokens) {
      if (lower.includes(qt)) score += 2.2;
    }
    for (const qt of queryTokens) {
      if (lower.includes(qt)) score += 0.9;
    }

    if (
      (intent === 'procedure' || intent === 'factual') &&
      /^(\d+[.)]|[-•*])\s+/m.test(block)
    ) {
      score += 1.4;
    }

    return { block, index, score };
  });

  // Pick top-scoring blocks up to char budget, then keep original document reading order
  const ranked = [...scored].sort((a, b) => b.score - a.score || a.index - b.index);
  const chosenIndices = new Set<number>();
  let usedChars = 0;

  for (const item of ranked) {
    if (chosenIndices.size > 0 && item.score <= 0) break;
    const projected = usedChars + item.block.length + (chosenIndices.size > 0 ? 2 : 0);
    if (projected > maxChars && chosenIndices.size > 0) continue;
    chosenIndices.add(item.index);
    usedChars = projected;
    if (usedChars >= maxChars * 0.85) break;
  }

  if (chosenIndices.size === 0) {
    return trimAtReadableBoundary(clean, maxChars);
  }

  const ordered = blocks.filter((_, idx) => chosenIndices.has(idx));
  const combined = ordered.join('\n\n');
  return trimAtReadableBoundary(combined, maxChars + 180);
}

interface GroupedDoc {
  docId: string;
  judul: string;
  kategoriLabel: string;
  pemateri?: string;
  tanggal?: string;
  sourceType: GptKnowledgeChunk['sourceType'];
  substantiveLength: number;
  hasLink: boolean;
  body: string;
}

function groupChunksByDoc(chunks: GptKnowledgeChunk[]): GroupedDoc[] {
  const map = new Map<string, GroupedDoc>();
  for (const c of chunks) {
    const cleanedPart = stripEnrichedMetadata(c.text, c.judul);
    const existing = map.get(c.docId);
    if (!existing) {
      map.set(c.docId, {
        docId: c.docId,
        judul: c.judul,
        kategoriLabel: c.kategoriLabel,
        pemateri: c.pemateri,
        tanggal: c.tanggal,
        sourceType: c.sourceType,
        substantiveLength: c.substantiveLength,
        hasLink: Boolean(c.driveUrl || c.linkExternal),
        body: cleanedPart
      });
    } else if (cleanedPart) {
      existing.body = mergeOverlappingTexts(existing.body, cleanedPart);
      if (cleanedPart.length > existing.substantiveLength) {
        existing.substantiveLength = cleanedPart.length;
      }
    }
  }
  return Array.from(map.values());
}

function buildCatalogReply(docs: GroupedDoc[], prefix: string): string {
  const items = docs.slice(0, 12).map((doc, idx) => {
    const meta = [doc.kategoriLabel, doc.pemateri ? `Pemateri: ${doc.pemateri}` : '']
      .filter(Boolean)
      .join(' • ');
    const snippet =
      doc.body && doc.body.length >= 20
        ? `\n   ${trimAtReadableBoundary(doc.body.replace(/\s*\n+\s*/g, ' '), 150)}`
        : '';
    return `${idx + 1}. **${doc.judul}** (${meta})${snippet}`;
  });

  const header =
    docs.length === 1
      ? 'Berikut materi yang tersedia sesuai pencarian Anda:'
      : `Berikut **${Math.min(docs.length, 12)} materi** yang tersedia di database GPT HW & Manajemen Materi:`;

  const footer =
    docs.some((d) => d.hasLink || d.sourceType !== 'khusus_gpt')
      ? '\n\nAnda dapat membuka tautan atau dokumen terkait melalui kartu referensi di bawah atau menu **Materi**.'
      : '';

  return `${prefix}${header}\n\n${items.join('\n')}${footer}`;
}

/**
 * Deterministic, zero-quota GPT HW answer generator grounded strictly in the
 * authorized internal GPT HW database (`khusus_gpt`) and Manajemen Materi (`materi`, `kwarda_ptma`).
 * Makes zero external LLM, embedding, or web search API calls.
 */
export async function generateGptHwReply(params: {
  question: string;
  history: GptChatMessage[];
  chunks: GptKnowledgeChunk[];
  sources: GptMateriSourceRef[];
  restrictedCategoriesMatched: string[];
  hasSubstantiveInternalContent: boolean;
  topInternalScore: number;
  queryAnalysis: GptQueryAnalysis;
  settings: GptAdminSettings;
}): Promise<GenerateReplyResult> {
  const { chunks, sources, restrictedCategoriesMatched, queryAnalysis } = params;
  const prefix = formatSocialPrefix(queryAnalysis.socialPrefixType);

  // Strictly protect restricted internal material categories when user lacks permission
  const hasOnlyRestrictedMatches = chunks.length === 0 && restrictedCategoriesMatched.length > 0;
  if (hasOnlyRestrictedMatches) {
    const catList = restrictedCategoriesMatched.join(', ');
    const needsKta = restrictedCategoriesMatched.some((c) =>
      c.toLowerCase().includes('umum pandu')
    );
    const guidance = needsKta
      ? `Materi untuk topik tersebut berada pada kategori **${catList}**, yang terbuka setelah Anda melengkapi Nomor KTA HW Jateng pada menu **Akun Saya / Profil**.`
      : `Materi untuk topik tersebut berada pada kategori **${catList}**, yang memerlukan hak akses atau jenjang pelatihan terkait pada akun SATU HW Anda.`;

    return {
      reply: `${prefix}Materi internal untuk topik tersebut belum tersedia pada hak akses akun Anda saat ini.\n\n${guidance}`,
      sources: [],
      webSources: [],
      usedGoogleSearch: false,
      notFound: true
    };
  }

  if (chunks.length === 0) {
    return {
      reply: `${prefix}${NOT_FOUND_RESPONSE}`,
      sources: [],
      webSources: [],
      usedGoogleSearch: false,
      notFound: true
    };
  }

  const groupedDocs = groupChunksByDoc(chunks);
  const substantiveDocs = groupedDocs.filter((d) => d.body.length >= 25);
  const linkOnlyDocs = groupedDocs.filter((d) => d.body.length < 25);

  if (queryAnalysis.isCatalogIntent || substantiveDocs.length === 0) {
    return {
      reply: buildCatalogReply(groupedDocs, prefix),
      sources: sources.slice(0, 6),
      webSources: [],
      usedGoogleSearch: false,
      notFound: false
    };
  }

  const effectiveLower = queryAnalysis.effectiveQuery.toLowerCase();
  const queryTokens = tokenizeText(effectiveLower, true);
  const rawQueryTokens = tokenizeText(effectiveLower, false);

  const maxDocsToRender =
    queryAnalysis.intent === 'comparison' || queryAnalysis.intent === 'deep' ? 3 : 2;
  const primaryBudget =
    queryAnalysis.intent === 'deep' ? 2200 : queryAnalysis.intent === 'definition' ? 1200 : 1650;
  const secondaryBudget = queryAnalysis.intent === 'comparison' ? 950 : 650;

  const sections: string[] = [];
  const chosenDocs = substantiveDocs.slice(0, maxDocsToRender);

  chosenDocs.forEach((doc, idx) => {
    const budget = idx === 0 ? primaryBudget : secondaryBudget;
    const excerpt = extractRelevantExcerpt(
      doc.body,
      queryTokens,
      rawQueryTokens,
      queryAnalysis.intent,
      budget
    );
    if (!excerpt) return;

    const metaParts = [doc.kategoriLabel, doc.pemateri ? `Pemateri: ${doc.pemateri}` : ''].filter(
      Boolean
    );
    const metaSuffix = metaParts.length > 0 ? `\n*${metaParts.join(' • ')}*` : '';
    sections.push(`**${doc.judul}**${metaSuffix}\n\n${excerpt}`);
  });

  if (linkOnlyDocs.length > 0) {
    const relatedLines = linkOnlyDocs
      .slice(0, 3)
      .map((d) => `- **${d.judul}** (${d.kategoriLabel})`);
    sections.push(
      `**Materi Terkait Lainnya:**\n${relatedLines.join('\n')}`
    );
  }

  const reply = sections.length > 0 ? `${prefix}${sections.join('\n\n---\n\n')}` : `${prefix}${NOT_FOUND_RESPONSE}`;

  return {
    reply,
    sources: sources.slice(0, 4),
    webSources: [],
    usedGoogleSearch: false,
    notFound: sections.length === 0
  };
}

function pickReply(variants: string[], seed: string, historyLen: number): string {
  let hash = historyLen * 31;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return variants[hash % variants.length];
}

/**
 * Instant, zero-quota conversational reply for emotional expressions and light casual chat.
 */
export async function generateGptHwLightweightChatReply(params: {
  message: string;
  intent: GptConversationIntent;
  history: GptChatMessage[];
  settings: GptAdminSettings;
}): Promise<GenerateReplyResult> {
  const { message, intent, history, settings } = params;
  const assistantName = settings.assistantName || 'GPT HW';
  const lower = String(message || '').toLowerCase();

  let reply: string;
  if (intent === 'EMOTIONAL_RESPONSE') {
    const isStressOrSad =
      /(sedih|capek|lelah|galau|bingung|pusing|stres|stress|grogi|deg-?degan|down|bete|jenuh|bosan|takut|ragu|drop|kurang\s+semangat|butuh\s+semangat|susah\s+fokus)/i.test(
        lower
      );
    reply = isStressOrSad
      ? pickReply(
          [
            'Tetap semangat ya! 😊 Tidak apa-apa beristirahat sejenak agar pikiran kembali segar. Semoga Allah mudahkan setiap urusan Anda — kalau nanti butuh mencari materi HW, saya siap membantu.',
            'Sabar dan tetap tenang ya, sahabat HW. 😊 Ambil napas sejenak, insyaAllah semua berjalan lancar. Kapan pun siap belajar atau butuh referensi materi, saya ada di sini.',
            'Semangat selalu, Salam Pandu HW! 😊 Wajar kok sesekali merasa lelah atau grogi. Istirahat sebentar jika perlu, lalu lanjutkan perlahan — saya siap bantu carikan materi kapan saja.'
          ],
          message,
          history.length
        )
      : pickReply(
          [
            'Alhamdulillah, ikut senang mendengarnya! 😊 Semoga keberkahan dan semangat baik ini terus menyertai aktivitas Anda bersama Hizbul Wathan.',
            'Wah, mantap sekali! Alhamdulillah 😊 Tetap semangat berkarya dan berbagi manfaat, Salam Pandu HW!'
          ],
          message,
          history.length
        );
  } else {
    reply = pickReply(
      [
        `Halo, sahabat HW! 😊 Semoga aktivitas hari ini berjalan lancar dan menyenangkan. Kalau ada materi Hizbul Wathan yang ingin dicari, langsung tanyakan saja ya.`,
        `Siap menemani! 😊 ${assistantName} bisa membantu mencari informasi langsung dari database GPT HW dan Manajemen Materi SATU HW kapan pun Anda butuhkan.`,
        `Tetap semangat menjalani hari, Salam Pandu HW! 😊 Silakan ketik topik atau kata kunci materi jika ada yang ingin dipelajari.`
      ],
      message,
      history.length
    );
  }

  return {
    reply,
    sources: [],
    webSources: [],
    usedGoogleSearch: false,
    notFound: false
  };
}
