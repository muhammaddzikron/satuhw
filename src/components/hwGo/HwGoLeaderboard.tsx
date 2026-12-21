import React, { useEffect, useState } from 'react';
import { Award, Medal, RefreshCw, Trophy, Users } from 'lucide-react';
import { HwGoLeaderboardEntry, HwGoPlayer, resolveHwGoRank } from '../../types/hwGo';
import { HwGoLeaderboardScope, loadHwGoLeaderboard } from '../../services/hwGoService';
import { SmartAvatarImg } from '../common/SmartAvatarImg';

interface HwGoLeaderboardProps {
  currentPlayer: HwGoPlayer;
}

const SCOPES: Array<{ key: HwGoLeaderboardScope; label: string }> = [
  { key: 'nasional', label: 'Nasional' },
  { key: 'kwarda', label: 'Kwarda' },
  { key: 'qabilah', label: 'Qabilah' },
  { key: 'mingguan', label: 'Mingguan' },
  { key: 'bulanan', label: 'Bulanan' },
];

export const HwGoLeaderboard: React.FC<HwGoLeaderboardProps> = ({ currentPlayer }) => {
  const [scope, setScope] = useState<HwGoLeaderboardScope>('nasional');
  const [entries, setEntries] = useState<HwGoLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRows = async (targetScope: HwGoLeaderboardScope) => {
    setLoading(true);
    try {
      const data = await loadHwGoLeaderboard({
        scope: targetScope,
        asalKwarda: currentPlayer.asalKwarda,
        qabilah: currentPlayer.qabilah,
      });
      setEntries(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRows(scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, currentPlayer.asalKwarda, currentPlayer.qabilah]);

  const getMetricValue = (entry: HwGoLeaderboardEntry): number => {
    if (scope === 'mingguan') return Number(entry.weeklyXP || 0);
    if (scope === 'bulanan') return Number(entry.monthlyXP || 0);
    return Number(entry.totalXP || 0);
  };

  const metricLabel =
    scope === 'mingguan' ? 'XP Minggu Ini' : scope === 'bulanan' ? 'XP Bulan Ini' : 'Total XP';

  const top3 = entries.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl font-extrabold text-slate-900">
            Papan Peringkat HW GO
          </h3>
          <p className="text-sm text-slate-600">
            Nomor KTA ditampilkan dalam format tersamarkan demi menjaga privasi anggota.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchRows(scope)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Segarkan</span>
        </button>
      </div>

      {/* Scope tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {SCOPES.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setScope(tab.key)}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
              scope === tab.key
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center text-sm text-slate-500">
          Memuat peringkat petualang HW GO...
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <h4 className="font-display font-bold text-slate-900">Belum Ada Data Peringkat</h4>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Selesaikan satu ekspedisi HW GO agar namamu menjadi yang pertama tampil pada kategori{' '}
            <strong>{SCOPES.find((s) => s.key === scope)?.label}</strong>.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          {top3.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {top3.map((entry, idx) => {
                const rankTier = resolveHwGoRank(entry.totalXP).tier;
                const isMe = entry.uid === currentPlayer.uid;
                const accent =
                  idx === 0
                    ? 'from-amber-50 to-white border-amber-300'
                    : idx === 1
                      ? 'from-slate-100 to-white border-slate-300'
                      : 'from-emerald-50 to-white border-emerald-200';
                return (
                  <div
                    key={entry.uid}
                    className={`rounded-3xl bg-gradient-to-b ${accent} border p-5 flex items-center gap-4 ${
                      isMe ? 'ring-2 ring-emerald-500/30' : ''
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-200">
                        <SmartAvatarImg
                          src={entry.photoUrl}
                          alt={entry.displayName}
                          name={entry.displayName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="absolute -top-2 -left-2 w-7 h-7 rounded-xl bg-[#0B2336] text-amber-300 font-display text-xs font-extrabold flex items-center justify-center shadow">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-bold text-slate-900 truncate">
                        {entry.displayName}
                        {isMe ? ' (Anda)' : ''}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {entry.asalKwarda} · {rankTier.name}
                      </div>
                      <div className="text-sm font-extrabold text-emerald-700 font-mono">
                        {getMetricValue(entry).toLocaleString('id-ID')} XP
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Full Ranking Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3.5 px-4">Peringkat</th>
                    <th className="py-3.5 px-4">Petualang</th>
                    <th className="py-3.5 px-4">KTA</th>
                    <th className="py-3.5 px-4">Kwarda / Qabilah</th>
                    <th className="py-3.5 px-4">Tingkat</th>
                    <th className="py-3.5 px-4 text-right">{metricLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.map((entry, idx) => {
                    const isMe = entry.uid === currentPlayer.uid;
                    const rankTier = resolveHwGoRank(entry.totalXP).tier;
                    return (
                      <tr
                        key={entry.uid}
                        className={isMe ? 'bg-emerald-50/60' : 'hover:bg-slate-50/80'}
                      >
                        <td className="py-3.5 px-4 font-display font-extrabold text-slate-700 whitespace-nowrap">
                          {idx === 0 ? (
                            <span className="inline-flex items-center gap-1 text-amber-600">
                              <Trophy className="w-4 h-4" /> 1
                            </span>
                          ) : idx === 1 ? (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <Medal className="w-4 h-4" /> 2
                            </span>
                          ) : idx === 2 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <Award className="w-4 h-4" /> 3
                            </span>
                          ) : (
                            idx + 1
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-200 shrink-0">
                              <SmartAvatarImg
                                src={entry.photoUrl}
                                alt={entry.displayName}
                                name={entry.displayName}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="font-bold text-slate-900 whitespace-nowrap">
                              {entry.displayName}
                              {isMe ? ' (Anda)' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {entry.maskedKta || '-'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          <div className="font-medium text-slate-800">{entry.asalKwarda}</div>
                          <div className="text-slate-500">{entry.qabilah}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                          {rankTier.name}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-extrabold text-slate-900 whitespace-nowrap">
                          {getMetricValue(entry).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
