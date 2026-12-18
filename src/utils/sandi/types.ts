export type SandiCategory =
  | 'alfabet'
  | 'kotak_simbol'
  | 'pola_visual'
  | 'koordinat_matematika'
  | 'isyarat_lapangan';

export type SandiId =
  // Kategori 1 - Sandi Alfabet
  | 'az'
  | 'caesar'
  | 'terbalik'
  | 'angka'
  | 'geser'
  | 'nomor'
  // Kategori 2 - Sandi Kotak dan Simbol
  | 'kotak1'
  | 'kotak2'
  | 'kotak3'
  | 'pigpen'
  | 'simbol'
  // Kategori 3 - Sandi Pola dan Visual
  | 'rumput'
  | 'gambar'
  | 'cermin'
  | 'baca'
  // Kategori 4 - Sandi Koordinat dan Matematika
  | 'koordinat'
  | 'matematika'
  | 'kimia'
  // Kategori 5 - Sandi Isyarat dan Lapangan
  | 'jejak'
  | 'isyarat_tubuh'
  | 'peluit'
  | 'cahaya';

export type ConversionDirection = 'encode' | 'decode';

export type NomorPattern = 'telepon' | 'nol' | 'seratus';
export type BacaPattern = 'zigzag' | 'vertikal' | 'horizontal' | 'spiral';
export type KoordinatSize = '5x6' | '6x5' | '5x5';
export type MatematikaOp = 'tambah' | 'kurang' | 'kali' | 'persamaan';
export type CerminMode = 'visual' | 'balik_baris';

export interface SandiOptions {
  caesarShift?: number; // 1-25, default 3
  geserShift?: number; // 1-25, default 5
  nomorPattern?: NomorPattern;
  bacaPattern?: BacaPattern;
  bacaCols?: number; // 3-6, default 4
  koordinatSize?: KoordinatSize;
  matematikaOp?: MatematikaOp;
  matematikaKey?: number; // 1-20, default 5
  matematikaMul?: number; // 2-5, default 2
  cerminMode?: CerminMode;
}

export interface SandiConversionResult {
  output: string;
  normalizedLetters: string[];
  unsupportedChars: string[];
  matrix?: string[][];
  notes?: string;
}

export interface ReferenceRow {
  letter: string;
  code: string;
  description: string;
  extra?: string;
}

export interface FieldSignItem {
  id: string;
  code: string;
  label: string;
  meaning: string;
  category: 'jejak' | 'isyarat_tubuh';
  howTo: string;
}

export interface SandiMeta {
  id: SandiId;
  name: string;
  category: SandiCategory;
  shortDesc: string;
  supportsAlphabet: boolean;
  isVisualBuilder?: boolean;
  hasVisualOutput?: boolean;
  hasInteractiveKeypad?: boolean;
  definition: string;
  history: string;
  purpose: string;
  howItWorks: string;
  writingRules: string[];
  sampleInput: string;
  decodeGuide: string;
  tips: string[];
}

export interface QuizHistoryEntry {
  id: string;
  dateIso: string;
  difficulty: 'mudah' | 'sedang' | 'sulit';
  mode: string;
  timed: boolean;
  score: number;
  total: number;
  percentage: number;
}
