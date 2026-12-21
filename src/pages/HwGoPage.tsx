import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Backpack,
  Clock,
  Compass,
  History,
  Map as MapIcon,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import {
  HW_GO_RANK_TIERS,
  HwGoAccessStatus,
  HwGoLevel,
  HwGoPlayer,
  HwGoSession,
  resolveHwGoRank,
} from '../types/hwGo';
import {
  HwGoCatalog,
  HwGoSessionEvaluationResult,
  loadHwGoCatalog,
  loadHwGoPlayerSessions,
  loadOrCreateHwGoPlayer,
  verifyHwGoAccess,
} from '../services/hwGoService';
import { HW_GO_HERO_IMAGE } from '../data/hwGoAssets';
import { SmartAvatarImg } from '../components/common/SmartAvatarImg';
import { HwGoAccessGate } from '../components/hwGo/HwGoAccessGate';
import { HwGoAdventureMap } from '../components/hwGo/HwGoAdventureMap';
import { HwGoGameEngine } from '../components/hwGo/HwGoGameEngine';
import { HwGoLeaderboard } from '../components/hwGo/HwGoLeaderboard';
import { HwGoIcon } from '../components/hwGo/HwGoIcon';

type HubTab = 'peta' | 'inventory' | 'lencana' | 'peringkat' | 'riwayat';

const HUB_TABS: Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'peta', label: 'Peta Petualangan', icon: MapIcon },
  { id: 'inventory', label: 'Inventory', icon: Backpack },
  { id: 'lencana', label: 'Koleksi Lencana', icon: Award },
  { id: 'peringkat', label: 'Papan Peringkat', icon: Trophy },
  { id: 'riwayat', label: 'Riwayat Permainan', icon: History },
];

export const HwGoPage: React.FC = () => {
  const { user, isAuthenticated } = useAuthStore();
  const [accessLoading, setAccessLoading] = useState(true);
  const [accessStatus, setAccessStatus] = useState<HwGoAccessStatus>({
    allowed: false,
    reason: 'unauthenticated',
    message: '',
    verifiedKtaMasked: '',
    memberId: '',
  });

  const [hubLoading, setHubLoading] = useState(false);
  const [catalog, setCatalog] = useState<HwGoCatalog | null>(null);
  const [player, setPlayer] = useState<HwGoPlayer | null>(null);
  const [sessions, setSessions] = useState<HwGoSession[]>([]);
  const [activeTab, setActiveTab] = useState<HubTab>('peta');
  const [playingLevel, setPlayingLevel] = useState<HwGoLevel | null>(null);

  const userRef = useRef(user);
  userRef.current = user;
  const authRef = useRef(isAuthenticated);
  authRef.current = isAuthenticated;
  const loadedIdentityRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  // Stable primitive identity key so background profile/store refreshes NEVER reload or kick players out of an active game
  const authIdentityKey = useMemo(() => {
    if (!isAuthenticated || !user) return 'guest';
    const uid = String(user.id || (user as any).uid || '').trim();
    const email = String(user.email || '').trim().toLowerCase();
    const kta = String(user.noKta || user.nomorKta || (user as any).kta || (user as any).nbm || '').trim();
    return `${uid}|${email}|${kta}`;
  }, [
    isAuthenticated,
    user?.id,
    (user as any)?.uid,
    user?.email,
    user?.noKta,
    user?.nomorKta,
    (user as any)?.kta,
    (user as any)?.nbm,
  ]);

  const checkAccessAndLoad = useCallback(async (force = false) => {
    const currentKey = authIdentityKey;
    if (!force && loadedIdentityRef.current === currentKey) {
      return;
    }
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    const isInitialLoad = loadedIdentityRef.current === null || loadedIdentityRef.current !== currentKey;
    if (isInitialLoad || force) {
      setAccessLoading(true);
    }

    try {
      const latestUser = userRef.current;
      const latestAuth = authRef.current;
      const status = await verifyHwGoAccess(latestUser, latestAuth);
      setAccessStatus(status);
      if (status.allowed && latestUser) {
        if (force || loadedIdentityRef.current !== currentKey) {
          setHubLoading(true);
          const [cat, pl] = await Promise.all([
            loadHwGoCatalog(),
            loadOrCreateHwGoPlayer(latestUser, status.verifiedKtaMasked, status.memberId),
          ]);
          setCatalog(cat);
          setPlayer(pl);
          const hist = await loadHwGoPlayerSessions(pl.uid);
          setSessions(hist);
        }
      } else if (!latestAuth) {
        setPlayingLevel(null);
        setPlayer(null);
      }
      loadedIdentityRef.current = currentKey;
    } finally {
      inFlightRef.current = false;
      setAccessLoading(false);
      setHubLoading(false);
    }
  }, [authIdentityKey]);

  useEffect(() => {
    void checkAccessAndLoad(false);
  }, [checkAccessAndLoad]);

  const rankInfo = useMemo(() => resolveHwGoRank(player?.totalXP || 0), [player?.totalXP]);

  const sortedLevels = useMemo(
    () => [...(catalog?.levels || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)),
    [catalog?.levels]
  );

  const nextLevelAfterPlaying = useMemo(() => {
    if (!playingLevel) return null;
    const idx = sortedLevels.findIndex((l) => l.levelId === playingLevel.levelId);
    if (idx < 0 || idx + 1 >= sortedLevels.length) return null;
    return sortedLevels[idx + 1];
  }, [playingLevel, sortedLevels]);

  const handleSessionCompleted = (result: HwGoSessionEvaluationResult) => {
    setPlayer(result.player);
    setSessions((prev) => [
      result.session,
      ...prev.filter((s) => s.sessionId !== result.session.sessionId),
    ]);
  };

  return (
    <div className="min-h-screen bg-[#F5F7F6] pb-16">
      <HwGoAccessGate
        status={accessStatus}
        loading={accessLoading || hubLoading}
        onRetry={() => void checkAccessAndLoad(true)}
      >
        {catalog && player && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
            {playingLevel ? (
              <HwGoGameEngine
                key={playingLevel.levelId}
                level={playingLevel}
                player={player}
                catalog={catalog}
                hasNextLevel={Boolean(nextLevelAfterPlaying)}
                onExit={() => setPlayingLevel(null)}
                onCompleted={handleSessionCompleted}
                onNextLevel={() => {
                  if (nextLevelAfterPlaying) setPlayingLevel(nextLevelAfterPlaying);
                }}
              />
            ) : (
              <>
                {/* Top Navigation Back Link */}
                <div className="flex items-center justify-between gap-4">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-emerald-800 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali ke Beranda satuhw.com</span>
                  </Link>
                  <div className="text-xs font-medium text-slate-500 hidden sm:block">
                    Berani Bertualang, Cerdas Bertindak, Tangguh Menghadapi Tantangan.
                  </div>
                </div>

                {/* Hero Player Banner */}
                <div className="relative overflow-hidden rounded-[2rem] bg-[#0B2336] text-white shadow-xl">
                  <img
                    src={HW_GO_HERO_IMAGE}
                    alt="HW GO Petualangan Alam Indonesia"
                    className="absolute inset-0 w-full h-full object-cover object-[72%_52%] scale-[1.36] brightness-[0.62] contrast-[1.06]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#04121E]/96 via-[#051F1B]/88 to-[#04121E]/72" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#030D17]/80 via-transparent to-[#04141D]/45" />

                  <div className="relative z-10 p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-5">
                      <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-amber-300/60 shadow-lg shrink-0 bg-slate-800">
                        <SmartAvatarImg
                          src={player.photoUrl}
                          alt={player.displayName}
                          name={player.displayName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-1.5 min-w-0">
                        <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                          <Compass className="w-3.5 h-3.5" />
                          <span>HW GO · Survival Adventure</span>
                        </div>
                        <h1 className="font-display text-2xl sm:text-3xl font-extrabold truncate">
                          {player.displayName}
                        </h1>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-emerald-100/90">
                          <span className="font-mono">{player.maskedKta}</span>
                          <span className="text-white/35">·</span>
                          <span>{player.asalKwarda}</span>
                          <span className="text-white/35">·</span>
                          <span>{player.qabilah}</span>
                        </div>
                      </div>
                    </div>

                    {/* Rank & XP Card */}
                    <div className="lg:col-span-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-amber-300 font-bold">
                            Tingkat {rankInfo.tier.level}
                          </div>
                          <div className="font-display text-lg font-extrabold text-white">
                            {rankInfo.tier.name}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xl font-extrabold text-amber-300">
                            {player.totalXP.toLocaleString('id-ID')} XP
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {player.completedLevels.length}/{sortedLevels.length} Level · {player.badges.length} Lencana
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-500"
                            style={{ width: `${rankInfo.progressPercent}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-200/90">
                          <span>{rankInfo.progressPercent}% menuju tingkat berikut</span>
                          {rankInfo.nextTier ? (
                            <span>{rankInfo.xpToNext} XP lagi ke {rankInfo.nextTier.name}</span>
                          ) : (
                            <span>Peringkat tertinggi tercapai!</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hub Tabs */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 flex items-center gap-1 overflow-x-auto shadow-xs">
                  {HUB_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-700 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* TAB CONTENT */}
                {activeTab === 'peta' && (
                  <HwGoAdventureMap
                    levels={sortedLevels}
                    player={player}
                    onSelectLevel={(lvl) => setPlayingLevel(lvl)}
                  />
                )}

                {activeTab === 'inventory' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-2xl font-extrabold text-slate-900">
                        Katalog Perlengkapan Berkemah
                      </h3>
                      <p className="text-sm text-slate-600">
                        Kenali fungsi setiap perlengkapan sebelum menyusun isi ransel ekspedisi.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {catalog.inventory.map((item) => (
                        <div
                          key={item.itemId}
                          className="bg-white rounded-2xl border border-slate-200/90 p-5 flex items-start gap-4"
                        >
                          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <HwGoIcon iconKey={item.iconKey} className="w-6 h-6" />
                          </div>
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="font-bold text-slate-900">{item.name}</h4>
                              <span className="text-xs font-mono font-semibold text-slate-500">
                                {item.weight.toFixed(1)} kg
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 font-medium">
                              {item.category}
                              {item.isEssential ? ' · Prioritas Utama' : ' · Pendukung'}
                            </p>
                            <p className="text-sm text-slate-600 leading-relaxed pt-1">
                              {item.functionText}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'lencana' && (
                  <div className="space-y-6">
                    <div>
                      <h3 className="font-display text-2xl font-extrabold text-slate-900">
                        Koleksi Lencana &amp; Jenjang Peringkat
                      </h3>
                      <p className="text-sm text-slate-600">
                        {player.badges.length} dari {catalog.badges.length} lencana telah berhasil diraih.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {catalog.badges.map((badge) => {
                        const unlocked = player.badges.includes(badge.badgeId);
                        return (
                          <div
                            key={badge.badgeId}
                            className={`rounded-3xl border p-5 flex items-start gap-4 transition-all ${
                              unlocked
                                ? 'bg-gradient-to-br from-amber-50/80 to-white border-amber-300 shadow-sm'
                                : 'bg-white border-slate-200/80 opacity-75'
                            }`}
                          >
                            <div
                              className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                                unlocked
                                  ? 'bg-amber-400 text-[#071D2E]'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              <HwGoIcon iconKey={badge.iconKey} className="w-7 h-7" />
                            </div>
                            <div className="space-y-1">
                              <div className="font-display font-extrabold text-slate-900">
                                {badge.name}
                              </div>
                              <div className="text-xs font-semibold text-emerald-700">
                                {unlocked ? 'Sudah Diraih' : 'Belum Terbuka'} · +{badge.xpBonus} XP
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {badge.description}
                              </p>
                              <p className="text-[11px] text-slate-500 pt-1">
                                Syarat: {badge.requirement}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Rank Roadmap */}
                    <div className="bg-white rounded-3xl border border-slate-200/90 p-6 space-y-4">
                      <h4 className="font-display font-bold text-slate-900 flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-700" />
                        Jenjang Peringkat Pandu HW GO
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {HW_GO_RANK_TIERS.map((tier) => {
                          const achieved = player.totalXP >= tier.minXP;
                          return (
                            <div
                              key={tier.level}
                              className={`p-4 rounded-2xl border ${
                                achieved
                                  ? 'bg-emerald-50/70 border-emerald-200'
                                  : 'bg-slate-50 border-slate-200/70'
                              }`}
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="font-bold text-sm text-slate-900">
                                  {tier.level}. {tier.name}
                                </span>
                                <span className="text-[11px] font-mono text-slate-500">
                                  {tier.minXP}+ XP
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mt-1">{tier.description}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'peringkat' && <HwGoLeaderboard currentPlayer={player} />}

                {activeTab === 'riwayat' && (
                  <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
                    <div className="p-5 border-b border-slate-100">
                      <h3 className="font-display font-bold text-slate-900">
                        Riwayat Ekspedisi Anda
                      </h3>
                      <p className="text-xs text-slate-500">
                        Menampilkan catatan sesi permainan yang telah tersimpan.
                      </p>
                    </div>
                    {sessions.length === 0 ? (
                      <div className="p-12 text-center space-y-2">
                        <History className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="text-sm font-semibold text-slate-700">
                          Belum Ada Riwayat Permainan
                        </p>
                        <p className="text-xs text-slate-500">
                          Mulai petualangan pertama Anda dari Peta Petualangan!
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                            <tr>
                              <th className="py-3 px-4">Level</th>
                              <th className="py-3 px-4">Skor</th>
                              <th className="py-3 px-4">XP</th>
                              <th className="py-3 px-4">Keputusan Aman</th>
                              <th className="py-3 px-4">Kesiapan Alat</th>
                              <th className="py-3 px-4">Durasi</th>
                              <th className="py-3 px-4">Tanggal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sessions.map((ses) => (
                              <tr key={ses.sessionId} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                                  {ses.levelTitle}
                                </td>
                                <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                                  {ses.score}
                                </td>
                                <td className="py-3 px-4 font-mono font-bold text-amber-700">
                                  <span className="inline-flex items-center gap-1">
                                    <Sparkles className="w-3.5 h-3.5" />+{ses.xpEarned}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-700">
                                  {ses.safeCount}/{ses.answers?.length || 0}
                                </td>
                                <td className="py-3 px-4 font-mono text-xs">
                                  {ses.gearReadinessScore}%
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                    {ses.durationSeconds} dtk
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                                  {new Date(ses.completedAt || ses.startedAt).toLocaleString('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </HwGoAccessGate>
    </div>
  );
};

export default HwGoPage;
