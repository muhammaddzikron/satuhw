export type TrainerRatingGrade = 'A' | 'B' | 'C' | 'D';

export type TrainerIndicatorKey =
  | 'attitudeAppearance'
  | 'materialMastery'
  | 'presentationSystematics'
  | 'teachingMethods'
  | 'teachingAids'
  | 'voiceIntonation'
  | 'languageUsage'
  | 'timeManagement'
  | 'classManagement'
  | 'learningObjectiveAchievement';

export type TrainerEvaluationAnswers = Record<TrainerIndicatorKey, TrainerRatingGrade>;

export interface TrainerEvaluationIndicatorDef {
  num: number;
  key: TrainerIndicatorKey;
  label: string;
  shortLabel: string;
}

export const TRAINER_EVALUATION_INDICATORS: TrainerEvaluationIndicatorDef[] = [
  { num: 1, key: 'attitudeAppearance', label: 'Sikap dan Penampilan', shortLabel: 'Sikap & Penampilan' },
  { num: 2, key: 'materialMastery', label: 'Penguasaan Bahan', shortLabel: 'Penguasaan Bahan' },
  { num: 3, key: 'presentationSystematics', label: 'Sistematika & Teknik Penyajian', shortLabel: 'Sistematika Penyajian' },
  { num: 4, key: 'teachingMethods', label: 'Metode yang Digunakan', shortLabel: 'Metode' },
  { num: 5, key: 'teachingAids', label: 'Penggunaan Alat Bantu/Peraga', shortLabel: 'Alat Bantu/Peraga' },
  { num: 6, key: 'voiceIntonation', label: 'Suara, Nada dan Irama', shortLabel: 'Suara, Nada & Irama' },
  { num: 7, key: 'languageUsage', label: 'Penggunaan Bahasa', shortLabel: 'Penggunaan Bahasa' },
  { num: 8, key: 'timeManagement', label: 'Penggunaan Waktu', shortLabel: 'Penggunaan Waktu' },
  { num: 9, key: 'classManagement', label: 'Penguasaan Kelas/Peserta', shortLabel: 'Penguasaan Kelas' },
  { num: 10, key: 'learningObjectiveAchievement', label: 'Pencapaian Sasaran Pelajaran', shortLabel: 'Pencapaian Sasaran' },
];

export const TRAINER_RATING_OPTIONS: Array<{
  grade: TrainerRatingGrade;
  label: string;
  weight: number;
  badgeClass: string;
  barClass: string;
  hexColor: string;
}> = [
  {
    grade: 'A',
    label: 'Baik Sekali',
    weight: 4,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    barClass: 'bg-emerald-600',
    hexColor: '#059669',
  },
  {
    grade: 'B',
    label: 'Baik',
    weight: 3,
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    barClass: 'bg-teal-500',
    hexColor: '#14b8a6',
  },
  {
    grade: 'C',
    label: 'Cukup',
    weight: 2,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    barClass: 'bg-amber-500',
    hexColor: '#f59e0b',
  },
  {
    grade: 'D',
    label: 'Kurang',
    weight: 1,
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    barClass: 'bg-rose-500',
    hexColor: '#f43f5e',
  },
];

export const GRADE_WEIGHT_MAP: Record<TrainerRatingGrade, number> = {
  A: 4,
  B: 3,
  C: 2,
  D: 1,
};

export const GRADE_LABEL_MAP: Record<TrainerRatingGrade, string> = {
  A: 'Baik Sekali',
  B: 'Baik',
  C: 'Cukup',
  D: 'Kurang',
};

export interface ActiveTrainingTrainer {
  trainerId: string;
  trainerName: string;
  role: 'Pelatih' | 'Asisten Pelatih';
  trainingId: string;
  trainingName: string;
  memberId?: string;
  email?: string;
  photo?: string;
}

export interface TrainerEvaluationRecord {
  id: string;
  trainingId: string;
  trainingName: string;
  participantId: string;
  participantName: string;
  participantEmail?: string;
  participantNoKta?: string;
  participantAsalDaerah?: string;
  trainerId: string;
  trainerName: string;
  trainerRole?: 'Pelatih' | 'Asisten Pelatih';
  answers: TrainerEvaluationAnswers;
  suggestions: string;
  completionStatus: 'completed';
  createdAt: string;
  updatedAt: string;
}

export interface IndicatorStatSummary {
  num: number;
  key: TrainerIndicatorKey;
  label: string;
  shortLabel: string;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  totalResponses: number;
  totalWeight: number;
  averageScore: number; // 0..4
  achievementPct: number; // 0..100
}

export interface TrainerAggregatedSummary {
  trainerId: string;
  trainerName: string;
  trainerRole: 'Pelatih' | 'Asisten Pelatih';
  trainingId: string;
  trainingName: string;
  evaluatorCount: number;
  targetParticipantCount: number;
  notEvaluatedCount: number;
  responseRatePct: number;
  averageScore: number; // 0..4
  achievementPct: number; // 0..100
  predicate: string;
  gradeTotals: Record<TrainerRatingGrade, number>;
  gradePercentages: Record<TrainerRatingGrade, number>;
  indicatorStats: IndicatorStatSummary[];
  highestIndicators: IndicatorStatSummary[];
  lowestIndicators: IndicatorStatSummary[];
  evaluations: TrainerEvaluationRecord[];
}

export interface ParticipantEvaluationProgress {
  totalTrainers: number;
  evaluatedCount: number;
  remainingCount: number;
  percentage: number;
  isComplete: boolean;
  evaluatedTrainerIds: Set<string>;
}

export const isValidTrainerRatingGrade = (val: unknown): val is TrainerRatingGrade =>
  val === 'A' || val === 'B' || val === 'C' || val === 'D';

export const getScorePredicate = (avgScore: number): string => {
  if (avgScore <= 0) return 'Belum Dinilai';
  if (avgScore >= 3.5) return 'Baik Sekali (A)';
  if (avgScore >= 2.75) return 'Baik (B)';
  if (avgScore >= 1.75) return 'Cukup (C)';
  return 'Kurang (D)';
};

export const computeSingleEvaluationAverage = (answers: Partial<TrainerEvaluationAnswers>): {
  averageScore: number;
  achievementPct: number;
  gradeLabel: string;
} => {
  let total = 0;
  let count = 0;
  for (const ind of TRAINER_EVALUATION_INDICATORS) {
    const g = answers?.[ind.key];
    if (isValidTrainerRatingGrade(g)) {
      total += GRADE_WEIGHT_MAP[g];
      count += 1;
    }
  }
  if (count === 0) {
    return { averageScore: 0, achievementPct: 0, gradeLabel: '-' };
  }
  const avg = Number((total / count).toFixed(2));
  const pct = Math.round((avg / 4) * 100);
  return {
    averageScore: avg,
    achievementPct: pct,
    gradeLabel: getScorePredicate(avg),
  };
};

export const computeIndicatorStats = (
  evaluations: TrainerEvaluationRecord[]
): {
  indicatorStats: IndicatorStatSummary[];
  gradeTotals: Record<TrainerRatingGrade, number>;
  gradePercentages: Record<TrainerRatingGrade, number>;
  averageScore: number;
  achievementPct: number;
  highestIndicators: IndicatorStatSummary[];
  lowestIndicators: IndicatorStatSummary[];
} => {
  const gradeTotals: Record<TrainerRatingGrade, number> = { A: 0, B: 0, C: 0, D: 0 };

  const indicatorStats: IndicatorStatSummary[] = TRAINER_EVALUATION_INDICATORS.map((ind) => {
    let countA = 0;
    let countB = 0;
    let countC = 0;
    let countD = 0;

    for (const ev of evaluations) {
      const g = ev.answers?.[ind.key];
      if (g === 'A') countA += 1;
      else if (g === 'B') countB += 1;
      else if (g === 'C') countC += 1;
      else if (g === 'D') countD += 1;
    }

    gradeTotals.A += countA;
    gradeTotals.B += countB;
    gradeTotals.C += countC;
    gradeTotals.D += countD;

    const totalResponses = countA + countB + countC + countD;
    const totalWeight = countA * 4 + countB * 3 + countC * 2 + countD * 1;
    const averageScore = totalResponses > 0 ? Number((totalWeight / totalResponses).toFixed(2)) : 0;
    const achievementPct = totalResponses > 0 ? Math.round((averageScore / 4) * 100) : 0;

    return {
      num: ind.num,
      key: ind.key,
      label: ind.label,
      shortLabel: ind.shortLabel,
      countA,
      countB,
      countC,
      countD,
      totalResponses,
      totalWeight,
      averageScore,
      achievementPct,
    };
  });

  const grandAnswers = gradeTotals.A + gradeTotals.B + gradeTotals.C + gradeTotals.D;
  const grandWeight = gradeTotals.A * 4 + gradeTotals.B * 3 + gradeTotals.C * 2 + gradeTotals.D * 1;
  const averageScore = grandAnswers > 0 ? Number((grandWeight / grandAnswers).toFixed(2)) : 0;
  const achievementPct = grandAnswers > 0 ? Math.round((averageScore / 4) * 100) : 0;

  const gradePercentages: Record<TrainerRatingGrade, number> = {
    A: grandAnswers > 0 ? Math.round((gradeTotals.A / grandAnswers) * 100) : 0,
    B: grandAnswers > 0 ? Math.round((gradeTotals.B / grandAnswers) * 100) : 0,
    C: grandAnswers > 0 ? Math.round((gradeTotals.C / grandAnswers) * 100) : 0,
    D: grandAnswers > 0 ? Math.round((gradeTotals.D / grandAnswers) * 100) : 0,
  };

  const withResponses = indicatorStats.filter((s) => s.totalResponses > 0);
  const sortedDesc = [...withResponses].sort((a, b) => b.averageScore - a.averageScore || a.num - b.num);
  const sortedAsc = [...withResponses].sort((a, b) => a.averageScore - b.averageScore || a.num - b.num);

  const maxScore = sortedDesc[0]?.averageScore ?? 0;
  const minScore = sortedAsc[0]?.averageScore ?? 0;

  const highestIndicators =
    withResponses.length > 0
      ? sortedDesc.filter((s) => s.averageScore === maxScore).slice(0, 3)
      : [];
  const lowestIndicators =
    withResponses.length > 0
      ? sortedAsc.filter((s) => s.averageScore === minScore).slice(0, 3)
      : [];

  return {
    indicatorStats,
    gradeTotals,
    gradePercentages,
    averageScore,
    achievementPct,
    highestIndicators,
    lowestIndicators,
  };
};
