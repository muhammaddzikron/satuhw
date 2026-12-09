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

const BUNDLED_CORE_DOCUMENTS: GptKnowledgeDocument[] = [
  {
    id: 'kb-core-profil-hw',
    judul: 'Profil, Sejarah & Jati Diri Gerakan Kepanduan Hizbul Wathan (HW)',
    konten: [
      'Gerakan Kepanduan Hizbul Wathan (HW) merupakan organisasi otonom Muhammadiyah yang bergerak di bidang pendidikan kepanduan. Hizbul Wathan didirikan untuk membina anak, remaja, dan pemuda agar memiliki akidah yang kuat, berakhlak mulia, berjiwa kepemimpinan, mandiri, disiplin, serta siap menjadi kader persyarikatan, umat, dan bangsa.',
      'Nama "Hizbul Wathan" berasal dari bahasa Arab yang berarti "Pembela Tanah Air" atau "Golongan Pecinta Tanah Air". Organisasi ini berakar dari gerakan kepanduan yang dirintis oleh KH Ahmad Dahlan pada tahun 1918 di Yogyakarta. Awalnya bernama Padvinder Muhammadiyah, kemudian pada 30 Januari 1920 resmi menggunakan nama Hizbul Wathan.',
      'Sebagai gerakan kepanduan Islam, HW menjadikan Al-Qur\'an dan As-Sunnah sebagai landasan utama dalam membentuk karakter generasi muda melalui kepanduan, pelatihan kepemimpinan, pengabdian masyarakat, petualangan alam terbuka, dan pendidikan keterampilan hidup.',
      'Golongan keanggotaan peserta didik dalam Hizbul Wathan terdiri dari: (1) Athfal (anak-anak usia 6-10 tahun), (2) Pengenal (remaja usia 11-15 tahun), (3) Penghela (pemuda usia 16-20 tahun), (4) Penuntun (mahasiswa/dewasa muda usia 21-25 tahun), serta (5) Anggota Dewasa / Pembina & Pelatih.',
      'Kwartir Wilayah Gerakan Kepanduan Hizbul Wathan Jawa Tengah (Kwarwil HW Jateng) mengoordinasikan, membina, dan mengembangkan gerakan kepanduan HW di 35 Kwartir Daerah (Kwarda) kabupaten/kota serta Qabilah Perguruan Tinggi Muhammadiyah dan Aisyiyah (PTMA) se-Jawa Tengah.'
    ].join('\n\n'),
    kategori: 'umum',
    kategoriLabel: 'Umum',
    pemateri: 'Kwarwil HW Jawa Tengah',
    sourceType: 'profil',
    active: true
  },
  {
    id: 'kb-core-jenjang-pelatihan',
    judul: 'Jenjang Pelatihan Kepanduan Hizbul Wathan (Jaya Melati, Jaya Pertiwi, Jaya Matahari)',
    konten: [
      'Jenjang pelatihan pembina dan kader di Gerakan Kepanduan Hizbul Wathan meliputi:',
      '1. Jaya Melati 1 (Jati 1): Pelatihan kepemimpinan tingkat dasar bagi calon Pembina Gerakan Kepanduan Hizbul Wathan. Membekali dasar kepemimpinan, sejarah & AD/ART HW, prinsip dasar & metode kepanduan, kode kehormatan (Janji dan Undang-Undang HW), sistem satuan terpisah, SKU/SKT/SKP, upacara, PBB, pionering tali-temali, navigasi kompas, PPGD, perkemahan, serta penyusunan program kerja & RPL qabilah.',
      '2. Jaya Melati 2 (Jati 2): Pelatihan kepemimpinan tingkat lanjutan bagi pembina yang telah lulus Jaya Melati 1 (minimal 6 bulan) dan aktif membina di Qabilah. Fokus pada dinamika kelompok lanjutan & manajemen konflik, manajemen strategis kwartir daerah dan wilayah, desain instruksional & penyusunan kurikulum pelatihan, praktik micro-teaching, serta supervisi dan pendampingan qabilah binaan.',
      'Perbedaan utama Jaya Melati 1 dan Jaya Melati 2: Jaya Melati 1 berfokus pada pembekalan dasar calon pembina untuk mengelola satuan dan melatih peserta didik di Qabilah, sedangkan Jaya Melati 2 merupakan jenjang lanjutan untuk memperdalam strategi pembinaan, perancangan kurikulum/desain instruksional, micro-teaching, supervisi qabilah, dan manajemen kwartir.',
      '3. Jaya Pertiwi (Jawi): Pelatihan khusus pembina dan kader putri Gerakan Kepanduan Hizbul Wathan untuk memperkuat kepribadian muslimah, adab pergaulan Islami, sistem satuan terpisah putri, kesehatan remaja, tata boga lapangan, PPGD, dan kepemimpinan kader putri.',
      '4. Jaya Matahari 1 (Jari 1): Pelatihan kader remaja/muda dan calon pelatih teknis HW (setelah lulus Jati 1 & Jati 2 atau rekomendasi Kwarda), membekali kepemimpinan dewan pasukan, metodologi kepelatihan, survival & navigasi peta kompas, semaphore/morse/sandi lapangan, serta PPGD & evakuasi medis.',
      '5. Jaya Matahari 2 (Jari 2): Pelatihan pelatih tingkat lanjut bagi instruktur utama kepanduan Hizbul Wathan untuk pengembangan Pusdiklat serta desain & evaluasi diklat wilayah.'
    ].join('\n\n'),
    kategori: 'umum',
    kategoriLabel: 'Umum',
    pemateri: 'Bidang Diklat Kwarwil HW Jateng',
    sourceType: 'kurikulum',
    active: true
  },
  {
    id: 'kb-core-extra-modules',
    judul: 'Ringkasan Modul Lanjutan (Jati 2, Jari 1, Jari 2, Jawi, Dewan Sugli, Kwarda & PTMA)',
    konten: [
      'Kurikulum Lanjutan Jaya Melati 2 (Jati 2) mencakup dinamika kelompok & manajemen konflik, supervisi qabilah, desain instruksional, serta praktik micro-teaching.',
      'Buku Panduan Jaya Matahari 1 (Jari 1) mencakup kepemimpinan Dewan Pasukan & regu kerja (Pratama dan Pinru), navigasi darat, peta pita, survival lapangan, serta Pertolongan Pertama Gawat Darurat (PPGD).',
      'Kurikulum Jaya Matahari 2 (Jari 2) berfokus pada kepelatihan kader utama, penguatan qabilah sekolah dan pesantren Muhammadiyah, serta standar mutu Pusdiklat.',
      'Kurikulum Jaya Pertiwi (Jawi) berfokus pada pembinaan khusus kepanduan putri Hizbul Wathan, etika keislaman, tata boga kepanduan, dan kepemimpinan kader putri.',
      'Petunjuk Teknis Dewan Sugli mengatur tata kerja dan manajemen Kafilah Penuntun HW tingkat Kwarda dan Kwarwil se-Jawa Tengah.',
      'Pedoman Kwarda & PTMA meliputi standarisasi administrasi, persuratan, akreditasi qabilah, serta diktat tata kelola Kafilah Penuntun di Perguruan Tinggi Muhammadiyah & Aisyiyah (PTMA).'
    ].join('\n\n'),
    kategori: 'umum',
    kategoriLabel: 'Umum',
    pemateri: 'Tim Materi SATU HW',
    sourceType: 'kurikulum',
    active: true
  }
];

const EXTRA_CATEGORY_MODULES: GptKnowledgeDocument[] = [
  {
    id: 'mat-jati2-modul-1',
    judul: 'Kurikulum Lanjutan Jaya Melati 2: Dinamika Kelompok & Manajemen Konflik',
    konten: 'Modul pendalaman kepemimpinan pembina lanjutan, supervisi qabilah, fasilitasi dinamika kelompok, dan teknik resolusi konflik.',
    kategori: 'jati2',
    kategoriLabel: getCategoryLabel('jati2'),
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-jati2-modul-2',
    judul: 'Kurikulum Jaya Melati 2: Desain Instruksional & Praktik Micro-Teaching',
    konten: 'Penyusunan kurikulum pelatihan kepanduan, silabus pembinaan satuan, dan teknik pengajaran kepanduan interaktif.',
    kategori: 'jati2',
    kategoriLabel: getCategoryLabel('jati2'),
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-jari1-modul-1',
    judul: 'Buku Panduan Jaya Matahari 1: Kepemimpinan Dewan Pasukan & Regu Kerja',
    konten: 'Kajian metode kepanduan bagi remaja penuntun, dinamika regu kerja, etika kepemimpinan Pratama dan Pinru.',
    kategori: 'jari1',
    kategoriLabel: getCategoryLabel('jari1'),
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-jari1-modul-2',
    judul: 'Buku Panduan Jaya Matahari 1: Survival Lapangan, Peta Kompas & PPGD',
    konten: 'Navigasi darat, membaca peta pita, teknik survival alam terbuka, serta pertolongan pertama gawat darurat (PPGD).',
    kategori: 'jari1',
    kategoriLabel: getCategoryLabel('jari1'),
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-jari2-modul-1',
    judul: 'Kurikulum Jaya Matahari 2: Kepelatihan Kader Utama & Penggerak Qabilah',
    konten: 'Pembekalan kader instruktur muda Hizbul Wathan untuk penguatan qabilah berbasis sekolah dan pesantren Muhammadiyah.',
    kategori: 'jari2',
    kategoriLabel: getCategoryLabel('jari2'),
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-jawi-modul-1',
    judul: 'Kurikulum Jaya Pertiwi: Pembinaan Khusus Kepanduan Putri Hizbul Wathan',
    konten: 'Panduan pembinaan kepanduan putri, etika keislaman, tata boga kepanduan, dan kepemimpinan kader putri Aisyiyah/HW.',
    kategori: 'jawi',
    kategoriLabel: getCategoryLabel('jawi'),
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-sugli-modul-1',
    judul: 'Petunjuk Teknis Dewan Sugli: Tata Kerja & Manajemen Kafilah Penuntun HW',
    konten: 'Pedoman penyelenggaraan dewan kerja penuntun (Dewan Sugli) tingkat Kwarda dan Kwarwil se-Jawa Tengah.',
    kategori: 'sugli',
    kategoriLabel: getCategoryLabel('sugli'),
    driveUrl: 'https://drive.google.com/drive/folders/1bAvtgUjiSSbq5YYN9UYHQvW_JZZ6N78J',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-kwarda-modul-1',
    judul: 'Pedoman Standarisasi Administrasi & Keorganisasian Kwarda HW se-Jawa Tengah',
    konten: 'Buku pedoman baku persuratan, pengarsipan berkas administrasi, akreditasi qabilah, dan koordinasi program kerja Kwartir Wilayah.',
    kategori: 'kwarda',
    kategoriLabel: getCategoryLabel('kwarda'),
    driveUrl: 'https://drive.google.com/drive/folders/1mR0e9iYJb0pT9_O1Qk8lq9f_SAMPLE',
    sourceType: 'materi',
    active: true
  },
  {
    id: 'mat-ptma-modul-1',
    judul: 'Diktat Pembinaan Kepanduan HW di Perguruan Tinggi Muhammadiyah & Aisyiyah',
    konten: 'Panduan tata kelola Kafilah Penuntun di PTMA, integrasi Al-Islam Kemuhammadiyahan dan pengabdian masyarakat Pandu HW.',
    kategori: 'ptma',
    kategoriLabel: getCategoryLabel('ptma'),
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX',
    sourceType: 'materi',
    active: true
  }
];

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

    // 1. Core curriculum & historical profile knowledge
    BUNDLED_CORE_DOCUMENTS.forEach(upsertDoc);

    // 2. Bundled materi.json curriculum (supports Vercel bundled __BUNDLED_MATERI_JSON__ or local fs)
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

    // 3. Extra default modules (Jati 2, Jari 1, Jari 2, Jawi, Sugli, Kwarda, PTMA)
    EXTRA_CATEGORY_MODULES.forEach(upsertDoc);

    // 4. Live Google Sheets read-only pull (materi, kwarda materi, profil content)
    let sheetsConnected = false;
    const baseUrl = getValidatedAppsScriptUrl();
    if (baseUrl) {
      const materiUrl = new URL(baseUrl);
      materiUrl.searchParams.set('action', 'getMateri');
      materiUrl.searchParams.set('role', 'semua');

      const kwardaUrl = new URL(baseUrl);
      kwardaUrl.searchParams.set('action', 'getKwardaPtmaData');
      kwardaUrl.searchParams.set('type', 'materi');

      const contentsUrl = new URL(baseUrl);
      contentsUrl.searchParams.set('action', 'getContents');
      contentsUrl.searchParams.set('section', 'profil');

      const customGptUrl = new URL(baseUrl);
      customGptUrl.searchParams.set('action', 'getContents');
      customGptUrl.searchParams.set('section', 'gpt_khusus');

      const [remoteMateri, remoteKwarda, remoteProfil, remoteCustomGpt] = await Promise.all([
        fetchJsonSafe(materiUrl.toString(), 6500),
        fetchJsonSafe(kwardaUrl.toString(), 6500),
        fetchJsonSafe(contentsUrl.toString(), 5000),
        fetchJsonSafe(customGptUrl.toString(), 5000)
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
      materiRows.forEach((row) => upsertDoc(normalizeRawMateriToDoc(row, 'materi')));

      const kwardaRows = extractList(remoteKwarda, ['data', 'materi', 'items']);
      kwardaRows.forEach((row) => upsertDoc(normalizeRawMateriToDoc(row, 'kwarda_ptma')));

      const profilRows = extractList(remoteProfil, ['data', 'contents']);
      const latestProfil = profilRows[0];
      if (latestProfil && typeof latestProfil.field2 === 'string' && latestProfil.field2.trim().length > 80) {
        const plainProfil = latestProfil.field2.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const cleanProfil = sanitizeUntrustedKnowledgeText(plainProfil);
        if (cleanProfil && !cleanProfil.includes('Selamat Datang di Materi HW')) {
          upsertDoc({
            id: 'kb-sheet-profil-hw',
            judul: 'Profil Resmi Gerakan Kepanduan Hizbul Wathan (Konten Aplikasi)',
            konten: cleanProfil,
            kategori: 'umum',
            kategoriLabel: 'Umum',
            pemateri: 'Kwarwil HW Jateng',
            sourceType: 'profil',
            active: true
          });
        }
      }

      const remoteCustomRows = extractList(remoteCustomGpt, ['data', 'contents']);
      const remoteCustomMap = new Map<string, GptCustomMateriItem>();
      for (const row of remoteCustomRows) {
        const cId = String(row.id || '').trim();
        const cJudul = String(row.field1 || row.judul || '').trim();
        const cKonten = String(row.field2 || row.konten || '').trim();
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

      // Merge remote custom materials first
      for (const item of remoteCustomMap.values()) {
        if (deletedSet.has(item.id) || item.active === false) {
          docMap.delete(item.id);
        } else {
          upsertDoc(customMateriToDoc(item));
        }
      }
    }

    // 5. Apply admin-synced materials/updates and explicitly filter deleted IDs
    for (const sDoc of syncedMateri) {
      if (deletedSet.has(sDoc.id) || !sDoc.active) {
        docMap.delete(sDoc.id);
      } else {
        upsertDoc(sDoc);
      }
    }

    // 6. Apply Admin-managed "Materi Khusus GPT HW" from local store if newer than remote sheet row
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
      const parts = chunkText(doc.konten, 720, 120);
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
  const MAX_CONTEXT_CHARS = 11500;

  for (const item of scoredAccessible) {
    if (selectedChunks.length >= maxChunks) break;
    const countForDoc = perDocCount.get(item.chunk.docId) || 0;
    if (countForDoc >= 2) continue;
    if (totalChars + item.chunk.text.length > MAX_CONTEXT_CHARS && selectedChunks.length >= 2) break;

    selectedChunks.push(item.chunk);
    perDocCount.set(item.chunk.docId, countForDoc + 1);
    totalChars += item.chunk.text.length;
  }

  // Deduplicate source references strictly from selected chunks
  const sourceMap = new Map<string, GptMateriSourceRef>();
  for (const c of selectedChunks) {
    if (!sourceMap.has(c.docId)) {
      const internalRoute =
        c.sourceType === 'profil'
          ? '/about'
          : c.sourceType === 'kurikulum'
            ? '/pelatihan'
            : '/materi';

      sourceMap.set(c.docId, {
        id: c.docId,
        judul: c.judul,
        kategori: c.kategori,
        kategoriLabel: c.kategoriLabel,
        pemateri: c.pemateri,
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
  const suggestions: string[] = [
    'Apa itu Hizbul Wathan?',
    'Jelaskan sejarah berdirinya Hizbul Wathan.',
    'Apa saja tingkatan dalam Gerakan Kepanduan Hizbul Wathan?'
  ];

  const hasJati1 = isCategoryAllowedForUser('jati1', user) || index.documents.some((d) => d.id === 'kb-core-jenjang-pelatihan');
  if (hasJati1) {
    suggestions.push('Jelaskan materi Jaya Melati 1.');
    suggestions.push('Apa perbedaan Jaya Melati 1 dan Jaya Melati 2?');
  }

  const accessibleExtra = index.documents.find(
    (d) =>
      isCategoryAllowedForUser(d.kategori, user) &&
      d.sourceType === 'materi' &&
      (d.kategori === 'umum_pandu' || d.kategori === 'jawi' || d.kategori === 'jari1' || d.kategori === 'sugli')
  );
  if (accessibleExtra) {
    suggestions.push(`Ringkas materi "${accessibleExtra.judul.slice(0, 55)}"`);
  }

  return suggestions.slice(0, 5);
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
