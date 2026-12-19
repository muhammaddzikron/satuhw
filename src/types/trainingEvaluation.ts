export type TrainingRatingGrade = 'A' | 'B' | 'C' | 'D';

export type TrainingEvaluationStatus = 'not_started' | 'in_progress' | 'completed';

export type TrainingMainGroupKey = 'organizer' | 'courseImplementation';

export type TrainingSubGroupKey =
  | 'secretariat'
  | 'accommodation'
  | 'consumption'
  | 'health'
  | 'curriculum'
  | 'trainers'
  | 'methodsAndTools'
  | 'atmosphereAndRelationships';

export interface TrainingRatingOption {
  grade: TrainingRatingGrade;
  label: string;
  weight: number;
  shortLabel: string;
  badgeClass: string;
  activeClass: string;
}

export const TRAINING_RATING_OPTIONS: TrainingRatingOption[] = [
  {
    grade: 'A',
    label: 'Baik Sekali',
    shortLabel: 'A – Baik Sekali',
    weight: 4,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    activeClass: 'bg-emerald-700 text-white border-emerald-700 shadow-sm',
  },
  {
    grade: 'B',
    label: 'Baik',
    shortLabel: 'B – Baik',
    weight: 3,
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    activeClass: 'bg-teal-600 text-white border-teal-600 shadow-sm',
  },
  {
    grade: 'C',
    label: 'Cukup',
    shortLabel: 'C – Cukup',
    weight: 2,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    activeClass: 'bg-amber-500 text-white border-amber-500 shadow-sm',
  },
  {
    grade: 'D',
    label: 'Kurang',
    shortLabel: 'D – Kurang',
    weight: 1,
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm',
  },
];

export const TRAINING_GRADE_WEIGHT: Record<TrainingRatingGrade, number> = {
  A: 4,
  B: 3,
  C: 2,
  D: 1,
};

export interface TrainingIndicatorDefinition {
  globalNum: number; // 1..38
  sectionNum: number; // 1..N within subsection
  key: string;
  label: string;
  mainGroupKey: TrainingMainGroupKey;
  mainGroupCode: 'I' | 'II';
  mainGroupLabel: string;
  subGroupKey: TrainingSubGroupKey;
  subGroupCode: 'A' | 'B' | 'C' | 'D';
  subGroupLabel: string;
}

export interface TrainingSubGroupDefinition {
  key: TrainingSubGroupKey;
  code: 'A' | 'B' | 'C' | 'D';
  label: string;
  fullTitle: string;
  mainGroupKey: TrainingMainGroupKey;
  mainGroupCode: 'I' | 'II';
  mainGroupLabel: string;
  indicators: TrainingIndicatorDefinition[];
}

export interface TrainingMainGroupDefinition {
  key: TrainingMainGroupKey;
  code: 'I' | 'II';
  label: string;
  subGroups: TrainingSubGroupDefinition[];
}

interface RawSubGroupSpec {
  key: TrainingSubGroupKey;
  code: 'A' | 'B' | 'C' | 'D';
  label: string;
  items: { key: string; label: string }[];
}

interface RawMainGroupSpec {
  key: TrainingMainGroupKey;
  code: 'I' | 'II';
  label: string;
  subGroups: RawSubGroupSpec[];
}

const RAW_TRAINING_EVALUATION_SPEC: RawMainGroupSpec[] = [
  {
    key: 'organizer',
    code: 'I',
    label: 'PANITIA PENYELENGGARA',
    subGroups: [
      {
        key: 'secretariat',
        code: 'A',
        label: 'SEKRETARIAT',
        items: [
          { key: 'officeSupplies', label: 'Alat Tulis Kantor' },
          { key: 'officeEquipment', label: 'Penyediaan Perlengkapan Kantor' },
          { key: 'secretariatService', label: 'Pelayanan Sekretariat' },
        ],
      },
      {
        key: 'accommodation',
        code: 'B',
        label: 'AKOMODASI',
        items: [
          { key: 'sleepingRoom', label: 'Ruang Tidur' },
          { key: 'diningRoom', label: 'Ruang Makan' },
          { key: 'learningRoom', label: 'Ruang Belajar dan Kegiatan' },
          { key: 'sanitationFacilities', label: 'Tempat Mandi, Cuci, Kakus' },
          { key: 'worshipPlace', label: 'Tempat Ibadat' },
          { key: 'lighting', label: 'Penerangan Lampu' },
          { key: 'cleanWaterSupply', label: 'Penyediaan Air Bersih' },
          { key: 'surroundingEnvironment', label: 'Lingkungan Sekitar' },
          { key: 'accommodationStaffService', label: 'Pelayanan Petugas' },
        ],
      },
      {
        key: 'consumption',
        code: 'C',
        label: 'KONSUMSI',
        items: [
          { key: 'foodMenu', label: 'Menu Makanan' },
          { key: 'drinksAndSnacks', label: 'Minuman dan Makanan Kecil' },
          { key: 'hygieneAndServing', label: 'Kebersihan dan Penyajian' },
          { key: 'consumptionStaffService', label: 'Pelayanan Petugas' },
        ],
      },
      {
        key: 'health',
        code: 'D',
        label: 'KESEHATAN',
        items: [
          { key: 'healthRoom', label: 'Ruang Kesehatan' },
          { key: 'medicines', label: 'Obat-obatan' },
          { key: 'healthService', label: 'Pelayanan Kesehatan' },
        ],
      },
    ],
  },
  {
    key: 'courseImplementation',
    code: 'II',
    label: 'PELAKSANAAN KURSUS',
    subGroups: [
      {
        key: 'curriculum',
        code: 'A',
        label: 'KURIKULUM',
        items: [
          { key: 'learningMaterials', label: 'Bahan Belajar' },
          { key: 'courseObjectivesAchieved', label: 'Tercapainya Sasaran Kursus' },
          { key: 'courseSchedule', label: 'Jadwal Kursus' },
          { key: 'assignments', label: 'Penugasan' },
        ],
      },
      {
        key: 'trainers',
        code: 'B',
        label: 'PELATIH',
        items: [
          { key: 'attitudeAndAppearance', label: 'Sikap dan Penampilan' },
          { key: 'materialMastery', label: 'Penguasaan Bahan' },
          { key: 'presentationStyle', label: 'Cara Menyajikan' },
          { key: 'teachingAidsUsage', label: 'Penggunaan Alat Bantu/Peraga' },
          { key: 'timeUsage', label: 'Penggunaan Waktu' },
          { key: 'classMastery', label: 'Penguasaan Kelas/Peserta' },
        ],
      },
      {
        key: 'methodsAndTools',
        code: 'C',
        label: 'METODE DAN ALAT',
        items: [
          { key: 'methodsUsed', label: 'Metode yang Digunakan' },
          { key: 'audioVisualAids', label: 'Alat Bantu Pandang Dengar' },
          { key: 'demonstrationAids', label: 'Alat Peraga' },
          { key: 'referenceReadingMaterials', label: 'Bahan Bacaan/Rujukan' },
          { key: 'knowledgeAndSkillGain', label: 'Penambahan Pengetahuan/Kecakapan' },
        ],
      },
      {
        key: 'atmosphereAndRelationships',
        code: 'D',
        label: 'SUASANA DAN HUBUNGAN',
        items: [
          { key: 'courseAtmosphere', label: 'Suasana dalam Kursus' },
          { key: 'environmentAtmosphere', label: 'Suasana Lingkungan' },
          { key: 'participantRelations', label: 'Hubungan Peserta dengan Peserta' },
          { key: 'participantTrainerRelations', label: 'Hubungan Peserta dengan Pelatih' },
        ],
      },
    ],
  },
];

// Build strongly typed structural constants (exact 38 indicators)
const builtMainGroups: TrainingMainGroupDefinition[] = [];
const builtSubGroups: TrainingSubGroupDefinition[] = [];
const builtIndicators: TrainingIndicatorDefinition[] = [];

let runningGlobalNum = 1;
for (const main of RAW_TRAINING_EVALUATION_SPEC) {
  const subGroupDefs: TrainingSubGroupDefinition[] = [];
  for (const sub of main.subGroups) {
    const indicatorDefs: TrainingIndicatorDefinition[] = sub.items.map((item, idx) => {
      const def: TrainingIndicatorDefinition = {
        globalNum: runningGlobalNum++,
        sectionNum: idx + 1,
        key: item.key,
        label: item.label,
        mainGroupKey: main.key,
        mainGroupCode: main.code,
        mainGroupLabel: main.label,
        subGroupKey: sub.key,
        subGroupCode: sub.code,
        subGroupLabel: sub.label,
      };
      builtIndicators.push(def);
      return def;
    });
    const subDef: TrainingSubGroupDefinition = {
      key: sub.key,
      code: sub.code,
      label: sub.label,
      fullTitle: `${main.code}.${sub.code} ${sub.label}`,
      mainGroupKey: main.key,
      mainGroupCode: main.code,
      mainGroupLabel: main.label,
      indicators: indicatorDefs,
    };
    subGroupDefs.push(subDef);
    builtSubGroups.push(subDef);
  }
  builtMainGroups.push({
    key: main.key,
    code: main.code,
    label: main.label,
    subGroups: subGroupDefs,
  });
}

export const TRAINING_EVALUATION_GROUPS: TrainingMainGroupDefinition[] = builtMainGroups;
export const TRAINING_EVALUATION_SUBGROUPS: TrainingSubGroupDefinition[] = builtSubGroups;
export const TRAINING_EVALUATION_INDICATORS: TrainingIndicatorDefinition[] = builtIndicators;
export const TOTAL_TRAINING_INDICATORS = TRAINING_EVALUATION_INDICATORS.length; // 38

export interface TrainingEvaluationAnswers {
  organizer: {
    secretariat: Partial<Record<string, TrainingRatingGrade>>;
    accommodation: Partial<Record<string, TrainingRatingGrade>>;
    consumption: Partial<Record<string, TrainingRatingGrade>>;
    health: Partial<Record<string, TrainingRatingGrade>>;
  };
  courseImplementation: {
    curriculum: Partial<Record<string, TrainingRatingGrade>>;
    trainers: Partial<Record<string, TrainingRatingGrade>>;
    methodsAndTools: Partial<Record<string, TrainingRatingGrade>>;
    atmosphereAndRelationships: Partial<Record<string, TrainingRatingGrade>>;
  };
}

export interface TrainingEvaluationRecord {
  id: string;
  trainingId: string;
  trainingName: string;
  trainingDate?: string;
  trainingLocation?: string;
  participantId: string;
  participantName: string;
  participantEmail?: string;
  participantNoKta?: string;
  participantAsalDaerah?: string;
  evaluationDate: string; // ISO date string or YYYY-MM-DD
  answers: TrainingEvaluationAnswers;
  remarks: Record<string, string>;
  suggestions: string;
  completionStatus: TrainingEvaluationStatus;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const createEmptyTrainingEvaluationAnswers = (): TrainingEvaluationAnswers => ({
  organizer: {
    secretariat: {},
    accommodation: {},
    consumption: {},
    health: {},
  },
  courseImplementation: {
    curriculum: {},
    trainers: {},
    methodsAndTools: {},
    atmosphereAndRelationships: {},
  },
});

export const isValidTrainingRatingGrade = (val: unknown): val is TrainingRatingGrade =>
  val === 'A' || val === 'B' || val === 'C' || val === 'D';

export const getAnswerForIndicator = (
  answers: TrainingEvaluationAnswers | undefined | null,
  indicator: Pick<TrainingIndicatorDefinition, 'mainGroupKey' | 'subGroupKey' | 'key'>
): TrainingRatingGrade | undefined => {
  if (!answers) return undefined;
  const mainGroup = (answers as any)[indicator.mainGroupKey];
  if (!mainGroup || typeof mainGroup !== 'object') return undefined;
  const subGroup = mainGroup[indicator.subGroupKey];
  if (!subGroup || typeof subGroup !== 'object') return undefined;
  const val = subGroup[indicator.key];
  return isValidTrainingRatingGrade(val) ? val : undefined;
};

export const setAnswerForIndicator = (
  answers: TrainingEvaluationAnswers,
  indicator: Pick<TrainingIndicatorDefinition, 'mainGroupKey' | 'subGroupKey' | 'key'>,
  grade: TrainingRatingGrade
): TrainingEvaluationAnswers => {
  const next: TrainingEvaluationAnswers = {
    organizer: {
      secretariat: { ...(answers?.organizer?.secretariat || {}) },
      accommodation: { ...(answers?.organizer?.accommodation || {}) },
      consumption: { ...(answers?.organizer?.consumption || {}) },
      health: { ...(answers?.organizer?.health || {}) },
    },
    courseImplementation: {
      curriculum: { ...(answers?.courseImplementation?.curriculum || {}) },
      trainers: { ...(answers?.courseImplementation?.trainers || {}) },
      methodsAndTools: { ...(answers?.courseImplementation?.methodsAndTools || {}) },
      atmosphereAndRelationships: { ...(answers?.courseImplementation?.atmosphereAndRelationships || {}) },
    },
  };
  ((next as any)[indicator.mainGroupKey][indicator.subGroupKey] as Record<string, TrainingRatingGrade>)[
    indicator.key
  ] = grade;
  return next;
};

export interface TrainingEvaluationProgress {
  totalIndicators: number;
  answeredCount: number;
  remainingCount: number;
  percentage: number; // 0..100 with up to 2 decimal places (e.g. 26.32, 50, 76.32, 100)
  status: TrainingEvaluationStatus;
  isComplete: boolean;
  bySubGroup: Record<TrainingSubGroupKey, { answered: number; total: number; isComplete: boolean }>;
  byMainGroup: Record<TrainingMainGroupKey, { answered: number; total: number; isComplete: boolean }>;
  missingIndicators: TrainingIndicatorDefinition[];
}

export const computeTrainingEvaluationProgress = (
  answers: TrainingEvaluationAnswers | undefined | null,
  persistedStatus?: TrainingEvaluationStatus
): TrainingEvaluationProgress => {
  const bySubGroup = {} as Record<TrainingSubGroupKey, { answered: number; total: number; isComplete: boolean }>;
  const byMainGroup: Record<TrainingMainGroupKey, { answered: number; total: number; isComplete: boolean }> = {
    organizer: { answered: 0, total: 0, isComplete: false },
    courseImplementation: { answered: 0, total: 0, isComplete: false },
  };

  for (const sub of TRAINING_EVALUATION_SUBGROUPS) {
    bySubGroup[sub.key] = { answered: 0, total: sub.indicators.length, isComplete: false };
    byMainGroup[sub.mainGroupKey].total += sub.indicators.length;
  }

  let answeredCount = 0;
  const missingIndicators: TrainingIndicatorDefinition[] = [];

  for (const ind of TRAINING_EVALUATION_INDICATORS) {
    const val = getAnswerForIndicator(answers, ind);
    if (val) {
      answeredCount += 1;
      bySubGroup[ind.subGroupKey].answered += 1;
      byMainGroup[ind.mainGroupKey].answered += 1;
    } else {
      missingIndicators.push(ind);
    }
  }

  for (const sub of TRAINING_EVALUATION_SUBGROUPS) {
    bySubGroup[sub.key].isComplete = bySubGroup[sub.key].answered >= bySubGroup[sub.key].total;
  }
  byMainGroup.organizer.isComplete = byMainGroup.organizer.answered >= byMainGroup.organizer.total;
  byMainGroup.courseImplementation.isComplete =
    byMainGroup.courseImplementation.answered >= byMainGroup.courseImplementation.total;

  const totalIndicators = TOTAL_TRAINING_INDICATORS;
  const remainingCount = Math.max(0, totalIndicators - answeredCount);
  const rawPct = totalIndicators > 0 ? (answeredCount / totalIndicators) * 100 : 0;
  const percentage = Math.round(rawPct * 100) / 100;

  let status: TrainingEvaluationStatus = 'not_started';
  if (persistedStatus === 'completed' && answeredCount >= totalIndicators) {
    status = 'completed';
  } else if (answeredCount > 0 || persistedStatus === 'in_progress') {
    status = 'in_progress';
  }

  return {
    totalIndicators,
    answeredCount,
    remainingCount,
    percentage,
    status,
    isComplete: status === 'completed',
    bySubGroup,
    byMainGroup,
    missingIndicators,
  };
};

export const formatIndonesianPercent = (pct: number): string => {
  if (!Number.isFinite(pct)) return '0%';
  const rounded = Math.round(pct * 100) / 100;
  return `${rounded.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%`;
};

export const getTrainingScorePredicate = (avg: number): string => {
  if (avg <= 0) return 'Belum Dinilai';
  if (avg >= 3.5) return 'Baik Sekali (A)';
  if (avg >= 2.75) return 'Baik (B)';
  if (avg >= 1.75) return 'Cukup (C)';
  return 'Kurang (D)';
};

export interface TrainingIndicatorStatSummary {
  indicator: TrainingIndicatorDefinition;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  totalResponses: number;
  averageScore: number; // 0..4 (2 decimals)
  achievementPct: number; // (avg / 4) * 100 (1 decimal)
  predicate: string;
}

export interface TrainingSubGroupStatSummary {
  subGroup: TrainingSubGroupDefinition;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  totalResponses: number;
  averageScore: number;
  achievementPct: number;
  predicate: string;
}

export interface TrainingMainGroupStatSummary {
  mainGroup: TrainingMainGroupDefinition;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  totalResponses: number;
  averageScore: number;
  achievementPct: number;
  predicate: string;
}

export interface TrainingAggregatedStats {
  totalCompletedEvaluations: number;
  gradeTotals: Record<TrainingRatingGrade, number>;
  gradePercentages: Record<TrainingRatingGrade, number>;
  overallAverageScore: number;
  overallAchievementPct: number;
  overallPredicate: string;
  mainGroupStats: TrainingMainGroupStatSummary[];
  subGroupStats: TrainingSubGroupStatSummary[];
  indicatorStats: TrainingIndicatorStatSummary[];
  bestIndicators: TrainingIndicatorStatSummary[];
  improvementIndicators: TrainingIndicatorStatSummary[];
}

/**
 * Computes exact statistics strictly from submitted answers (never counts
 * unsubmitted participants as zero).
 * Weights: A = 4, B = 3, C = 2, D = 1.
 * Average = Total Weight / Count of Respondents.
 * Achievement % = (Average / 4) * 100%.
 */
export const computeTrainingEvaluationStats = (
  evaluations: TrainingEvaluationRecord[]
): TrainingAggregatedStats => {
  // Only include completed evaluations in official statistical recaps
  const completed = evaluations.filter((ev) => ev.completionStatus === 'completed');

  const gradeTotals: Record<TrainingRatingGrade, number> = { A: 0, B: 0, C: 0, D: 0 };

  const indicatorStats: TrainingIndicatorStatSummary[] = TRAINING_EVALUATION_INDICATORS.map((indicator) => {
    let countA = 0;
    let countB = 0;
    let countC = 0;
    let countD = 0;
    let weightSum = 0;

    for (const ev of completed) {
      const grade = getAnswerForIndicator(ev.answers, indicator);
      if (!grade) continue;
      if (grade === 'A') countA += 1;
      else if (grade === 'B') countB += 1;
      else if (grade === 'C') countC += 1;
      else if (grade === 'D') countD += 1;
      weightSum += TRAINING_GRADE_WEIGHT[grade];
      gradeTotals[grade] += 1;
    }

    const totalResponses = countA + countB + countC + countD;
    const rawAvg = totalResponses > 0 ? weightSum / totalResponses : 0;
    const averageScore = Math.round(rawAvg * 100) / 100;
    const achievementPct = totalResponses > 0 ? Math.round((rawAvg / 4) * 1000) / 10 : 0;

    return {
      indicator,
      countA,
      countB,
      countC,
      countD,
      totalResponses,
      averageScore,
      achievementPct,
      predicate: getTrainingScorePredicate(averageScore),
    };
  });

  const subGroupStats: TrainingSubGroupStatSummary[] = TRAINING_EVALUATION_SUBGROUPS.map((subGroup) => {
    const childStats = indicatorStats.filter((s) => s.indicator.subGroupKey === subGroup.key);
    let countA = 0;
    let countB = 0;
    let countC = 0;
    let countD = 0;
    let weightSum = 0;

    for (const st of childStats) {
      countA += st.countA;
      countB += st.countB;
      countC += st.countC;
      countD += st.countD;
      weightSum += st.countA * 4 + st.countB * 3 + st.countC * 2 + st.countD * 1;
    }

    const totalResponses = countA + countB + countC + countD;
    const rawAvg = totalResponses > 0 ? weightSum / totalResponses : 0;
    const averageScore = Math.round(rawAvg * 100) / 100;
    const achievementPct = totalResponses > 0 ? Math.round((rawAvg / 4) * 1000) / 10 : 0;

    return {
      subGroup,
      countA,
      countB,
      countC,
      countD,
      totalResponses,
      averageScore,
      achievementPct,
      predicate: getTrainingScorePredicate(averageScore),
    };
  });

  const mainGroupStats: TrainingMainGroupStatSummary[] = TRAINING_EVALUATION_GROUPS.map((mainGroup) => {
    const childSubs = subGroupStats.filter((s) => s.subGroup.mainGroupKey === mainGroup.key);
    let countA = 0;
    let countB = 0;
    let countC = 0;
    let countD = 0;
    let weightSum = 0;

    for (const st of childSubs) {
      countA += st.countA;
      countB += st.countB;
      countC += st.countC;
      countD += st.countD;
      weightSum += st.countA * 4 + st.countB * 3 + st.countC * 2 + st.countD * 1;
    }

    const totalResponses = countA + countB + countC + countD;
    const rawAvg = totalResponses > 0 ? weightSum / totalResponses : 0;
    const averageScore = Math.round(rawAvg * 100) / 100;
    const achievementPct = totalResponses > 0 ? Math.round((rawAvg / 4) * 1000) / 10 : 0;

    return {
      mainGroup,
      countA,
      countB,
      countC,
      countD,
      totalResponses,
      averageScore,
      achievementPct,
      predicate: getTrainingScorePredicate(averageScore),
    };
  });

  const totalVotes = gradeTotals.A + gradeTotals.B + gradeTotals.C + gradeTotals.D;
  const totalWeight =
    gradeTotals.A * 4 + gradeTotals.B * 3 + gradeTotals.C * 2 + gradeTotals.D * 1;
  const rawOverallAvg = totalVotes > 0 ? totalWeight / totalVotes : 0;
  const overallAverageScore = Math.round(rawOverallAvg * 100) / 100;
  const overallAchievementPct = totalVotes > 0 ? Math.round((rawOverallAvg / 4) * 1000) / 10 : 0;

  const gradePercentages: Record<TrainingRatingGrade, number> = {
    A: totalVotes > 0 ? Math.round((gradeTotals.A / totalVotes) * 1000) / 10 : 0,
    B: totalVotes > 0 ? Math.round((gradeTotals.B / totalVotes) * 1000) / 10 : 0,
    C: totalVotes > 0 ? Math.round((gradeTotals.C / totalVotes) * 1000) / 10 : 0,
    D: totalVotes > 0 ? Math.round((gradeTotals.D / totalVotes) * 1000) / 10 : 0,
  };

  const answeredIndicators = indicatorStats.filter((s) => s.totalResponses > 0);
  const bestIndicators = [...answeredIndicators]
    .sort((a, b) => b.averageScore - a.averageScore || b.countA - a.countA)
    .slice(0, 3);
  const improvementIndicators = [...answeredIndicators]
    .sort((a, b) => a.averageScore - b.averageScore || b.countD - a.countD)
    .slice(0, 3);

  return {
    totalCompletedEvaluations: completed.length,
    gradeTotals,
    gradePercentages,
    overallAverageScore,
    overallAchievementPct,
    overallPredicate: getTrainingScorePredicate(overallAverageScore),
    mainGroupStats,
    subGroupStats,
    indicatorStats,
    bestIndicators,
    improvementIndicators,
  };
};

export const computeSingleParticipantTrainingAverage = (
  answers: TrainingEvaluationAnswers | undefined | null
): { averageScore: number; achievementPct: number; predicate: string; answeredCount: number } => {
  let sum = 0;
  let count = 0;
  for (const ind of TRAINING_EVALUATION_INDICATORS) {
    const g = getAnswerForIndicator(answers, ind);
    if (g) {
      sum += TRAINING_GRADE_WEIGHT[g];
      count += 1;
    }
  }
  if (count === 0) {
    return { averageScore: 0, achievementPct: 0, predicate: 'Belum Dinilai', answeredCount: 0 };
  }
  const rawAvg = sum / count;
  const averageScore = Math.round(rawAvg * 100) / 100;
  const achievementPct = Math.round((rawAvg / 4) * 1000) / 10;
  return {
    averageScore,
    achievementPct,
    predicate: getTrainingScorePredicate(averageScore),
    answeredCount: count,
  };
};
