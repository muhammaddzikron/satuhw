export type PeerRatingGrade = 'A' | 'B' | 'C' | 'D';

export type PeerEvaluationStatus = 'not_started' | 'in_progress' | 'completed';

export type PeerGroupKey =
  | 'attitude'
  | 'learningMastery'
  | 'leadership'
  | 'relationships'
  | 'achievements';

export interface PeerRatingOption {
  grade: PeerRatingGrade;
  label: string;
  shortLabel: string;
  weight: number;
  badgeClass: string;
  activeClass: string;
  barColor: string;
}

export const PEER_RATING_OPTIONS: PeerRatingOption[] = [
  {
    grade: 'A',
    label: 'Baik Sekali',
    shortLabel: 'A – Baik Sekali',
    weight: 4,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    activeClass: 'bg-emerald-700 text-white border-emerald-700 shadow-xs',
    barColor: '#047857',
  },
  {
    grade: 'B',
    label: 'Baik',
    shortLabel: 'B – Baik',
    weight: 3,
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    activeClass: 'bg-teal-600 text-white border-teal-600 shadow-xs',
    barColor: '#0d9488',
  },
  {
    grade: 'C',
    label: 'Cukup',
    shortLabel: 'C – Cukup',
    weight: 2,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    activeClass: 'bg-amber-500 text-white border-amber-500 shadow-xs',
    barColor: '#d97706',
  },
  {
    grade: 'D',
    label: 'Kurang',
    shortLabel: 'D – Kurang',
    weight: 1,
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    barColor: '#e11d48',
  },
];

export const PEER_GRADE_WEIGHT: Record<PeerRatingGrade, number> = {
  A: 4,
  B: 3,
  C: 2,
  D: 1,
};

export interface PeerIndicatorDefinition {
  globalNum: number; // 1..23
  sectionNum: number; // 1..5 or 1..3
  key: string;
  label: string;
  groupKey: PeerGroupKey;
  groupCode: 'I' | 'II' | 'III' | 'IV' | 'V';
  groupLabel: string;
}

export interface PeerGroupDefinition {
  key: PeerGroupKey;
  code: 'I' | 'II' | 'III' | 'IV' | 'V';
  label: string;
  shortLabel: string;
  fullTitle: string;
  indicators: PeerIndicatorDefinition[];
}

interface RawPeerGroupSpec {
  key: PeerGroupKey;
  code: 'I' | 'II' | 'III' | 'IV' | 'V';
  label: string;
  shortLabel: string;
  items: { key: string; label: string }[];
}

const RAW_PEER_EVALUATION_SPEC: RawPeerGroupSpec[] = [
  {
    key: 'attitude',
    code: 'I',
    label: 'SIKAP LAKU',
    shortLabel: 'Sikap Laku',
    items: [
      { key: 'appearance', label: 'Penampilan (menarik, ramah, dan lain-lain)' },
      { key: 'discipline', label: 'Disiplin dan budi pekerti' },
      { key: 'diligence', label: 'Ketekunan dan kerajinan' },
      {
        key: 'orderliness',
        label: 'Ketertiban, ketelitian dan kerapian (pakaian, alat, catatan, ketangkasan)',
      },
      { key: 'skills', label: 'Keterampilan dan ketangkasan' },
    ],
  },
  {
    key: 'learningMastery',
    code: 'II',
    label: 'PENGUASAAN BAHAN BELAJAR',
    shortLabel: 'Penguasaan Bahan',
    items: [
      { key: 'comprehension', label: 'Daya tangkap' },
      { key: 'ideasContribution', label: 'Sumbangan gagasan/pikiran' },
      { key: 'creativityInitiative', label: 'Daya cipta (kreasi) dan prakarsa (inisiatif)' },
      { key: 'analyticalAbility', label: 'Daya analisa (penelaahan dan pemecahan masalah)' },
      {
        key: 'explanationAbility',
        label: 'Kemampuan menjelaskan bahan belajar atau mengutarakan sesuatu',
      },
    ],
  },
  {
    key: 'leadership',
    code: 'III',
    label: 'KEPEMIMPINAN',
    shortLabel: 'Kepemimpinan',
    items: [
      { key: 'authority', label: 'Wibawa' },
      { key: 'groupLeadership', label: 'Kemampuan memimpin kelompok' },
      { key: 'cooperation', label: 'Kerjasama dengan orang lain' },
      { key: 'obedienceLoyalty', label: 'Kepatuhan dan kesetiaan pada pemimpin' },
      { key: 'decisionMaking', label: 'Kemampuan mengambil keputusan' },
    ],
  },
  {
    key: 'relationships',
    code: 'IV',
    label: 'HUBUNGAN',
    shortLabel: 'Hubungan',
    items: [
      {
        key: 'religiousPractice',
        label: 'Ketaatan menjalankan ibadah sesuai dengan ajaran agamanya',
      },
      { key: 'socialInteraction', label: 'Kemampuan bergaul dengan orang lain' },
      {
        key: 'communication',
        label: 'Kemampuan berkomunikasi (cara mengemukakan pendapat, penggunaan bahasa, dan lain-lain)',
      },
      {
        key: 'environmentalAwareness',
        label: 'Kepekaan terhadap keadaan lingkungan (kebersihan, kerapian, dan lain-lain)',
      },
      { key: 'socialNationalConcern', label: 'Perhatian kepada masyarakat, bangsa dan negara' },
    ],
  },
  {
    key: 'achievements',
    code: 'V',
    label: 'HASIL KARYA / PRESTASI',
    shortLabel: 'Hasil Karya',
    items: [
      { key: 'creativity', label: 'Daya cipta (kreativitas)' },
      { key: 'usefulness', label: 'Kegunaan bagi kelompok/umum' },
      { key: 'quality', label: 'Mutu hasil' },
    ],
  },
];

const builtGroups: PeerGroupDefinition[] = [];
const builtIndicators: PeerIndicatorDefinition[] = [];
let globalCounter = 1;

for (const rawGroup of RAW_PEER_EVALUATION_SPEC) {
  const indicators: PeerIndicatorDefinition[] = rawGroup.items.map((item, idx) => {
    const def: PeerIndicatorDefinition = {
      globalNum: globalCounter++,
      sectionNum: idx + 1,
      key: item.key,
      label: item.label,
      groupKey: rawGroup.key,
      groupCode: rawGroup.code,
      groupLabel: rawGroup.label,
    };
    builtIndicators.push(def);
    return def;
  });

  builtGroups.push({
    key: rawGroup.key,
    code: rawGroup.code,
    label: rawGroup.label,
    shortLabel: rawGroup.shortLabel,
    fullTitle: `${rawGroup.code}. ${rawGroup.label}`,
    indicators,
  });
}

export const PEER_EVALUATION_GROUPS: PeerGroupDefinition[] = builtGroups;
export const PEER_EVALUATION_INDICATORS: PeerIndicatorDefinition[] = builtIndicators;
export const TOTAL_PEER_INDICATORS = PEER_EVALUATION_INDICATORS.length; // 23

export interface PeerEvaluationAnswers {
  attitude: {
    appearance?: PeerRatingGrade;
    discipline?: PeerRatingGrade;
    diligence?: PeerRatingGrade;
    orderliness?: PeerRatingGrade;
    skills?: PeerRatingGrade;
  };
  learningMastery: {
    comprehension?: PeerRatingGrade;
    ideasContribution?: PeerRatingGrade;
    creativityInitiative?: PeerRatingGrade;
    analyticalAbility?: PeerRatingGrade;
    explanationAbility?: PeerRatingGrade;
  };
  leadership: {
    authority?: PeerRatingGrade;
    groupLeadership?: PeerRatingGrade;
    cooperation?: PeerRatingGrade;
    obedienceLoyalty?: PeerRatingGrade;
    decisionMaking?: PeerRatingGrade;
  };
  relationships: {
    religiousPractice?: PeerRatingGrade;
    socialInteraction?: PeerRatingGrade;
    communication?: PeerRatingGrade;
    environmentalAwareness?: PeerRatingGrade;
    socialNationalConcern?: PeerRatingGrade;
  };
  achievements: {
    creativity?: PeerRatingGrade;
    usefulness?: PeerRatingGrade;
    quality?: PeerRatingGrade;
  };
}

export interface PeerEvaluationAuditEntry {
  action: 'created' | 'draft_saved' | 'completed' | 'admin_corrected';
  actorId: string;
  actorName: string;
  actorRole: string;
  reason?: string;
  timestamp: string;
}

export interface PeerEvaluationRecord {
  id: string;
  trainingId: string;
  trainingName: string;
  evaluatorId: string;
  evaluatorName: string;
  evaluatorEmail?: string;
  evaluatorNoKta?: string;
  evaluatedParticipantId: string;
  evaluatedParticipantName: string;
  evaluatedParticipantNoKta?: string;
  evaluatedParticipantAsalDaerah?: string;
  answers: PeerEvaluationAnswers;
  completionStatus: 'in_progress' | 'completed';
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  auditLog?: PeerEvaluationAuditEntry[];
}

export interface PeerParticipantTarget {
  participantId: string;
  appId?: string;
  name: string;
  email?: string;
  noKta?: string;
  asalDaerah?: string;
  qabilah?: string;
  photo?: string;
  isActive: boolean;
}

export interface ParticipantPeerProgress {
  totalPeersInProgram: number; // total active participants including self
  requiredPeersCount: number; // total other active participants excluding self
  evaluatedPeersCount: number; // how many required peers have completed 23/23 evaluation
  inProgressPeersCount: number;
  remainingPeersCount: number;
  percentage: number; // 0..100 (2 decimals)
  status: PeerEvaluationStatus;
  statusLabel: 'Belum Dimulai' | 'Sedang Dikerjakan' | 'Selesai';
  isComplete: boolean;
  isSoloParticipant: boolean;
}

export const createEmptyPeerEvaluationAnswers = (): PeerEvaluationAnswers => ({
  attitude: {},
  learningMastery: {},
  leadership: {},
  relationships: {},
  achievements: {},
});

export const isValidPeerRatingGrade = (val: unknown): val is PeerRatingGrade =>
  val === 'A' || val === 'B' || val === 'C' || val === 'D';

export const getPeerAnswer = (
  answers: PeerEvaluationAnswers | undefined | null,
  indicator: Pick<PeerIndicatorDefinition, 'groupKey' | 'key'>
): PeerRatingGrade | undefined => {
  if (!answers) return undefined;
  const grp = (answers as any)[indicator.groupKey];
  if (!grp || typeof grp !== 'object') return undefined;
  const val = grp[indicator.key];
  return isValidPeerRatingGrade(val) ? val : undefined;
};

export const setPeerAnswer = (
  answers: PeerEvaluationAnswers,
  indicator: Pick<PeerIndicatorDefinition, 'groupKey' | 'key'>,
  grade: PeerRatingGrade
): PeerEvaluationAnswers => {
  const next: PeerEvaluationAnswers = {
    attitude: { ...(answers?.attitude || {}) },
    learningMastery: { ...(answers?.learningMastery || {}) },
    leadership: { ...(answers?.leadership || {}) },
    relationships: { ...(answers?.relationships || {}) },
    achievements: { ...(answers?.achievements || {}) },
  };
  ((next as any)[indicator.groupKey] as Record<string, PeerRatingGrade>)[indicator.key] = grade;
  return next;
};

export const countAnsweredPeerIndicators = (
  answers: PeerEvaluationAnswers | undefined | null
): number => {
  let count = 0;
  for (const ind of PEER_EVALUATION_INDICATORS) {
    if (getPeerAnswer(answers, ind)) count += 1;
  }
  return count;
};

export const getMissingPeerIndicators = (
  answers: PeerEvaluationAnswers | undefined | null
): PeerIndicatorDefinition[] => {
  return PEER_EVALUATION_INDICATORS.filter((ind) => !getPeerAnswer(answers, ind));
};

export const formatPeerPercent = (pct: number): string => {
  if (!Number.isFinite(pct)) return '0%';
  const rounded = Math.round(pct * 100) / 100;
  return `${rounded.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}%`;
};

export const formatPeerAverage = (avg: number): string => {
  if (!Number.isFinite(avg) || avg <= 0) return '-';
  return avg.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

/**
 * Exact category mapping from Master Prompt Section I:
 * 3.26 - 4.00 = Baik Sekali
 * 2.51 - 3.25 = Baik
 * 1.76 - 2.50 = Cukup
 * 1.00 - 1.75 = Kurang
 */
export const getPeerCategoryLabel = (avg: number): string => {
  if (!Number.isFinite(avg) || avg <= 0) return 'Belum Dinilai';
  if (avg >= 3.26) return 'Baik Sekali';
  if (avg >= 2.51) return 'Baik';
  if (avg >= 1.76) return 'Cukup';
  return 'Kurang';
};

export const getPeerCategoryBadgeClass = (avg: number): string => {
  if (!Number.isFinite(avg) || avg <= 0) {
    return 'bg-slate-100 text-slate-600 border-slate-200';
  }
  if (avg >= 3.26) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (avg >= 2.51) return 'bg-teal-100 text-teal-800 border-teal-200';
  if (avg >= 1.76) return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-rose-100 text-rose-800 border-rose-200';
};

export const computeEvaluatorProgress = (
  peersToEvaluate: PeerParticipantTarget[],
  myEvaluations: PeerEvaluationRecord[]
): ParticipantPeerProgress => {
  const activePeers = peersToEvaluate.filter((p) => p.isActive);
  const requiredPeersCount = activePeers.length;
  const totalPeersInProgram = requiredPeersCount + 1; // including current logged-in participant

  if (requiredPeersCount === 0) {
    return {
      totalPeersInProgram: 1,
      requiredPeersCount: 0,
      evaluatedPeersCount: 0,
      inProgressPeersCount: 0,
      remainingPeersCount: 0,
      percentage: 100,
      status: 'completed',
      statusLabel: 'Selesai',
      isComplete: true,
      isSoloParticipant: true,
    };
  }

  let evaluatedPeersCount = 0;
  let inProgressPeersCount = 0;

  for (const peer of activePeers) {
    const matched = myEvaluations.find(
      (ev) => ev.evaluatedParticipantId === peer.participantId
    );
    if (
      matched &&
      matched.completionStatus === 'completed' &&
      countAnsweredPeerIndicators(matched.answers) >= TOTAL_PEER_INDICATORS
    ) {
      evaluatedPeersCount += 1;
    } else if (matched && countAnsweredPeerIndicators(matched.answers) > 0) {
      inProgressPeersCount += 1;
    }
  }

  const remainingPeersCount = Math.max(0, requiredPeersCount - evaluatedPeersCount);
  const rawPct = (evaluatedPeersCount / requiredPeersCount) * 100;
  const percentage = Math.round(rawPct * 100) / 100;

  let status: PeerEvaluationStatus = 'not_started';
  let statusLabel: 'Belum Dimulai' | 'Sedang Dikerjakan' | 'Selesai' = 'Belum Dimulai';
  if (evaluatedPeersCount >= requiredPeersCount) {
    status = 'completed';
    statusLabel = 'Selesai';
  } else if (evaluatedPeersCount > 0 || inProgressPeersCount > 0) {
    status = 'in_progress';
    statusLabel = 'Sedang Dikerjakan';
  }

  return {
    totalPeersInProgram,
    requiredPeersCount,
    evaluatedPeersCount,
    inProgressPeersCount,
    remainingPeersCount,
    percentage,
    status,
    statusLabel,
    isComplete: status === 'completed',
    isSoloParticipant: false,
  };
};

export interface PeerIndicatorStat {
  indicator: PeerIndicatorDefinition;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  totalResponses: number;
  averageScore: number; // 0..4 (2 decimals)
  achievementPct: number; // (avg / 4) * 100 (1 decimal)
  category: string;
}

export interface PeerGroupStat {
  group: PeerGroupDefinition;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  totalResponses: number;
  averageScore: number; // 0..4 (2 decimals)
  achievementPct: number; // 0..100 (1 decimal)
  category: string;
}

export interface PeerAggregatedStats {
  respondentCount: number;
  expectedPeersCount: number;
  participationPct: number;
  gradeTotals: Record<PeerRatingGrade, number>;
  gradePercentages: Record<PeerRatingGrade, number>;
  overallAverageScore: number;
  overallAchievementPct: number;
  overallCategory: string;
  groupStats: PeerGroupStat[];
  indicatorStats: PeerIndicatorStat[];
  highestGroups: PeerGroupStat[];
  improvementGroups: PeerGroupStat[];
  highestIndicators: PeerIndicatorStat[];
  improvementIndicators: PeerIndicatorStat[];
  conclusions: string[];
}

/**
 * Strictly aggregates COMPLETED evaluations only.
 * Never counts non-respondents as zero.
 * Never returns evaluator identities (safe for anonymized participant self-dashboard).
 */
export const computePeerAggregatedStats = (
  evaluations: PeerEvaluationRecord[],
  expectedPeersCount = 0
): PeerAggregatedStats => {
  const completed = evaluations.filter(
    (ev) =>
      ev &&
      ev.completionStatus === 'completed' &&
      ev.evaluatorId !== ev.evaluatedParticipantId &&
      countAnsweredPeerIndicators(ev.answers) >= TOTAL_PEER_INDICATORS
  );

  // Deduplicate by (trainingId, evaluatorId, evaluatedParticipantId) defensively
  const uniqueMap = new Map<string, PeerEvaluationRecord>();
  for (const ev of completed) {
    const k = `${ev.trainingId}__${ev.evaluatorId}__${ev.evaluatedParticipantId}`;
    uniqueMap.set(k, ev);
  }
  const uniqueCompleted = Array.from(uniqueMap.values());

  const gradeTotals: Record<PeerRatingGrade, number> = { A: 0, B: 0, C: 0, D: 0 };

  const indicatorStats: PeerIndicatorStat[] = PEER_EVALUATION_INDICATORS.map((indicator) => {
    let countA = 0;
    let countB = 0;
    let countC = 0;
    let countD = 0;
    let weightSum = 0;

    for (const ev of uniqueCompleted) {
      const grade = getPeerAnswer(ev.answers, indicator);
      if (!grade) continue;
      if (grade === 'A') countA += 1;
      else if (grade === 'B') countB += 1;
      else if (grade === 'C') countC += 1;
      else if (grade === 'D') countD += 1;
      weightSum += PEER_GRADE_WEIGHT[grade];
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
      category: getPeerCategoryLabel(averageScore),
    };
  });

  const groupStats: PeerGroupStat[] = PEER_EVALUATION_GROUPS.map((group) => {
    const childStats = indicatorStats.filter((s) => s.indicator.groupKey === group.key);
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
      group,
      countA,
      countB,
      countC,
      countD,
      totalResponses,
      averageScore,
      achievementPct,
      category: getPeerCategoryLabel(averageScore),
    };
  });

  const totalVotes = gradeTotals.A + gradeTotals.B + gradeTotals.C + gradeTotals.D;
  const totalWeight =
    gradeTotals.A * 4 + gradeTotals.B * 3 + gradeTotals.C * 2 + gradeTotals.D * 1;
  const rawOverallAvg = totalVotes > 0 ? totalWeight / totalVotes : 0;
  const overallAverageScore = Math.round(rawOverallAvg * 100) / 100;
  const overallAchievementPct = totalVotes > 0 ? Math.round((rawOverallAvg / 4) * 1000) / 10 : 0;

  const gradePercentages: Record<PeerRatingGrade, number> = {
    A: totalVotes > 0 ? Math.round((gradeTotals.A / totalVotes) * 1000) / 10 : 0,
    B: totalVotes > 0 ? Math.round((gradeTotals.B / totalVotes) * 1000) / 10 : 0,
    C: totalVotes > 0 ? Math.round((gradeTotals.C / totalVotes) * 1000) / 10 : 0,
    D: totalVotes > 0 ? Math.round((gradeTotals.D / totalVotes) * 1000) / 10 : 0,
  };

  const respondentCount = uniqueCompleted.length;
  const participationPct =
    expectedPeersCount > 0
      ? Math.min(100, Math.round((respondentCount / expectedPeersCount) * 10000) / 100)
      : respondentCount > 0
        ? 100
        : 0;

  const answeredGroups = groupStats.filter((g) => g.totalResponses > 0);
  const sortedGroupsDesc = [...answeredGroups].sort(
    (a, b) => b.averageScore - a.averageScore || b.countA - a.countA
  );
  const sortedGroupsAsc = [...answeredGroups].sort(
    (a, b) => a.averageScore - b.averageScore || b.countD - a.countD
  );

  const answeredIndicators = indicatorStats.filter((i) => i.totalResponses > 0);
  const highestIndicators = [...answeredIndicators]
    .sort((a, b) => b.averageScore - a.averageScore || b.countA - a.countA)
    .slice(0, 3);
  const improvementIndicators = [...answeredIndicators]
    .sort((a, b) => a.averageScore - b.averageScore || b.countD - a.countD)
    .slice(0, 3);

  // Build objective, data-backed, constructive conclusions
  const conclusions: string[] = [];
  if (respondentCount > 0) {
    const participationText =
      expectedPeersCount > 0
        ? `Sebanyak ${respondentCount} dari ${expectedPeersCount} rekan peserta (${formatPeerPercent(participationPct)}) telah memberikan penilaian dengan rata-rata keseluruhan ${formatPeerAverage(overallAverageScore)} (${overallAchievementPct}% · kategori ${getPeerCategoryLabel(overallAverageScore)}).`
        : `Sebanyak ${respondentCount} rekan peserta telah memberikan penilaian dengan rata-rata keseluruhan ${formatPeerAverage(overallAverageScore)} (${overallAchievementPct}% · kategori ${getPeerCategoryLabel(overallAverageScore)}).`;
    conclusions.push(participationText);

    if (sortedGroupsDesc.length > 0) {
      const top = sortedGroupsDesc[0];
      conclusions.push(
        `Aspek dengan penilaian tertinggi adalah ${top.group.shortLabel} (${formatPeerAverage(top.averageScore)} / 4,00 · ${top.achievementPct}% · ${top.category}). Pertahankan konsistensi kontribusi positif pada aspek ini.`
      );
    }

    if (sortedGroupsAsc.length > 1) {
      const lowest = sortedGroupsAsc[0];
      if (lowest.group.key !== sortedGroupsDesc[0]?.group.key) {
        conclusions.push(
          `Aspek yang masih memiliki ruang pengembangan paling besar adalah ${lowest.group.shortLabel} (${formatPeerAverage(lowest.averageScore)} / 4,00 · ${lowest.achievementPct}% · ${lowest.category}). Penguatan pada aspek ini akan semakin menyempurnakan peran kepanduan Anda.`
        );
      }
    }

    if (highestIndicators.length > 0) {
      conclusions.push(
        `Indikator paling menonjol: "${highestIndicators[0].indicator.label}" dengan rata-rata ${formatPeerAverage(highestIndicators[0].averageScore)} (${highestIndicators[0].achievementPct}%).`
      );
    }
  }

  return {
    respondentCount,
    expectedPeersCount,
    participationPct,
    gradeTotals,
    gradePercentages,
    overallAverageScore,
    overallAchievementPct,
    overallCategory: getPeerCategoryLabel(overallAverageScore),
    groupStats,
    indicatorStats,
    highestGroups: sortedGroupsDesc.slice(0, 2),
    improvementGroups: sortedGroupsAsc.slice(0, 2),
    highestIndicators,
    improvementIndicators,
    conclusions,
  };
};

export const computeSinglePeerEvaluationAverage = (
  answers: PeerEvaluationAnswers | undefined | null
): { averageScore: number; achievementPct: number; category: string; answeredCount: number } => {
  let sum = 0;
  let count = 0;
  for (const ind of PEER_EVALUATION_INDICATORS) {
    const g = getPeerAnswer(answers, ind);
    if (g) {
      sum += PEER_GRADE_WEIGHT[g];
      count += 1;
    }
  }
  if (count === 0) {
    return { averageScore: 0, achievementPct: 0, category: 'Belum Dinilai', answeredCount: 0 };
  }
  const rawAvg = sum / count;
  const averageScore = Math.round(rawAvg * 100) / 100;
  const achievementPct = Math.round((rawAvg / 4) * 1000) / 10;
  return {
    averageScore,
    achievementPct,
    category: getPeerCategoryLabel(averageScore),
    answeredCount: count,
  };
};
