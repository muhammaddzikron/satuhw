import React from 'react';
import { CheckCircle2, Lock, MapPin, Play, RotateCcw, Sparkles, Scale } from 'lucide-react';
import { HwGoLevel, HwGoPlayer } from '../../types/hwGo';
import { resolveHwGoLevelImage } from '../../data/hwGoAssets';

interface HwGoAdventureMapProps {
  levels: HwGoLevel[];
  player: HwGoPlayer;
  onSelectLevel: (level: HwGoLevel) => void;
}

const NODE_POSITIONS: Array<{ left: string; top: string; label: string }> = [
  { left: '14%', top: '62%', label: 'Kalimantan' },
  { left: '34%', top: '34%', label: 'Jawa Tengah' },
  { left: '53%', top: '65%', label: 'Perbukitan' },
  { left: '72%', top: '38%', label: 'Pesisir Selatan' },
  { left: '88%', top: '52%', label: 'Nusantara' },
];

export const HwGoAdventureMap: React.FC<HwGoAdventureMapProps> = ({
  levels,
  player,
  onSelectLevel,
}) => {
  const sortedLevels = [...levels].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  const completedSet = new Set(player.completedLevels || []);

  const isLevelUnlocked = (idx: number): boolean => {
    if (idx === 0) return true;
    const prevLevel = sortedLevels[idx - 1];
    return prevLevel ? completedSet.has(prevLevel.levelId) : true;
  };

  return (
    <div className="space-y-8">
      {/* Interactive Visual Route Map (Desktop & Tablet) */}
      <div className="hidden md:block relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#0A2538] via-[#0D3B32] to-[#082032] border border-emerald-500/20 p-6 lg:p-8 shadow-lg">
        <div
          className="absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, #34d399 1px, transparent 1px), radial-gradient(circle at 80% 70%, #fbbf24 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="relative z-10 flex items-center justify-between gap-4 mb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
              Peta Ekspedisi Nusantara
            </div>
            <h3 className="font-display text-xl font-bold text-white mt-0.5">
              Jalur Petualangan Survival HW GO
            </h3>
          </div>
          <div className="text-xs sm:text-sm text-emerald-100/90 font-medium">
            {completedSet.size} dari {sortedLevels.length} level dituntaskan
          </div>
        </div>

        <div className="relative h-56 lg:h-64 w-full">
          {/* SVG dotted route line connecting nodes */}
          <svg
            viewBox="0 0 1000 240"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <path
              d="M 140 150 Q 240 50, 340 82 T 530 156 T 720 92 T 880 125"
              fill="none"
              stroke="rgba(251, 191, 36, 0.45)"
              strokeWidth="4"
              strokeDasharray="10 10"
              strokeLinecap="round"
            />
          </svg>

          {sortedLevels.slice(0, 5).map((lvl, idx) => {
            const pos = NODE_POSITIONS[idx] || NODE_POSITIONS[NODE_POSITIONS.length - 1];
            const completed = completedSet.has(lvl.levelId);
            const unlocked = isLevelUnlocked(idx);
            const activeNext = unlocked && !completed;

            return (
              <button
                key={lvl.levelId}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && onSelectLevel(lvl)}
                style={{ left: pos.left, top: pos.top }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center text-center transition-transform duration-200 ${
                  unlocked ? 'cursor-pointer hover:scale-105' : 'cursor-not-allowed opacity-70'
                }`}
              >
                <span
                  className={`relative w-14 h-14 rounded-2xl overflow-hidden border-2 shadow-xl transition-all ${
                    completed
                      ? 'border-emerald-400 ring-4 ring-emerald-400/25'
                      : activeNext
                        ? 'border-amber-400 ring-4 ring-amber-400/35'
                        : 'border-slate-500/60 grayscale'
                  }`}
                >
                  <img
                    src={resolveHwGoLevelImage(lvl.key, lvl.thumbnail)}
                    alt={lvl.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                    {completed ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-300" />
                    ) : unlocked ? (
                      <span className="font-display text-sm font-extrabold text-white">
                        {lvl.order}
                      </span>
                    ) : (
                      <Lock className="w-5 h-5 text-slate-200" />
                    )}
                  </span>
                </span>
                <span className="mt-2 px-2.5 py-0.5 rounded-lg bg-[#061826]/85 backdrop-blur-sm text-white text-xs font-bold whitespace-nowrap">
                  {lvl.title}
                </span>
                <span className="text-[11px] text-emerald-200/90 mt-0.5">
                  {completed ? 'Selesai' : unlocked ? lvl.difficulty : 'Terkunci'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive Level Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {sortedLevels.map((lvl, idx) => {
          const completed = completedSet.has(lvl.levelId);
          const unlocked = isLevelUnlocked(idx);
          const img = resolveHwGoLevelImage(lvl.key, lvl.thumbnail);

          return (
            <article
              key={lvl.levelId}
              className={`flex flex-col overflow-hidden rounded-3xl bg-white border transition-all duration-200 ${
                unlocked
                  ? 'border-slate-200/90 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-950/5'
                  : 'border-slate-200/70 opacity-85'
              }`}
            >
              <div className="relative h-48 overflow-hidden bg-slate-900">
                <img
                  src={img}
                  alt={lvl.title}
                  className={`w-full h-full object-cover transition-transform duration-500 ${
                    unlocked ? 'hover:scale-105' : 'grayscale opacity-70'
                  }`}
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
                <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-white">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-950/65 backdrop-blur-sm text-amber-300">
                    Level {lvl.order}
                  </span>
                  {completed ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/90 text-white">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Selesai
                    </span>
                  ) : !unlocked ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 text-slate-200">
                      <Lock className="w-3.5 h-3.5" />
                      Terkunci
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-950/65 backdrop-blur-sm text-emerald-200">
                      {lvl.difficulty}
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3.5 left-4 right-4 text-white">
                  <h4 className="font-display text-xl font-extrabold leading-tight">
                    {lvl.title}
                  </h4>
                  <div className="flex items-center gap-1.5 text-xs text-slate-200 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">{lvl.location}</span>
                  </div>
                </div>
              </div>

              <div className="flex-1 flex flex-col p-5 gap-4">
                <p className="text-sm text-slate-600 leading-relaxed flex-1">
                  {lvl.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-600 pt-3 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    +{lvl.rewardXP} XP
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Scale className="w-3.5 h-3.5 text-slate-400" />
                    Maks {lvl.maxWeightKg} kg
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && onSelectLevel(lvl)}
                  className={`w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                    !unlocked
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : completed
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm'
                  }`}
                >
                  {!unlocked ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Selesaikan Level Sebelumnya</span>
                    </>
                  ) : completed ? (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      <span>Mainkan Lagi</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Mulai Petualangan</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
