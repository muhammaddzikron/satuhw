import {
  SktExamSession,
  SktExamStatus,
  SktJenjangId,
  SktPelatihAssignment,
  SktQuestion,
  SktScoreItem,
  SktTingkatId,
  User,
} from '../types';
import { resolveSingleCode } from '../data/kwardaList';

export interface SktTingkatMeta {
  id: SktTingkatId;
  jenjang: SktJenjangId;
  label: string;
  fullLabel: string;
  stlLabel: string;
  shortCode: string;
  order: number;
}

export interface SktJenjangMeta {
  id: SktJenjangId;
  label: string;
  shortLabel: string;
  colorClass: string;
  badgeClass: string;
  tingkatList: SktTingkatMeta[];
}

export const SKT_JENJANG_CATALOG: SktJenjangMeta[] = [
  {
    id: 'athfal',
    label: 'Pandu Athfal',
    shortLabel: 'Athfal',
    colorClass: 'from-emerald-500 to-teal-600',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    tingkatList: [
      {
        id: 'melati_1',
        jenjang: 'athfal',
        label: 'Melati 1',
        fullLabel: 'Pandu Athfal – Melati 1',
        stlLabel: 'ATHFAL MELATI SATU',
        shortCode: 'AM1',
        order: 1,
      },
      {
        id: 'melati_2',
        jenjang: 'athfal',
        label: 'Melati 2',
        fullLabel: 'Pandu Athfal – Melati 2',
        stlLabel: 'ATHFAL MELATI DUA',
        shortCode: 'AM2',
        order: 2,
      },
      {
        id: 'melati_3',
        jenjang: 'athfal',
        label: 'Melati 3',
        fullLabel: 'Pandu Athfal – Melati 3',
        stlLabel: 'ATHFAL MELATI TIGA',
        shortCode: 'AM3',
        order: 3,
      },
    ],
  },
  {
    id: 'pengenal',
    label: 'Pandu Pengenal',
    shortLabel: 'Pengenal',
    colorClass: 'from-amber-500 to-orange-600',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    tingkatList: [
      {
        id: 'purwa',
        jenjang: 'pengenal',
        label: 'Purwa',
        fullLabel: 'Pandu Pengenal – Purwa',
        stlLabel: 'PENGENAL PURWA',
        shortCode: 'PN1',
        order: 4,
      },
      {
        id: 'madya',
        jenjang: 'pengenal',
        label: 'Madya',
        fullLabel: 'Pandu Pengenal – Madya',
        stlLabel: 'PENGENAL MADYA',
        shortCode: 'PN2',
        order: 5,
      },
      {
        id: 'utama',
        jenjang: 'pengenal',
        label: 'Utama',
        fullLabel: 'Pandu Pengenal – Utama',
        stlLabel: 'PENGENAL UTAMA',
        shortCode: 'PN3',
        order: 6,
      },
    ],
  },
  {
    id: 'penghela',
    label: 'Pandu Penghela',
    shortLabel: 'Penghela',
    colorClass: 'from-sky-500 to-indigo-600',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    tingkatList: [
      {
        id: 'taruna_melati_1',
        jenjang: 'penghela',
        label: 'Taruna Melati 1',
        fullLabel: 'Pandu Penghela – Taruna Melati 1',
        stlLabel: 'PENGHELA TARUNA MELATI SATU',
        shortCode: 'PH1',
        order: 7,
      },
      {
        id: 'taruna_melati_2',
        jenjang: 'penghela',
        label: 'Taruna Melati 2',
        fullLabel: 'Pandu Penghela – Taruna Melati 2',
        stlLabel: 'PENGHELA TARUNA MELATI DUA',
        shortCode: 'PH2',
        order: 8,
      },
    ],
  },
  {
    id: 'penuntun',
    label: 'Pandu Penuntun',
    shortLabel: 'Penuntun',
    colorClass: 'from-purple-600 to-fuchsia-600',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    tingkatList: [
      {
        id: 'penuntun',
        jenjang: 'penuntun',
        label: 'Penuntun',
        fullLabel: 'Pandu Penuntun – Penuntun',
        stlLabel: 'PENUNTUN',
        shortCode: 'PT1',
        order: 9,
      },
    ],
  },
];

export const SKT_ALL_TINGKAT: SktTingkatMeta[] = SKT_JENJANG_CATALOG.flatMap((j) => j.tingkatList);

export function getSktJenjangMeta(jenjang?: string): SktJenjangMeta | undefined {
  const key = String(jenjang || '').trim().toLowerCase();
  return SKT_JENJANG_CATALOG.find((j) => j.id === key);
}

export function getSktTingkatMeta(tingkat?: string): SktTingkatMeta | undefined {
  const key = String(tingkat || '').trim().toLowerCase();
  return SKT_ALL_TINGKAT.find((t) => t.id === key);
}

export function getSktJenjangLabel(jenjang?: string): string {
  return getSktJenjangMeta(jenjang)?.label || String(jenjang || '-');
}

export function getSktTingkatLabel(tingkat?: string): string {
  return getSktTingkatMeta(tingkat)?.label || String(tingkat || '-');
}

export function getSktFullLabel(jenjang?: string, tingkat?: string): string {
  const meta = getSktTingkatMeta(tingkat);
  if (meta) return meta.fullLabel;
  return `${getSktJenjangLabel(jenjang)} – ${getSktTingkatLabel(tingkat)}`;
}

export function getSktStlNomenclature(tingkat?: string): string {
  return getSktTingkatMeta(tingkat)?.stlLabel || String(tingkat || '').toUpperCase();
}

export function getTingkatListForJenjang(jenjang: SktJenjangId): SktTingkatMeta[] {
  return getSktJenjangMeta(jenjang)?.tingkatList || [];
}

/**
 * Evaluates a single question score (1..5) per official SKT rules:
 * - 1..4 => Belum Tuntas (0% tuntas)
 * - 5    => Tuntas (100%)
 */
export function evaluateSingleSktScore(nilai: number): {
  nilai: 1 | 2 | 3 | 4 | 5;
  tuntas: boolean;
  persentase: number;
  label: string;
} {
  const clamped = Math.max(1, Math.min(5, Math.round(Number(nilai) || 1))) as 1 | 2 | 3 | 4 | 5;
  const tuntas = clamped === 5;
  return {
    nilai: clamped,
    tuntas,
    persentase: tuntas ? 100 : 0,
    label: tuntas ? 'Tuntas (100%)' : `Belum Tuntas (Nilai ${clamped}/5)`,
  };
}

/**
 * Computes exam progress, final score percentage, and status strictly from question scores.
 * Progress = (Jumlah Soal dengan Nilai 5 / Total Soal) * 100%
 */
export function computeExamProgress(
  totalQuestions: number,
  scores: Array<{ questionId: string; nilai: number }>
): {
  totalQuestions: number;
  assessedCount: number;
  tuntasCount: number;
  progressPercent: number;
  scorePercent: number;
  status: SktExamStatus;
} {
  const safeTotal = Math.max(0, Number(totalQuestions) || 0);
  const uniqueByQuestion = new Map<string, number>();
  scores.forEach((s) => {
    if (s.questionId && Number(s.nilai) >= 1 && Number(s.nilai) <= 5) {
      uniqueByQuestion.set(s.questionId, Math.round(Number(s.nilai)));
    }
  });

  const assessedCount = uniqueByQuestion.size;
  let tuntasCount = 0;
  uniqueByQuestion.forEach((val) => {
    if (val === 5) tuntasCount += 1;
  });

  const progressPercent = safeTotal > 0 ? Math.round((tuntasCount / safeTotal) * 100) : 0;
  const scorePercent = progressPercent;

  let status: SktExamStatus = 'belum_dimulai';
  if (assessedCount === 0) {
    status = 'belum_dimulai';
  } else if (safeTotal > 0 && tuntasCount >= safeTotal) {
    status = 'lulus';
  } else if (assessedCount < safeTotal) {
    status = 'sedang_diuji';
  } else {
    status = 'belum_tuntas';
  }

  return {
    totalQuestions: safeTotal,
    assessedCount,
    tuntasCount,
    progressPercent: Math.min(100, progressPercent),
    scorePercent: Math.min(100, scorePercent),
    status,
  };
}

export function getSktStatusMeta(status: SktExamStatus): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'lulus':
      return {
        label: 'Lulus',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dotClass: 'bg-emerald-500',
      };
    case 'belum_tuntas':
      return {
        label: 'Belum Tuntas',
        badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
        dotClass: 'bg-orange-500',
      };
    case 'sedang_diuji':
      return {
        label: 'Sedang Diuji',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        dotClass: 'bg-sky-500',
      };
    default:
      return {
        label: 'Belum Dimulai',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
        dotClass: 'bg-slate-400',
      };
  }
}

export function canDownloadStl(exam?: SktExamSession | null): boolean {
  if (!exam) return false;
  return exam.status === 'lulus' && Number(exam.progressPercent) >= 100 && Number(exam.totalQuestions) > 0;
}

export function normalizeSktWhatsappDigits(raw?: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildPelatihWhatsappUrl(
  rawPhone?: string,
  pelatihName?: string,
  qabilahName?: string
): string {
  const wa = normalizeSktWhatsappDigits(rawPhone);
  if (!wa || wa.length < 9) return '';
  const greeting = pelatihName ? `Halo Kak ${pelatihName}, ` : 'Halo, ';
  const qabilahSuffix = qabilahName ? ` di Qabilah ${qabilahName}` : ' di Qabilah';
  const text = `${greeting}kami dari Admin SATU HW. Kami ingin berkoordinasi terkait pelaksanaan Ujian Kenaikan Tingkat${qabilahSuffix}.`;
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}

export function extractMemberKtaNumber(user?: Partial<User> | null): string {
  if (!user) return '';
  const candidate =
    user.noKta ||
    user.nomorKta ||
    (user as any).kta ||
    (user as any).no_kta ||
    (user as any).ktaHw ||
    '';
  return String(candidate || '').trim();
}

export function formatIndonesianDateLong(dateStr?: string): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatIndonesianDateTime(dateStr?: string): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function normalizeQabilahCompare(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/\bqabilah\b/g, '')
    .replace(/\bqobilah\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Matches a Pelatih Qabilah assignment against a logged-in User object.
 */
export function getPelatihAssignmentsForUser(
  user: User | null | undefined,
  pelatihList: SktPelatihAssignment[]
): SktPelatihAssignment[] {
  if (!user) return [];
  const uid = String(user.id || user.uid || '').trim().toLowerCase();
  const email = String(user.email || '').trim().toLowerCase();
  return pelatihList.filter((p) => {
    if (p.status !== 'aktif') return false;
    const pId = String(p.memberId || '').trim().toLowerCase();
    const pEmail = String(p.email || '').trim().toLowerCase();
    return Boolean((uid && pId && uid === pId) || (email && pEmail && email === pEmail));
  });
}

/**
 * Strictly resolves a member/user's origin Kwarda / Qabilah PTMA code ('01'..'58').
 * Returns null if origin cannot be determined (never falls back to an unrelated Kwarda).
 */
export function resolveStrictMemberOrgCode(
  record?: Partial<User> | Record<string, any> | null
): string | null {
  if (!record) return null;
  const r = record as any;

  const rawCode = r.kodeKwarda || r.kwardaCode;
  if (rawCode) {
    const c = resolveSingleCode(String(rawCode));
    if (c) return c;
  }

  const rawPtma = r.qabilahPtma || r.ptma;
  if (rawPtma) {
    const c = resolveSingleCode(String(rawPtma));
    if (c) return c;
  }

  const rawQab = String(r.qabilah || r.asalQabilah || '').trim();
  if (rawQab) {
    const qCode = resolveSingleCode(rawQab);
    if (qCode && parseInt(qCode, 10) >= 36) return qCode;
  }

  const regionFields = [r.asalKwarda, r.asalDaerah, r.kwarda, r.kabupaten, r.kota].filter(Boolean);
  for (const cand of regionFields) {
    const c = resolveSingleCode(String(cand));
    if (c) return c;
  }

  if (rawQab) {
    const c = resolveSingleCode(rawQab);
    if (c) return c;
  }

  return null;
}

/**
 * Helper to parse loose Jenjang/Tingkat strings from Excel import sheets.
 */
export function parseJenjangTingkatFromText(
  jenjangRaw: string,
  tingkatRaw: string
): { jenjang: SktJenjangId; tingkat: SktTingkatId } | null {
  const jStr = String(jenjangRaw || '').toLowerCase().trim();
  const tStr = String(tingkatRaw || '').toLowerCase().replace(/[_-]+/g, ' ').trim();

  let jenjang: SktJenjangId | null = null;
  if (jStr.includes('athfal')) jenjang = 'athfal';
  else if (jStr.includes('pengenal')) jenjang = 'pengenal';
  else if (jStr.includes('penghela')) jenjang = 'penghela';
  else if (jStr.includes('penuntun')) jenjang = 'penuntun';

  let tingkat: SktTingkatId | null = null;
  if (tStr.includes('taruna') && (tStr.includes('2') || tStr.includes('dua'))) {
    tingkat = 'taruna_melati_2';
    jenjang = jenjang || 'penghela';
  } else if (tStr.includes('taruna') && (tStr.includes('1') || tStr.includes('satu'))) {
    tingkat = 'taruna_melati_1';
    jenjang = jenjang || 'penghela';
  } else if (tStr.includes('melati') && (tStr.includes('3') || tStr.includes('tiga'))) {
    tingkat = 'melati_3';
    jenjang = jenjang || 'athfal';
  } else if (tStr.includes('melati') && (tStr.includes('2') || tStr.includes('dua'))) {
    tingkat = jenjang === 'penghela' ? 'taruna_melati_2' : 'melati_2';
    jenjang = jenjang || 'athfal';
  } else if (tStr.includes('melati') && (tStr.includes('1') || tStr.includes('satu'))) {
    tingkat = jenjang === 'penghela' ? 'taruna_melati_1' : 'melati_1';
    jenjang = jenjang || 'athfal';
  } else if (tStr.includes('purwa')) {
    tingkat = 'purwa';
    jenjang = jenjang || 'pengenal';
  } else if (tStr.includes('madya')) {
    tingkat = 'madya';
    jenjang = jenjang || 'pengenal';
  } else if (tStr.includes('utama')) {
    tingkat = 'utama';
    jenjang = jenjang || 'pengenal';
  } else if (tStr.includes('penuntun')) {
    tingkat = 'penuntun';
    jenjang = 'penuntun';
  }

  if (!jenjang || !tingkat) return null;
  const meta = getSktTingkatMeta(tingkat);
  if (!meta || meta.jenjang !== jenjang) return null;
  return { jenjang, tingkat };
}

export const STL_FIXED_SEGMENT = '-SATUHW/KET.Kwarwil-11/A/';
const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'] as const;

export function toRomanMonth(monthIndexZeroBased: number): string {
  return ROMAN_MONTHS[Math.max(0, Math.min(11, monthIndexZeroBased))] || 'I';
}

export function extractStlSequenceNumber(stlNumber: string): number | null {
  const clean = String(stlNumber || '').trim();
  if (!clean) return null;
  const newMatch = clean.match(/^(\d+)-SATUHW\/KET\.Kwarwil-11\/A\//i);
  if (newMatch) {
    const n = parseInt(newMatch[1], 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const legacyMatch = clean.match(/^STL-HW\/.+\/(\d+)$/i);
  if (legacyMatch) {
    const n = parseInt(legacyMatch[1], 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

export function formatStlNumber(sequenceNumber: number, dateInput: Date | string = new Date()): string {
  const parsed =
    dateInput instanceof Date
      ? dateInput
      : dateInput && !Number.isNaN(new Date(dateInput).getTime())
        ? new Date(dateInput)
        : new Date();
  const safeSeq = Math.max(1, Math.floor(Number(sequenceNumber) || 1));
  const seqStr = String(safeSeq).padStart(3, '0');
  return `${seqStr}${STL_FIXED_SEGMENT}${toRomanMonth(parsed.getMonth())}/${parsed.getFullYear()}`;
}

export function normalizeStlNumberForPrint(
  rawStlNumber: string | undefined | null,
  dateInput: Date | string = new Date(),
  fallbackSeq = 1
): string {
  const parsedSeq = extractStlSequenceNumber(String(rawStlNumber || ''));
  if (parsedSeq !== null) {
    return formatStlNumber(parsedSeq, dateInput);
  }
  const clean = String(rawStlNumber || '').trim();
  if (clean && !clean.includes('AUTO') && !clean.includes('XXXX')) {
    return clean;
  }
  return formatStlNumber(fallbackSeq, dateInput);
}

/**
 * Generates deterministic globally sequential unique STL number:
 * 001-SATUHW/KET.Kwarwil-11/A/X/2026
 */
export function generateUniqueStlNumber(
  _orgCode: string,
  _tingkat: SktTingkatId,
  existingStlNumbers: string[],
  dateInput: Date | string = new Date()
): string {
  const usedSeqs = new Set<number>();
  for (const raw of existingStlNumbers) {
    const n = extractStlSequenceNumber(String(raw || ''));
    if (n !== null) usedSeqs.add(n);
  }

  let seq = 1;
  while (seq < 999999) {
    if (!usedSeqs.has(seq)) {
      return formatStlNumber(seq, dateInput);
    }
    seq += 1;
  }
  return formatStlNumber(usedSeqs.size + 1, dateInput);
}

/**
 * Optional standard SKT starter questions that Admin can explicitly choose to load
 * when bootstrapping an empty Bank Soal (never auto-injected silently).
 */
export const STARTER_SKT_TEMPLATES: Record<SktTingkatId, string[]> = {
  melati_1: [
    'Mampu menghafal dan mengucapkan dua kalimat syahadat beserta artinya',
    'Mampu menghafal Janji Pandu Athfal dan Undang-Undang Pandu Athfal',
    'Mampu mempraktikkan tata cara berwudhu dengan benar dan tertib',
    'Mampu menghafal bacaan shalat fardhu beserta gerakannya',
    'Mengetahui salam Hizbul Wathan, tepuk HW, dan mars Hizbul Wathan',
    'Mampu membuat simpul mati dan simpul hidup dengan benar',
  ],
  melati_2: [
    'Mampu menghafal minimal 5 surat pendek Al-Qur\'an (An-Nas s.d. Al-Kafirun)',
    'Mampu melaksanakan shalat berjamaah dengan tertib di masjid/mushala',
    'Mengetahui sejarah singkat berdirinya Gerakan Kepanduan Hizbul Wathan',
    'Mampu mempraktikkan baris-berbaris dasar (sikap sempurna, istirahat, hadap kanan/kiri)',
    'Mampu membuat simpul pangkal dan simpul jangkar dengan tepat',
    'Menunjukkan sikap hormat kepada orang tua, guru, dan sesama teman',
  ],
  melati_3: [
    'Mampu membaca Al-Qur\'an dengan tartil dan memahami adab membaca Al-Qur\'an',
    'Mengetahui kisah teladan Panglima Besar Jenderal Soedirman dalam Hizbul Wathan',
    'Mampu menggunakan kompas sederhana dan mengenal 8 arah mata angin',
    'Mampu melakukan pertolongan pertama ringan untuk luka gores dan mimisan',
    'Mampu membuat ikatan palang sederhana dan menaksir tinggi benda rendah',
    'Aktif membantu kegiatan bakti sosial dan kebersihan lingkungan Qabilah',
  ],
  purwa: [
    'Mampu mempraktikkan thaharah (wudhu dan tayamum) sesuai Himpunan Putusan Tarjih',
    'Menghafal dan memahami Janji dan Undang-Undang Pandu Hizbul Wathan',
    'Mampu mempraktikkan PBB dasar serta aba-aba pemimpin regu dengan tegas',
    'Mampu menguasai tali-temali dasar (simpul mati, pangkal, jangkar, tarik, tiang)',
    'Memahami tanda jejak, sandi dasar (sandi kotak & morse dasar), dan semboyan peluit',
    'Mampu mendirikan tenda regu secara bekerja sama dengan rapi dan aman',
  ],
  madya: [
    'Mampu menjadi imam shalat berjamaah atau memimpin doa kegiatan kepanduan',
    'Memahami struktur organisasi Hizbul Wathan dari tingkat Qabilah hingga Kwartir Pusat',
    'Mampu mengirim dan menerima isyarat Semaphore dan Morse dengan tepat',
    'Mampu membuat peta pita dan peta perjalanan dengan kompas bidik',
    'Mampu mempraktikkan P3K pembidaian dan pembalutan luka darurat',
    'Mampu membuat pionering fungsional (tiang bendera atau rak peralatan perkemahan)',
  ],
  utama: [
    'Mampu menyampaikan kultum atau materi keislaman di hadapan anggota regu',
    'Mampu merancang dan memimpin kegiatan perkemahan atau penjelajahan regu',
    'Menguasai navigasi darat, menaksir lebar sungai dan tinggi pohon secara akurat',
    'Mampu menyusun laporan pertanggungjawaban kegiatan regu secara tertib',
    'Menguasai teknik penyelamatan darurat (PPGD) dan mitigasi bencana dasar',
    'Menjadi teladan kedisiplinan, akhlak mulia, dan kepemimpinan di Qabilah',
  ],
  taruna_melati_1: [
    'Memahami kepribadian Muhammadiyah, Pedoman Hidup Islami Warga Muhammadiyah, dan AD/ART HW',
    'Mampu merancang program kerja Kerabat/Dewan Penghela berbasis kebutuhan Qabilah',
    'Menguasai manajemen perjalanan alam terbuka, survival dasar, dan navigasi peta topografi',
    'Mampu membina dan melatih adik-adik Pandu Athfal atau Pandu Pengenal di Qabilah',
    'Mampu memimpin upacara pembukaan dan penutupan latihan kepanduan sesuai pedoman HW',
    'Mampu menyusun proposal kegiatan dan administrasi kesekretariatan Qabilah',
  ],
  taruna_melati_2: [
    'Mampu memaparkan ideologi gerakan dakwah Muhammadiyah dan peran strategis Hizbul Wathan',
    'Mampu mengelola manajemen risiko, tanggap darurat kebencanaan, dan pertolongan pertama lanjut',
    'Mampu menyusun kurikulum latihan mingguan serta mengevaluasi perkembangan peserta didik',
    'Mampu memimpin proyek pengabdian masyarakat atau kewirausahaan sosial kepanduan',
    'Menguasai public speaking, komunikasi organisasi, dan kepemimpinan kolaboratif',
    'Menyelesaikan proyek karya bakti nyata yang berdampak bagi Qabilah dan masyarakat',
  ],
  penuntun: [
    'Menguasai landasan ideologi, kepemimpinan, dan tata kelola Kafilah Penuntun HW di PTMA/masyarakat',
    'Mampu merancang, melaksanakan, dan mengevaluasi program pengabdian masyarakat berkelanjutan',
    'Mampu menjadi fasilitator/pembina kegiatan kepanduan dan kaderisasi di tingkat Qabilah atau Kwarda',
    'Menguasai manajemen krisis, kebencanaan (MDMC/HW tanggap bencana), dan pertolongan pertama',
    'Mampu menyusun karya tulis, modul pelatihan, atau inovasi digital untuk kemajuan Hizbul Wathan',
    'Menunjukkan integritas akhlak, kemandirian, dan komitmen dakwah amar ma\'ruf nahi munkar',
  ],
};

/**
 * Helper to sort active questions for a specific jenjang & tingkat.
 */
export function getActiveQuestionsForLevel(
  bankSoal: SktQuestion[],
  jenjang: SktJenjangId,
  tingkat: SktTingkatId
): SktQuestion[] {
  return bankSoal
    .filter((q) => q.jenjang === jenjang && q.tingkat === tingkat && q.statusAktif)
    .sort((a, b) => a.nomorUrut - b.nomorUrut);
}

/**
 * Helper to lookup existing scores for a given examId as a map by questionId.
 */
export function getScoreMapForExam(
  penilaian: SktScoreItem[],
  examId: string
): Record<string, SktScoreItem> {
  const map: Record<string, SktScoreItem> = {};
  penilaian.forEach((item) => {
    if (item.examId === examId) {
      map[item.questionId] = item;
    }
  });
  return map;
}
