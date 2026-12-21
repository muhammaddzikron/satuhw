export type HwGoDifficulty = 'Pemula' | 'Menengah' | 'Tantangan' | 'Mahir' | 'Ekspedisi';

export type HwGoInventoryCategory =
  | 'Perlindungan'
  | 'Navigasi'
  | 'Keselamatan'
  | 'Logistik'
  | 'Pakaian'
  | 'Peralatan';

export type HwGoDecisionQuality =
  | 'sangat_tepat'
  | 'tepat'
  | 'kurang_tepat'
  | 'tidak_tepat';

export type HwGoLevelKey =
  | 'hutan'
  | 'gunung'
  | 'sungai'
  | 'pantai'
  | 'nusantara';

export const HW_GO_LIMITS = {
  ID_MAX: 128,
  TITLE_MAX: 180,
  SHORT_MAX: 80,
  DESC_MAX: 2400,
  TEXT_MAX: 1200,
  URL_MAX: 1000,
  OPTIONS_MAX: 6,
  ARRAY_MAX: 100,
  XP_PER_SESSION_MAX: 2500,
  SCORE_PER_SESSION_MAX: 3000,
} as const;

export const HW_GO_POINTS_BY_QUALITY: Record<HwGoDecisionQuality, number> = {
  sangat_tepat: 100,
  tepat: 75,
  kurang_tepat: 25,
  tidak_tepat: 0,
};

export const HW_GO_QUALITY_LABELS: Record<HwGoDecisionQuality, string> = {
  sangat_tepat: 'Sangat Tepat',
  tepat: 'Tepat',
  kurang_tepat: 'Kurang Tepat',
  tidak_tepat: 'Tidak Tepat',
};

export interface HwGoRankTier {
  level: number;
  name: string;
  minXP: number;
  maxXP: number;
  description: string;
}

export const HW_GO_RANK_TIERS: HwGoRankTier[] = [
  {
    level: 1,
    name: 'Pandu Pemula',
    minXP: 0,
    maxXP: 499,
    description: 'Langkah awal mengenal dasar keselamatan dan perlengkapan alam terbuka.',
  },
  {
    level: 2,
    name: 'Penjelajah Muda',
    minXP: 500,
    maxXP: 1199,
    description: 'Mulai terampil membaca situasi cuaca dan menentukan prioritas perjalanan.',
  },
  {
    level: 3,
    name: 'Pandu Terampil',
    minXP: 1200,
    maxXP: 2099,
    description: 'Cakap mengelola logistik, navigasi sederhana, serta kekompakan regu.',
  },
  {
    level: 4,
    name: 'Pandu Tangguh',
    minXP: 2100,
    maxXP: 3199,
    description: 'Sigap mengambil keputusan aman saat menghadapi medan berat dan darurat.',
  },
  {
    level: 5,
    name: 'Pandu Petualang',
    minXP: 3200,
    maxXP: 4499,
    description: 'Berpengalaman memimpin penjelajahan lintas ekosistem alam Indonesia.',
  },
  {
    level: 6,
    name: 'Pandu Penjelajah Nusantara',
    minXP: 4500,
    maxXP: 999999,
    description: 'Teladan kepanduan dalam keselamatan, kesiapsiagaan, dan cinta alam Indonesia.',
  },
];

export function resolveHwGoRank(totalXP: number): {
  tier: HwGoRankTier;
  nextTier: HwGoRankTier | null;
  progressPercent: number;
  xpToNext: number;
} {
  const safeXP = Math.max(0, Math.floor(Number(totalXP) || 0));
  let idx = 0;
  for (let i = HW_GO_RANK_TIERS.length - 1; i >= 0; i--) {
    if (safeXP >= HW_GO_RANK_TIERS[i].minXP) {
      idx = i;
      break;
    }
  }
  const tier = HW_GO_RANK_TIERS[idx];
  const nextTier = idx < HW_GO_RANK_TIERS.length - 1 ? HW_GO_RANK_TIERS[idx + 1] : null;
  if (!nextTier) {
    return { tier, nextTier: null, progressPercent: 100, xpToNext: 0 };
  }
  const span = Math.max(1, nextTier.minXP - tier.minXP);
  const current = Math.max(0, safeXP - tier.minXP);
  return {
    tier,
    nextTier,
    progressPercent: Math.min(100, Math.round((current / span) * 100)),
    xpToNext: Math.max(0, nextTier.minXP - safeXP),
  };
}

export function maskKtaNumber(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return 'Belum Tercatat';
  if (clean.length <= 4) return '****';
  const visibleTail = clean.slice(-3);
  const visibleHead = clean.length >= 9 ? clean.slice(0, 3) : clean.slice(0, 2);
  return `${visibleHead}${'*'.repeat(Math.max(4, clean.length - visibleHead.length - visibleTail.length))}${visibleTail}`;
}

export function normalizeKtaForCompare(raw?: unknown): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export interface HwGoLevel {
  levelId: string;
  key: HwGoLevelKey;
  title: string;
  subtitle: string;
  description: string;
  storyIntro: string;
  location: string;
  thumbnail: string;
  difficulty: HwGoDifficulty;
  order: number;
  maxWeightKg: number;
  recommendedItems: string[];
  rewardXP: number;
  isActive: boolean;
  updatedAt?: string;
}

export interface HwGoScenarioOption {
  id: string;
  label: string;
  quality: HwGoDecisionQuality;
  consequence: string;
  explanation: string;
  energyDelta: number;
  hydrationDelta: number;
  safetyDelta: number;
  requiredItemId?: string;
  bonusWithItemId?: string;
}

export interface HwGoScenario {
  scenarioId: string;
  levelId: string;
  order: number;
  isEmergencyEvent?: boolean;
  title: string;
  description: string;
  weatherLabel: string;
  image?: string;
  options: HwGoScenarioOption[];
  correctAnswer: string;
  explanation: string;
  points: number;
  safetyNotes: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface HwGoInventoryItem {
  itemId: string;
  name: string;
  description: string;
  functionText: string;
  image?: string;
  iconKey: string;
  category: HwGoInventoryCategory;
  weight: number;
  maxQty: number;
  isEssential?: boolean;
  isActive: boolean;
  updatedAt?: string;
}

export interface HwGoMission {
  missionId: string;
  levelId: string; // '' means global mission
  title: string;
  description: string;
  difficulty: HwGoDifficulty;
  xpReward: number;
  conditionType: 'pack_essentials' | 'complete_level' | 'safe_decisions' | 'perfect_run' | 'emergency_handled';
  conditionTarget: number;
  isActive: boolean;
  updatedAt?: string;
}

export interface HwGoBadge {
  badgeId: string;
  name: string;
  subtitle: string;
  description: string;
  image?: string;
  iconKey: string;
  accent: 'emerald' | 'amber' | 'sky' | 'navy' | 'teal';
  requirement: string;
  xpBonus: number;
  ruleType:
    | 'first_level'
    | 'master_gear'
    | 'complete_level_key'
    | 'safe_expert'
    | 'complete_all_levels';
  ruleValue?: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface HwGoPlayer {
  uid: string;
  memberReference: string;
  displayName: string;
  photoUrl: string;
  maskedKta: string;
  asalKwarda: string;
  qabilah: string;
  totalXP: number;
  totalScore: number;
  currentLevel: number;
  completedLevels: string[];
  badges: string[];
  ownedItems: string[];
  totalSessions: number;
  totalSafeDecisions: number;
  totalCorrectAnswers: number;
  createdAt: string;
  updatedAt: string;
}

export interface HwGoSessionAnswerRecord {
  scenarioId: string;
  scenarioTitle: string;
  optionId: string;
  quality: HwGoDecisionQuality;
  points: number;
  usedItemId?: string;
  isEmergency?: boolean;
}

export interface HwGoSession {
  sessionId: string;
  uid: string;
  displayName: string;
  maskedKta: string;
  asalKwarda: string;
  qabilah: string;
  levelId: string;
  levelTitle: string;
  selectedItems: string[];
  answers: HwGoSessionAnswerRecord[];
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  status: 'berjalan' | 'selesai' | 'dibatalkan';
  score: number;
  xpEarned: number;
  correctCount: number;
  safeCount: number;
  missionsCompleted: string[];
  unlockedBadges: string[];
  gearReadinessScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface HwGoTransaction {
  transactionId: string;
  uid: string;
  sessionId: string;
  levelId: string;
  scoreAmount: number;
  xpAmount: number;
  reason: string;
  createdAt: string;
}

export interface HwGoLeaderboardEntry {
  uid: string;
  displayName: string;
  photoUrl: string;
  maskedKta: string;
  asalKwarda: string;
  qabilah: string;
  currentLevel: number;
  totalXP: number;
  totalScore: number;
  weeklyXP: number;
  monthlyXP: number;
  weekKey: string;
  monthKey: string;
  completedCount: number;
  badgesCount: number;
  updatedAt: string;
}

export interface HwGoAccessStatus {
  allowed: boolean;
  reason: 'ok' | 'unauthenticated' | 'missing_kta' | 'unverified_kta';
  message: string;
  verifiedKtaMasked: string;
  memberId: string;
}
