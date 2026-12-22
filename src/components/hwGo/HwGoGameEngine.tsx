import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Backpack,
  BatteryCharging,
  Check,
  CheckCircle2,
  Clock,
  CloudRain,
  CloudSun,
  Compass,
  Cross,
  Droplets,
  Flame,
  Flashlight,
  Footprints,
  Info,
  Map as MapIcon,
  Megaphone,
  Mountain,
  PackageOpen,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Shirt,
  Sparkles,
  Tent,
  Trash2,
  Trees,
  Trophy,
  Users,
  Waves,
  Wind,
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
import {
  resolveHwGoLevelImage,
  resolveHwGoScenarioImage,
} from '../../data/hwGoAssets';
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

const CATEGORY_ACCENT: Record<HwGoInventoryCategory, { bg: string; text: string; activeBg: string }> = {
  Perlindungan: { bg: 'bg-emerald-50', text: 'text-emerald-700', activeBg: 'bg-emerald-700' },
  Navigasi: { bg: 'bg-amber-50', text: 'text-amber-700', activeBg: 'bg-amber-600' },
  Keselamatan: { bg: 'bg-rose-50', text: 'text-rose-700', activeBg: 'bg-rose-600' },
  Logistik: { bg: 'bg-sky-50', text: 'text-sky-700', activeBg: 'bg-sky-600' },
  Pakaian: { bg: 'bg-indigo-50', text: 'text-indigo-700', activeBg: 'bg-indigo-600' },
  Peralatan: { bg: 'bg-slate-100', text: 'text-slate-700', activeBg: 'bg-slate-800' },
};

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function getStatConditionText(value: number): { label: string; textCls: string } {
  if (value >= 70) return { label: 'Prima', textCls: 'text-emerald-700' };
  if (value >= 40) return { label: 'Waspada', textCls: 'text-amber-700' };
  return { label: 'Kritis', textCls: 'text-rose-700' };
}

interface OptionVisualMeta {
  Icon: React.ComponentType<{ className?: string }>;
  tag: string;
  toneBg: string;
  toneText: string;
}

function resolveOptionVisual(option: HwGoScenarioOption): OptionVisualMeta {
  const txt = `${option.label} ${option.bonusWithItemId || ''}`.toLowerCase();

  if (/(p3k|pertolongan pertama|memijat|bengkak|terkilir)/.test(txt)) {
    return { Icon: Cross, tag: 'Tindakan P3K', toneBg: 'bg-rose-50', toneText: 'text-rose-700' };
  }
  if (/(kompas|peta|arah|navigasi|rute|melaporkan rencana)/.test(txt)) {
    return { Icon: Compass, tag: 'Navigasi & Rute', toneBg: 'bg-amber-50', toneText: 'text-amber-700' };
  }
  if (/(tenda|matras|pasak|tidur|alas)/.test(txt)) {
    return { Icon: Tent, tag: 'Perkemahan', toneBg: 'bg-emerald-50', toneText: 'text-emerald-700' };
  }
  if (/(jas hujan|hujan|berteduh|berlindung)/.test(txt)) {
    return { Icon: CloudRain, tag: 'Lindung Cuaca', toneBg: 'bg-sky-50', toneText: 'text-sky-700' };
  }
  if (/(senter|lampu|kabut)/.test(txt)) {
    return { Icon: Flashlight, tag: 'Visibilitas', toneBg: 'bg-amber-50', toneText: 'text-amber-700' };
  }
  if (/(peluit|isyarat|berteriak|petugas|pos)/.test(txt)) {
    return { Icon: Megaphone, tag: 'Sinyal & Pos', toneBg: 'bg-indigo-50', toneText: 'text-indigo-700' };
  }
  if (/(api|kompor|bara)/.test(txt)) {
    return { Icon: Flame, tag: 'Api & Kompor', toneBg: 'bg-orange-50', toneText: 'text-orange-700' };
  }
  if (/(air|minum|rebus|genangan|laut|haus)/.test(txt)) {
    return { Icon: Droplets, tag: 'Air & Hidrasi', toneBg: 'bg-cyan-50', toneText: 'text-cyan-700' };
  }
  if (/(pakaian|baju|jaket|hangat|lembap)/.test(txt)) {
    return { Icon: Shirt, tag: 'Kehangatan', toneBg: 'bg-violet-50', toneText: 'text-violet-700' };
  }
  if (/(sampah|membersihkan|mengubur)/.test(txt)) {
    return { Icon: Trash2, tag: 'Etika Alam', toneBg: 'bg-teal-50', toneText: 'text-teal-700' };
  }
  if (/(ombak|karang|berenang|sungai|arus|banjir)/.test(txt)) {
    return { Icon: Waves, tag: 'Zona Air', toneBg: 'bg-sky-50', toneText: 'text-sky-700' };
  }
  if (/(tebing|puncak|bukit|dataran tinggi|lereng|memanjat)/.test(txt)) {
    return { Icon: Mountain, tag: 'Medan & Elevasi', toneBg: 'bg-emerald-50', toneText: 'text-emerald-700' };
  }
  if (/(pohon|semak|hewan|dahan|batang)/.test(txt)) {
    return { Icon: Trees, tag: 'Area Sekitar', toneBg: 'bg-emerald-50', toneText: 'text-emerald-700' };
  }
  if (/(angin|kencang)/.test(txt)) {
    return { Icon: Wind, tag: 'Angin & Cuaca', toneBg: 'bg-slate-100', toneText: 'text-slate-700' };
  }
  if (/(memisahkan|berpencar|memecah|meninggalkan|sendiri)/.test(txt)) {
    return { Icon: ShieldAlert, tag: 'Koordinasi Regu', toneBg: 'bg-amber-50', toneText: 'text-amber-700' };
  }
  if (/(berlari|cepat|melompat|memaksa|menebak)/.test(txt)) {
    return { Icon: Footprints, tag: 'Gerak Cepat', toneBg: 'bg-orange-50', toneText: 'text-orange-700' };
  }
  if (/(regu|bersama|istirahat|membagi|bergantian)/.test(txt)) {
    return { Icon: Users, tag: 'Kerja Sama Regu', toneBg: 'bg-emerald-50', toneText: 'text-emerald-700' };
  }
  return { Icon: MapIcon, tag: 'Tindakan Lapangan', toneBg: 'bg-slate-100', toneText: 'text-slate-700' };
}

function renderDeltaPill(label: string, delta: number) {
  if (delta === 0) return null;
  const positive = delta > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
        positive
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
          : 'bg-rose-500/15 text-rose-200 border border-rose-400/30'
      }`}
    >
      {positive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
      <span>
        {label} {positive ? `+${delta}` : delta}
      </span>
    </span>
  );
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

  const recommendedPreviewItems = useMemo(
    () =>
      (level.recommendedItems || [])
        .map((id) => inventoryMap.get(id))
        .filter(Boolean)
        .slice(0, 6) as HwGoInventoryItem[],
    [level.recommendedItems, inventoryMap]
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
  const levelImage = resolveHwGoLevelImage(level.key, level.thumbnail);
  const scenarioImage = resolveHwGoScenarioImage(currentScenario, level.key, level.thumbnail);

  const handleChooseOption = (option: HwGoScenarioOption) => {
    if (!currentScenario || chosenOption) return;
    setChosenOption(option);
    setErrorMsg('');
    setEnergy((prev) => clampStat(prev + option.energyDelta));
    setHydration((prev) => clampStat(prev + option.hydrationDelta));
    setSafety((prev) => clampStat(prev + option.safetyDelta));

    const effectiveUsedItem =
      usedItemInStep ||
      (option.bonusWithItemId && selectedItems.includes(option.bonusWithItemId)
        ? option.bonusWithItemId
        : undefined);

    setRawAnswers((prev) => [
      ...prev,
      effectiveUsedItem
        ? {
            scenarioId: currentScenario.scenarioId,
            optionId: option.id,
            usedItemId: effectiveUsedItem,
          }
        : {
            scenarioId: currentScenario.scenarioId,
            optionId: option.id,
          },
    ]);
  };

  const handleNextStep = async () => {
    if (!currentScenario || !chosenOption) return;
    if (scenarioIdx + 1 < runScenarios.length) {
      setScenarioIdx((i) => i + 1);
      setChosenOption(null);
      setUsedItemInStep(undefined);
      setErrorMsg('');
      return;
    }

    // Complete session & persist reliably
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
    } catch (err) {
      console.error('[HW GO] Unexpected completion error:', err);
      setErrorMsg('Gagal menyimpan hasil permainan. Silakan coba tekan tombol sekali lagi.');
    } finally {
      setSubmittingSummary(false);
    }
  };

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
    setErrorMsg('');
    setPhase('packing');
  };

  const activeEquippedItem = usedItemInStep ? inventoryMap.get(usedItemInStep) : null;

  return (
    <div className="space-y-5">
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

        <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 font-medium">
          <span className="font-bold text-emerald-800">
            Level {level.order}: {level.title}
          </span>
          <span className="text-slate-300">·</span>
          <span>{level.difficulty}</span>
          {phase === 'playing' && (
            <>
              <span className="text-slate-300">·</span>
              <span className="font-bold text-slate-900">
                Tahap {scenarioIdx + 1}/{runScenarios.length}
              </span>
            </>
          )}
        </div>
      </div>

      {/* PHASE 1: STORY INTRO */}
      {phase === 'intro' && (
        <div className="overflow-hidden rounded-[2rem] bg-white border border-slate-200/90 shadow-xl shadow-slate-900/5">
          <div className="relative h-64 sm:h-80 lg:h-96 overflow-hidden bg-slate-900">
            <img
              src={levelImage}
              alt={level.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071D2E] via-[#071D2E]/35 to-transparent" />
            <div className="absolute top-5 left-5 right-5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071D2E]/75 backdrop-blur-sm text-amber-300 text-xs font-bold border border-white/10">
                <Compass className="w-3.5 h-3.5" />
                Ekspedisi Level {level.order} · {level.difficulty}
              </span>
            </div>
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

            {/* Visual Mission Briefing Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-emerald-50/75 p-4 border border-emerald-100 flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                    Batas Ransel
                  </div>
                  <div className="font-display text-2xl font-extrabold text-emerald-950">
                    {level.maxWeightKg} kg
                  </div>
                  <p className="text-xs text-emerald-800/80 mt-0.5">
                    Bawa alat prioritas sesuai medan.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-amber-50/75 p-4 border border-amber-100 flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-amber-500 text-[#071D2E] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                    Potensi XP
                  </div>
                  <div className="font-display text-2xl font-extrabold text-amber-950">
                    +{level.rewardXP} XP
                  </div>
                  <p className="text-xs text-amber-800/80 mt-0.5">
                    Bonus misi, alat &amp; lencana.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80 flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#0B2336] text-amber-300 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    Tantangan Visual
                  </div>
                  <div className="font-display text-2xl font-extrabold text-slate-900">
                    {catalog.scenarios.filter((s) => s.levelId === level.levelId && s.isActive !== false).length + 1} Adegan
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Termasuk 1 situasi darurat acak.
                  </p>
                </div>
              </div>
            </div>

            {/* Visual Preview of Key Terrain Gear */}
            {recommendedPreviewItems.length > 0 && (
              <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
                  <Backpack className="w-4 h-4 text-emerald-700" />
                  Petunjuk Perlengkapan Medan {level.title}
                </div>
                <div className="flex flex-wrap gap-2">
                  {recommendedPreviewItems.map((item) => (
                    <div
                      key={item.itemId}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                    >
                      <HwGoIcon iconKey={item.iconKey} className="w-4 h-4 text-emerald-700" />
                      <span>{item.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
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
          {/* Left: Visual Item Catalog */}
          <div className="lg:col-span-8 bg-white rounded-[2rem] border border-slate-200/90 shadow-sm overflow-hidden">
            {/* Compact illustrated terrain header */}
            <div className="relative h-32 sm:h-36 overflow-hidden bg-slate-900">
              <img
                src={levelImage}
                alt={level.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#071D2E]/92 via-[#071D2E]/70 to-[#071D2E]/30" />
              <div className="absolute inset-0 p-5 sm:p-6 flex flex-col justify-center text-white">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300">
                  Tahap 1 · Persiapan Ransel Ekspedisi
                </div>
                <h2 className="font-display text-2xl font-extrabold leading-tight mt-0.5">
                  Pilih Perlengkapan untuk {level.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-xl">
                  Ketuk kartu perlengkapan untuk memasukkannya ke ransel. Jaga total beban tetap di bawah{' '}
                  <strong className="text-amber-300">{level.maxWeightKg} kg</strong>.
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-7 space-y-5">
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

              {/* Visual Gear Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredInventory.map((item) => {
                  const isSelected = selectedItems.includes(item.itemId);
                  const accent = CATEGORY_ACCENT[item.category] || CATEGORY_ACCENT.Peralatan;
                  return (
                    <button
                      key={item.itemId}
                      type="button"
                      onClick={() => toggleItem(item.itemId)}
                      className={`text-left p-4 rounded-2xl border transition-all duration-150 cursor-pointer flex items-start gap-3.5 relative ${
                        isSelected
                          ? 'bg-emerald-50/85 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center transition-colors ${
                          isSelected
                            ? `${accent.activeBg} text-white shadow-xs`
                            : `${accent.bg} ${accent.text}`
                        }`}
                      >
                        <HwGoIcon iconKey={item.iconKey} className="w-6 h-6" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900 leading-tight">
                            {item.name}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                            {item.weight.toFixed(1)} kg
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                          {item.functionText}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                            <span className="text-slate-500">{item.category}</span>
                            {item.isEssential && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="text-amber-700">Prioritas</span>
                              </>
                            )}
                          </div>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                              <Check className="w-3.5 h-3.5" />
                              Dibawa
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Visual Backpack Capacity Panel */}
          <aside className="lg:col-span-4 lg:sticky lg:top-6 bg-[#0B2336] text-white rounded-[2rem] p-6 space-y-5 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center border border-amber-300/25">
                <Backpack className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold leading-tight">
                  Ransel Ekspedisi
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
                <div className="flex items-center justify-between text-xs text-emerald-200/90">
                  <span>Kesiapan medan:</span>
                  <strong className="text-amber-300 font-mono">{gearStatus.readinessPercent}%</strong>
                </div>
              )}
            </div>

            {/* Visual packed gear grid */}
            <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              {packedItemsList.length === 0 ? (
                <p className="col-span-2 text-xs text-slate-400 italic py-4 text-center">
                  Belum ada barang di dalam ransel.
                </p>
              ) : (
                packedItemsList.map((item) => (
                  <div
                    key={item.itemId}
                    className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 border border-white/10 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <HwGoIcon iconKey={item.iconKey} className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate font-medium">{item.name}</span>
                    </span>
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

      {/* PHASE 3: ACTIVE SCENARIO & EMERGENCY PLAY (ILLUSTRATED VISUAL STAGE) */}
      {phase === 'playing' && currentScenario && (
        <div className="space-y-5">
          {/* Survival HUD Strip (Dual-coded: icon + label + numeric + status text) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white rounded-2xl border border-slate-200/90 p-4 shadow-sm">
            {[
              { label: 'Energi Regu', value: energy, icon: BatteryCharging, barCls: 'bg-emerald-500', iconCls: 'text-emerald-600' },
              { label: 'Hidrasi', value: hydration, icon: Droplets, barCls: 'bg-sky-500', iconCls: 'text-sky-600' },
              { label: 'Keselamatan', value: safety, icon: ShieldCheck, barCls: 'bg-amber-500', iconCls: 'text-amber-600' },
            ].map((bar) => {
              const Icon = bar.icon;
              const cond = getStatConditionText(bar.value);
              return (
                <div key={bar.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className={`w-4 h-4 ${bar.iconCls}`} />
                      {bar.label}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <span>{bar.value}%</span>
                      <span className={`text-[10px] font-sans font-bold uppercase ${cond.textCls}`}>
                        · {cond.label}
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        bar.value < 35 ? 'bg-rose-500' : bar.barCls
                      }`}
                      style={{ width: `${bar.value}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Illustrated Scenario Stage */}
          <div className="overflow-hidden rounded-[2rem] bg-white border border-slate-200/90 shadow-lg">
            {/* Full-Bleed Visual Scene Illustration */}
            <div className="relative h-60 sm:h-72 lg:h-84 overflow-hidden bg-slate-900">
              <img
                src={scenarioImage}
                alt={currentScenario.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center transition-transform duration-500"
              />
              {/* Clean bottom scrim keeping the illustrated characters vivid in center/top */}
              <div
                className={`absolute inset-0 ${
                  currentScenario.isEmergencyEvent
                    ? 'bg-gradient-to-t from-rose-950/95 via-rose-950/25 to-slate-950/20'
                    : 'bg-gradient-to-t from-[#071D2E]/95 via-[#071D2E]/20 to-slate-950/15'
                }`}
              />

              {/* Scene HUD Top */}
              <div className="absolute top-4 left-4 right-4 sm:top-5 sm:left-6 sm:right-6 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl shadow-sm backdrop-blur-sm ${
                      currentScenario.isEmergencyEvent
                        ? 'bg-rose-600/95 text-white'
                        : 'bg-[#071D2E]/80 text-amber-300 border border-white/15'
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

                  <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071D2E]/75 backdrop-blur-sm text-slate-100 border border-white/10">
                    <Compass className="w-3.5 h-3.5 text-emerald-300" />
                    {level.location}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowInventoryDrawer(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#071D2E]/80 hover:bg-[#071D2E] backdrop-blur-sm text-white border border-white/15 transition-colors cursor-pointer"
                >
                  <PackageOpen className="w-4 h-4 text-amber-300" />
                  <span>Ransel ({packedItemsList.length})</span>
                </button>
              </div>

              {/* Scene Title & Visual Journey Checkpoints */}
              <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 text-white space-y-2.5">
                <div className="flex items-center gap-2">
                  {runScenarios.map((scn, idx) => {
                    const done = idx < scenarioIdx;
                    const active = idx === scenarioIdx;
                    return (
                      <div key={scn.scenarioId} className="flex items-center gap-1.5 flex-1 max-w-24">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 transition-colors ${
                            done
                              ? 'bg-emerald-500 text-white'
                              : active
                                ? currentScenario.isEmergencyEvent
                                  ? 'bg-rose-500 text-white ring-2 ring-white/60'
                                  : 'bg-amber-400 text-[#071D2E] ring-2 ring-white/60'
                                : 'bg-white/20 text-white/75'
                          }`}
                        >
                          {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                        </div>
                        <div
                          className={`h-1 flex-1 rounded-full ${
                            done ? 'bg-emerald-400' : active ? 'bg-amber-300/80' : 'bg-white/20'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>

                <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight drop-shadow-xs">
                  {currentScenario.title}
                </h2>
              </div>
            </div>

            {/* Scenario Content & Interactive Visual Controls */}
            <div className="p-5 sm:p-7 space-y-6">
              {/* Story Situation Callout */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 sm:p-5 flex items-start gap-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    currentScenario.isEmergencyEvent
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {currentScenario.isEmergencyEvent ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Compass className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Situasi Lapangan
                  </div>
                  <p className="text-sm sm:text-base text-slate-800 leading-relaxed font-medium">
                    {currentScenario.description}
                  </p>
                </div>
              </div>

              {/* Interactive Visual Quick-Equip Gear Bar */}
              {!chosenOption && packedItemsList.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <Backpack className="w-4 h-4 text-emerald-700" />
                      Alat Siaga di Ranselmu
                    </div>
                    {activeEquippedItem ? (
                      <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Disiapkan: {activeEquippedItem.name}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Ketuk alat yang relevan sebelum memilih tindakan
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {packedItemsList.map((item) => {
                      const equipped = usedItemInStep === item.itemId;
                      return (
                        <button
                          key={item.itemId}
                          type="button"
                          onClick={() =>
                            setUsedItemInStep((prev) => (prev === item.itemId ? undefined : item.itemId))
                          }
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                            equipped
                              ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                              : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                          }`}
                        >
                          <HwGoIcon
                            iconKey={item.iconKey}
                            className={`w-4 h-4 ${equipped ? 'text-amber-300' : 'text-emerald-700'}`}
                          />
                          <span>{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Visual Tactical Action Cards (2x2 grid on desktop) */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Pilih Tindakan Regumu
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {currentScenario.options.map((opt) => {
                    const isPicked = chosenOption?.id === opt.id;
                    const isBest = opt.quality === 'sangat_tepat';
                    const revealed = Boolean(chosenOption);
                    const hasSynergy = Boolean(
                      opt.bonusWithItemId && selectedItems.includes(opt.bonusWithItemId)
                    );
                    const synergyItem = opt.bonusWithItemId
                      ? inventoryMap.get(opt.bonusWithItemId)
                      : null;
                    const visual = resolveOptionVisual(opt);
                    const ActionIcon = visual.Icon;

                    let cardCls =
                      'bg-white hover:bg-emerald-50/50 border-slate-200 hover:border-emerald-400 hover:-translate-y-0.5 text-slate-800 shadow-xs hover:shadow-md';
                    if (revealed) {
                      if (isPicked) {
                        cardCls =
                          opt.quality === 'sangat_tepat'
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/25'
                            : opt.quality === 'tepat'
                              ? 'bg-sky-50 border-sky-500 text-sky-950 ring-2 ring-sky-500/20'
                              : opt.quality === 'kurang_tepat'
                                ? 'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-500/20'
                                : 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-500/20';
                      } else if (isBest) {
                        cardCls = 'bg-emerald-50/60 border-emerald-300 text-emerald-900';
                      } else {
                        cardCls = 'bg-slate-50/80 border-slate-200 text-slate-400 opacity-75';
                      }
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={revealed}
                        onClick={() => handleChooseOption(opt)}
                        className={`text-left p-4 sm:p-5 rounded-2xl border transition-all duration-150 flex flex-col justify-between gap-3 ${
                          revealed ? 'cursor-default' : 'cursor-pointer'
                        } ${cardCls}`}
                      >
                        <div className="space-y-3">
                          {/* Visual Header of Option Card */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
                                  revealed && isPicked
                                    ? 'bg-white/90 text-slate-900 shadow-xs'
                                    : `${visual.toneBg} ${visual.toneText}`
                                }`}
                              >
                                <ActionIcon className="w-5 h-5" />
                              </span>
                              <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider opacity-70">
                                  {visual.tag}
                                </div>
                                <div className="text-xs font-extrabold uppercase">
                                  Opsi {opt.id.toUpperCase()}
                                </div>
                              </div>
                            </div>

                            {revealed && (isPicked || isBest) && (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                                  opt.quality === 'sangat_tepat'
                                    ? 'bg-emerald-600 text-white'
                                    : opt.quality === 'tepat'
                                      ? 'bg-sky-600 text-white'
                                      : opt.quality === 'kurang_tepat'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-rose-600 text-white'
                                }`}
                              >
                                {HW_GO_QUALITY_LABELS[opt.quality]}
                              </span>
                            )}
                          </div>

                          {/* Option description */}
                          <p className="font-semibold text-sm sm:text-[15px] leading-snug">
                            {opt.label}
                          </p>
                        </div>

                        {/* Revealed Score & Synergy Footer */}
                        {revealed && (isPicked || isBest) && (
                          <div className="pt-2 border-t border-current/10 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                            <span>+{HW_GO_POINTS_BY_QUALITY[opt.quality]} poin</span>
                            {isPicked &&
                              hasSynergy &&
                              (opt.quality === 'sangat_tepat' || opt.quality === 'tepat') && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/25 text-amber-900 text-[11px]">
                                  <Sparkles className="w-3 h-3" />
                                  +20 Bonus {synergyItem?.name || 'Alat'}
                                </span>
                              )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Educational Evaluation Panel */}
              {chosenOption && (
                <div className="rounded-2xl bg-[#0B2336] text-white p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {chosenOption.quality === 'sangat_tepat' ||
                      chosenOption.quality === 'tepat' ? (
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-6 h-6" />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                          <XCircle className="w-6 h-6" />
                        </div>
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

                    {/* Visual Stat Impact Chips */}
                    <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 shrink-0">
                      {renderDeltaPill('Energi', chosenOption.energyDelta)}
                      {renderDeltaPill('Hidrasi', chosenOption.hydrationDelta)}
                      {renderDeltaPill('Keselamatan', chosenOption.safetyDelta)}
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
                    <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-400/30 text-xs text-rose-100">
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
                            ? 'Lanjut Adegan Berikutnya'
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
          <div className="relative overflow-hidden bg-[#072B24] p-7 sm:p-10 text-white text-center space-y-3">
            <img
              src={levelImage}
              alt={level.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-25"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#072B24]/80 via-[#0B3B31]/85 to-[#071D2E]/95" />
            <div className="relative z-10 space-y-3">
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
                petualanganmu di HW GO.
              </p>
              {summaryResult.savedLocallyOnly && (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400/20 border border-amber-300/30 text-amber-200 text-xs font-semibold">
                  <Info className="w-3.5 h-3.5" />
                  <span>Hasil tersimpan aman di perangkat ini sambil menunggu sinkronisasi cloud.</span>
                </div>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8 lg:p-10 space-y-8">
            {/* Key stats grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Skor Akhir', value: summaryResult.session.score.toLocaleString('id-ID'), icon: Trophy, tone: 'text-emerald-700', bg: 'bg-emerald-50' },
                { label: 'XP Diperoleh', value: `+${summaryResult.session.xpEarned}`, icon: Sparkles, tone: 'text-amber-600', bg: 'bg-amber-50' },
                { label: 'Keputusan Aman', value: `${summaryResult.session.safeCount}/${summaryResult.session.answers.length}`, icon: ShieldCheck, tone: 'text-sky-700', bg: 'bg-sky-50' },
                { label: 'Durasi', value: `${summaryResult.session.durationSeconds} dtk`, icon: Clock, tone: 'text-slate-700', bg: 'bg-slate-100' },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-center space-y-2"
                  >
                    <div className={`w-10 h-10 mx-auto rounded-xl ${stat.bg} ${stat.tone} flex items-center justify-center`}>
                      <Icon className="w-5 h-5" />
                    </div>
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
