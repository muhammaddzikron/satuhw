export type TaliCategoryId =
  | 'pengertian'
  | 'jenis-bagian'
  | 'simpul-dasar'
  | 'simpul-lanjutan'
  | 'ikatan'
  | 'jerat'
  | 'pionering'
  | 'perawatan-keselamatan';

export type DifficultyLevel = 'Dasar' | 'Menengah' | 'Lanjutan';

export interface BasicConceptItem {
  id: 'tali' | 'simpul' | 'ikatan' | 'jerat';
  code: 'A' | 'B' | 'C' | 'D';
  title: string;
  englishName: string;
  definition: string;
  illustrationCaption: string;
  examples: string[];
  keyTakeaway: string;
}

export interface RopeMaterialItem {
  id:
    | 'kapas'
    | 'rami'
    | 'sisal'
    | 'sabut-kelapa'
    | 'nilon'
    | 'polyester'
    | 'polypropylene'
    | 'paracord';
  name: string;
  englishName: string;
  origin: 'Serat Alami' | 'Serat Sintetis';
  characteristics: string;
  pros: string[];
  cons: string[];
  uses: string[];
}

export interface RopeConstructionItem {
  id: 'pilin' | 'anyam' | 'kernmantle';
  name: string;
  englishName: string;
  description: string;
  strengths: string[];
  typicalUse: string;
}

export interface RopePartItem {
  id: 'working-end' | 'standing-part' | 'bight' | 'loop' | 'turn';
  label: string;
  englishName: string;
  marker: string;
  description: string;
}

export type KnotId =
  | 'simpul-mati'
  | 'simpul-hidup'
  | 'simpul-pangkal'
  | 'simpul-jangkar'
  | 'simpul-anyam'
  | 'simpul-anyam-berganda'
  | 'simpul-tiang'
  | 'simpul-delapan'
  | 'simpul-delapan-ganda'
  | 'simpul-kembar'
  | 'simpul-nelayan-ganda'
  | 'simpul-tambat'
  | 'simpul-erat'
  | 'simpul-ujung-tali'
  | 'simpul-kursi'
  | 'simpul-pengatur-tenda'
  | 'simpul-prusik'
  | 'simpul-dua-setengah-lilit'
  | 'simpul-rantai'
  | 'simpul-turki';

export interface KnotStepItem {
  stepNumber: number;
  title: string;
  instruction: string;
  tip?: string;
}

export interface KnotCatalogItem {
  id: KnotId;
  category: 'simpul-dasar' | 'simpul-lanjutan';
  name: string;
  internationalName: string;
  abokRef: string;
  primaryFunction: string;
  definition: string;
  difficulty: DifficultyLevel;
  examples: string[];
  checkPoints: string[];
  steps: KnotStepItem[];
}

export type LashingId =
  | 'ikatan-palang'
  | 'ikatan-silang'
  | 'ikatan-canggah'
  | 'ikatan-kaki-tiga'
  | 'ikatan-sambung-tongkat'
  | 'ikatan-lantai';

export interface LashingStageItem {
  stageKey: 'awal' | 'pembuka' | 'wrapping' | 'frapping' | 'penutup' | 'hasil';
  stageLabel: string;
  title: string;
  description: string;
}

export interface LashingCatalogItem {
  id: LashingId;
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  name: string;
  internationalName: string;
  primaryFunction: string;
  openingKnot: string;
  usesFrapping: boolean;
  closingKnot: string;
  difficulty: DifficultyLevel;
  examples: string[];
  commonMistakes: string[];
  stages: LashingStageItem[];
}

export type JeratId =
  | 'jerat-sederhana'
  | 'lingkaran-disesuaikan'
  | 'jerat-lepas'
  | 'perbedaan-lingkaran'
  | 'pengatur-ketegangan-tenda';

export interface JeratLessonItem {
  id: JeratId;
  number: string;
  title: string;
  subtitle: string;
  summary: string;
  objectUsed: string;
  points: string[];
  safetyNote: string;
}

export type PioneeringId =
  | 'rak-sepatu'
  | 'rak-piring'
  | 'jemuran-pakaian'
  | 'tiang-bendera'
  | 'meja-perkemahan'
  | 'pagar-perkemahan'
  | 'gapura-perkemahan'
  | 'menara-pandu'
  | 'jembatan-sederhana'
  | 'konstruksi-kaki-tiga';

export interface PioneeringProjectItem {
  id: PioneeringId;
  number: string;
  name: string;
  scaleLabel: string;
  difficulty: DifficultyLevel;
  summary: string;
  toolsAndMaterials: string[];
  knotsAndLashings: string[];
  assemblySteps: string[];
  safetyChecks: string[];
}

export interface RopeCareStepItem {
  id: 'menggulung' | 'membersihkan' | 'mengeringkan' | 'menyimpan' | 'memeriksa';
  title: string;
  summary: string;
  steps: string[];
}
