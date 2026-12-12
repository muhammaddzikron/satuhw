import type {
  GptChatMessage,
  GptConversationClassification,
  GptConversationIntent,
  GptSocialPrefixType
} from './types.ts';

export const PURE_SOCIAL_INTENTS = new Set<GptConversationIntent>([
  'GREETING',
  'GRATITUDE',
  'FAREWELL',
  'APOLOGY',
  'COMPLIMENT',
  'CASUAL_CONVERSATION',
  'EMOTIONAL_RESPONSE'
]);

const QUESTION_WORD_RE =
  /(\?|apa\s+(itu|saja|isi|tujuan|makna|arti|perbedaan|syarat|tugas|fungsi|berita|kabar\s+terbaru)|siapa\s+(pendiri|ketua|tokoh|pencipta|pemimpin|pengurus)|kapan\s+(berdiri|didirikan|lahir|dibangkitkan|pelatihan|muktamar|kegiatan)|dimana|di\s*mana|bagaimana\s+(cara|sejarah|proses|langkah|prosedur|syarat)|mengapa|kenapa|jelaskan|sebutkan|uraikan|ceritakan|bandingkan|buatkan|berikan|tuliskan|carikan|tampilkan|daftar\s+materi)/i;

const DOMAIN_OR_QUESTION_RE =
  /(apa\s+(itu|saja|isi|tujuan|makna|arti|perbedaan|syarat|tugas|fungsi|berita|kabar\s+terbaru)|siapa\s+(pendiri|ketua|tokoh|pencipta|pemimpin|pengurus)|kapan\s+(berdiri|didirikan|lahir|dibangkitkan|pelatihan|muktamar|kegiatan)|dimana|di\s*mana|bagaimana\s+(cara|sejarah|proses|langkah|prosedur|syarat)|mengapa|kenapa|jelaskan|sebutkan|uraikan|ceritakan|bandingkan|buatkan|berikan|tuliskan|carikan|tampilkan|daftar\s+materi|hizbul\s*wathan|\bhw\b|muhammadiyah|athfal|pengenal|penghela|penuntun|jaya\s*melati|jati\s*[12]|jaya\s*matahari|jari\s*[12]|jaya\s*pertiwi|jawi|sugli|qabilah|kwarda|kwarpus|kwarwil|janji\s*pandu|undang-?undang\s*pandu|muktamar|pelatihan|diklat|kta\s*hw|nbm|semboyan|mars\s*hw|lambang\s*hw|seragam\s*hw|tanda\s*pengenal|pbb|tali\s*temali|sandi|morse|semaphore|kompas|p3k|berkemah|perkemahan|latihan\s*soal|kuis)/i;

const ASSISTANT_VOCATIVE_RE =
  /\b(gpt\s*hw|asisten\s*sahabat\s*hw|sahabat\s*hw|asisten\s*hw|salam\s+pandu(?:\s+hw)?)\b/gi;

const FOLLOW_UP_CUE_RE =
  /(\bitu\b|\btersebut\b|\bsebelumnya\b|\btadi\b|lebih\s*lanjut|lebih\s*detail|lanjutkan|jelaskan\s*lagi|uraikan\s*lagi|bagaimana\s*caranya|contohnya|maksudnya|poin\s*(ke|nomor|\d+)|bagian\s*(itu|tersebut|tadi)|materi\s*sebelumnya|siapa\s+pendirinya|kapan\s+berdirinya|apa\s+tujuannya|apa\s+syaratnya|apa\s+manfaatnya|bagaimana\s+sejarahnya|apa\s+contohnya|terus\s+(bagaimana|gimana|apa)|lalu\s+(siapa|apa|bagaimana|kapan)|kalau\s+(itu|yang\s+tadi))/i;

const OTHER_REQUEST_CUE_RE =
  /(buatkan|tolong\s+buat|bikinkan|susunkan|rangkumkan|ringkaskan|terjemahkan|ubah\s+menjadi|bantu\s+(saya\s+)?(buat|menulis|susun|rangkum|siapkan)|contoh\s+(sambutan|doa|pantun|yel|ice\s*breaking|pidato|surat|proposal|acara))/i;

const EMOTIONAL_POSITIVE_RE =
  /\b(alhamdulillah\s+(lulus|berhasil|senang|bahagia|lega|sukses|lolos|diterima)|senang\s+banget|bahagia\s+banget|lagi\s+senang|bangga\s+banget|semangat\s+banget|bersyukur\s+banget|yeay|hore|asik)\b/i;

const EMOTIONAL_STRESS_OR_SAD_RE =
  /\b(lagi\s+(sedih|capek|lelah|galau|bingung|pusing|stres|stress|grogi|deg-?degan|down|bete|jenuh|bosan|kurang\s+semangat)|merasa\s+(sedih|lelah|capek|grogi|takut|ragu|bingung|stres)|capek\s+banget|lelah\s+banget|sedih\s+banget|grogi\s+(nih|banget|mau)|deg-?degan\s+(nih|banget|mau)|butuh\s+semangat|lagi\s+drop|susah\s+fokus)\b/i;

function normalizeText(text: string): string {
  return String(text || '')
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTrailingPunct(text: string): string {
  return text.replace(/[!.,?~\s]+$/g, '').trim();
}

function pickVariant(variants: string[], seedText: string, historyLength: number): string {
  if (variants.length === 0) return '';
  let hash = historyLength * 31;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return variants[hash % variants.length];
}

function hasPreviousKnowledgeTurn(history: GptChatMessage[]): boolean {
  return history.some((m) => {
    if (m.role !== 'user') return false;
    if (m.intent && PURE_SOCIAL_INTENTS.has(m.intent)) return false;
    const text = normalizeText(m.content);
    if (!text) return false;
    // Heuristic fallback for legacy messages stored without `intent`
    if (isPureSocialMessageHeuristic(text)) return false;
    return true;
  });
}

export function isPureSocialMessageHeuristic(text: string): boolean {
  const lower = stripTrailingPunct(normalizeText(text)).toLowerCase();
  if (!lower) return true;
  const withoutVocative = lower.replace(ASSISTANT_VOCATIVE_RE, ' ').replace(/\s+/g, ' ').trim();
  if (withoutVocative && DOMAIN_OR_QUESTION_RE.test(withoutVocative)) return false;
  if (
    /^(ass?alamu'?alaikum|ass?alammualaikum|wa'?alaikumussalam|salam|halo|hai|hei|hi|hello|selamat\s+(pagi|siang|sore|malam|tidur|beristirahat|tinggal)|pagi|siang|sore|malam|apa\s+kabar|gimana\s+kabar|bagaimana\s+kabar|terima\s*kasih|makasih|trimakasih|trims|thanks|thank\s*you|syukron|jazak(a|u)llah|matur\s*nuwun|suwun|sama-?sama|oke|ok|siap|sip|baik|mantap|keren|hebat|maaf|sorry|sampai\s*jumpa|dadah|bye|wass?alamu'?alaikum|sudah\s+jelas|paham|mengerti|kamu\s+siapa|siapa\s+kamu|lagi\s+apa)/.test(
      lower
    ) &&
    lower.split(/\s+/).length <= 10
  ) {
    return true;
  }
  return false;
}

interface SocialPrefixMatch {
  type: GptSocialPrefixType;
  remainder: string;
}

/**
 * Extracts a leading social greeting/thanks/apology when paired with a real question or request.
 * Example: "Selamat pagi GPT HW, apa itu Jaya Melati 1?" -> { type: 'pagi', remainder: 'apa itu Jaya Melati 1?' }
 */
function extractCombinedSocialPrefix(rawText: string): SocialPrefixMatch | null {
  const text = normalizeText(rawText);
  const patterns: Array<{ type: GptSocialPrefixType; re: RegExp }> = [
    {
      type: 'salam_islam',
      re: /^(?:ass?alamm?u['\s-]*alaikum(?:\s+warahmatullahi(?:\s+wabarakatuh)?)?(?:\s+wr\.?\s*wb\.?)?)(?:\s+(?:gpt\s*hw|asisten|sahabat\s*hw|min|kak|mas|mbak|pak|bu|ustadz|ramanda|ibunda|rakanda|ayunda))?[\s,!.:;-]+(.+)$/i
    },
    {
      type: 'pagi',
      re: /^(?:(?:selamat|met)\s+pagi|pagi)(?:\s+(?:gpt\s*hw|asisten|sahabat\s*hw|semua|kak|min|ya|juga))?[\s,!.:;-]+(.+)$/i
    },
    {
      type: 'siang',
      re: /^(?:(?:selamat|met)\s+siang|siang)(?:\s+(?:gpt\s*hw|asisten|sahabat\s*hw|semua|kak|min|ya|juga))?[\s,!.:;-]+(.+)$/i
    },
    {
      type: 'sore',
      re: /^(?:(?:selamat|met)\s+sore|sore)(?:\s+(?:gpt\s*hw|asisten|sahabat\s*hw|semua|kak|min|ya|juga))?[\s,!.:;-]+(.+)$/i
    },
    {
      type: 'malam',
      re: /^(?:(?:selamat|met)\s+malam|malam)(?:\s+(?:gpt\s*hw|asisten|sahabat\s*hw|semua|kak|min|ya|juga))?[\s,!.:;-]+(.+)$/i
    },
    {
      type: 'greeting',
      re: /^(?:halo|hallo|hai|hei|hi|hello|permisi)(?:\s+(?:gpt\s*hw|asisten|sahabat\s*hw|min|kak))?[\s,!.:;-]+(.+)$/i
    },
    {
      type: 'gratitude',
      re: /^(?:terima\s*kasih(?:\s+banyak)?|makasih(?:\s+banyak)?|trimakasih|trims|syukron|matur\s*nuwun|thanks?|thank\s*you)(?:\s+(?:gpt\s*hw|ya|banget|banyak|atas\s+jawabannya))?[\s,!.:;-]+(.+)$/i
    },
    {
      type: 'apology',
      re: /^(?:mohon\s+maaf|maaf(?:\s+(?:ya|mengganggu|merepotkan|numpang\s+tanya|mau\s+tanya))?|punten|sorry|permisi\s+mau\s+tanya)(?:\s+(?:gpt\s*hw|kak|min))?[\s,!.:;-]+(.+)$/i
    }
  ];

  for (const { type, re } of patterns) {
    const m = text.match(re);
    if (!m || !m[1]) continue;
    const remainder = m[1].trim();
    if (!remainder) continue;
    // Strip filler connectors like "mau tanya", "ingin bertanya"
    const cleanedRemainder = remainder
      .replace(/^(?:saya\s+|aku\s+)?(?:mau|ingin|hendak|boleh)\s+(?:tanya|bertanya|nanya|diskusi|tahu)(?:\s+dong|\s+nih|\s+ya)?[\s,:-]*/i, '')
      .trim();
    const candidate = cleanedRemainder || remainder;

    // Make sure the remainder is genuinely a substantive question/request and NOT just another social phrase
    const remLower = stripTrailingPunct(candidate).toLowerCase();
    const isJustSocialTail =
      /^(apa\s+kabar|gimana\s+kabar(?:nya)?|sehat|terima\s*kasih|makasih|trimakasih|gpt\s*hw|sahabat\s*hw|semoga\s+sehat|salam\s+pandu(?:\s+hw)?|ya|nih|dong|kak|min|keren|mantap|hebat|sampai\s+jumpa|dadah)$/.test(
        remLower
      );
    if (isJustSocialTail) continue;

    if (
      DOMAIN_OR_QUESTION_RE.test(candidate) ||
      FOLLOW_UP_CUE_RE.test(candidate) ||
      OTHER_REQUEST_CUE_RE.test(candidate) ||
      candidate.includes('?') ||
      candidate.split(/\s+/).length >= 3
    ) {
      return { type, remainder: candidate };
    }
  }
  return null;
}

function buildGreetingReply(lower: string, raw: string, historyLen: number, assistantName: string): string {
  // 1. Islamic Salam (long vs short, and with "apa kabar")
  if (/ass?alamm?u['\s-]*alaikum/i.test(lower)) {
    if (/apa\s+kabar|gimana\s+kabar|bagaimana\s+kabar/i.test(lower)) {
      return `Wa'alaikumussalam warahmatullahi wabarakatuh. Alhamdulillah, kabar baik dan siap membantu! 😊 Bagaimana kabar Anda hari ini? Ada yang bisa saya bantu?`;
    }
    const isLongSalam = /warahmatullahi|wabarakatuh|wr\.?\s*wb/i.test(lower);
    if (isLongSalam) {
      return pickVariant(
        [
          `Wa'alaikumussalam warahmatullahi wabarakatuh. Selamat datang di ${assistantName}! Ada yang ingin ditanyakan atau dipelajari hari ini?`,
          `Wa'alaikumussalam warahmatullahi wabarakatuh. Alhamdulillah, senang bertemu dengan Anda di ${assistantName}! Ada hal seputar Hizbul Wathan yang ingin kita bahas?`,
          `Wa'alaikumussalam warahmatullahi wabarakatuh. Salam Pandu HW! Silakan, ada yang bisa saya bantu hari ini?`
        ],
        raw,
        historyLen
      );
    }
    return pickVariant(
      [
        "Wa'alaikumussalam warahmatullahi wabarakatuh. Apa kabar? Ada yang bisa saya bantu hari ini?",
        `Wa'alaikumussalam warahmatullahi wabarakatuh. Senang bisa menyapa Anda di ${assistantName}! Ada yang ingin kita diskusikan hari ini?`,
        "Wa'alaikumussalam warahmatullahi wabarakatuh. Salam Pandu HW! Ada hal menarik tentang Hizbul Wathan yang ingin ditanyakan?"
      ],
      raw,
      historyLen
    );
  }

  // 2. Time-based greetings
  if (/\bpagi\b|good\s+morning/i.test(lower)) {
    if (/gpt\s*hw|sahabat\s*hw/i.test(lower)) {
      return pickVariant(
        [
          'Selamat pagi! Salam Pandu HW! Ada hal menarik yang ingin kita bahas hari ini?',
          'Selamat pagi! 😊 Semangat mengawali hari bersama Hizbul Wathan. Ada yang bisa saya bantu pagi ini?'
        ],
        raw,
        historyLen
      );
    }
    return pickVariant(
      [
        'Selamat pagi! 😊 Semoga hari ini penuh semangat dan keberkahan. Ada yang bisa saya bantu?',
        'Selamat pagi! Salam Pandu HW! Semoga aktivitas hari ini berjalan lancar. Ada yang ingin kita bahas?',
        'Selamat pagi! 😊 Semoga harinya menyenangkan dan penuh energi positif. Silakan kalau ada yang ingin ditanyakan.'
      ],
      raw,
      historyLen
    );
  }

  if (/\bsiang\b|good\s+afternoon/i.test(lower)) {
    return pickVariant(
      [
        'Selamat siang! Semoga aktivitas hari ini berjalan lancar. Ada yang bisa saya bantu?',
        'Selamat siang! 😊 Tetap semangat menjalani aktivitas hari ini. Ada hal yang ingin kita diskusikan?',
        'Selamat siang! Salam Pandu HW! Silakan, ada yang ingin ditanyakan atau dipelajari siang ini?'
      ],
      raw,
      historyLen
    );
  }

  if (/\bsore\b/i.test(lower)) {
    return pickVariant(
      [
        'Selamat sore! Semoga tetap semangat menjalankan aktivitas. Apa yang ingin kita diskusikan?',
        'Selamat sore! 😊 Semoga harinya produktif dan menyenangkan. Ada yang bisa saya bantu sore ini?',
        'Selamat sore! Salam Pandu HW! Ada materi atau informasi Hizbul Wathan yang ingin ditanyakan?'
      ],
      raw,
      historyLen
    );
  }

  if (/\bmalam\b|good\s+evening/i.test(lower)) {
    return pickVariant(
      [
        'Selamat malam! Semoga malam ini menyenangkan. Ada yang bisa saya bantu?',
        'Selamat malam! 😊 Semoga suasana malam ini tenang dan nyaman. Ada yang ingin kita bahas atau pelajari?',
        'Selamat malam! Salam Pandu HW! Silakan, ada yang bisa saya bantu malam ini?'
      ],
      raw,
      historyLen
    );
  }

  // 3. Asking how GPT HW is doing
  if (/apa\s+kabar|gimana\s+kabar|bagaimana\s+kabar|kabarnya|kabarmu/i.test(lower)) {
    return pickVariant(
      [
        'Alhamdulillah, kabar baik dan siap membantu! 😊 Bagaimana kabar Anda hari ini? Ada yang ingin kita bahas?',
        'Alhamdulillah, sehat dan penuh semangat Pandu HW! Bagaimana kabar Anda? Ada yang bisa saya bantu hari ini?'
      ],
      raw,
      historyLen
    );
  }

  // 4. Salam Pandu HW
  if (/salam\s+pandu/i.test(lower)) {
    return pickVariant(
      [
        'Salam Pandu HW! Semangat berkarya dan terus belajar bersama Hizbul Wathan. Ada yang bisa saya bantu hari ini?',
        'Salam Pandu HW! 😊 Senang bertemu dengan sesama sahabat pandu. Ada topik yang ingin kita diskusikan?'
      ],
      raw,
      historyLen
    );
  }

  // 5. General Halo / Hai / Tes
  if (/^(tes|test|cek|ping)$/i.test(stripTrailingPunct(lower))) {
    return `${assistantName} aktif dan siap membantu! 😊 Silakan sampaikan pertanyaan atau topik yang ingin Anda bahas.`;
  }

  return pickVariant(
    [
      `Halo! 😊 Salam Pandu HW! Ada yang bisa ${assistantName} bantu hari ini?`,
      `Hai! Senang bisa menyapa Anda di ${assistantName}. Ada hal menarik tentang Hizbul Wathan yang ingin kita diskusikan?`,
      `Halo, sahabat HW! 😊 Silakan, ada yang ingin ditanyakan atau dipelajari hari ini?`
    ],
    raw,
    historyLen
  );
}

function buildGratitudeReply(lower: string, raw: string, historyLen: number): string {
  // Satisfaction + gratitude (e.g. "Sudah jelas, terima kasih", "Paham, makasih")
  if (/(sudah\s+(jelas|paham|mengerti|ngerti)|jelas\s+banget|paham\s+banget|alhamdulillah.*(jelas|paham|mengerti))/i.test(lower)) {
    return pickVariant(
      [
        'Alhamdulillah, senang bisa membantu! Semoga ilmunya bermanfaat. 😊',
        'Alhamdulillah kalau sudah jelas! 😊 Semoga bermanfaat dan sukses selalu bersama Hizbul Wathan.',
        'Senang mendengarnya! Semoga bermanfaat, dan jangan ragu bertanya lagi kapan pun dibutuhkan. 😊'
      ],
      raw,
      historyLen
    );
  }

  if (/jazak(a|u)llah/i.test(lower)) {
    return pickVariant(
      [
        'Wa iyyakum! 😊 Sama-sama, dengan senang hati. Semoga ilmunya membawa keberkahan dan manfaat.',
        'Aamiin, wa iyyakum! Senang sekali bisa membantu. Salam Pandu HW!'
      ],
      raw,
      historyLen
    );
  }

  if (/syukron/i.test(lower)) {
    return pickVariant(
      [
        "Afwan! 😊 Sama-sama, dengan senang hati. Semoga bermanfaat. Salam Pandu HW!",
        "Afwan, senang bisa membantu! Semangat terus belajar dan berkarya bersama Hizbul Wathan."
      ],
      raw,
      historyLen
    );
  }

  if (/matur\s*nuwun|suwun/i.test(lower)) {
    return pickVariant(
      [
        'Sami-sami, dengan senang hati! 😊 Semoga bermanfaat. Salam Pandu HW!',
        'Sami-sami! Senang bisa membantu. Semangat terus berkarya bersama Hizbul Wathan!'
      ],
      raw,
      historyLen
    );
  }

  return pickVariant(
    [
      'Sama-sama, dengan senang hati! 😊 Semoga bermanfaat. Salam Pandu HW!',
      'Sama-sama! Senang bisa membantu. Kalau ada hal lain yang ingin dibahas, silakan tanyakan kapan saja.',
      'Dengan senang hati! Semoga sukses selalu.',
      'Sama-sama, semangat terus belajar dan berkarya bersama Hizbul Wathan!'
    ],
    raw,
    historyLen
  );
}

function buildFarewellReply(lower: string, raw: string, historyLen: number): string {
  if (/selamat\s+(tidur|beristirahat|istirahat)|mau\s+tidur|ngantuk/i.test(lower)) {
    return pickVariant(
      [
        'Selamat beristirahat! Semoga esok lebih bersemangat. 😊',
        'Selamat beristirahat, semoga tidurnya nyenyak dan besok bangun dengan energi baru. 😊'
      ],
      raw,
      historyLen
    );
  }

  if (/wass?alamm?u['\s-]*alaikum/i.test(lower)) {
    return pickVariant(
      [
        "Wa'alaikumussalam warahmatullahi wabarakatuh. Sampai jumpa lagi! Tetap semangat dan salam Pandu HW!",
        "Wa'alaikumussalam warahmatullahi wabarakatuh. Terima kasih sudah berbincang, semoga harinya selalu penuh keberkahan!"
      ],
      raw,
      historyLen
    );
  }

  return pickVariant(
    [
      'Sampai jumpa lagi! Tetap semangat dan salam Pandu HW!',
      'Sampai jumpa kembali! 😊 Semoga aktivitas Anda lancar dan penuh keberkahan.',
      'Baik, terima kasih sudah berbincang! Kapan pun butuh bantuan lagi, saya siap menemani. Salam Pandu HW!'
    ],
    raw,
    historyLen
  );
}

function buildApologyReply(raw: string, historyLen: number): string {
  return pickVariant(
    [
      'Tidak apa-apa, santai saja! 😊 Silakan, ada yang ingin ditanyakan?',
      'Tidak masalah sama sekali! Santai saja ya, silakan lanjutkan apa yang ingin dibahas.',
      'Sama sekali tidak merepotkan! 😊 Saya justru senang bisa membantu. Ada yang bisa kita diskusikan?'
    ],
    raw,
    historyLen
  );
}

function buildComplimentReply(raw: string, historyLen: number, assistantName: string): string {
  return pickVariant(
    [
      'Terima kasih! 😊 Senang bisa menjadi teman belajar dan berbagi pengetahuan tentang Hizbul Wathan.',
      `Wah, terima kasih banyak atas apresiasinya! 😊 ${assistantName} siap terus membantu Anda belajar dan berkarya bersama Hizbul Wathan.`,
      'Alhamdulillah, terima kasih! Senang sekali kalau bisa bermanfaat. Ada hal lain yang ingin kita bahas bersama?'
    ],
    raw,
    historyLen
  );
}

function buildCasualQuickReply(lower: string, raw: string, historyLen: number, assistantName: string): string | null {
  if (/^(sudah\s+(jelas|paham|mengerti|ngerti)|paham|mengerti|oh\s+(begitu|gitu|oke|iya|paham)|ooh+|wah\s+jelas)$/i.test(lower)) {
    return pickVariant(
      [
        'Alhamdulillah kalau sudah jelas! 😊 Kalau masih ada yang ingin ditanyakan atau diperdalam, silakan ya.',
        'Senang bisa membantu menjelaskan! 😊 Ada topik lain tentang Hizbul Wathan yang ingin kita bahas?'
      ],
      raw,
      historyLen
    );
  }

  if (
    /^(?:oke|ok|okey|okay|siap|sip|siapp+|baik|baiklah|iya|ya|betul|benar|setuju|mantap\s*jiwa|notedd?|noted|sipp+|paham|mengerti|jelas|gas|lanjut)(?:[\s,]+(?:oke|ok|okey|okay|siap|sip|siapp+|baik|baiklah|iya|ya|kak|min|bang|mas|mbak|gpt\s*hw|paham|mengerti|jelas|noted|terima\s*kasih|deh|nih|dong)){0,2}$/i.test(
      lower
    )
  ) {
    return pickVariant(
      [
        'Siap! 😊 Kalau ada yang ingin ditanyakan lagi, langsung sampaikan saja ya.',
        'Baik! Senang bisa menemani. Silakan kalau ada hal lain yang ingin kita diskusikan.'
      ],
      raw,
      historyLen
    );
  }

  if (/^(haha+|hehe+|hihi+|wkwk+|wk+|xixi+|🤣|😂|😄|😊|👍|🙏|🔥|❤️)+$/i.test(lower)) {
    return pickVariant(
      [
        'Haha, senang melihat Anda ceria! 😊 Ada topik seru yang ingin kita obrolkan hari ini?',
        'Terima kasih! 😊 Ada hal yang bisa saya bantu hari ini?'
      ],
      raw,
      historyLen
    );
  }

  if (/^(kamu\s+siapa|siapa\s+(kamu|namamu|nama\s+kamu)|perkenalkan\s+dirimu|kenalan\s+(yuk|dong)|kamu\s+bisa\s+apa(?:\s+saja)?)$/i.test(lower)) {
    return `Saya ${assistantName}, Asisten Sahabat Hizbul Wathan di aplikasi SATU HW! 😊 Saya siap membantu Anda mencari referensi langsung dari database GPT HW dan Manajemen Materi — mulai dari pengertian, sejarah, Janji & Undang-Undang Pandu, hingga materi pelatihan. Ada yang ingin kita bahas hari ini?`;
  }

  if (/^(lagi\s+apa|sedang\s+apa|lagi\s+ngapain|ngapain)$/i.test(lower)) {
    return pickVariant(
      [
        'Lagi siap siaga menemani sahabat HW belajar dan berdiskusi nih! 😊 Anda sendiri sedang sibuk kegiatan apa hari ini?',
        'Sedang siap sedia membantu sahabat Hizbul Wathan! 😊 Ada yang ingin kita obrolkan atau pelajari bareng?'
      ],
      raw,
      historyLen
    );
  }

  return null;
}

/**
 * Primary Intent Recognition Gate (runs BEFORE RAG retrieval, embeddings, or Google Search).
 * Classifies every message into one of 10 conversational intents and determines the optimal route:
 * - direct_social: instant, zero-token, natural Indonesian reply (0 DB lookups, 0 Search, 0 LLM tokens)
 * - lightweight_chat: warm Gemini conversational reply without RAG/Search/references
 * - knowledge_rag: full Answer-First Hybrid RAG + optional Google Search + references
 */
export function classifyUserMessage(
  rawMessage: string,
  history: GptChatMessage[] = [],
  assistantName = 'GPT HW'
): GptConversationClassification {
  const originalMessage = normalizeText(rawMessage);
  const lower = stripTrailingPunct(originalMessage).toLowerCase();
  const wordCount = lower ? lower.split(/\s+/).length : 0;

  // 1. Check combined message FIRST (e.g., "Selamat pagi GPT HW, apa itu Jaya Melati 1?", "Assalamu'alaikum, siapa pendirinya?")
  const combined = extractCombinedSocialPrefix(originalMessage);
  if (combined) {
    const coreLower = combined.remainder.toLowerCase();
    const isFollowUp =
      hasPreviousKnowledgeTurn(history) &&
      (FOLLOW_UP_CUE_RE.test(coreLower) ||
        (combined.remainder.split(/\s+/).length <= 4 && !DOMAIN_OR_QUESTION_RE.test(coreLower)));

    return {
      intent: isFollowUp
        ? 'FOLLOW_UP_QUESTION'
        : OTHER_REQUEST_CUE_RE.test(coreLower)
          ? 'OTHER_REQUEST'
          : 'KNOWLEDGE_QUESTION',
      routeMode: 'knowledge_rag',
      originalMessage,
      coreQuestion: combined.remainder,
      socialPrefixType: combined.type
    };
  }

  // 2. Check if message contains explicit HW/knowledge question or request cues
  // Strip assistant vocatives ("GPT HW", "Sahabat HW", "Salam Pandu HW") first so
  // "Pagi GPT HW", "GPT HW keren!", and "Terima kasih GPT HW" are never mistaken for HW knowledge queries.
  const withoutVocative = originalMessage
    .replace(ASSISTANT_VOCATIVE_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hasDomainOrQuestionCue =
    withoutVocative.length > 0 && DOMAIN_OR_QUESTION_RE.test(withoutVocative);
  const hasQuestionWordCue = QUESTION_WORD_RE.test(withoutVocative);
  const hasOtherRequestCue = OTHER_REQUEST_CUE_RE.test(originalMessage);

  // 3. Pure Social Intents (only when NOT asking a substantive knowledge question)
  if (!hasDomainOrQuestionCue && !hasOtherRequestCue) {
    // B. GRATITUDE (including satisfaction + thanks like "Sudah jelas, terima kasih")
    if (
      /\b(terima\s*kasih|terimakasih|makasih|trimakasih|trims|tq|thx|thanks|thank\s*you|syukron|jazak(a|u)llah|matur\s*nuwun|suwun)\b/i.test(
        lower
      ) &&
      wordCount <= 12
    ) {
      return {
        intent: 'GRATITUDE',
        routeMode: 'direct_social',
        originalMessage,
        coreQuestion: '',
        socialPrefixType: 'gratitude',
        directReply: buildGratitudeReply(lower, originalMessage, history.length)
      };
    }

    // C. FAREWELL (sampai jumpa, dadah, bye, selamat tidur, wassalamu'alaikum, pamit)
    if (
      /\b(sampai\s+jumpa|dadah|daah|bye|goodbye|pamit|duluan\s+ya|selamat\s+(tinggal|tidur|beristirahat|istirahat)|mau\s+tidur|wass?alamm?u['\s-]*alaikum|cukup\s+sekian|sudah\s+dulu\s+ya)\b/i.test(
        lower
      ) &&
      wordCount <= 12
    ) {
      return {
        intent: 'FAREWELL',
        routeMode: 'direct_social',
        originalMessage,
        coreQuestion: '',
        socialPrefixType: null,
        directReply: buildFarewellReply(lower, originalMessage, history.length)
      };
    }

    // A. GREETING (Islamic salam, pagi/siang/sore/malam, halo/hai, apa kabar, salam pandu)
    if (
      /^(ass?alamm?u['\s-]*alaikum|wa['\s-]*alaikumussalam|selamat\s+(pagi|siang|sore|malam)|met\s+(pagi|siang|sore|malam)|pagi|siang|sore|malam|good\s+(morning|afternoon|evening)|halo|hallo|hai|hei|hi|hello|permisi|apa\s+kabar|gimana\s+kabar|bagaimana\s+kabar|salam\s+pandu|tes|test|cek|ping)\b/i.test(
        lower
      ) &&
      wordCount <= 10
    ) {
      const prefixType: GptSocialPrefixType = /ass?alam/i.test(lower)
        ? 'salam_islam'
        : /\bpagi\b|morning/i.test(lower)
          ? 'pagi'
          : /\bsiang\b|afternoon/i.test(lower)
            ? 'siang'
            : /\bsore\b/i.test(lower)
              ? 'sore'
              : /\bmalam\b|evening/i.test(lower)
                ? 'malam'
                : 'greeting';
      return {
        intent: 'GREETING',
        routeMode: 'direct_social',
        originalMessage,
        coreQuestion: '',
        socialPrefixType: prefixType,
        directReply: buildGreetingReply(lower, originalMessage, history.length, assistantName)
      };
    }

    // D. APOLOGY
    if (
      /\b(maaf|mohon\s+maaf|maafin|sorry|sori|punten|maap)\b/i.test(lower) &&
      wordCount <= 10
    ) {
      return {
        intent: 'APOLOGY',
        routeMode: 'direct_social',
        originalMessage,
        coreQuestion: '',
        socialPrefixType: 'apology',
        directReply: buildApologyReply(originalMessage, history.length)
      };
    }

    // E. COMPLIMENT
    if (
      /\b(keren|hebat|pintar|pinter|cerdas|bagus\s+banget|sangat\s+membantu|membantu\s+banget|mantap|mantul|luar\s+biasa|good\s+job|jago|cakep|terbaik|the\s+best|suka\s+banget)\b/i.test(
        lower
      ) &&
      wordCount <= 12
    ) {
      return {
        intent: 'COMPLIMENT',
        routeMode: 'direct_social',
        originalMessage,
        coreQuestion: '',
        socialPrefixType: null,
        directReply: buildComplimentReply(originalMessage, history.length, assistantName)
      };
    }

    // F. CASUAL_CONVERSATION (short acknowledgments, identity, light small talk)
    const quickCasual = buildCasualQuickReply(lower, originalMessage, history.length, assistantName);
    if (quickCasual) {
      return {
        intent: 'CASUAL_CONVERSATION',
        routeMode: 'direct_social',
        originalMessage,
        coreQuestion: '',
        socialPrefixType: null,
        directReply: quickCasual
      };
    }
  }

  // G. EMOTIONAL_RESPONSE (senang, sedih, lelah, grogi, deg-degan — even when mentioning HW training/activity, as long as not asking a knowledge question)
  if (
    !hasQuestionWordCue &&
    !hasOtherRequestCue &&
    (EMOTIONAL_POSITIVE_RE.test(lower) || EMOTIONAL_STRESS_OR_SAD_RE.test(lower))
  ) {
    return {
      intent: 'EMOTIONAL_RESPONSE',
      routeMode: 'lightweight_chat',
      originalMessage,
      coreQuestion: '',
      socialPrefixType: null
    };
  }

  // 4. FOLLOW_UP_QUESTION (must resolve against prior knowledge turns even if social turns happened in between!)
  const hasPriorKnowledge = hasPreviousKnowledgeTurn(history);
  if (hasPriorKnowledge && FOLLOW_UP_CUE_RE.test(lower)) {
    return {
      intent: 'FOLLOW_UP_QUESTION',
      routeMode: 'knowledge_rag',
      originalMessage,
      coreQuestion: originalMessage,
      socialPrefixType: null
    };
  }

  // Short possessive follow-up like "Siapa pendirinya?", "Kapan berdirinya?", "Apa syaratnya?", "Apa tujuannya?"
  if (
    hasPriorKnowledge &&
    wordCount <= 5 &&
    /\b\w+nya\b/i.test(lower) &&
    !/(hizbul\s*wathan|\bhw\b|muhammadiyah|athfal|pengenal|penghela|penuntun|melati|matahari|pertiwi|sugli|qabilah|kwarda)/i.test(
      lower
    )
  ) {
    return {
      intent: 'FOLLOW_UP_QUESTION',
      routeMode: 'knowledge_rag',
      originalMessage,
      coreQuestion: originalMessage,
      socialPrefixType: null
    };
  }

  // 5. OTHER_REQUEST (e.g., drafting speech, pantun, yel-yel, latihan soal)
  if (hasOtherRequestCue) {
    return {
      intent: 'OTHER_REQUEST',
      routeMode: 'knowledge_rag',
      originalMessage,
      coreQuestion: originalMessage,
      socialPrefixType: null
    };
  }

  // 6. Open-ended short casual chat (e.g. "hari ini cuacanya cerah ya", "aku baru pulang sekolah") with no question/HW cues
  if (
    !hasDomainOrQuestionCue &&
    !originalMessage.includes('?') &&
    wordCount <= 12 &&
    /\b(aku|saya|gue|gw|hari\s+ini|cuaca|hujan|panas|cerah|lapar|ngopi|pulang|berangkat|santai|gabut|capek|seru|asik|rame)\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'CASUAL_CONVERSATION',
      routeMode: 'lightweight_chat',
      originalMessage,
      coreQuestion: '',
      socialPrefixType: null
    };
  }

  // 7. Default -> KNOWLEDGE_QUESTION (full Answer-First RAG + Google Search)
  return {
    intent: 'KNOWLEDGE_QUESTION',
    routeMode: 'knowledge_rag',
    originalMessage,
    coreQuestion: originalMessage,
    socialPrefixType: null
  };
}

export function getSocialPrefixInstruction(prefixType: GptSocialPrefixType | null | undefined): string {
  switch (prefixType) {
    case 'salam_islam':
      return 'PESAN GABUNGAN (Salam Islam + Pertanyaan): Awali jawabanmu dengan membalas salam secara natural ("Wa\'alaikumussalam warahmatullahi wabarakatuh. "), lalu langsung jawab inti pertanyaan pengguna pada kalimat berikutnya.';
    case 'pagi':
      return 'PESAN GABUNGAN (Sapaan Pagi + Pertanyaan): Awali jawabanmu dengan "Selamat pagi! 😊 ", lalu langsung jawab inti pertanyaan pengguna pada kalimat yang sama atau berikutnya.';
    case 'siang':
      return 'PESAN GABUNGAN (Sapaan Siang + Pertanyaan): Awali jawabanmu dengan "Selamat siang! ", lalu langsung jawab inti pertanyaan pengguna.';
    case 'sore':
      return 'PESAN GABUNGAN (Sapaan Sore + Pertanyaan): Awali jawabanmu dengan "Selamat sore! ", lalu langsung jawab inti pertanyaan pengguna.';
    case 'malam':
      return 'PESAN GABUNGAN (Sapaan Malam + Pertanyaan): Awali jawabanmu dengan "Selamat malam! ", lalu langsung jawab inti pertanyaan pengguna.';
    case 'greeting':
      return 'PESAN GABUNGAN (Sapaan + Pertanyaan): Awali jawabanmu dengan sapaan hangat singkat (misal "Halo! 😊 "), lalu langsung jawab inti pertanyaan pengguna.';
    case 'gratitude':
      return 'PESAN GABUNGAN (Terima Kasih + Pertanyaan): Awali dengan "Sama-sama! 😊 ", lalu langsung jawab inti pertanyaan lanjutannya.';
    case 'apology':
      return 'PESAN GABUNGAN (Permintaan Maaf + Pertanyaan): Awali dengan respon ramah singkat (misal "Tidak apa-apa, santai saja! "), lalu langsung jawab inti pertanyaan pengguna.';
    default:
      return '';
  }
}
