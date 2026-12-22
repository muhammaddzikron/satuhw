import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  ExternalLink,
  Flag,
  HeartPulse,
  Lightbulb,
  Map as MapIcon,
  Ruler,
  ShieldPlus,
  Users,
  X,
} from 'lucide-react';
import { Materi } from '../../types';
import {
  SKILL_SCOUTING_ITEMS,
  SkillScoutingId,
  SkillScoutingItem,
} from '../../data/skillScoutingData';

interface SkillScoutingSectionProps {
  materiList: Materi[];
  searchQuery: string;
  onResetSearch?: () => void;
  onOpenMateriModal?: (item: Materi) => void;
}

const SKILL_ICON_MAP: Record<SkillScoutingId, React.ComponentType<{ size?: number; className?: string }>> = {
  'tali-temali': Anchor,
  'bahasa-isyarat': Flag,
  'baris-berbaris': Users,
  pemetaan: MapIcon,
  menaksir: Ruler,
  'pertolongan-pertama': HeartPulse,
  kompas: Compass,
  kesehatan: ShieldPlus,
};

function getCardinalDirection(deg: number): { label: string; abbr: string } {
  const normalized = ((deg % 360) + 360) % 360;
  if (normalized >= 337.5 || normalized < 22.5) return { label: 'Utara', abbr: 'U' };
  if (normalized < 67.5) return { label: 'Timur Laut', abbr: 'TL' };
  if (normalized < 112.5) return { label: 'Timur', abbr: 'T' };
  if (normalized < 157.5) return { label: 'Tenggara', abbr: 'TG' };
  if (normalized < 202.5) return { label: 'Selatan', abbr: 'S' };
  if (normalized < 247.5) return { label: 'Barat Daya', abbr: 'BD' };
  if (normalized < 292.5) return { label: 'Barat', abbr: 'B' };
  return { label: 'Barat Laut', abbr: 'BL' };
}

const CompassAzimuthSimulator: React.FC = () => {
  const [azimuth, setAzimuth] = useState<number>(65);
  const backAzimuth = azimuth < 180 ? azimuth + 180 : azimuth - 180;
  const forwardDir = getCardinalDirection(azimuth);
  const backDir = getCardinalDirection(backAzimuth);

  return (
    <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display font-bold text-sm sm:text-base text-slate-900">
            Simulator Kompas Bidik: Azimuth &amp; Back-Azimuth
          </h4>
          <p className="text-xs text-slate-600 mt-0.5">
            Geser sudut bidik untuk menghitung arah balik (back-azimuth) secara langsung.
          </p>
        </div>
        <span className="font-mono text-xs font-bold text-cyan-800 tabular-nums">
          {azimuth < 180 ? `${azimuth}° + 180° = ${backAzimuth}°` : `${azimuth}° − 180° = ${backAzimuth}°`}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        {/* Interactive Compass SVG */}
        <div className="md:col-span-5 flex justify-center">
          <svg
            viewBox="0 0 220 220"
            className="w-48 h-48 sm:w-52 sm:h-52 select-none"
            role="img"
            aria-label={`Diagram kompas menunjukkan azimuth ${azimuth} derajat arah ${forwardDir.label}`}
          >
            <circle cx="110" cy="110" r="98" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
            <circle cx="110" cy="110" r="80" fill="none" stroke="#e2e8f0" strokeWidth="1" strokeDasharray="3 3" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((tick) => {
              const rad = ((tick - 90) * Math.PI) / 180;
              const x1 = 110 + Math.cos(rad) * 84;
              const y1 = 110 + Math.sin(rad) * 84;
              const x2 = 110 + Math.cos(rad) * 94;
              const y2 = 110 + Math.sin(rad) * 94;
              return (
                <line
                  key={tick}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={tick % 90 === 0 ? '#0f172a' : '#94a3b8'}
                  strokeWidth={tick % 90 === 0 ? '2' : '1.2'}
                />
              );
            })}
            <text x="110" y="29" textAnchor="middle" className="fill-rose-600 text-[12px] font-bold">U</text>
            <text x="193" y="114" textAnchor="middle" className="fill-slate-700 text-[11px] font-bold">T</text>
            <text x="110" y="198" textAnchor="middle" className="fill-slate-700 text-[11px] font-bold">S</text>
            <text x="27" y="114" textAnchor="middle" className="fill-slate-700 text-[11px] font-bold">B</text>

            {/* Back-Azimuth dashed line */}
            <g transform={`rotate(${backAzimuth} 110 110)`}>
              <line x1="110" y1="110" x2="110" y2="38" stroke="#64748b" strokeWidth="2" strokeDasharray="4 3" />
              <circle cx="110" cy="38" r="3.5" fill="#64748b" />
            </g>

            {/* Forward Azimuth needle */}
            <g transform={`rotate(${azimuth} 110 110)`}>
              <line x1="110" y1="110" x2="110" y2="34" stroke="#0891b2" strokeWidth="3" strokeLinecap="round" />
              <polygon points="110,26 104,42 116,42" fill="#0891b2" />
            </g>
            <circle cx="110" cy="110" r="6" fill="#0f172a" />
            <circle cx="110" cy="110" r="2.5" fill="#ffffff" />
          </svg>
        </div>

        {/* Controls & Live Readout */}
        <div className="md:col-span-7 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <label htmlFor="azimuth-slider">Sudut Bidik (Azimuth)</label>
              <span className="font-mono font-bold text-cyan-800 tabular-nums">{azimuth}°</span>
            </div>
            <input
              id="azimuth-slider"
              type="range"
              min={0}
              max={359}
              value={azimuth}
              onChange={(e) => setAzimuth(Number(e.target.value))}
              className="w-full accent-cyan-700 cursor-pointer"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[0, 45, 90, 135, 180, 225, 270, 315].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAzimuth(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                    azimuth === preset
                      ? 'bg-cyan-700 text-white border-cyan-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-cyan-300'
                  }`}
                >
                  {preset}°
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <span className="text-[11px] font-semibold text-cyan-700 block">Azimuth (Maju)</span>
              <span className="text-lg font-mono font-bold text-slate-900 tabular-nums mt-0.5 block">
                {azimuth}° · {forwardDir.abbr}
              </span>
              <span className="text-[11px] text-slate-500">{forwardDir.label}</span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <span className="text-[11px] font-semibold text-slate-600 block">Back-Azimuth (Balik)</span>
              <span className="text-lg font-mono font-bold text-slate-900 tabular-nums mt-0.5 block">
                {backAzimuth}° · {backDir.abbr}
              </span>
              <span className="text-[11px] text-slate-500">{backDir.label}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const MenaksirTinggiCalculator: React.FC = () => {
  const [tinggiTongkat, setTinggiTongkat] = useState<number>(1.6);
  const [jarakKeTongkat, setJarakKeTongkat] = useState<number>(2);
  const [jarakKeObjek, setJarakKeObjek] = useState<number>(12);

  const safeJarakTongkat = Math.max(0.2, jarakKeTongkat);
  const estimasiTinggi = (jarakKeObjek / safeJarakTongkat) * tinggiTongkat;

  return (
    <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
      <div>
        <h4 className="font-display font-bold text-sm sm:text-base text-slate-900">
          Simulasi Menaksir Tinggi (Metode Segitiga Sebangun)
        </h4>
        <p className="text-xs text-slate-600 mt-0.5">
          Uji perhitungan menaksir tinggi pohon/tiang menggunakan tongkat pandu tanpa alat ukur baku.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <label htmlFor="calc-tongkat">Tinggi Tongkat</label>
            <span className="font-mono text-indigo-700 tabular-nums">{tinggiTongkat.toFixed(1)} m</span>
          </div>
          <input
            id="calc-tongkat"
            type="range"
            min={1.0}
            max={2.4}
            step={0.1}
            value={tinggiTongkat}
            onChange={(e) => setTinggiTongkat(Number(e.target.value))}
            className="w-full accent-indigo-700 cursor-pointer"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <label htmlFor="calc-jarak-tongkat">Jarak Mata ke Tongkat</label>
            <span className="font-mono text-indigo-700 tabular-nums">{jarakKeTongkat.toFixed(1)} m</span>
          </div>
          <input
            id="calc-jarak-tongkat"
            type="range"
            min={0.5}
            max={6}
            step={0.5}
            value={jarakKeTongkat}
            onChange={(e) => setJarakKeTongkat(Number(e.target.value))}
            className="w-full accent-indigo-700 cursor-pointer"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <label htmlFor="calc-jarak-objek">Jarak Mata ke Objek</label>
            <span className="font-mono text-indigo-700 tabular-nums">{jarakKeObjek} m</span>
          </div>
          <input
            id="calc-jarak-objek"
            type="range"
            min={4}
            max={40}
            step={1}
            value={jarakKeObjek}
            onChange={(e) => setJarakKeObjek(Number(e.target.value))}
            className="w-full accent-indigo-700 cursor-pointer"
          />
        </div>
      </div>

      <div className="bg-white border border-indigo-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="text-xs text-slate-600 font-mono">
          ({jarakKeObjek} m ÷ {safeJarakTongkat.toFixed(1)} m) × {tinggiTongkat.toFixed(1)} m
        </div>
        <div className="text-sm sm:text-base font-display font-bold text-indigo-900 tabular-nums">
          Perkiraan Tinggi Objek: {estimasiTinggi.toFixed(2)} meter
        </div>
      </div>
    </div>
  );
};

export const SkillScoutingSection: React.FC<SkillScoutingSectionProps> = ({
  materiList,
  searchQuery,
  onResetSearch,
  onOpenMateriModal,
}) => {
  const navigate = useNavigate();
  const [activeSkillId, setActiveSkillId] = useState<SkillScoutingId | null>(null);

  // Match official Materi records from Spreadsheet/live cache to each Skill Scouting topic
  const matchedMateriBySkill = useMemo(() => {
    const map: Partial<Record<SkillScoutingId, Materi>> = {};
    const validList = Array.isArray(materiList) ? materiList : [];
    SKILL_SCOUTING_ITEMS.forEach((skill) => {
      const found = validList.find((m) => {
        if (!m || !m.judul) return false;
        const hay = `${m.judul} ${m.konten || ''}`.toLowerCase();
        return skill.materiKeywords.some((kw) => hay.includes(kw.toLowerCase()));
      });
      if (found) {
        map[skill.id] = found;
      }
    });
    return map;
  }, [materiList]);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SKILL_SCOUTING_ITEMS;
    return SKILL_SCOUTING_ITEMS.filter((skill) => {
      const text = [
        skill.number,
        skill.title,
        skill.tagline,
        skill.description,
        skill.focusLabel,
        ...skill.learningObjectives,
        ...skill.subModules.map((s) => `${s.title} ${s.summary} ${s.points.join(' ')}`),
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [searchQuery]);

  const activeSkill: SkillScoutingItem | null = useMemo(
    () => (activeSkillId ? SKILL_SCOUTING_ITEMS.find((s) => s.id === activeSkillId) || null : null),
    [activeSkillId]
  );

  const handleOpenSkill = (skill: SkillScoutingItem) => {
    if (skill.routeTo) {
      navigate(skill.routeTo);
      return;
    }
    setActiveSkillId(skill.id);
  };

  // =========================================================================
  // DETAIL WORKSPACE VIEW FOR SELECTED SKILL SCOUTING MODULE
  // =========================================================================
  if (activeSkill) {
    const ActiveIcon = SKILL_ICON_MAP[activeSkill.id];
    const linkedMateri = matchedMateriBySkill[activeSkill.id];
    const driveUrl = linkedMateri?.driveUrl || activeSkill.defaultDriveUrl;

    return (
      <div className="space-y-5">
        {/* Top Navigation Bar & Quick Switcher */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setActiveSkillId(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Kembali ke 8 Menu Skill Scouting</span>
            </button>

            <div className="text-xs text-slate-500 font-medium">
              Skill Scouting <span aria-hidden="true">·</span> Teknik {activeSkill.number} dari 08
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {SKILL_SCOUTING_ITEMS.map((item) => {
              const isCurrent = item.id === activeSkill.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenSkill(item)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                    isCurrent
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-300 hover:bg-emerald-50/60'
                  }`}
                >
                  <span className="font-mono text-[11px] opacity-80">{item.number}</span>
                  <span>{item.shortTitle}</span>
                  {item.routeTo && <ExternalLink size={11} className="opacity-70" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Skill Header & Actions */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="flex items-start gap-4 min-w-0">
              <div
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border flex items-center justify-center shrink-0 ${activeSkill.accent.iconBg} ${activeSkill.accent.iconText}`}
              >
                <ActiveIcon size={24} />
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-semibold text-slate-500">
                  <span className={activeSkill.accent.numberText}>Teknik {activeSkill.number}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{activeSkill.tagline}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 leading-tight">
                  {activeSkill.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                  {activeSkill.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {driveUrl && (
                <a
                  href={driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <BookOpen size={15} />
                  <span>Buka Modul Resmi (Drive)</span>
                  <ExternalLink size={13} />
                </a>
              )}
              {linkedMateri && onOpenMateriModal && (
                <button
                  type="button"
                  onClick={() => onOpenMateriModal(linkedMateri)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Ringkasan Arsip</span>
                </button>
              )}
            </div>
          </div>

          {/* Learning Objectives */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-display font-bold text-slate-900">
              Tujuan Penguasaan Keterampilan
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {activeSkill.learningObjectives.map((obj, idx) => (
                <div
                  key={idx}
                  className="bg-slate-50/80 border border-slate-200/70 rounded-2xl p-3.5 flex items-start gap-2.5"
                >
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-700 leading-relaxed">{obj}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Field Tools for Kompas & Menaksir */}
          {activeSkill.id === 'kompas' && <CompassAzimuthSimulator />}
          {activeSkill.id === 'menaksir' && <MenaksirTinggiCalculator />}

          {/* Structured Sub-Modules */}
          <div className="space-y-3">
            <h3 className="text-sm font-display font-bold text-slate-900">
              Materi Pokok &amp; Panduan Praktik Lapangan
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {activeSkill.subModules.map((mod, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3 flex flex-col"
                >
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono font-bold text-slate-400">
                      Bagian 0{idx + 1}
                    </span>
                    <h4 className="font-display font-bold text-sm text-slate-900 leading-snug">
                      {mod.title}
                    </h4>
                    <p className="text-xs text-slate-500 leading-relaxed">{mod.summary}</p>
                  </div>
                  <ul className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-700 leading-relaxed">
                    {mod.points.map((pt, pIdx) => (
                      <li key={pIdx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-teal-600 shrink-0 mt-1.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Field Tips */}
          {activeSkill.fieldTips.length > 0 && (
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Lightbulb size={15} className="text-amber-700 shrink-0" />
                <span>Catatan Praktik &amp; Keselamatan Lapangan</span>
              </div>
              <ul className="space-y-1.5 text-xs text-amber-950/90 leading-relaxed pl-5 list-disc">
                {activeSkill.fieldTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN 8-TECHNIQUE SKILL SCOUTING MENU GRID
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-semibold text-emerald-700">
            Menu Skill Scouting <span aria-hidden="true">·</span> 8 Teknik Keterampilan Kepanduan
          </div>
          <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900 leading-tight">
            Keterampilan Dasar Pandu Hizbul Wathan
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Pilih salah satu dari 8 teknik keterampilan kepanduan di bawah ini untuk mempelajari panduan lapangan, simulasi praktik, modul resmi, atau membuka fitur interaktif Bahasa Isyarat.
          </p>
        </div>

        <Link
          to="/bahasa-isyarat"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
        >
          <Flag size={15} />
          <span>Langsung ke Bahasa Isyarat</span>
          <ArrowRight size={14} />
        </Link>
      </div>

      {/* Active Search Indicator */}
      {searchQuery.trim().length > 0 && (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-slate-700">
            Menampilkan <strong className="text-emerald-800 tabular-nums">{filteredSkills.length}</strong> dari 8 teknik Skill Scouting untuk{' '}
            <strong className="text-slate-900">&ldquo;{searchQuery.trim()}&rdquo;</strong>
          </div>
          {onResetSearch && (
            <button
              type="button"
              onClick={onResetSearch}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100/70 font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <X size={13} />
              <span>Reset Pencarian</span>
            </button>
          )}
        </div>
      )}

      {/* 8 Skill Scouting Cards Grid */}
      {filteredSkills.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {filteredSkills.map((skill) => {
            const Icon = SKILL_ICON_MAP[skill.id];
            const linkedMateri = matchedMateriBySkill[skill.id];
            const driveUrl = linkedMateri?.driveUrl || skill.defaultDriveUrl;
            const isDirectRoute = Boolean(skill.routeTo);

            return (
              <article
                key={skill.id}
                onClick={() => handleOpenSkill(skill)}
                className={`bg-white rounded-2xl p-5 border border-slate-200/80 ${skill.accent.hoverBorder} hover:shadow-md transition-all group flex flex-col justify-between gap-4 cursor-pointer`}
              >
                <div className="space-y-3.5">
                  {/* Top Row: Icon + Editorial Index */}
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${skill.accent.iconBg} ${skill.accent.iconText}`}
                    >
                      <Icon size={20} />
                    </div>
                    <span className={`font-mono text-sm font-bold tabular-nums ${skill.accent.numberText}`}>
                      {skill.number}
                    </span>
                  </div>

                  {/* Title & Clean Unboxed Metadata */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      <span>{skill.focusLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{isDirectRoute ? 'Menu Interaktif' : 'Panduan & Modul'}</span>
                    </div>
                    <h3 className="font-display font-bold text-slate-900 text-base leading-snug group-hover:text-emerald-700 transition-colors">
                      {skill.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {skill.description}
                    </p>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  {isDirectRoute ? (
                    <>
                      <a
                        href={driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[11px] font-semibold text-slate-500 hover:text-teal-700 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        title="Buka folder modul Google Drive Bahasa Isyarat"
                      >
                        <span>Modul Drive</span>
                        <ExternalLink size={11} />
                      </a>
                      <Link
                        to={skill.routeTo!}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{skill.routeButtonLabel || 'Buka Menu'}</span>
                        <ArrowRight size={13} />
                      </Link>
                    </>
                  ) : (
                    <>
                      <a
                        href={driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[11px] font-semibold text-slate-500 hover:text-emerald-700 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        title={`Buka modul resmi ${skill.title} di Google Drive`}
                      >
                        <span>Modul PDF</span>
                        <ExternalLink size={11} />
                      </a>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenSkill(skill);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] bg-emerald-50 text-emerald-800 group-hover:bg-emerald-700 group-hover:text-white border border-emerald-200/80 group-hover:border-emerald-700 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Pelajari</span>
                        <ArrowRight size={13} />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 py-14 px-6 text-center space-y-3">
          <Compass size={32} className="mx-auto text-slate-300" />
          <div className="space-y-1">
            <h4 className="font-display font-bold text-sm text-slate-800">
              Teknik Skill Scouting Tidak Ditemukan
            </h4>
            <p className="text-xs text-slate-500">
              Coba kata kunci lain seperti Tali-temali, Bahasa Isyarat, PBB, Pemetaan, Menaksir, PP, Kompas, atau Kesehatan.
            </p>
          </div>
          {onResetSearch && (
            <button
              type="button"
              onClick={onResetSearch}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              Tampilkan Semua 8 Teknik
            </button>
          )}
        </div>
      )}
    </div>
  );
};
