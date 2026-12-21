import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Backpack,
  BatteryCharging,
  CheckCircle2,
  Clock,
  CloudSun,
  Compass,
  Droplets,
  Info,
  PackageOpen,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import {
  HW_GO_POINTS_BY_QUALITY,
  HW_GO_QUALITY_LABELS,
  HwGoInventoryCategory,
  HwGoInventoryItem,
  HwGoLevel,
  HwGoPlayer,
  HwGoScenario,
  HwGoScenarioOption,
  HwGoSession,
} from '../../types/hwGo';
import {
  HwGoCatalog,
  HwGoSessionEvaluationResult,
  completeHwGoSession,
  computeGearReadiness,
  startHwGoSession,
} from '../../services/hwGoService';
import { resolveHwGoLevelImage } from '../../data/hwGoAssets';
import { HwGoIcon } from './HwGoIcon';

interface HwGoGameEngineProps {
  level: HwGoLevel;
  player: HwGoPlayer;
  catalog: HwGoCatalog;
  hasNextLevel: boolean;
  onExit: () => void;
  onCompleted: (result: HwGoSessionEvaluationResult) => void;
  onNextLevel: () => void;
}

type EnginePhase = 'intro' | 'packing' | 'playing' | 'summary';

const CATEGORIES: Array<'Semua' | HwGoInventoryCategory> = [
  'Semua',
  'Perlindungan',
  'Navigasi',
  'Keselamatan',
  'Logistik',
  'Pakaian',
  'Peralatan',
];

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export const HwGoGameEngine: React.FC<HwGoGameEngineProps> = ({
  level,
  player,
  catalog,
  hasNextLevel,
  onExit,
  onCompleted,
  onNextLevel,
}) => {
  const [phase, setPhase] = useState<EnginePhase>('intro');
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | HwGoInventoryCategory>('Semua');
  const [selectedItems, setSelectedItems] = useState<string[]>(['tas_ransel', 'botol_air', 'p3k']);
  const [activeSession, setActiveSession] = useState<HwGoSession | null>(null);
  const [starting, setStarting] = useState(false);
  const [submittingSummary, setSubmittingSummary] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Gameplay status bars
  const [energy, setEnergy] = useState(100);
  const [hydration, setHydration] = useState(100);
  const [safety, setSafety] = useState(90);

  // Scenarios for this run (level scenarios + 1 random emergency event)
  const [runScenarios, setRunScenarios] = useState<HwGoScenario[]>([]);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [chosenOption, setChosenOption] = useState<HwGoScenarioOption | null>(null);
  const [rawAnswers, setRawAnswers] = useState<
    Array<{ scenarioId: string; optionId: string; usedItemId?: string }>
  >([]);
  const [usedItemInStep, setUsedItemInStep] = useState<string | undefined>(undefined);
  const [showInventoryDrawer, setShowInventoryDrawer] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [summaryResult, setSummaryResult] = useState<HwGoSessionEvaluationResult | null>(null);

  const startedAtMsRef = useRef<number>(Date.now());

  const activeInventory = useMemo(
    () => catalog.inventory.filter((i) => i.isActive !== false),
    [catalog.inventory]
  );

  const filteredInventory = useMemo(() => {
    if (selectedCategory === 'Semua') return activeInventory;
    return activeInventory.filter((i) => i.category === selectedCategory);
  }, [activeInventory, selectedCategory]);

  const inventoryMap = useMemo(
    () => new Map<string, HwGoInventoryItem>(activeInventory.map((i) => [i.itemId, i])),
    [activeInventory]
  );

  const gearStatus = useMemo(
    () => computeGearReadiness(level, selectedItems, activeInventory),
    [level, selectedItems, activeInventory]
  );

  const packedItemsList = useMemo(
    () => selectedItems.map((id) => inventoryMap.get(id)).filter(Boolean) as HwGoInventoryItem[],
    [selectedItems, inventoryMap]
  );

  const toggleItem = (itemId: string) => {
    setSelectedItems((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const buildRunScenarios = (): HwGoScenario[] => {
    const levelScenarios = catalog.scenarios
      .filter((s) => s.levelId === level.levelId && s.isActive !== false)
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

    const emergencies = catalog.scenarios.filter(
      (s) => (s.levelId === 'global_emergency' || s.isEmergencyEvent) && s.isActive !== false
    );

    const list = [...levelScenarios];
    if (emergencies.length > 0) {
      const picked = emergencies[Math.floor(Math.random() * emergencies.length)];
      if (picked && !list.some((s) => s.scenarioId === picked.scenarioId)) {
        const insertAt = Math.min(2, list.length);
        list.splice(insertAt, 0, picked);
      }
    }
    return list;
  };

  const handleStartAdventure = async () => {
    setErrorMsg('');
    if (selectedItems.length < 3) {
      setErrorMsg('Pilih minimal 3 perlengkapan terlebih dahulu sebelum memulai perjalanan.');
      return;
    }
    setStarting(true);
    try {
      const scenarios = buildRunScenarios();
      if (scenarios.length === 0) {
        setErrorMsg('Belum ada skenario aktif pada level ini. Hubungi admin HW GO.');
        return;
      }
      const session = await startHwGoSession({
        player,
        level,
        selectedItems,
      });
      startedAtMsRef.current = Date.now();
      setActiveSession(session);
      setRunScenarios(scenarios);
      setScenarioIdx(0);
      setChosenOption(null);
      setRawAnswers([]);
      setUsedItemInStep(undefined);
      setEnergy(100);
      setHydration(gearStatus.overweight ? 90 : 100);
      setSafety(gearStatus.readinessPercent >= 70 ? 95 : 85);
      setPhase('playing');
    } catch {
      setErrorMsg('Gagal memulai sesi permainan. Silakan coba beberapa saat lagi.');
    } finally {
      setStarting(false);
    }
  };

  const currentScenario = runScenarios[scenarioIdx] || null;

  const handleChooseOption = (option: HwGoScenarioOption) => {
    if (!currentScenario || chosenOption) return;
    setChosenOption(option);
    setEnergy((prev) => clampStat(prev + option.energyDelta));
    setHydration((prev) => clampStat(prev + option.hydrationDelta));
    setSafety((prev) => clampStat(prev + option.safetyDelta));

    setRawAnswers((prev) => [
      ...prev,
      {
        scenarioId: currentScenario.scenarioId,
        optionId: option.id,
        usedItemId:
          usedItemInStep ||
          (option.bonusWithItemId && selectedItems.includes(option.bonusWithItemId)
            ? option.bonusWithItemId
            : undefined),
      },
    ]);
  };

  const handleNextStep = async () => {
    if (!currentScenario || !chosenOption) return;
    if (scenarioIdx + 1 < runScenarios.length) {
      setScenarioIdx((i) => i + 1);
      setChosenOption(null);
      setUsedItemInStep(undefined);
      return;
    }

    // Complete session & persist transactionally
    if (!activeSession) return;
    setSubmittingSummary(true);
    setErrorMsg('');
    try {
      const result = await completeHwGoSession({
        session: activeSession,
        player,
        level,
        catalog,
        rawAnswers,
        startedAtMs: startedAtMsRef.current,
      });
      setSummaryResult(result);
      onCompleted(result);
      setPhase('summary');
    } catch {
      setErrorMsg('Gagal menyimpan hasil permainan. Pastikan koneksi aktif lalu coba lagi.');
    } finally {
      setSubmittingSummary(false);
    }
  };

  const levelImage = resolveHwGoLevelImage(level.key, level.thumbnail);

  const handleBackClick = () => {
    if (phase === 'playing') {
      setShowExitModal(true);
    } else {
      onExit();
    }
  };

  const handleReplay = () => {
    setSummaryResult(null);
    setChosenOption(null);
    setRawAnswers([]);
    setScenarioIdx(0);
    setPhase('packing');
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleBackClick}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Peta</span>
        </button>

        <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-600 font-medium">
          <span className="font-bold text-emerald-800">Level {level.order}: {level.title}</span>
          <span className="text-slate-300">·</span>
          <span>{level.difficulty}</span>
          {phase === 'playing' && (
            <>
              <span className="text-slate-300">·</span>
              <span className="font-bold text-slate-800">
                Tahap {scenarioIdx + 1}/{runScenarios.length}
              </span>
            </>
          )}
        </div>
      </div>

      {/* PHASE 1: STORY INTRO */}
      {phase === 'intro' && (
        <div className="overflow-hidden rounded-[2rem] bg-white border border-slate-200/90 shadow-xl shadow-slate-900/5">
          <div className="relative h-64 sm:h-80 overflow-hidden bg-slate-900">
            <img
              src={levelImage}
              alt={level.title}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071D2E] via-[#071D2E]/40 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-white space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                Pembukaan Cerita · {level.location}
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
                {level.title}
              </h2>
              <p className="text-sm sm:text-base text-emerald-200 font-medium">{level.subtitle}</p>
            </div>
          </div>

          <div className="p-6 sm:p-8 lg:p-10 space-y-6">
            <p className="text-base sm:text-lg text-slate-700 leading-relaxed max-w-3xl">
              {level.storyIntro}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-2xl bg-emerald-50/70 p-4 border border-emerald-100">
                <div className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
                  Kapasitas Ransel
                </div>
                <div className="font-display text-2xl font-extrabold text-emerald-950 mt-1">
                  {level.maxWeightKg} kg
                </div>
                <p className="text-xs text-emerald-800/80 mt-0.5">
                  Pilih perlengkapan prioritas sesuai kondisi medan.
                </p>
              </div>
              <div className="rounded-2xl bg-amber-50/70 p-4 border border-amber-100">
                <div className="text-xs font-semibold text-amber-800 uppercase tracking-wider">
                  Potensi XP Level
                </div>
                <div className="font-display text-2xl font-extrabold text-amber-950 mt-1">
                  +{level.rewardXP} XP
                </div>
                <p className="text-xs text-amber-800/80 mt-0.5">
                  Ditambah bonus keputusan aman, misi &amp; lencana.
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80">
                <div className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Tantangan
                </div>
                <div className="font-display text-2xl font-extrabold text-slate-900 mt-1">
                  {catalog.scenarios.filter((s) => s.levelId === level.levelId && s.isActive !== false).length + 1} Situasi
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Termasuk 1 kejadian darurat acak selama perjalanan.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPhase('packing')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm sm:text-base shadow-md transition-colors cursor-pointer"
              >
                <Backpack className="w-5 h-5" />
                <span>Siapkan Perlengkapan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: PACKING / INVENTORY PREPARATION */}
      {phase === 'packing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Item Catalog */}
          <div className="lg:col-span-8 bg-white rounded-[2rem] border border-slate-200/90 shadow-sm p-5 sm:p-7 space-y-5">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700">
                Tahap 1 · Persiapan Perlengkapan
              </div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900">
                Pilih Isi Ransel Ekspedisi
              </h2>
              <p className="text-sm text-slate-600">
                Tentukan perlengkapan prioritas untuk menghadapi medan{' '}
                <strong className="text-slate-900">{level.title}</strong>. Hindari beban berlebih
                agar energi regu tetap terjaga.
              </p>
            </div>

            {/* Category filter strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#0B2336] text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Items grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredInventory.map((item) => {
                const isSelected = selectedItems.includes(item.itemId);
                return (
                  <button
                    key={item.itemId}
                    type="button"
                    onClick={() => toggleItem(item.itemId)}
                    className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                      isSelected
                        ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20'
                        : 'bg-white hover:bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${
                        isSelected
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <HwGoIcon iconKey={item.iconKey} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 leading-tight">
                          {item.name}
                        </span>
                        <span className="text-xs font-mono font-semibold text-slate-500 shrink-0">
                          {item.weight.toFixed(1)} kg
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {item.functionText}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] font-semibold">
                        <span className="text-slate-500">{item.category}</span>
                        {item.isEssential && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-amber-700">Prioritas</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Backpack Capacity Panel */}
          <aside className="lg:col-span-4 lg:sticky lg:top-6 bg-[#0B2336] text-white rounded-[2rem] p-6 space-y-5 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center">
                <Scale className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold leading-tight">
                  Kapasitas Ransel
                </h3>
                <p className="text-xs text-slate-300">{selectedItems.length} perlengkapan dipilih</p>
              </div>
            </div>

            {/* Weight Meter */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-semibold text-slate-200">Total Beban</span>
                <span
                  className={`font-mono font-extrabold ${
                    gearStatus.overweight ? 'text-rose-400' : 'text-emerald-300'
                  }`}
                >
                  {gearStatus.totalWeightKg.toFixed(1)} / {level.maxWeightKg.toFixed(1)} kg
                </span>
              </div>
              <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    gearStatus.overweight ? 'bg-rose-500' : 'bg-emerald-400'
                  }`}
                  style={{
                    width: `${Math.min(100, (gearStatus.totalWeightKg / Math.max(0.1, level.maxWeightKg)) * 100)}%`,
                  }}
                />
              </div>
              {gearStatus.overweight ? (
                <p className="text-xs text-rose-300 flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Beban melebihi batas ideal! Kurangi beberapa item agar hidrasi dan skor kesiapan
                    optimal.
                  </span>
                </p>
              ) : (
                <p className="text-xs text-emerald-200/90">
                  Kesiapan perlengkapan saat ini:{' '}
                  <strong className="text-amber-300">{gearStatus.readinessPercent}%</strong>
                </p>
              )}
            </div>

            {/* Selected list */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {packedItemsList.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">
                  Belum ada barang di dalam ransel.
                </p>
              ) : (
                packedItemsList.map((item) => (
                  <div
                    key={item.itemId}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/8 text-xs"
                  >
                    <span className="truncate font-medium">{item.name}</span>
                    <button
                      type="button"
                      onClick={() => toggleItem(item.itemId)}
                      className="text-slate-300 hover:text-white cursor-pointer shrink-0"
                      aria-label={`Keluarkan ${item.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-100">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={starting}
              onClick={handleStartAdventure}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#071D2E] font-extrabold text-sm transition-colors cursor-pointer"
            >
              <Compass className="w-5 h-5" />
              <span>{starting ? 'Menyiapkan Ekspedisi...' : 'Berangkat Sekarang'}</span>
            </button>
          </aside>
        </div>
      )}

      {/* PHASE 3: ACTIVE SCENARIO & EMERGENCY PLAY */}
      {phase === 'playing' && currentScenario && (
        <div className="space-y-5">
          {/* Status Bars Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white rounded-2xl border border-slate-200/90 p-4 shadow-sm">
            {[
              { label: 'Energi Regu', value: energy, icon: BatteryCharging, color: 'bg-emerald-500' },
              { label: 'Hidrasi', value: hydration, icon: Droplets, color: 'bg-sky-500' },
              { label: 'Keselamatan', value: safety, icon: ShieldCheck, color: 'bg-amber-500' },
            ].map((bar) => {
              const Icon = bar.icon;
              return (
                <div key={bar.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="w-4 h-4 text-slate-500" />
                      {bar.label}
                    </span>
                    <span className="font-mono">{bar.value}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        bar.value < 35 ? 'bg-rose-500' : bar.color
                      }`}
                      style={{ width: `${bar.value}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Scenario Card */}
          <div className="overflow-hidden rounded-[2rem] bg-white border border-slate-200/90 shadow-lg">
            <div className="relative h-44 sm:h-52 overflow-hidden bg-slate-900">
              <img
                src={levelImage}
                alt={currentScenario.title}
                className="w-full h-full object-cover object-center opacity-80"
              />
              <div
                className={`absolute inset-0 ${
                  currentScenario.isEmergencyEvent
                    ? 'bg-gradient-to-t from-rose-950/95 via-rose-900/55 to-slate-950/20'
                    : 'bg-gradient-to-t from-[#071D2E]/95 via-[#071D2E]/45 to-transparent'
                }`}
              />
              <div className="absolute top-4 left-5 right-5 flex items-center justify-between gap-2 text-xs font-bold text-white">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg ${
                    currentScenario.isEmergencyEvent
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-950/65 text-amber-300'
                  }`}
                >
                  {currentScenario.isEmergencyEvent ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Kejadian Darurat Acak
                    </>
                  ) : (
                    <>
                      <CloudSun className="w-3.5 h-3.5" />
                      {currentScenario.weatherLabel || level.location}
                    </>
                  )}
                </span>

                <button
                  type="button"
                  onClick={() => setShowInventoryDrawer(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white transition-colors cursor-pointer"
                >
                  <PackageOpen className="w-4 h-4" />
                  <span>Ransel ({packedItemsList.length})</span>
                </button>
              </div>

              <div className="absolute bottom-5 left-5 right-5 text-white">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                  {currentScenario.title}
                </h2>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <p className="text-base text-slate-700 leading-relaxed">
                {currentScenario.description}
              </p>

              {/* Progress indicator line */}
              <div className="flex items-center gap-1.5">
                {runScenarios.map((scn, idx) => (
                  <div
                    key={scn.scenarioId}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      idx < scenarioIdx
                        ? 'bg-emerald-500'
                        : idx === scenarioIdx
                          ? currentScenario.isEmergencyEvent
                            ? 'bg-rose-500'
                            : 'bg-amber-400'
                          : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>

              {/* 4 Choices */}
              <div className="grid grid-cols-1 gap-3">
                {currentScenario.options.map((opt) => {
                  const isPicked = chosenOption?.id === opt.id;
                  const isBest = opt.quality === 'sangat_tepat';
                  const revealed = Boolean(chosenOption);
                  const hasSynergy = Boolean(
                    opt.bonusWithItemId && selectedItems.includes(opt.bonusWithItemId)
                  );

                  let cls =
                    'bg-slate-50/80 hover:bg-emerald-50/60 border-slate-200 hover:border-emerald-400 text-slate-800';
                  if (revealed) {
                    if (isPicked) {
                      cls =
                        opt.quality === 'sangat_tepat'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/25'
                          : opt.quality === 'tepat'
                            ? 'bg-sky-50 border-sky-500 text-sky-950 ring-2 ring-sky-500/20'
                            : opt.quality === 'kurang_tepat'
                              ? 'bg-amber-50 border-amber-500 text-amber-950'
                              : 'bg-rose-50 border-rose-500 text-rose-950';
                    } else if (isBest) {
                      cls = 'bg-emerald-50/50 border-emerald-300 text-emerald-900';
                    } else {
                      cls = 'bg-slate-50 border-slate-200 text-slate-400';
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleChooseOption(opt)}
                      className={`text-left p-4 sm:p-5 rounded-2xl border transition-all flex items-start gap-3.5 ${
                        revealed ? 'cursor-default' : 'cursor-pointer'
                      } ${cls}`}
                    >
                      <span className="w-8 h-8 shrink-0 rounded-xl bg-white border border-slate-200 font-display font-extrabold text-sm uppercase flex items-center justify-center text-slate-700">
                        {opt.id}
                      </span>
                      <div className="flex-1 space-y-1">
                        <div className="font-semibold text-sm sm:text-base leading-snug">
                          {opt.label}
                        </div>
                        {revealed && (isPicked || isBest) && (
                          <div className="text-xs font-bold flex flex-wrap items-center gap-2 pt-1">
                            <span>{HW_GO_QUALITY_LABELS[opt.quality]}</span>
                            <span className="opacity-40">·</span>
                            <span>
                              +{HW_GO_POINTS_BY_QUALITY[opt.quality]} poin
                              {isPicked &&
                              hasSynergy &&
                              (opt.quality === 'sangat_tepat' || opt.quality === 'tepat')
                                ? ' (+20 bonus perlengkapan)'
                                : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Educational Evaluation Panel */}
              {chosenOption && (
                <div className="rounded-2xl bg-[#0B2336] text-white p-5 sm:p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    {chosenOption.quality === 'sangat_tepat' ||
                    chosenOption.quality === 'tepat' ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Evaluasi Keputusan · {HW_GO_QUALITY_LABELS[chosenOption.quality]}
                      </div>
                      <p className="text-sm sm:text-base font-semibold text-white">
                        {chosenOption.consequence}
                      </p>
                      <p className="text-sm text-slate-200 leading-relaxed">
                        {chosenOption.explanation}
                      </p>
                    </div>
                  </div>

                  {currentScenario.safetyNotes && (
                    <div className="p-3.5 rounded-xl bg-white/10 text-xs sm:text-sm text-emerald-100 flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-white">Catatan Keselamatan:</strong>{' '}
                        {currentScenario.safetyNotes}
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-rose-500/20 text-xs text-rose-100">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={submittingSummary}
                      onClick={handleNextStep}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#071D2E] font-extrabold text-sm transition-colors cursor-pointer"
                    >
                      <span>
                        {submittingSummary
                          ? 'Menyimpan Hasil...'
                          : scenarioIdx + 1 < runScenarios.length
                            ? 'Lanjut Tantangan Berikutnya'
                            : 'Lihat Hasil Petualangan'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 4: RESULTS SUMMARY */}
      {phase === 'summary' && summaryResult && (
        <div className="overflow-hidden rounded-[2rem] bg-white border border-slate-200/90 shadow-xl">
          <div className="bg-gradient-to-br from-[#072B24] via-[#0B3B31] to-[#071D2E] p-6 sm:p-10 text-white text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center">
              <Trophy className="w-8 h-8" />
            </div>
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
              Ekspedisi Selesai · {level.title}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold">
              Selamat, {player.displayName.split(' ')[0]}!
            </h2>
            <p className="text-sm sm:text-base text-emerald-100/90 max-w-xl mx-auto">
              Regu Hizbul Wathan berhasil menuntaskan tantangan alam Indonesia dan mencatat hasil
              secara resmi di sistem HW GO.
            </p>
          </div>

          <div className="p-6 sm:p-8 lg:p-10 space-y-8">
            {/* Key stats grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Skor Akhir', value: summaryResult.session.score.toLocaleString('id-ID'), icon: Trophy, tone: 'text-emerald-700' },
                { label: 'XP Diperoleh', value: `+${summaryResult.session.xpEarned}`, icon: Sparkles, tone: 'text-amber-600' },
                { label: 'Keputusan Aman', value: `${summaryResult.session.safeCount}/${summaryResult.session.answers.length}`, icon: ShieldCheck, tone: 'text-sky-700' },
                { label: 'Durasi', value: `${summaryResult.session.durationSeconds} dtk`, icon: Clock, tone: 'text-slate-700' },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-center space-y-1"
                  >
                    <Icon className={`w-5 h-5 mx-auto ${stat.tone}`} />
                    <div className="font-display text-2xl font-extrabold text-slate-900">
                      {stat.value}
                    </div>
                    <div className="text-xs font-medium text-slate-500">{stat.label}</div>
                  </div>
                );
              })}
            </div>

            {/* Detail badges */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-200/80 p-5 space-y-3">
                <h3 className="font-display font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Misi Tercapai ({summaryResult.completedMissions.length})
                </h3>
                {summaryResult.completedMissions.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Tingkatkan pemilihan perlengkapan dan keputusan aman untuk menuntaskan lebih
                    banyak misi.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {summaryResult.completedMissions.map((m) => (
                      <li key={m.missionId} className="text-sm text-slate-700 flex items-start justify-between gap-2">
                        <span className="font-medium">{m.title}</span>
                        <span className="text-xs font-bold text-amber-700 shrink-0">
                          +{m.xpReward} XP
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-5 space-y-3">
                <h3 className="font-display font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  Lencana Baru Terbuka ({summaryResult.newlyUnlockedBadges.length})
                </h3>
                {summaryResult.newlyUnlockedBadges.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Lanjutkan ke level berikutnya atau perbaiki kesiapan perlengkapan untuk membuka
                    lencana baru!
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {summaryResult.newlyUnlockedBadges.map((b) => (
                      <div key={b.badgeId} className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                          <HwGoIcon iconKey={b.iconKey} className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{b.name}</div>
                          <div className="text-xs text-slate-500">{b.subtitle}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-5 text-sm text-emerald-950 leading-relaxed">
              <strong className="font-bold">Refleksi Edukasi Pandu:</strong>{' '}
              Kesiapan perlengkapanmu tercatat{' '}
              <strong>{summaryResult.session.gearReadinessScore}%</strong> dengan{' '}
              <strong>{summaryResult.session.correctCount} jawaban sangat tepat</strong>. Di alam
              terbuka Indonesia, selalu dahulukan keselamatan regu, evaluasi cuaca secara berkala,
              dan jaga kelestarian lingkungan.
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {hasNextLevel && (
                <button
                  type="button"
                  onClick={onNextLevel}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm transition-colors cursor-pointer"
                >
                  <span>Lanjut Level Berikutnya</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#071D2E] font-extrabold text-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Mainkan Lagi</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
              >
                <span>Kembali ke Peta</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inventory Drawer Modal */}
      {showInventoryDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Backpack className="w-5 h-5 text-emerald-700" />
                <h3 className="font-display font-bold text-slate-900">Isi Ransel Regu</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInventoryDrawer(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2.5">
              {packedItemsList.map((item) => (
                <div
                  key={item.itemId}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border ${
                    usedItemInStep === item.itemId
                      ? 'bg-emerald-50 border-emerald-400'
                      : 'bg-slate-50 border-slate-200/80'
                  }`}
                >
                  <div className="w-10 h-10 shrink-0 rounded-xl bg-white border border-slate-200 text-emerald-700 flex items-center justify-center">
                    <HwGoIcon iconKey={item.iconKey} className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm text-slate-900">{item.name}</div>
                    <p className="text-xs text-slate-600 mt-0.5">{item.functionText}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUsedItemInStep(item.itemId);
                      setShowInventoryDrawer(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Siapkan
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Custom Exit Confirmation Modal (no window.confirm) */}
      {showExitModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-xl font-bold text-slate-900">
              Tinggalkan Petualangan Ini?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Kemajuan sesi yang sedang berjalan belum selesai disimpan dan XP tidak akan ditambahkan.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                Lanjutkan Main
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitModal(false);
                  onExit();
                }}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
              >
                Keluar Sesi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
