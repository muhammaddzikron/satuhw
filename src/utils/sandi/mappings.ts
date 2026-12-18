import { FieldSignItem, KoordinatSize, NomorPattern, SandiCategory } from './types';

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const SANDI_CATEGORIES: { id: SandiCategory; label: string; shortLabel: string }[] = [
  { id: 'alfabet', label: 'Kategori 1 · Sandi Alfabet', shortLabel: 'Alfabet' },
  { id: 'kotak_simbol', label: 'Kategori 2 · Sandi Kotak & Simbol', shortLabel: 'Kotak & Simbol' },
  { id: 'pola_visual', label: 'Kategori 3 · Sandi Pola & Visual', shortLabel: 'Pola & Visual' },
  { id: 'koordinat_matematika', label: 'Kategori 4 · Koordinat & Matematika', shortLabel: 'Koordinat & Math' },
  { id: 'isyarat_lapangan', label: 'Kategori 5 · Isyarat & Lapangan', shortLabel: 'Isyarat & Lapangan' },
];

// ==========================================
// 6. SANDI NOMOR (3 Pola Penomoran)
// ==========================================
export const NOMOR_PATTERNS: Record<
  NomorPattern,
  { label: string; description: string; map: Record<string, string> }
> = {
  telepon: {
    label: 'Pola Tombol Telepon (T9)',
    description: 'Digit pertama = tombol angka (2–9), digit kedua = urutan huruf pada tombol.',
    map: {
      A: '21', B: '22', C: '23',
      D: '31', E: '32', F: '33',
      G: '41', H: '42', I: '43',
      J: '51', K: '52', L: '53',
      M: '61', N: '62', O: '63',
      P: '71', Q: '72', R: '73', S: '74',
      T: '81', U: '82', V: '83',
      W: '91', X: '92', Y: '93', Z: '94',
    },
  },
  nol: {
    label: 'Pola Indeks Nol (00–25)',
    description: 'Penomoran dua digit dimulai dari A = 00 hingga Z = 25.',
    map: Object.fromEntries(ALPHABET.map((ch, idx) => [ch, String(idx).padStart(2, '0')])),
  },
  seratus: {
    label: 'Pola Seri 100 (101–126)',
    description: 'Penomoran tiga digit dimulai dari A = 101 hingga Z = 126.',
    map: Object.fromEntries(ALPHABET.map((ch, idx) => [ch, String(101 + idx)])),
  },
};

// ==========================================
// 7, 8, 9, 10. SANDI KOTAK 1, 2, 3 & PIGPEN
// ==========================================
export type BoxShapeType =
  | 'grid-tl' | 'grid-tc' | 'grid-tr'
  | 'grid-ml' | 'grid-mc' | 'grid-mr'
  | 'grid-bl' | 'grid-bc' | 'grid-br'
  | 'x-top' | 'x-left' | 'x-right' | 'x-bottom'
  | 'diamond-t' | 'diamond-r' | 'diamond-b' | 'diamond-l'
  | 'inner-tl' | 'inner-tr' | 'inner-br' | 'inner-bl';

export interface BoxGlyphSpec {
  shape: BoxShapeType;
  dots: 0 | 1 | 2;
  code: string;
  desc: string;
}

// Sandi Kotak 1: 3x3 grid (2 huruf/sel, A-R) + X-cross (2 huruf/ruang, S-Z)
export const KOTAK1_MAP: Record<string, BoxGlyphSpec> = {
  A: { shape: 'grid-tl', dots: 0, code: 'K1-A', desc: 'Kotak kiri-atas tanpa titik' },
  B: { shape: 'grid-tl', dots: 1, code: 'K1-B', desc: 'Kotak kiri-atas 1 titik' },
  C: { shape: 'grid-tc', dots: 0, code: 'K1-C', desc: 'Kotak tengah-atas tanpa titik' },
  D: { shape: 'grid-tc', dots: 1, code: 'K1-D', desc: 'Kotak tengah-atas 1 titik' },
  E: { shape: 'grid-tr', dots: 0, code: 'K1-E', desc: 'Kotak kanan-atas tanpa titik' },
  F: { shape: 'grid-tr', dots: 1, code: 'K1-F', desc: 'Kotak kanan-atas 1 titik' },
  G: { shape: 'grid-ml', dots: 0, code: 'K1-G', desc: 'Kotak kiri-tengah tanpa titik' },
  H: { shape: 'grid-ml', dots: 1, code: 'K1-H', desc: 'Kotak kiri-tengah 1 titik' },
  I: { shape: 'grid-mc', dots: 0, code: 'K1-I', desc: 'Kotak pusat tanpa titik' },
  J: { shape: 'grid-mc', dots: 1, code: 'K1-J', desc: 'Kotak pusat 1 titik' },
  K: { shape: 'grid-mr', dots: 0, code: 'K1-K', desc: 'Kotak kanan-tengah tanpa titik' },
  L: { shape: 'grid-mr', dots: 1, code: 'K1-L', desc: 'Kotak kanan-tengah 1 titik' },
  M: { shape: 'grid-bl', dots: 0, code: 'K1-M', desc: 'Kotak kiri-bawah tanpa titik' },
  N: { shape: 'grid-bl', dots: 1, code: 'K1-N', desc: 'Kotak kiri-bawah 1 titik' },
  O: { shape: 'grid-bc', dots: 0, code: 'K1-O', desc: 'Kotak tengah-bawah tanpa titik' },
  P: { shape: 'grid-bc', dots: 1, code: 'K1-P', desc: 'Kotak tengah-bawah 1 titik' },
  Q: { shape: 'grid-br', dots: 0, code: 'K1-Q', desc: 'Kotak kanan-bawah tanpa titik' },
  R: { shape: 'grid-br', dots: 1, code: 'K1-R', desc: 'Kotak kanan-bawah 1 titik' },
  S: { shape: 'x-top', dots: 0, code: 'K1-S', desc: 'Silang atas tanpa titik' },
  T: { shape: 'x-top', dots: 1, code: 'K1-T', desc: 'Silang atas 1 titik' },
  U: { shape: 'x-left', dots: 0, code: 'K1-U', desc: 'Silang kiri tanpa titik' },
  V: { shape: 'x-left', dots: 1, code: 'K1-V', desc: 'Silang kiri 1 titik' },
  W: { shape: 'x-right', dots: 0, code: 'K1-W', desc: 'Silang kanan tanpa titik' },
  X: { shape: 'x-right', dots: 1, code: 'K1-X', desc: 'Silang kanan 1 titik' },
  Y: { shape: 'x-bottom', dots: 0, code: 'K1-Y', desc: 'Silang bawah tanpa titik' },
  Z: { shape: 'x-bottom', dots: 1, code: 'K1-Z', desc: 'Silang bawah 1 titik' },
};

// Sandi Kotak 2: 3x3 grid saja (3 huruf/sel, 0/1/2 titik)
export const KOTAK2_MAP: Record<string, BoxGlyphSpec> = {
  A: { shape: 'grid-tl', dots: 0, code: 'K2-A', desc: 'Kotak kiri-atas tanpa titik' },
  B: { shape: 'grid-tl', dots: 1, code: 'K2-B', desc: 'Kotak kiri-atas 1 titik' },
  C: { shape: 'grid-tl', dots: 2, code: 'K2-C', desc: 'Kotak kiri-atas 2 titik' },
  D: { shape: 'grid-tc', dots: 0, code: 'K2-D', desc: 'Kotak tengah-atas tanpa titik' },
  E: { shape: 'grid-tc', dots: 1, code: 'K2-E', desc: 'Kotak tengah-atas 1 titik' },
  F: { shape: 'grid-tc', dots: 2, code: 'K2-F', desc: 'Kotak tengah-atas 2 titik' },
  G: { shape: 'grid-tr', dots: 0, code: 'K2-G', desc: 'Kotak kanan-atas tanpa titik' },
  H: { shape: 'grid-tr', dots: 1, code: 'K2-H', desc: 'Kotak kanan-atas 1 titik' },
  I: { shape: 'grid-tr', dots: 2, code: 'K2-I', desc: 'Kotak kanan-atas 2 titik' },
  J: { shape: 'grid-ml', dots: 0, code: 'K2-J', desc: 'Kotak kiri-tengah tanpa titik' },
  K: { shape: 'grid-ml', dots: 1, code: 'K2-K', desc: 'Kotak kiri-tengah 1 titik' },
  L: { shape: 'grid-ml', dots: 2, code: 'K2-L', desc: 'Kotak kiri-tengah 2 titik' },
  M: { shape: 'grid-mc', dots: 0, code: 'K2-M', desc: 'Kotak pusat tanpa titik' },
  N: { shape: 'grid-mc', dots: 1, code: 'K2-N', desc: 'Kotak pusat 1 titik' },
  O: { shape: 'grid-mc', dots: 2, code: 'K2-O', desc: 'Kotak pusat 2 titik' },
  P: { shape: 'grid-mr', dots: 0, code: 'K2-P', desc: 'Kotak kanan-tengah tanpa titik' },
  Q: { shape: 'grid-mr', dots: 1, code: 'K2-Q', desc: 'Kotak kanan-tengah 1 titik' },
  R: { shape: 'grid-mr', dots: 2, code: 'K2-R', desc: 'Kotak kanan-tengah 2 titik' },
  S: { shape: 'grid-bl', dots: 0, code: 'K2-S', desc: 'Kotak kiri-bawah tanpa titik' },
  T: { shape: 'grid-bl', dots: 1, code: 'K2-T', desc: 'Kotak kiri-bawah 1 titik' },
  U: { shape: 'grid-bl', dots: 2, code: 'K2-U', desc: 'Kotak kiri-bawah 2 titik' },
  V: { shape: 'grid-bc', dots: 0, code: 'K2-V', desc: 'Kotak tengah-bawah tanpa titik' },
  W: { shape: 'grid-bc', dots: 1, code: 'K2-W', desc: 'Kotak tengah-bawah 1 titik' },
  X: { shape: 'grid-bc', dots: 2, code: 'K2-X', desc: 'Kotak tengah-bawah 2 titik' },
  Y: { shape: 'grid-br', dots: 0, code: 'K2-Y', desc: 'Kotak kanan-bawah tanpa titik' },
  Z: { shape: 'grid-br', dots: 1, code: 'K2-Z', desc: 'Kotak kanan-bawah 1 titik' },
};

// Sandi Kotak 3: Kombinasi Belah Ketupat (A-H), Kotak Dalam (I-P), Silang (Q-X), dan Kotak Pusat (Y-Z)
export const KOTAK3_MAP: Record<string, BoxGlyphSpec> = {
  A: { shape: 'diamond-t', dots: 0, code: 'K3-A', desc: 'Sudut belah ketupat atas tanpa titik' },
  B: { shape: 'diamond-t', dots: 1, code: 'K3-B', desc: 'Sudut belah ketupat atas 1 titik' },
  C: { shape: 'diamond-r', dots: 0, code: 'K3-C', desc: 'Sudut belah ketupat kanan tanpa titik' },
  D: { shape: 'diamond-r', dots: 1, code: 'K3-D', desc: 'Sudut belah ketupat kanan 1 titik' },
  E: { shape: 'diamond-b', dots: 0, code: 'K3-E', desc: 'Sudut belah ketupat bawah tanpa titik' },
  F: { shape: 'diamond-b', dots: 1, code: 'K3-F', desc: 'Sudut belah ketupat bawah 1 titik' },
  G: { shape: 'diamond-l', dots: 0, code: 'K3-G', desc: 'Sudut belah ketupat kiri tanpa titik' },
  H: { shape: 'diamond-l', dots: 1, code: 'K3-H', desc: 'Sudut belah ketupat kiri 1 titik' },
  I: { shape: 'inner-tl', dots: 0, code: 'K3-I', desc: 'Sudut kotak dalam kiri-atas tanpa titik' },
  J: { shape: 'inner-tl', dots: 1, code: 'K3-J', desc: 'Sudut kotak dalam kiri-atas 1 titik' },
  K: { shape: 'inner-tr', dots: 0, code: 'K3-K', desc: 'Sudut kotak dalam kanan-atas tanpa titik' },
  L: { shape: 'inner-tr', dots: 1, code: 'K3-L', desc: 'Sudut kotak dalam kanan-atas 1 titik' },
  M: { shape: 'inner-br', dots: 0, code: 'K3-M', desc: 'Sudut kotak dalam kanan-bawah tanpa titik' },
  N: { shape: 'inner-br', dots: 1, code: 'K3-N', desc: 'Sudut kotak dalam kanan-bawah 1 titik' },
  O: { shape: 'inner-bl', dots: 0, code: 'K3-O', desc: 'Sudut kotak dalam kiri-bawah tanpa titik' },
  P: { shape: 'inner-bl', dots: 1, code: 'K3-P', desc: 'Sudut kotak dalam kiri-bawah 1 titik' },
  Q: { shape: 'x-top', dots: 0, code: 'K3-Q', desc: 'Silang atas tanpa titik' },
  R: { shape: 'x-top', dots: 1, code: 'K3-R', desc: 'Silang atas 1 titik' },
  S: { shape: 'x-right', dots: 0, code: 'K3-S', desc: 'Silang kanan tanpa titik' },
  T: { shape: 'x-right', dots: 1, code: 'K3-T', desc: 'Silang kanan 1 titik' },
  U: { shape: 'x-bottom', dots: 0, code: 'K3-U', desc: 'Silang bawah tanpa titik' },
  V: { shape: 'x-bottom', dots: 1, code: 'K3-V', desc: 'Silang bawah 1 titik' },
  W: { shape: 'x-left', dots: 0, code: 'K3-W', desc: 'Silang kiri tanpa titik' },
  X: { shape: 'x-left', dots: 1, code: 'K3-X', desc: 'Silang kiri 1 titik' },
  Y: { shape: 'grid-mc', dots: 0, code: 'K3-Y', desc: 'Kotak pusat tertutup tanpa titik' },
  Z: { shape: 'grid-mc', dots: 1, code: 'K3-Z', desc: 'Kotak pusat tertutup 1 titik' },
};

// Sandi Pigpen Klasik: Grid 1 (A-I tanpa titik), Grid 2 (J-R 1 titik), Silang 1 (S-V tanpa titik), Silang 2 (W-Z 1 titik)
export const PIGPEN_MAP: Record<string, BoxGlyphSpec> = {
  A: { shape: 'grid-tl', dots: 0, code: 'PP-A', desc: 'Grid 1 kiri-atas (0 titik)' },
  B: { shape: 'grid-tc', dots: 0, code: 'PP-B', desc: 'Grid 1 tengah-atas (0 titik)' },
  C: { shape: 'grid-tr', dots: 0, code: 'PP-C', desc: 'Grid 1 kanan-atas (0 titik)' },
  D: { shape: 'grid-ml', dots: 0, code: 'PP-D', desc: 'Grid 1 kiri-tengah (0 titik)' },
  E: { shape: 'grid-mc', dots: 0, code: 'PP-E', desc: 'Grid 1 pusat (0 titik)' },
  F: { shape: 'grid-mr', dots: 0, code: 'PP-F', desc: 'Grid 1 kanan-tengah (0 titik)' },
  G: { shape: 'grid-bl', dots: 0, code: 'PP-G', desc: 'Grid 1 kiri-bawah (0 titik)' },
  H: { shape: 'grid-bc', dots: 0, code: 'PP-H', desc: 'Grid 1 tengah-bawah (0 titik)' },
  I: { shape: 'grid-br', dots: 0, code: 'PP-I', desc: 'Grid 1 kanan-bawah (0 titik)' },
  J: { shape: 'grid-tl', dots: 1, code: 'PP-J', desc: 'Grid 2 kiri-atas (1 titik)' },
  K: { shape: 'grid-tc', dots: 1, code: 'PP-K', desc: 'Grid 2 tengah-atas (1 titik)' },
  L: { shape: 'grid-tr', dots: 1, code: 'PP-L', desc: 'Grid 2 kanan-atas (1 titik)' },
  M: { shape: 'grid-ml', dots: 1, code: 'PP-M', desc: 'Grid 2 kiri-tengah (1 titik)' },
  N: { shape: 'grid-mc', dots: 1, code: 'PP-N', desc: 'Grid 2 pusat (1 titik)' },
  O: { shape: 'grid-mr', dots: 1, code: 'PP-O', desc: 'Grid 2 kanan-tengah (1 titik)' },
  P: { shape: 'grid-bl', dots: 1, code: 'PP-P', desc: 'Grid 2 kiri-bawah (1 titik)' },
  Q: { shape: 'grid-bc', dots: 1, code: 'PP-Q', desc: 'Grid 2 tengah-bawah (1 titik)' },
  R: { shape: 'grid-br', dots: 1, code: 'PP-R', desc: 'Grid 2 kanan-bawah (1 titik)' },
  S: { shape: 'x-top', dots: 0, code: 'PP-S', desc: 'Silang 1 atas (0 titik)' },
  T: { shape: 'x-left', dots: 0, code: 'PP-T', desc: 'Silang 1 kiri (0 titik)' },
  U: { shape: 'x-right', dots: 0, code: 'PP-U', desc: 'Silang 1 kanan (0 titik)' },
  V: { shape: 'x-bottom', dots: 0, code: 'PP-V', desc: 'Silang 1 bawah (0 titik)' },
  W: { shape: 'x-top', dots: 1, code: 'PP-W', desc: 'Silang 2 atas (1 titik)' },
  X: { shape: 'x-left', dots: 1, code: 'PP-X', desc: 'Silang 2 kiri (1 titik)' },
  Y: { shape: 'x-right', dots: 1, code: 'PP-Y', desc: 'Silang 2 kanan (1 titik)' },
  Z: { shape: 'x-bottom', dots: 1, code: 'PP-Z', desc: 'Silang 2 bawah (1 titik)' },
};

// ==========================================
// 11. SANDI SIMBOL (26 Simbol Geometri Unik)
// ==========================================
export const SIMBOL_MAP: Record<string, { symbol: string; name: string }> = {
  A: { symbol: '△', name: 'Segitiga Atas' },
  B: { symbol: '◈', name: 'Permata Berlian' },
  C: { symbol: '☾', name: 'Bulan Sabit' },
  D: { symbol: '◇', name: 'Belah Ketupat' },
  E: { symbol: '◉', name: 'Lingkaran Inti' },
  F: { symbol: '⬡', name: 'Segi Enam' },
  G: { symbol: '◬', name: 'Segitiga Bagi' },
  H: { symbol: '⊞', name: 'Kotak Plus' },
  I: { symbol: '∣', name: 'Garis Tegak' },
  J: { symbol: '⌙', name: 'Siku Lengkung' },
  K: { symbol: '⋊', name: 'Panah Kiri' },
  L: { symbol: '⦟', name: 'Sudut Siku' },
  M: { symbol: '⨇', name: 'Puncak Ganda' },
  N: { symbol: '⨉', name: 'Silang Tegas' },
  O: { symbol: '◯', name: 'Lingkaran Penuh' },
  P: { symbol: '◧', name: 'Kotak Kiri' },
  Q: { symbol: '◨', name: 'Kotak Kanan' },
  R: { symbol: '◩', name: 'Kotak Diagonal Atas' },
  S: { symbol: '◪', name: 'Kotak Diagonal Bawah' },
  T: { symbol: '⊤', name: 'Palang T' },
  U: { symbol: '⊔', name: 'Mangkuk Kotak' },
  V: { symbol: '▽', name: 'Segitiga Bawah' },
  W: { symbol: '⨈', name: 'Lembah Ganda' },
  X: { symbol: '✕', name: 'Tanda Kali' },
  Y: { symbol: '⋎', name: 'Cabang Y' },
  Z: { symbol: '⥠', name: 'Zigzag Panah' },
};

// ==========================================
// 12. SANDI RUMPUT (Aturan Rumput Pendek 'p' & Tinggi 't', Non-Morse)
// ==========================================
// 26 pola biner terurut panjang (1..4 helai rumput) - 100% deterministik & non-Morse
export const RUMPUT_MAP: Record<string, { pattern: string; label: string }> = {
  A: { pattern: 'p', label: '1 pendek' },
  B: { pattern: 't', label: '1 tinggi' },
  C: { pattern: 'pp', label: 'pendek-pendek' },
  D: { pattern: 'pt', label: 'pendek-tinggi' },
  E: { pattern: 'tp', label: 'tinggi-pendek' },
  F: { pattern: 'tt', label: 'tinggi-tinggi' },
  G: { pattern: 'ppp', label: 'pendek-pendek-pendek' },
  H: { pattern: 'ppt', label: 'pendek-pendek-tinggi' },
  I: { pattern: 'ptp', label: 'pendek-tinggi-pendek' },
  J: { pattern: 'ptt', label: 'pendek-tinggi-tinggi' },
  K: { pattern: 'tpp', label: 'tinggi-pendek-pendek' },
  L: { pattern: 'tpt', label: 'tinggi-pendek-tinggi' },
  M: { pattern: 'ttp', label: 'tinggi-tinggi-pendek' },
  N: { pattern: 'ttt', label: 'tinggi-tinggi-tinggi' },
  O: { pattern: 'pppp', label: '4 pendek' },
  P: { pattern: 'pppt', label: '3 pendek, 1 tinggi' },
  Q: { pattern: 'pptp', label: 'pendek-pendek-tinggi-pendek' },
  R: { pattern: 'pptt', label: '2 pendek, 2 tinggi' },
  S: { pattern: 'ptpp', label: 'pendek-tinggi-pendek-pendek' },
  T: { pattern: 'ptpt', label: 'pendek-tinggi-pendek-tinggi' },
  U: { pattern: 'pttp', label: 'pendek-tinggi-tinggi-pendek' },
  V: { pattern: 'pttt', label: '1 pendek, 3 tinggi' },
  W: { pattern: 'tppp', label: '1 tinggi, 3 pendek' },
  X: { pattern: 'tppt', label: 'tinggi-pendek-pendek-tinggi' },
  Y: { pattern: 'tptp', label: 'tinggi-pendek-tinggi-pendek' },
  Z: { pattern: 'tptt', label: 'tinggi-pendek-tinggi-tinggi' },
};

// ==========================================
// 13. SANDI GAMBAR (Kamus 26 Gambar Kepanduan A-Z)
// ==========================================
export const GAMBAR_MAP: Record<string, { id: string; label: string; token: string }> = {
  A: { id: 'api', label: 'Api Unggun', token: 'API' },
  B: { id: 'bintang', label: 'Bintang', token: 'BINTANG' },
  C: { id: 'cangkir', label: 'Cangkir Kemah', token: 'CANGKIR' },
  D: { id: 'daun', label: 'Daun Hijau', token: 'DAUN' },
  E: { id: 'elang', label: 'Elang', token: 'ELANG' },
  F: { id: 'fajar', label: 'Fajar Terbit', token: 'FAJAR' },
  G: { id: 'gunung', label: 'Gunung', token: 'GUNUNG' },
  H: { id: 'hujan', label: 'Awan Hujan', token: 'HUJAN' },
  I: { id: 'ikan', label: 'Ikan', token: 'IKAN' },
  J: { id: 'jangkar', label: 'Jangkar', token: 'JANGKAR' },
  K: { id: 'kompas', label: 'Kompas', token: 'KOMPAS' },
  L: { id: 'lentera', label: 'Lentera', token: 'LENTERA' },
  M: { id: 'matahari', label: 'Matahari', token: 'MATAHARI' },
  N: { id: 'nyala', label: 'Obor Nyala', token: 'OBOR' },
  O: { id: 'ombak', label: 'Ombak Air', token: 'OMBAK' },
  P: { id: 'pinus', label: 'Pohon Pinus', token: 'PINUS' },
  Q: { id: 'qubah', label: 'Kubah Masjid', token: 'KUBAH' },
  R: { id: 'ransel', label: 'Ransel Pandu', token: 'RANSEL' },
  S: { id: 'sabit', label: 'Bulan Sabit', token: 'SABIT' },
  T: { id: 'tenda', label: 'Tenda Kemah', token: 'TENDA' },
  U: { id: 'utas', label: 'Utas Tali', token: 'TALI' },
  V: { id: 'villa', label: 'Pos Pondok', token: 'PONDOK' },
  W: { id: 'wadah', label: 'Wadah Air', token: 'WADAH' },
  X: { id: 'xilang', label: 'Tongkat Silang', token: 'SILANG' },
  Y: { id: 'yoyo', label: 'Simpul Gulung', token: 'SIMPUL' },
  Z: { id: 'zigzag', label: 'Jalur Kilat', token: 'KILAT' },
};

// ==========================================
// 16. SANDI KOORDINAT (3 Ukuran Tabel)
// ==========================================
export const KOORDINAT_GRIDS: Record<
  KoordinatSize,
  { rows: number; cols: number; label: string; cells: string[][]; note: string }
> = {
  '5x6': {
    rows: 5,
    cols: 6,
    label: 'Tabel 5 × 6 (A–Z Lengkap)',
    note: 'Setiap huruf A–Z menempati satu sel unik (Baris, Kolom) sehingga 100% akurat dua arah.',
    cells: [
      ['A', 'B', 'C', 'D', 'E', 'F'],
      ['G', 'H', 'I', 'J', 'K', 'L'],
      ['M', 'N', 'O', 'P', 'Q', 'R'],
      ['S', 'T', 'U', 'V', 'W', 'X'],
      ['Y', 'Z', '0', '1', '2', '3'],
    ],
  },
  '6x5': {
    rows: 6,
    cols: 5,
    label: 'Tabel 6 × 5 (A–Z Lengkap)',
    note: 'Format 6 baris × 5 kolom, seluruh huruf A–Z memiliki koordinat unik.',
    cells: [
      ['A', 'B', 'C', 'D', 'E'],
      ['F', 'G', 'H', 'I', 'J'],
      ['K', 'L', 'M', 'N', 'O'],
      ['P', 'Q', 'R', 'S', 'T'],
      ['U', 'V', 'W', 'X', 'Y'],
      ['Z', '0', '1', '2', '3'],
    ],
  },
  '5x5': {
    rows: 5,
    cols: 5,
    label: 'Tabel Klasik 5 × 5 (I/J Gabung)',
    note: 'Format Polybius klasik 5×5: huruf I dan J berbagi koordinat (2,4) sesuai tradisi sandi kotak koordinat.',
    cells: [
      ['A', 'B', 'C', 'D', 'E'],
      ['F', 'G', 'H', 'I/J', 'K'],
      ['L', 'M', 'N', 'O', 'P'],
      ['Q', 'R', 'S', 'T', 'U'],
      ['V', 'W', 'X', 'Y', 'Z'],
    ],
  },
};

// ==========================================
// 18. SANDI KIMIA (Lambang Unsur IUPAC Valid)
// ==========================================
export const KIMIA_MAP: Record<
  string,
  { symbol: string; element: string; atomicNumber: string; isCombo?: boolean }
> = {
  A: { symbol: 'Al', element: 'Aluminium', atomicNumber: '13' },
  B: { symbol: 'B', element: 'Boron', atomicNumber: '5' },
  C: { symbol: 'C', element: 'Karbon', atomicNumber: '6' },
  D: { symbol: 'Dy', element: 'Disprosium', atomicNumber: '66' },
  E: { symbol: 'Eu', element: 'Europium', atomicNumber: '63' },
  F: { symbol: 'F', element: 'Fluorin', atomicNumber: '9' },
  G: { symbol: 'Ga', element: 'Galium', atomicNumber: '31' },
  H: { symbol: 'H', element: 'Hidrogen', atomicNumber: '1' },
  I: { symbol: 'I', element: 'Iodin', atomicNumber: '53' },
  J: { symbol: 'I+O', element: 'Kombinasi Iodin + Oksigen (aturan khusus huruf J)', atomicNumber: '53+8', isCombo: true },
  K: { symbol: 'K', element: 'Kalium', atomicNumber: '19' },
  L: { symbol: 'Li', element: 'Litium', atomicNumber: '3' },
  M: { symbol: 'Mg', element: 'Magnesium', atomicNumber: '12' },
  N: { symbol: 'N', element: 'Nitrogen', atomicNumber: '7' },
  O: { symbol: 'O', element: 'Oksigen', atomicNumber: '8' },
  P: { symbol: 'P', element: 'Fosfor', atomicNumber: '15' },
  Q: { symbol: 'Cu+U', element: 'Kombinasi Tembaga + Uranium (aturan khusus huruf Q)', atomicNumber: '29+92', isCombo: true },
  R: { symbol: 'Rb', element: 'Rubidium', atomicNumber: '37' },
  S: { symbol: 'S', element: 'Belerang (Sulfur)', atomicNumber: '16' },
  T: { symbol: 'Ti', element: 'Titanium', atomicNumber: '22' },
  U: { symbol: 'U', element: 'Uranium', atomicNumber: '92' },
  V: { symbol: 'V', element: 'Vanadium', atomicNumber: '23' },
  W: { symbol: 'W', element: 'Wolfram (Tungsten)', atomicNumber: '74' },
  X: { symbol: 'Xe', element: 'Xenon', atomicNumber: '54' },
  Y: { symbol: 'Y', element: 'Itrium', atomicNumber: '39' },
  Z: { symbol: 'Zn', element: 'Seng (Zink)', atomicNumber: '30' },
};

// ==========================================
// 19. SANDI JEJAK (Katalog Tanda Jejak Lapangan)
// ==========================================
export const JEJAK_SIGNS: FieldSignItem[] = [
  { id: 'terus', code: 'JJ-TERUS', label: 'Jalan Terus', meaning: 'Ikuti arah perjalanan lurus ke depan', category: 'jejak', howTo: 'Anak panah lurus dari ranting atau goresan tanah.' },
  { id: 'kanan', code: 'JJ-KANAN', label: 'Belok Kanan', meaning: 'Belok ke arah kanan di persimpangan ini', category: 'jejak', howTo: 'Panah melengkung ke kanan atau ikatan rumput condong kanan.' },
  { id: 'kiri', code: 'JJ-KIRI', label: 'Belok Kiri', meaning: 'Belok ke arah kiri di persimpangan ini', category: 'jejak', howTo: 'Panah melengkung ke kiri atau ikatan rumput condong kiri.' },
  { id: 'berhenti', code: 'JJ-STOP', label: 'Berhenti / Jangan Lewat', meaning: 'Jalur ditutup, jangan melewati arah ini', category: 'jejak', howTo: 'Dua ranting disilangkan membentuk huruf X.' },
  { id: 'bahaya', code: 'JJ-BAHAYA', label: 'Bahaya / Hati-hati', meaning: 'Ada rintangan atau bahaya di depan', category: 'jejak', howTo: 'Tiga batu ditumpuk vertikal atau tanda segitiga.' },
  { id: 'berkumpul', code: 'JJ-KUMPUL', label: 'Berkumpul di Sini', meaning: 'Titik kumpul regu atau kelompok', category: 'jejak', howTo: 'Lingkaran dengan titik batu di tengahnya.' },
  { id: 'kembali', code: 'JJ-KEMBALI', label: 'Kembali ke Pangkalan', meaning: 'Tugas selesai, kembali ke pos awal', category: 'jejak', howTo: 'Lingkaran dengan panah mengarah balik.' },
  { id: 'pesan', code: 'JJ-PESAN', label: 'Pesan Tersembunyi', meaning: 'Ada surat/catatan disembunyikan dekat tanda ini', category: 'jejak', howTo: 'Kotak persegi dengan panah menunjuk arah sembunyi.' },
  { id: 'air_baik', code: 'JJ-AIR', label: 'Air Layak Minum', meaning: 'Sumber air bersih berada di dekat sini', category: 'jejak', howTo: 'Dua garis bergelombang sejajar di atas lingkaran.' },
  { id: 'air_buruk', code: 'JJ-AIRX', label: 'Air Tidak Layak', meaning: 'Air di sekitar sini tidak aman diminum', category: 'jejak', howTo: 'Garis gelombang air diberi tanda silang.' },
  { id: 'kemah', code: 'JJ-KEMAH', label: 'Lokasi Perkemahan', meaning: 'Area perkemahan atau pos utama sudah dekat', category: 'jejak', howTo: 'Bentuk segitiga tenda dengan garis dasar.' },
  { id: 'tunggu', code: 'JJ-TUNGGU', label: 'Tunggu di Sini', meaning: 'Berhenti sejenak menunggu pasukan menyusul', category: 'jejak', howTo: 'Dua garis sejajar vertikal atau dua batu berdampingan.' },
];

// ==========================================
// 20. SANDI ISYARAT TUBUH (Katalog Gerakan Lapangan)
// ==========================================
export const ISYARAT_TUBUH_SIGNS: FieldSignItem[] = [
  { id: 'kumpul', code: 'IT-KUMPUL', label: 'Berkumpul', meaning: 'Semua anggota segera berkumpul mendekat', category: 'isyarat_tubuh', howTo: 'Angkat tangan kanan lurus ke atas lalu putar melingkar.' },
  { id: 'berhenti', code: 'IT-STOP', label: 'Berhenti / Diam', meaning: 'Hentikan langkah dan tenang di tempat', category: 'isyarat_tubuh', howTo: 'Angkat tangan kanan ke atas dengan telapak terbuka ke depan.' },
  { id: 'maju', code: 'IT-MAJU', label: 'Maju / Ikuti Saya', meaning: 'Bergerak maju mengikuti arah pemimpin', category: 'isyarat_tubuh', howTo: 'Ayunkan lengan kanan dari belakang melewati bahu ke depan.' },
  { id: 'mundur', code: 'IT-MUNDUR', label: 'Mundur / Kembali', meaning: 'Bergerak mundur menjauhi titik depan', category: 'isyarat_tubuh', howTo: 'Dorong kedua telapak tangan ke arah belakang secara ritmis.' },
  { id: 'merunduk', code: 'IT-RUNDUK', label: 'Merunduk / Berlindung', meaning: 'Turunkan posisi tubuh, berlindung dari bahaya', category: 'isyarat_tubuh', howTo: 'Tekan kedua telapak tangan menghadap bawah di depan dada.' },
  { id: 'arah_kanan', code: 'IT-KANAN', label: 'Arah Kanan', meaning: 'Pindah atau bergeser ke sisi kanan', category: 'isyarat_tubuh', howTo: 'Rentangkan lengan kanan lurus mendatar menunjuk kanan.' },
  { id: 'arah_kiri', code: 'IT-KIRI', label: 'Arah Kiri', meaning: 'Pindah atau bergeser ke sisi kiri', category: 'isyarat_tubuh', howTo: 'Rentangkan lengan kiri lurus mendatar menunjuk kiri.' },
  { id: 'bahaya', code: 'IT-BAHAYA', label: 'Bahaya / Siaga', meaning: 'Peringatan darurat, waspada segera', category: 'isyarat_tubuh', howTo: 'Silangkan kedua lengan lurus di atas kepala.' },
  { id: 'bersaf', code: 'IT-BERSAF', label: 'Barisan Bersaf', meaning: 'Bentuk barisan sejajar ke samping', category: 'isyarat_tubuh', howTo: 'Rentangkan kedua lengan mendatar lurus ke kiri dan kanan.' },
  { id: 'berbanjar', code: 'IT-BANJAR', label: 'Barisan Berbanjar', meaning: 'Bentuk barisan memanjang ke belakang', category: 'isyarat_tubuh', howTo: 'Luruskan kedua lengan sejajar ke depan.' },
  { id: 'lingkaran', code: 'IT-LINGKAR', label: 'Lingkaran Besar', meaning: 'Bentuk formasi melingkar luas', category: 'isyarat_tubuh', howTo: 'Angkat kedua lengan melengkung bertemu di atas kepala.' },
  { id: 'bubar', code: 'IT-BUBAR', label: 'Bubar / Istirahat', meaning: 'Formasi dibubarkan, istirahat di tempat', category: 'isyarat_tubuh', howTo: 'Silangkan kedua lengan di depan bawah lalu ayunkan keluar.' },
];

// ==========================================
// 21. SANDI PELUIT (Pola Non-Morse Basis-5: Panjang = 5, Pendek = 1)
// ==========================================
// Tiupan Panjang (L / ▬) bernilai 5, Tiupan Pendek (S / ●) bernilai 1.
// Contoh: A (1) = ●, D (4) = ●●●●, E (5) = ▬, F (6) = ▬●, Z (26) = ▬▬▬▬▬●.
// Sepenuhnya non-Morse, konsisten, visual, dan mudah dihitung di lapangan!
export interface PeluitCodeSpec {
  pulses: ('L' | 'S')[];
  textCode: string;
  visualCode: string;
  desc: string;
}

export const PELUIT_MAP: Record<string, PeluitCodeSpec> = Object.fromEntries(
  ALPHABET.map((letter, index) => {
    const val = index + 1; // 1..26
    const longs = Math.floor(val / 5);
    const shorts = val % 5;
    const pulses: ('L' | 'S')[] = [
      ...Array<'L'>(longs).fill('L'),
      ...Array<'S'>(shorts).fill('S'),
    ];
    const textCode = `${longs > 0 ? `${longs}P` : ''}${shorts > 0 ? `${shorts}p` : ''}`;
    const visualCode = pulses.map((p) => (p === 'L' ? '▬' : '●')).join('');
    const parts: string[] = [];
    if (longs > 0) parts.push(`${longs} panjang`);
    if (shorts > 0) parts.push(`${shorts} pendek`);
    return [letter, { pulses, textCode, visualCode, desc: `${parts.join(' + ')} (nilai ${val})` }];
  })
);

export const PELUIT_COMMANDS: { pattern: ('L' | 'S')[]; visual: string; meaning: string }[] = [
  { pattern: ['L'], visual: '▬', meaning: 'Perhatian / Diam di tempat' },
  { pattern: ['S', 'S', 'S'], visual: '● ● ●', meaning: 'Berkumpul cepat' },
  { pattern: ['L', 'S'], visual: '▬ ●', meaning: 'Maju berjalan' },
  { pattern: ['S', 'L'], visual: '● ▬', meaning: 'Berhenti' },
  { pattern: ['L', 'L', 'L'], visual: '▬ ▬ ▬', meaning: 'Tanda bahaya / Darurat' },
  { pattern: ['S', 'S', 'L'], visual: '● ● ▬', meaning: 'Ketua regu merapat' },
  { pattern: ['L', 'S', 'L'], visual: '▬ ● ▬', meaning: 'Bubar / Selesai' },
];

// ==========================================
// 22. SANDI CAHAYA (Pola Kedip Non-Morse Basis-3: 3 Kedipan per Huruf)
// ==========================================
// 3 tingkat kedipan non-Morse:
// K = Kedip Cepat (0.3d) -> ○
// S = Nyala Sedang (0.8d) -> ◉
// T = Sorot Terang/Panjang (1.5d) -> ☀
// Kombinasi 3 kedipan (3^3 = 27 pola unik untuk A–Z!)
export type LightPulse = 'K' | 'S' | 'T';

export interface CahayaCodeSpec {
  pulses: [LightPulse, LightPulse, LightPulse];
  textCode: string;
  visualCode: string;
  desc: string;
}

const LIGHT_SYMBOLS: Record<LightPulse, string> = { K: '○', S: '◉', T: '☀' };
const LIGHT_LABELS: Record<LightPulse, string> = { K: 'Cepat', S: 'Sedang', T: 'Sorot' };
const LIGHT_LEVELS: LightPulse[] = ['K', 'S', 'T'];

export const CAHAYA_MAP: Record<string, CahayaCodeSpec> = Object.fromEntries(
  ALPHABET.map((letter, idx) => {
    const d0 = LIGHT_LEVELS[Math.floor(idx / 9) % 3];
    const d1 = LIGHT_LEVELS[Math.floor(idx / 3) % 3];
    const d2 = LIGHT_LEVELS[idx % 3];
    const pulses: [LightPulse, LightPulse, LightPulse] = [d0, d1, d2];
    const textCode = pulses.join('');
    const visualCode = pulses.map((p) => LIGHT_SYMBOLS[p]).join('');
    const desc = pulses.map((p) => LIGHT_LABELS[p]).join(' – ');
    return [letter, { pulses, textCode, visualCode, desc }];
  })
);
