import React, { useState } from 'react';
import {
  PEER_EVALUATION_GROUPS,
  PEER_RATING_OPTIONS,
  PeerAggregatedStats,
  PeerGroupKey,
  formatPeerAverage,
  getPeerCategoryBadgeClass,
} from '../../types/peerEvaluation';

interface PeerEvaluationChartsProps {
  stats: PeerAggregatedStats;
  compact?: boolean;
}

const getBarColorForScore = (score: number): string => {
  if (score >= 3.26) return '#047857';
  if (score >= 2.51) return '#0d9488';
  if (score >= 1.76) return '#d97706';
  if (score > 0) return '#e11d48';
  return '#cbd5e1';
};

export const PeerEvaluationCharts: React.FC<PeerEvaluationChartsProps> = ({
  stats,
  compact = false,
}) => {
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<'all' | PeerGroupKey>('all');

  const totalVotes =
    stats.gradeTotals.A + stats.gradeTotals.B + stats.gradeTotals.C + stats.gradeTotals.D;

  // Radar geometry (5 axes, starting at top -90 deg)
  const cx = 180;
  const cy = 158;
  const maxR = 96;
  const levels = [1, 2, 3, 4];

  const getAxisPoint = (axisIdx: number, scoreValue: number, radiusScale = maxR) => {
    const angle = (-Math.PI / 2) + (axisIdx * 2 * Math.PI) / 5;
    const ratio = Math.max(0, Math.min(4, scoreValue)) / 4;
    const r = ratio * radiusScale;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      angle,
    };
  };

  const radarPolygonPoints = stats.groupStats
    .map((gs, idx) => {
      const pt = getAxisPoint(idx, gs.averageScore);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const visibleIndicators =
    selectedGroupFilter === 'all'
      ? stats.indicatorStats
      : stats.indicatorStats.filter((st) => st.indicator.groupKey === selectedGroupFilter);

  return (
    <div className="space-y-5">
      {/* Row 1: Radar Chart + A/B/C/D Distribution */}
      <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-2' : 'xl:grid-cols-12'} gap-5`}>
        {/* 5-Axis Radar Chart */}
        <div
          className={`${
            compact ? '' : 'xl:col-span-6'
          } bg-white border border-slate-200 rounded-2xl p-5 shadow-xs`}
        >
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h4 className="text-sm font-black text-slate-900 tracking-tight">
                Grafik Radar 5 Kelompok Penilaian
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Profil capaian skala 1,00 – 4,00 per aspek kompetensi
              </p>
            </div>
            <span
              className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-lg border tabular-nums ${getPeerCategoryBadgeClass(
                stats.overallAverageScore
              )}`}
            >
              {stats.respondentCount > 0
                ? `${formatPeerAverage(stats.overallAverageScore)} · ${stats.overallCategory}`
                : 'Belum Ada Data'}
            </span>
          </div>

          <div className="w-full flex items-center justify-center">
            <svg
              viewBox="0 0 360 315"
              className="w-full max-w-[360px] h-auto overflow-visible"
              role="img"
              aria-label="Grafik radar 5 kelompok penilaian antar peserta"
            >
              {/* Concentric pentagon grid */}
              {levels.map((lvl) => {
                const pts = [0, 1, 2, 3, 4]
                  .map((i) => {
                    const p = getAxisPoint(i, lvl);
                    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                  })
                  .join(' ');
                return (
                  <polygon
                    key={lvl}
                    points={pts}
                    fill={lvl === 4 ? '#f8fafc' : 'none'}
                    stroke="#e2e8f0"
                    strokeWidth={lvl === 4 ? 1.4 : 1}
                    strokeDasharray={lvl === 4 ? undefined : '3 3'}
                  />
                );
              })}

              {/* Radial axis lines */}
              {[0, 1, 2, 3, 4].map((i) => {
                const outer = getAxisPoint(i, 4);
                return (
                  <line
                    key={i}
                    x1={cx}
                    y1={cy}
                    x2={outer.x}
                    y2={outer.y}
                    stroke="#cbd5e1"
                    strokeWidth={1}
                  />
                );
              })}

              {/* Level scale labels along top axis */}
              {levels.map((lvl) => {
                const p = getAxisPoint(0, lvl);
                return (
                  <text
                    key={`lbl-${lvl}`}
                    x={p.x + 5}
                    y={p.y + 3}
                    fontSize="9"
                    fill="#94a3b8"
                    fontWeight="600"
                  >
                    {lvl}
                  </text>
                );
              })}

              {/* Filled data polygon */}
              {stats.respondentCount > 0 && (
                <>
                  <polygon
                    points={radarPolygonPoints}
                    fill="rgba(5, 150, 105, 0.20)"
                    stroke="#047857"
                    strokeWidth={2.4}
                    strokeLinejoin="round"
                  />
                  {stats.groupStats.map((gs, idx) => {
                    const pt = getAxisPoint(idx, gs.averageScore);
                    return (
                      <circle
                        key={gs.group.key}
                        cx={pt.x}
                        cy={pt.y}
                        r={4.2}
                        fill="#047857"
                        stroke="#ffffff"
                        strokeWidth={1.8}
                      />
                    );
                  })}
                </>
              )}

              {/* Axis labels with scores */}
              {stats.groupStats.map((gs, idx) => {
                const labelPt = getAxisPoint(idx, 4, maxR + 30);
                const anchor: 'middle' | 'start' | 'end' =
                  idx === 0 ? 'middle' : idx === 1 || idx === 2 ? 'start' : 'end';
                const adjustedX =
                  idx === 0
                    ? labelPt.x
                    : idx === 1 || idx === 2
                      ? labelPt.x - 4
                      : labelPt.x + 4;
                const adjustedY =
                  idx === 0
                    ? labelPt.y - 6
                    : idx === 2 || idx === 3
                      ? labelPt.y + 8
                      : labelPt.y;

                return (
                  <g key={`axis-${gs.group.key}`}>
                    <text
                      x={adjustedX}
                      y={adjustedY}
                      textAnchor={anchor}
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#1e293b"
                    >
                      {gs.group.code}. {gs.group.shortLabel}
                    </text>
                    <text
                      x={adjustedX}
                      y={adjustedY + 13}
                      textAnchor={anchor}
                      fontSize="10"
                      fontWeight="700"
                      fill={gs.averageScore > 0 ? '#047857' : '#94a3b8'}
                    >
                      {gs.averageScore > 0
                        ? `${formatPeerAverage(gs.averageScore)} (${gs.achievementPct}%)`
                        : '—'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Distribusi Nilai A / B / C / D */}
        <div
          className={`${
            compact ? '' : 'xl:col-span-6'
          } bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between`}
        >
          <div>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h4 className="text-sm font-black text-slate-900 tracking-tight">
                  Distribusi Nilai A / B / C / D
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Proporsi keseluruhan jawaban pada 23 indikator penilaian
                </p>
              </div>
              <span className="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
                {totalVotes.toLocaleString('id-ID')} Jawaban
              </span>
            </div>

            {/* Stacked proportion bar */}
            <div className="h-5 w-full rounded-xl overflow-hidden bg-slate-100 flex mb-5 border border-slate-200/70">
              {totalVotes > 0 ? (
                PEER_RATING_OPTIONS.map((opt) => {
                  const pct = stats.gradePercentages[opt.grade];
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={opt.grade}
                      style={{ width: `${pct}%`, backgroundColor: opt.barColor }}
                      title={`${opt.grade} (${opt.label}): ${stats.gradeTotals[opt.grade]} (${pct}%)`}
                      className="h-full transition-all duration-300"
                    />
                  );
                })
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[10px] font-semibold text-slate-400">
                  Belum ada data distribusi nilai
                </div>
              )}
            </div>

            {/* 4-grade breakdown bars */}
            <div className="space-y-3">
              {PEER_RATING_OPTIONS.map((opt) => {
                const count = stats.gradeTotals[opt.grade];
                const pct = stats.gradePercentages[opt.grade];
                return (
                  <div key={opt.grade} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-black border ${opt.badgeClass}`}
                        >
                          {opt.grade}
                        </span>
                        <span className="font-bold text-slate-800">{opt.label}</span>
                        <span className="text-[11px] text-slate-400">(Bobot {opt.weight})</span>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="font-black text-slate-900">
                          {count.toLocaleString('id-ID')}
                        </span>
                        <span className="text-slate-500 ml-1.5 font-semibold">({pct}%)</span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: opt.barColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5-group horizontal summary strip */}
          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-5 gap-2">
            {stats.groupStats.map((gs) => (
              <div
                key={gs.group.key}
                className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-center"
              >
                <div className="text-[10px] font-black text-slate-500">{gs.group.code}</div>
                <div className="text-sm font-black text-slate-900 tabular-nums mt-0.5">
                  {gs.averageScore > 0 ? formatPeerAverage(gs.averageScore) : '-'}
                </div>
                <div className="text-[10px] font-semibold text-emerald-700 tabular-nums">
                  {gs.averageScore > 0 ? `${gs.achievementPct}%` : '0%'}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Grafik Rata-rata 23 Indikator */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h4 className="text-sm font-black text-slate-900 tracking-tight">
              Grafik Rata-rata 23 Indikator Penilaian
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan skor rata-rata tiap indikator berdasarkan bobot A=4, B=3, C=2, D=1
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedGroupFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                selectedGroupFilter === 'all'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Semua (23)
            </button>
            {PEER_EVALUATION_GROUPS.map((grp) => (
              <button
                key={grp.key}
                type="button"
                onClick={() => setSelectedGroupFilter(grp.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                  selectedGroupFilter === grp.key
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {grp.code}. {grp.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {visibleIndicators.map((st) => {
            const pctWidth = st.totalResponses > 0 ? Math.min(100, (st.averageScore / 4) * 100) : 0;
            const barColor = getBarColorForScore(st.averageScore);
            return (
              <div
                key={`${st.indicator.groupKey}-${st.indicator.key}`}
                className="grid grid-cols-1 md:grid-cols-12 gap-1.5 md:gap-3 items-center py-1.5 border-b border-slate-100 last:border-b-0"
              >
                <div className="md:col-span-5 text-xs text-slate-700 font-medium leading-snug">
                  <span className="inline-block font-black text-emerald-800 mr-1.5 tabular-nums">
                    {st.indicator.globalNum}.
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 mr-1.5">
                    [{st.indicator.groupCode}.{st.indicator.sectionNum}]
                  </span>
                  {st.indicator.label}
                </div>
                <div className="md:col-span-5 flex items-center gap-2">
                  <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pctWidth}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
                <div className="md:col-span-2 flex items-center md:justify-end gap-2 text-xs tabular-nums">
                  <span className="font-black text-slate-900">
                    {st.totalResponses > 0 ? `${formatPeerAverage(st.averageScore)} / 4` : '-'}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">
                    ({st.totalResponses > 0 ? `${st.achievementPct}%` : '0%'})
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
