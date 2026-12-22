import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Hammer,
  Info,
  Layers,
  Link2,
  Maximize2,
  Repeat,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BASIC_CONCEPTS,
  JERAT_LESSONS,
  JERAT_VS_FIXED_COMPARISON,
  ROPE_CARE_STEPS,
  ROPE_CONSTRUCTIONS,
  ROPE_MATERIALS,
  ROPE_PARTS,
  SAFETY_DISCLAIMER,
  TALI_TEMALI_INTRO,
  TALI_TEMALI_REFERENCES,
} from '../../../data/taliTemali/foundationsAndRopesData';
import { KNOTS_CATALOG } from '../../../data/taliTemali/knotsCatalogData';
import {
  LASHINGS_CATALOG,
  PIONEERING_PROJECTS,
} from '../../../data/taliTemali/lashingsAndPioneeringData';
import {
  DifficultyLevel,
  KnotCatalogItem,
  LashingCatalogItem,
  PioneeringProjectItem,
  TaliCategoryId,
} from '../../../data/taliTemali/types';
import {
  BasicConceptIllustration,
  JeratIllustration,
  RopeAnatomyIllustration,
  RopeCareIllustration,
  RopeConstructionIllustration,
  RopeMaterialIllustration,
} from './RopeSvgPrimitives';
import { KnotStepIllustration } from './KnotTechnicalIllustrations';
import {
  LashingStageIllustration,
  PioneeringIllustration,
} from './LashingAndPioneeringIllustrations';

interface LightboxPayload {
  title: string;
  subtitle?: string;
  caption?: string;
  renderGraphic: () => React.ReactNode;
}

const CATEGORY_TABS: Array<{
  id: TaliCategoryId;
  num: string;
  label: string;
  shortLabel: string;
  countLabel?: string;
}> = [
  { id: 'pengertian', num: '01', label: 'Pengertian Dasar', shortLabel: 'Pengertian' },
  { id: 'jenis-bagian', num: '02', label: 'Jenis & Bagian Tali', shortLabel: 'Jenis Tali' },
  { id: 'simpul-dasar', num: '03', label: 'Simpul Dasar', shortLabel: 'Simpul Dasar', countLabel: '10' },
  { id: 'simpul-lanjutan', num: '04', label: 'Simpul Lanjutan', shortLabel: 'Simpul Lanjutan', countLabel: '10' },
  { id: 'ikatan', num: '05', label: 'Ikatan', shortLabel: 'Ikatan', countLabel: '6' },
  { id: 'jerat', num: '06', label: 'Jerat', shortLabel: 'Jerat', countLabel: '5' },
  { id: 'pionering', num: '07', label: 'Pionering', shortLabel: 'Pionering', countLabel: '10' },
  { id: 'perawatan-keselamatan', num: '08', label: 'Perawatan & Keselamatan', shortLabel: 'Perawatan' },
];

const getDifficultyTextClass = (level: DifficultyLevel): string => {
  switch (level) {
    case 'Dasar':
      return 'text-emerald-700';
    case 'Menengah':
      return 'text-sky-700';
    case 'Lanjutan':
      return 'text-amber-700';
  }
};

export const TaliTemaliCurriculumModule: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TaliCategoryId>('pengertian');

  // Sub-filters & detail selections
  const [ropeOriginFilter, setRopeOriginFilter] = useState<'Semua' | 'Serat Alami' | 'Serat Sintetis'>('Semua');
  const [knotSearch, setKnotSearch] = useState('');
  const [knotDifficulty, setKnotDifficulty] = useState<'Semua' | DifficultyLevel>('Semua');
  const [selectedKnotId, setSelectedKnotId] = useState<string | null>(null);
  const [selectedLashingId, setSelectedLashingId] = useState<string | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [pioneeringDifficulty, setPioneeringDifficulty] = useState<'Semua' | DifficultyLevel>('Semua');

  // Lightbox Zoom Modal state
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);
  const [zoomScale, setZoomScale] = useState<1 | 1.4 | 1.8>(1);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const openLightbox = (payload: LightboxPayload) => {
    setZoomScale(1);
    setLightbox(payload);
  };

  const handleSelectTab = (tabId: TaliCategoryId) => {
    setActiveTab(tabId);
    setSelectedKnotId(null);
    setSelectedLashingId(null);
    setSelectedProjectId(null);
    setKnotSearch('');
    setKnotDifficulty('Semua');
  };

  // Filtered Rope Materials
  const filteredRopeMaterials = useMemo(() => {
    if (ropeOriginFilter === 'Semua') return ROPE_MATERIALS;
    return ROPE_MATERIALS.filter((m) => m.origin === ropeOriginFilter);
  }, [ropeOriginFilter]);

  // Filtered Knots for current tab (simpul-dasar or simpul-lanjutan)
  const categoryKnots = useMemo(() => {
    if (activeTab !== 'simpul-dasar' && activeTab !== 'simpul-lanjutan') return [];
    const base = KNOTS_CATALOG.filter((k) => k.category === activeTab);
    return base.filter((k) => {
      const matchDiff = knotDifficulty === 'Semua' || k.difficulty === knotDifficulty;
      const q = knotSearch.trim().toLowerCase();
      const matchQuery =
        !q ||
        k.name.toLowerCase().includes(q) ||
        k.internationalName.toLowerCase().includes(q) ||
        k.primaryFunction.toLowerCase().includes(q);
      return matchDiff && matchQuery;
    });
  }, [activeTab, knotDifficulty, knotSearch]);

  const allCategoryKnots = useMemo(() => {
    if (activeTab !== 'simpul-dasar' && activeTab !== 'simpul-lanjutan') return [];
    return KNOTS_CATALOG.filter((k) => k.category === activeTab);
  }, [activeTab]);

  const selectedKnot: KnotCatalogItem | null = useMemo(
    () => (selectedKnotId ? KNOTS_CATALOG.find((k) => k.id === selectedKnotId) ?? null : null),
    [selectedKnotId]
  );

  const selectedLashing: LashingCatalogItem | null = useMemo(
    () => (selectedLashingId ? LASHINGS_CATALOG.find((l) => l.id === selectedLashingId) ?? null : null),
    [selectedLashingId]
  );

  const filteredProjects = useMemo(() => {
    if (pioneeringDifficulty === 'Semua') return PIONEERING_PROJECTS;
    return PIONEERING_PROJECTS.filter((p) => p.difficulty === pioneeringDifficulty);
  }, [pioneeringDifficulty]);

  const selectedProject: PioneeringProjectItem | null = useMemo(
    () => (selectedProjectId ? PIONEERING_PROJECTS.find((p) => p.id === selectedProjectId) ?? null : null),
    [selectedProjectId]
  );

  const openKnotDetail = (knot: KnotCatalogItem) => {
    setSelectedKnotId(knot.id);
  };

  const openLashingDetail = (lashing: LashingCatalogItem) => {
    setSelectedLashingId(lashing.id);
  };

  // ===========================================================================
  // REUSABLE ZOOMABLE DIAGRAM FRAME (CLEAN & UNOBSTRUCTED)
  // ===========================================================================
  const DiagramFrame: React.FC<{
    aspectClass?: string;
    title: string;
    subtitle?: string;
    caption?: string;
    renderGraphic: () => React.ReactNode;
  }> = ({ aspectClass = 'aspect-[16/10]', title, subtitle, caption, renderGraphic }) => (
    <div className="relative group rounded-2xl overflow-hidden border border-stone-200/80 bg-[#FCFBF7]">
      <div
        role="button"
        tabIndex={0}
        onClick={() => openLightbox({ title, subtitle, caption, renderGraphic })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLightbox({ title, subtitle, caption, renderGraphic });
          }
        }}
        className={`w-full ${aspectClass} cursor-zoom-in block focus:outline-none focus:ring-2 focus:ring-emerald-600/50`}
        aria-label={`Perbesar ilustrasi ${title}`}
      >
        {renderGraphic()}
      </div>
      <button
        type="button"
        onClick={() => openLightbox({ title, subtitle, caption, renderGraphic })}
        className="absolute bottom-2 right-2 w-7 h-7 inline-flex items-center justify-center rounded-lg bg-white/85 hover:bg-emerald-700 text-slate-600 hover:text-white border border-stone-200/90 opacity-75 group-hover:opacity-100 shadow-2xs transition-all cursor-pointer"
        title="Perbesar gambar"
        aria-label={`Perbesar gambar ${title}`}
      >
        <Maximize2 size={12} />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* ===================================================================== */}
      {/* 1. PENDAHULUAN TALI TEMALI                                          */}
      {/* ===================================================================== */}
      <section className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-sky-50/60 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="text-xs font-bold text-emerald-700">
              Kurikulum Lengkap <span aria-hidden="true">·</span> 8 Bagian Materi <span aria-hidden="true">·</span> 20 Simpul, 6 Ikatan &amp; 10 Pionering
            </div>
            <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900 leading-snug">
              {TALI_TEMALI_INTRO.title}
            </h3>
            {TALI_TEMALI_INTRO.paragraphs.map((p, idx) => (
              <p key={idx} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {p}
              </p>
            ))}
          </div>

          <div className="bg-white/90 border border-slate-200/80 rounded-2xl p-3.5 sm:p-4 lg:w-80 shrink-0 space-y-2">
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles size={14} className="text-emerald-600" />
              <span>Nilai yang Dilatih</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
              {TALI_TEMALI_INTRO.values.map((val, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>{val}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Diagram Color Legend */}
        <div className="pt-3 border-t border-emerald-200/60 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-600">
          <span className="font-bold text-slate-800">Panduan Warna Diagram Teknis:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-2 rounded-full bg-red-600 inline-block" />
            <span>Tali Merah (Ujung Kerja / Lilitan Utama)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-2 rounded-full bg-blue-600 inline-block" />
            <span>Tali Biru (Tali Kedua / Pengunci &amp; Frapping)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-2 rounded-full bg-amber-800 inline-block" />
            <span>Tongkat / Bambu Alami</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="font-bold text-teal-700">⇢</span>
            <span>Panah Arah Gerakan Tali</span>
          </span>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. 8-CATEGORY CURRICULUM NAVIGATION                                   */}
      {/* ===================================================================== */}
      <nav aria-label="Kategori Materi Tali Temali" className="space-y-2">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CATEGORY_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isActive
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                    : 'bg-slate-50/90 hover:bg-emerald-50/70 text-slate-700 border-slate-200/90 hover:border-emerald-300'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-mono font-bold tabular-nums ${
                      isActive ? 'text-emerald-200' : 'text-slate-400'
                    }`}
                  >
                    Bagian {tab.num}
                  </div>
                  <div className="text-xs font-bold truncate">{tab.label}</div>
                </div>
                {tab.countLabel && (
                  <span
                    className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                      isActive ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    {tab.countLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* ===================================================================== */}
      {/* TAB 1: PENGERTIAN DASAR                                               */}
      {/* ===================================================================== */}
      {activeTab === 'pengertian' && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
              Empat Pengertian Dasar Tali Temali
            </h4>
            <p className="text-xs sm:text-sm text-slate-600">
              Pahami perbedaan mendasar antara Tali, Simpul, Ikatan, dan Jerat sebelum memulai praktik di lapangan. Klik gambar mana saja untuk memperbesar detail.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {BASIC_CONCEPTS.map((concept) => (
              <article
                key={concept.id}
                className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col gap-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-bold text-emerald-700">
                    Bagian {concept.code} <span aria-hidden="true">·</span> {concept.englishName}
                  </div>
                  <h5 className="text-base font-display font-bold text-slate-900">
                    {concept.code}. {concept.title} ({concept.englishName})
                  </h5>
                </div>

                <DiagramFrame
                  title={`${concept.title} (${concept.englishName})`}
                  subtitle={`Pengertian Dasar ${concept.code}`}
                  caption={concept.illustrationCaption}
                  renderGraphic={() => <BasicConceptIllustration conceptId={concept.id} />}
                />

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {concept.definition}
                </p>

                <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 space-y-2">
                  <div className="text-[11px] font-bold text-slate-800">Contoh Penerapan:</div>
                  <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    {concept.examples.map((ex, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                        <span>{ex}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-auto pt-2 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-900">Inti Pemahaman: </strong>
                  {concept.keyTakeaway}
                </div>
              </article>
            ))}
          </div>

          {/* Comparison Table: Jerat vs Simpul Lingkar Tetap */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="space-y-1">
              <div className="text-xs font-bold text-sky-700">Perbandingan Penting</div>
              <h5 className="text-sm sm:text-base font-display font-bold text-slate-900">
                {JERAT_VS_FIXED_COMPARISON.title}
              </h5>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <th className="py-2.5 px-3 font-bold">Aspek</th>
                    <th className="py-2.5 px-3 font-bold text-amber-800">Jerat (Lingkaran Dapat Disesuaikan)</th>
                    <th className="py-2.5 px-3 font-bold text-emerald-800">Simpul Lingkar Tetap (Fixed Loop)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {JERAT_VS_FIXED_COMPARISON.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-bold text-slate-900 align-top whitespace-nowrap">
                        {row.aspect}
                      </td>
                      <td className="py-2.5 px-3 align-top leading-relaxed">{row.adjustable}</td>
                      <td className="py-2.5 px-3 align-top leading-relaxed">{row.fixed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: JENIS DAN BAGIAN TALI                                          */}
      {/* ===================================================================== */}
      {activeTab === 'jenis-bagian' && (
        <div className="space-y-8">
          {/* 2A. 8 Jenis Bahan Tali */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-emerald-700">8 Jenis Bahan Tali Kepanduan</div>
                <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
                  Mengenal Tali Serat Alami dan Serat Sintetis
                </h4>
              </div>

              <div className="flex items-center gap-1.5">
                {(['Semua', 'Serat Alami', 'Serat Sintetis'] as const).map((origin) => (
                  <button
                    key={origin}
                    type="button"
                    onClick={() => setRopeOriginFilter(origin)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      ropeOriginFilter === origin
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    {origin}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRopeMaterials.map((mat) => (
                <article
                  key={mat.id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5 flex flex-col"
                >
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-bold text-slate-500">
                      <span className={mat.origin === 'Serat Alami' ? 'text-amber-700' : 'text-sky-700'}>
                        {mat.origin}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{mat.englishName}</span>
                    </div>
                    <h5 className="text-sm sm:text-base font-display font-bold text-slate-900">
                      {mat.name}
                    </h5>
                  </div>

                  <DiagramFrame
                    aspectClass="aspect-[16/8]"
                    title={mat.name}
                    subtitle={`${mat.origin} · ${mat.englishName}`}
                    caption={mat.characteristics}
                    renderGraphic={() => <RopeMaterialIllustration materialId={mat.id} />}
                  />

                  <p className="text-xs text-slate-700 leading-relaxed">{mat.characteristics}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-xl p-3 space-y-1.5">
                      <div className="font-bold text-emerald-900">Kelebihan</div>
                      <ul className="space-y-1 text-emerald-950/90 list-disc pl-4 leading-relaxed">
                        {mat.pros.map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 space-y-1.5">
                      <div className="font-bold text-amber-900">Kekurangan</div>
                      <ul className="space-y-1 text-amber-950/90 list-disc pl-4 leading-relaxed">
                        {mat.cons.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-auto pt-2.5 border-t border-slate-100 text-xs text-slate-700">
                    <span className="font-bold text-slate-900">Kegunaan: </span>
                    {mat.uses.join(' · ')}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 2B. 3 Jenis Konstruksi Tali */}
          <section className="space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-bold text-sky-700">Struktur Anyaman &amp; Pilinan</div>
              <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
                Tiga Jenis Konstruksi Tali
              </h4>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {ROPE_CONSTRUCTIONS.map((cons) => (
                <article
                  key={cons.id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5 flex flex-col"
                >
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-bold text-sky-700">{cons.englishName}</div>
                    <h5 className="text-sm sm:text-base font-display font-bold text-slate-900">
                      {cons.name}
                    </h5>
                  </div>

                  <DiagramFrame
                    aspectClass="aspect-[16/9]"
                    title={cons.name}
                    subtitle={cons.englishName}
                    caption={cons.description}
                    renderGraphic={() => <RopeConstructionIllustration constructionId={cons.id} />}
                  />

                  <p className="text-xs text-slate-700 leading-relaxed">{cons.description}</p>

                  <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    {cons.strengths.map((st, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 size={13} className="text-sky-600 shrink-0 mt-0.5" />
                        <span>{st}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-2.5 border-t border-slate-100 text-xs text-slate-600">
                    <strong className="text-slate-900">Pemakaian Umum: </strong>
                    {cons.typicalUse}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 2C. 5 Bagian Tali Berlabel */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-6 space-y-5">
            <div className="space-y-1">
              <div className="text-xs font-bold text-emerald-700">Anatomi Tali Kepanduan</div>
              <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
                Lima Bagian Utama Tali (Berlabel)
              </h4>
              <p className="text-xs sm:text-sm text-slate-600">
                Menguasai lima istilah bagian tali memudahkan anggota Hizbul Wathan membaca petunjuk pembuatan simpul dengan tepat.
              </p>
            </div>

            <DiagramFrame
              aspectClass="aspect-[16/8]"
              title="Diagram Anatomi 5 Bagian Utama Tali"
              subtitle="Working End · Standing Part · Bight · Loop · Turn"
              caption="Lima bagian utama tali yang menjadi dasar seluruh instruksi pembuatan simpul dan ikatan."
              renderGraphic={() => <RopeAnatomyIllustration />}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {ROPE_PARTS.map((part) => (
                <div
                  key={part.id}
                  className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {part.marker}
                    </span>
                    <div className="text-xs font-bold text-slate-900 leading-tight">
                      {part.label}
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-700">{part.englishName}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{part.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3 & 4: SIMPUL DASAR (10) & SIMPUL LANJUTAN (10)                   */}
      {/* ===================================================================== */}
      {(activeTab === 'simpul-dasar' || activeTab === 'simpul-lanjutan') && (
        <div className="space-y-5">
          {selectedKnot ? (
            // -----------------------------------------------------------------
            // DETAIL TUTORIAL SIMPUL — POSTER VERTIKAL SEDERHANA & MUDAH DIPAHAMI
            // -----------------------------------------------------------------
            (() => {
              const idxInCategory = allCategoryKnots.findIndex((k) => k.id === selectedKnot.id);
              const prevKnot = idxInCategory > 0 ? allCategoryKnots[idxInCategory - 1] : null;
              const nextKnot =
                idxInCategory >= 0 && idxInCategory < allCategoryKnots.length - 1
                  ? allCategoryKnots[idxInCategory + 1]
                  : null;

              return (
                <div className="space-y-4">
                  {/* Top Bar: Back + Prev/Next Knot */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedKnotId(null)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ArrowLeft size={14} />
                      <span>
                        Kembali ke{' '}
                        {activeTab === 'simpul-dasar' ? 'Simpul Dasar' : 'Simpul Lanjutan'}
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      {prevKnot && (
                        <button
                          type="button"
                          onClick={() => openKnotDetail(prevKnot)}
                          className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <ChevronLeft size={14} />
                          <span className="hidden sm:inline">{prevKnot.name}</span>
                          <span className="sm:hidden">Sebelumnya</span>
                        </button>
                      )}
                      {nextKnot && (
                        <button
                          type="button"
                          onClick={() => openKnotDetail(nextKnot)}
                          className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-900 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <span className="hidden sm:inline">{nextKnot.name}</span>
                          <span className="sm:hidden">Berikutnya</span>
                          <ChevronRight size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clean Printable-Style Step-by-Step Poster Sheet */}
                  <article className="max-w-3xl mx-auto bg-white rounded-3xl border border-stone-200/90 shadow-xs px-4 py-6 sm:px-8 sm:py-8 space-y-6">
                    {/* Centered Poster Title Header */}
                    <header className="text-center space-y-2.5 pb-2">
                      <h4 className="text-2xl sm:text-3xl font-display font-extrabold tracking-wide text-slate-900 uppercase">
                        {selectedKnot.name}
                      </h4>
                      <div className="flex items-center justify-center gap-3 max-w-[240px] mx-auto">
                        <span className="h-px flex-1 bg-slate-300" />
                        <Anchor size={16} className="text-slate-700 shrink-0" />
                        <span className="h-px flex-1 bg-slate-300" />
                      </div>
                      <p className="text-xs font-semibold text-slate-500">
                        <span>{selectedKnot.internationalName}</span>
                        <span aria-hidden="true"> · </span>
                        <span className={getDifficultyTextClass(selectedKnot.difficulty)}>
                          Tingkat {selectedKnot.difficulty}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{selectedKnot.steps.length} Langkah</span>
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
                          <span>Tali Merah: ujung yang digerakkan</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                          <span>Tali Biru: bagian penahan</span>
                        </span>
                      </div>
                    </header>

                    {/* Sequential Vertical Steps (1, 2, 3, ...) */}
                    <ol className="divide-y divide-stone-100">
                      {selectedKnot.steps.map((st) => (
                        <li
                          key={st.stepNumber}
                          className="py-5 first:pt-2 last:pb-2 grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-center"
                        >
                          {/* Left: Bold Red Number + Crisp Illustration */}
                          <div className="sm:col-span-5 flex items-start gap-2.5 sm:gap-3">
                            <span className="text-xl sm:text-2xl font-display font-extrabold text-red-600 tabular-nums leading-none pt-1.5 w-7 shrink-0 text-right">
                              {st.stepNumber}.
                            </span>
                            <div className="flex-1 min-w-0">
                              <DiagramFrame
                                title={`${selectedKnot.name} — Langkah ${st.stepNumber}`}
                                subtitle={st.title}
                                caption={st.instruction}
                                renderGraphic={() => (
                                  <KnotStepIllustration
                                    knotId={selectedKnot.id}
                                    step={st.stepNumber}
                                  />
                                )}
                              />
                            </div>
                          </div>

                          {/* Right: Clear Langkah Heading + Simple Bullet Instruction */}
                          <div className="sm:col-span-7 space-y-2 pl-9 sm:pl-0">
                            <div>
                              <h5 className="text-base sm:text-lg font-display font-bold text-slate-900 leading-snug">
                                Langkah {st.stepNumber}
                              </h5>
                              <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                                {st.title}
                              </p>
                            </div>
                            <ul className="space-y-1.5 text-sm text-slate-700 leading-relaxed list-disc pl-4 marker:text-slate-400">
                              <li>{st.instruction}</li>
                              {st.tip && (
                                <li className="text-xs sm:text-sm text-slate-600">
                                  <span className="font-semibold text-amber-800">Tips: </span>
                                  {st.tip}
                                </li>
                              )}
                            </ul>
                          </div>
                        </li>
                      ))}
                    </ol>

                    {/* Bottom 2-Column Summary Box (Fungsi | Kelebihan & Cek Kerapian) */}
                    <footer className="rounded-2xl border border-sky-300/80 bg-sky-50/70 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-0 sm:divide-x sm:divide-sky-200">
                      <div className="sm:pr-5 space-y-2">
                        <div className="flex items-center gap-2 text-xs sm:text-sm font-display font-extrabold tracking-wide text-slate-900 uppercase">
                          <Anchor size={16} className="text-sky-800 shrink-0" />
                          <span>Fungsi</span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          {selectedKnot.definition}
                        </p>
                        <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4 marker:text-sky-600 leading-relaxed">
                          {selectedKnot.examples.slice(0, 3).map((ex, i) => (
                            <li key={i}>{ex}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="sm:pl-5 space-y-2">
                        <div className="text-xs sm:text-sm font-display font-extrabold tracking-wide text-slate-900 uppercase">
                          Kelebihan &amp; Cek Kerapian
                        </div>
                        <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 list-disc pl-4 marker:text-emerald-600 leading-relaxed">
                          {selectedKnot.checkPoints.map((cp, i) => (
                            <li key={i}>{cp}</li>
                          ))}
                        </ul>
                      </div>
                    </footer>
                  </article>
                </div>
              );
            })()
          ) : (
            // -----------------------------------------------------------------
            // CATALOG GRID OF 10 KNOTS (SIMPUL DASAR OR SIMPUL LANJUTAN)
            // -----------------------------------------------------------------
            <div className="space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-emerald-700">
                    {activeTab === 'simpul-dasar'
                      ? 'Katalog 10 Simpul Dasar Wajib'
                      : 'Katalog 10 Simpul Lanjutan & Lapangan'}
                  </div>
                  <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
                    {activeTab === 'simpul-dasar'
                      ? 'Simpul Dasar Kepanduan Hizbul Wathan'
                      : 'Simpul Lanjutan untuk Perkemahan & Pionering'}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Pilih simpul di bawah untuk membuka panduan langkah demi langkah yang ringkas dan mudah diikuti.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      value={knotSearch}
                      onChange={(e) => setKnotSearch(e.target.value)}
                      placeholder="Cari nama simpul..."
                      className="w-full sm:w-52 min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {(['Semua', 'Dasar', 'Menengah', 'Lanjutan'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setKnotDifficulty(lvl)}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          knotDifficulty === lvl
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {categoryKnots.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categoryKnots.map((knot, idx) => (
                    <article
                      key={knot.id}
                      className="bg-white border border-slate-200/90 hover:border-emerald-400 rounded-2xl p-4 flex flex-col gap-3 transition-colors"
                    >
                      <DiagramFrame
                        title={knot.name}
                        subtitle={knot.internationalName}
                        caption={knot.primaryFunction}
                        renderGraphic={() => (
                          <KnotStepIllustration knotId={knot.id} step="final" />
                        )}
                      />

                      <div className="space-y-1 flex-1">
                        <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          <span className="font-mono font-bold text-slate-400">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span className={`font-bold ${getDifficultyTextClass(knot.difficulty)}`}>
                            {knot.difficulty}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{knot.steps.length} Langkah</span>
                        </div>

                        <h5 className="text-base font-display font-bold text-slate-900 leading-snug">
                          {knot.name}
                        </h5>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {knot.primaryFunction}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => openKnotDetail(knot)}
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>Pelajari {knot.steps.length} Langkah</span>
                        <ArrowRight size={14} />
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-800">
                    Tidak ada simpul yang cocok dengan pencarian Anda.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setKnotSearch('');
                      setKnotDifficulty('Semua');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: IKATAN (6 JENIS IKATAN PIONERING)                              */}
      {/* ===================================================================== */}
      {activeTab === 'ikatan' && (
        <div className="space-y-5">
          {selectedLashing ? (
            (() => {
              const lashingIdx = LASHINGS_CATALOG.findIndex((l) => l.id === selectedLashing.id);
              const prevLashing = lashingIdx > 0 ? LASHINGS_CATALOG[lashingIdx - 1] : null;
              const nextLashing =
                lashingIdx >= 0 && lashingIdx < LASHINGS_CATALOG.length - 1
                  ? LASHINGS_CATALOG[lashingIdx + 1]
                  : null;

              return (
                <div className="space-y-4">
                  {/* Top Bar: Back + Prev/Next Lashing */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedLashingId(null)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ArrowLeft size={14} />
                      <span>Kembali ke 6 Jenis Ikatan</span>
                    </button>

                    <div className="flex items-center gap-2">
                      {prevLashing && (
                        <button
                          type="button"
                          onClick={() => openLashingDetail(prevLashing)}
                          className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <ChevronLeft size={14} />
                          <span className="hidden sm:inline">{prevLashing.name}</span>
                          <span className="sm:hidden">Sebelumnya</span>
                        </button>
                      )}
                      {nextLashing && (
                        <button
                          type="button"
                          onClick={() => openLashingDetail(nextLashing)}
                          className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-900 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <span className="hidden sm:inline">{nextLashing.name}</span>
                          <span className="sm:hidden">Berikutnya</span>
                          <ChevronRight size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clean Printable-Style 6-Step Lashing Poster */}
                  <article className="max-w-3xl mx-auto bg-white rounded-3xl border border-stone-200/90 shadow-xs px-4 py-6 sm:px-8 sm:py-8 space-y-6">
                    <header className="text-center space-y-2.5 pb-2">
                      <h4 className="text-2xl sm:text-3xl font-display font-extrabold tracking-wide text-slate-900 uppercase">
                        {selectedLashing.name}
                      </h4>
                      <div className="flex items-center justify-center gap-3 max-w-[240px] mx-auto">
                        <span className="h-px flex-1 bg-slate-300" />
                        <Link2 size={16} className="text-slate-700 shrink-0" />
                        <span className="h-px flex-1 bg-slate-300" />
                      </div>
                      <p className="text-xs font-semibold text-slate-500">
                        <span>{selectedLashing.internationalName}</span>
                        <span aria-hidden="true"> · </span>
                        <span className={getDifficultyTextClass(selectedLashing.difficulty)}>
                          Tingkat {selectedLashing.difficulty}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {selectedLashing.usesFrapping ? 'Memakai Frapping' : 'Tanpa Frapping'}
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
                          <span>Merah: lilitan utama (wrapping)</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                          <span>Biru: simpul pembuka, frapping &amp; penutup</span>
                        </span>
                      </div>
                    </header>

                    {/* Sequential Vertical Steps (1 to 6) */}
                    <ol className="divide-y divide-stone-100">
                      {selectedLashing.stages.map((st, idx) => (
                        <li
                          key={st.stageKey}
                          className="py-5 first:pt-2 last:pb-2 grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-center"
                        >
                          <div className="sm:col-span-5 flex items-start gap-2.5 sm:gap-3">
                            <span className="text-xl sm:text-2xl font-display font-extrabold text-red-600 tabular-nums leading-none pt-1.5 w-7 shrink-0 text-right">
                              {idx + 1}.
                            </span>
                            <div className="flex-1 min-w-0">
                              <DiagramFrame
                                title={`${selectedLashing.name} — ${st.stageLabel}`}
                                subtitle={st.title}
                                caption={st.description}
                                renderGraphic={() => (
                                  <LashingStageIllustration
                                    lashingId={selectedLashing.id}
                                    stage={st.stageKey}
                                  />
                                )}
                              />
                            </div>
                          </div>

                          <div className="sm:col-span-7 space-y-2 pl-9 sm:pl-0">
                            <div>
                              <h5 className="text-base sm:text-lg font-display font-bold text-slate-900 leading-snug">
                                Langkah {idx + 1}
                              </h5>
                              <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                                {st.title}
                              </p>
                            </div>
                            <ul className="space-y-1.5 text-sm text-slate-700 leading-relaxed list-disc pl-4 marker:text-slate-400">
                              <li>{st.description}</li>
                            </ul>
                          </div>
                        </li>
                      ))}
                    </ol>

                    {/* Bottom 2-Column Summary Box */}
                    <footer className="rounded-2xl border border-sky-300/80 bg-sky-50/70 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-0 sm:divide-x sm:divide-sky-200">
                      <div className="sm:pr-5 space-y-2">
                        <div className="flex items-center gap-2 text-xs sm:text-sm font-display font-extrabold tracking-wide text-slate-900 uppercase">
                          <Link2 size={16} className="text-sky-800 shrink-0" />
                          <span>Fungsi &amp; Pengunci</span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          {selectedLashing.primaryFunction}
                        </p>
                        <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4 marker:text-sky-600 leading-relaxed">
                          <li>
                            <strong>Pembuka:</strong> {selectedLashing.openingKnot}
                          </li>
                          <li>
                            <strong>Penutup:</strong> {selectedLashing.closingKnot}
                          </li>
                          {selectedLashing.examples.slice(0, 2).map((ex, i) => (
                            <li key={i}>{ex}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="sm:pl-5 space-y-2">
                        <div className="text-xs sm:text-sm font-display font-extrabold tracking-wide text-slate-900 uppercase">
                          Hindari Kesalahan Ini
                        </div>
                        <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 list-disc pl-4 marker:text-amber-600 leading-relaxed">
                          {selectedLashing.commonMistakes.map((m, i) => (
                            <li key={i}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    </footer>
                  </article>
                </div>
              );
            })()
          ) : (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-emerald-700">
                  6 Teknik Ikatan Pionering (Lashing)
                </div>
                <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
                  Menyatukan Tongkat &amp; Bambu dengan Presisi
                </h4>
                <p className="text-xs sm:text-sm text-slate-600">
                  Pilih jenis ikatan di bawah untuk melihat panduan 6 langkah yang runtut dari posisi awal hingga terkunci rapi.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {LASHINGS_CATALOG.map((lashing) => (
                  <article
                    key={lashing.id}
                    className="bg-white border border-slate-200/90 hover:border-emerald-400 rounded-2xl p-4 flex flex-col gap-3 transition-colors"
                  >
                    <DiagramFrame
                      title={lashing.name}
                      subtitle={lashing.internationalName}
                      caption={lashing.primaryFunction}
                      renderGraphic={() => (
                        <LashingStageIllustration lashingId={lashing.id} stage="hasil" />
                      )}
                    />
                    <div className="space-y-1 flex-1">
                      <div className="text-[11px] font-semibold text-slate-500">
                        <span className="font-bold text-emerald-700">Ikatan {lashing.code}</span>
                        <span aria-hidden="true"> · </span>
                        <span className={`font-bold ${getDifficultyTextClass(lashing.difficulty)}`}>
                          {lashing.difficulty}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{lashing.usesFrapping ? 'Dengan Frapping' : 'Tanpa Frapping'}</span>
                      </div>
                      <h5 className="text-base font-display font-bold text-slate-900">
                        {lashing.name}
                      </h5>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {lashing.primaryFunction}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openLashingDetail(lashing)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>Pelajari 6 Langkah</span>
                      <ArrowRight size={14} />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: JERAT (5 PELAJARAN EDUKATIF PADA BENDA MATI)                   */}
      {/* ===================================================================== */}
      {activeTab === 'jerat' && (
        <div className="space-y-5">
          <div className="space-y-1">
            <div className="text-xs font-bold text-emerald-700">
              5 Materi Edukatif Lingkaran Dapat Disesuaikan (Jerat)
            </div>
            <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
              Penerapan Jerat Aman untuk Perlengkapan Perkemahan
            </h4>
            <p className="text-xs sm:text-sm text-slate-600">
              Pelajari cara kerja lingkaran geser (adjustable loop) dan pengatur ketegangan secara aman pada benda mati seperti tongkat latihan, gulungan matras, dan tali pasak tenda.
            </p>
          </div>

          {/* Safety Boundary Banner */}
          <div className="bg-amber-50/90 border border-amber-300/80 rounded-2xl p-4 flex items-start gap-3">
            <ShieldAlert size={18} className="text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-amber-950 leading-relaxed">
              <div className="font-bold">Batasan Etika &amp; Keselamatan Materi Jerat</div>
              <p>
                Seluruh latihan jerat dalam kepanduan Hizbul Wathan hanya diperagakan pada{' '}
                <strong>benda mati</strong> (tongkat kayu, pasak tenda, gulungan matras, atau bundelan kayu bakar). Materi ini tidak diperuntukkan untuk perangkap hewan maupun mengikat bagian tubuh manusia.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {JERAT_LESSONS.map((lesson) => (
              <article
                key={lesson.id}
                className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5"
              >
                <div className="space-y-0.5">
                  <div className="text-[11px] font-bold text-sky-700">
                    Materi {lesson.number} <span aria-hidden="true">·</span> Objek: {lesson.objectUsed}
                  </div>
                  <h5 className="text-sm sm:text-base font-display font-bold text-slate-900">
                    {lesson.title}
                  </h5>
                  <div className="text-xs text-slate-500 font-medium">{lesson.subtitle}</div>
                </div>

                <DiagramFrame
                  title={lesson.title}
                  subtitle={lesson.subtitle}
                  caption={lesson.summary}
                  renderGraphic={() => <JeratIllustration jeratId={lesson.id} />}
                />

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{lesson.summary}</p>

                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {lesson.points.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">Catatan Aman: </strong>
                  {lesson.safetyNote}
                </div>
              </article>
            ))}
          </div>

          {/* Comparison Table Re-surfaced here for quick reference */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3">
            <h5 className="text-sm font-display font-bold text-slate-900">
              Ringkasan: {JERAT_VS_FIXED_COMPARISON.title}
            </h5>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <th className="py-2.5 px-3 font-bold">Aspek</th>
                    <th className="py-2.5 px-3 font-bold text-amber-800">Lingkaran Geser (Jerat)</th>
                    <th className="py-2.5 px-3 font-bold text-emerald-800">Lingkaran Tetap (Fixed Loop)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {JERAT_VS_FIXED_COMPARISON.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {row.aspect}
                      </td>
                      <td className="py-2.5 px-3 leading-relaxed">{row.adjustable}</td>
                      <td className="py-2.5 px-3 leading-relaxed">{row.fixed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 7: PIONERING (10 PROYEK KONSTRUKSI PERKEMAHAN)                    */}
      {/* ===================================================================== */}
      {activeTab === 'pionering' && (
        <div className="space-y-5">
          {selectedProject ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setSelectedProjectId(null)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Kembali ke 10 Proyek Pionering</span>
                </button>
                <div className="text-xs font-semibold text-slate-500">
                  Proyek {selectedProject.number} <span aria-hidden="true">·</span>{' '}
                  {selectedProject.scaleLabel}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-500">
                  <span className={getDifficultyTextClass(selectedProject.difficulty)}>
                    Tingkat {selectedProject.difficulty}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>{selectedProject.scaleLabel}</span>
                </div>
                <h4 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
                  {selectedProject.number}. {selectedProject.name}
                </h4>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed max-w-3xl">
                  {selectedProject.summary}
                </p>
              </div>

              {/* Blueprint & Finished Structure Side-by-Side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-sky-800 flex items-center gap-1.5">
                    <Compass size={14} />
                    <span>Ilustrasi Rancangan (Blueprint &amp; Titik Ikatan)</span>
                  </div>
                  <DiagramFrame
                    title={`${selectedProject.name} — Rancangan Teknis`}
                    subtitle="Denah Rangka & Titik Simpul/Ikatan"
                    caption={selectedProject.summary}
                    renderGraphic={() => (
                      <PioneeringIllustration projectId={selectedProject.id} view="rancangan" />
                    )}
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <Hammer size={14} />
                    <span>Ilustrasi Hasil Akhir Konstruksi</span>
                  </div>
                  <DiagramFrame
                    title={`${selectedProject.name} — Hasil Akhir`}
                    subtitle={selectedProject.scaleLabel}
                    caption={selectedProject.summary}
                    renderGraphic={() => (
                      <PioneeringIllustration projectId={selectedProject.id} view="hasil" />
                    )}
                  />
                </div>
              </div>

              {/* Tools/Materials + Knots/Lashings Used */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Wrench size={14} className="text-emerald-700" />
                    <span>Alat &amp; Bahan yang Dibutuhkan</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
                    {selectedProject.toolsAndMaterials.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-4 space-y-2.5">
                  <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <Link2 size={14} className="text-emerald-700" />
                    <span>Simpul &amp; Ikatan yang Digunakan</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-emerald-950/90 leading-relaxed">
                    {selectedProject.knotsAndLashings.map((kl, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 size={13} className="text-emerald-700 shrink-0 mt-0.5" />
                        <span>{kl}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Assembly Steps */}
              <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Layers size={14} className="text-sky-700" />
                  <span>Langkah Perakitan Bertahap</span>
                </div>
                <ol className="space-y-2.5">
                  {selectedProject.assemblySteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
                      <span className="w-6 h-6 rounded-lg bg-emerald-700 text-white text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Safety Checks */}
              <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-4 sm:p-5 space-y-2">
                <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <ShieldCheck size={15} className="text-amber-700" />
                  <span>Pemeriksaan Keselamatan Konstruksi</span>
                </div>
                <ul className="space-y-1.5 text-xs text-amber-950/90 list-disc pl-5 leading-relaxed">
                  {selectedProject.safetyChecks.map((chk, i) => (
                    <li key={i}>{chk}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-emerald-700">
                    10 Proyek Pionering Perkemahan
                  </div>
                  <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
                    Rancangan &amp; Panduan Konstruksi Bambu Hizbul Wathan
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Pilih proyek pionering untuk melihat ilustrasi rancangan (blueprint), ilustrasi hasil akhir, alat bahan, daftar simpul/ikatan, langkah perakitan, dan pemeriksaan keselamatan.
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  {(['Semua', 'Dasar', 'Menengah', 'Lanjutan'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setPioneeringDifficulty(lvl)}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        pioneeringDifficulty === lvl
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProjects.map((proj) => (
                  <article
                    key={proj.id}
                    className="bg-white border border-slate-200/90 hover:border-emerald-400 rounded-2xl p-4 flex flex-col gap-3 transition-colors"
                  >
                    <DiagramFrame
                      title={proj.name}
                      subtitle={proj.scaleLabel}
                      caption={proj.summary}
                      renderGraphic={() => (
                        <PioneeringIllustration projectId={proj.id} view="hasil" />
                      )}
                    />

                    <div className="space-y-1 flex-1">
                      <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        <span className="font-mono font-bold text-slate-400">{proj.number}</span>
                        <span aria-hidden="true"> · </span>
                        <span className={`font-bold ${getDifficultyTextClass(proj.difficulty)}`}>
                          {proj.difficulty}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{proj.scaleLabel}</span>
                      </div>
                      <h5 className="text-sm sm:text-base font-display font-bold text-slate-900">
                        {proj.name}
                      </h5>
                      <p className="text-xs text-slate-600 leading-relaxed">{proj.summary}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>Buka Rancangan &amp; Panduan</span>
                      <ArrowRight size={14} />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 8: PERAWATAN DAN KESELAMATAN                                      */}
      {/* ===================================================================== */}
      {activeTab === 'perawatan-keselamatan' && (
        <div className="space-y-6">
          <div className="space-y-1">
            <div className="text-xs font-bold text-emerald-700">
              5 Langkah Perawatan Tali &amp; Standar Keselamatan
            </div>
            <h4 className="text-base sm:text-lg font-display font-bold text-slate-900">
              Merawat Tali Kepanduan agar Awet dan Aman Digunakan
            </h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ROPE_CARE_STEPS.map((care) => (
              <article
                key={care.id}
                className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5"
              >
                <DiagramFrame
                  aspectClass="aspect-[16/9]"
                  title={care.title}
                  caption={care.summary}
                  renderGraphic={() => <RopeCareIllustration stepId={care.id} />}
                />
                <div className="space-y-1">
                  <h5 className="text-sm sm:text-base font-display font-bold text-slate-900">
                    {care.title}
                  </h5>
                  <p className="text-xs text-slate-600 leading-relaxed">{care.summary}</p>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed mt-auto pt-2 border-t border-slate-100">
                  {care.steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          {/* Prominent Safety Disclaimer */}
          <div className="bg-rose-50/90 border border-rose-300/90 rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="flex items-start gap-3">
              <AlertTriangle size={22} className="text-rose-700 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h5 className="text-sm sm:text-base font-display font-bold text-rose-950">
                  {SAFETY_DISCLAIMER.title}
                </h5>
                <p className="text-xs sm:text-sm font-bold text-rose-900 leading-relaxed">
                  {SAFETY_DISCLAIMER.lead}
                </p>
                <ul className="space-y-1.5 text-xs sm:text-sm text-rose-950/90 list-disc pl-5 leading-relaxed">
                  {SAFETY_DISCLAIMER.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Curated Scouting References */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-2.5">
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <BookOpen size={14} className="text-emerald-700" />
              <span>Rujukan Materi &amp; Standar Kepanduan</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
              {TALI_TEMALI_REFERENCES.map((ref, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Info size={13} className="text-slate-400 shrink-0 mt-0.5" />
                  <span>{ref}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ZOOM LIGHTBOX MODAL FOR ALL TECHNICAL DIAGRAMS                        */}
      {/* ===================================================================== */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau diperbesar: ${lightbox.title}`}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLightbox(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="text-sm sm:text-base font-display font-bold text-slate-900 truncate">
                  {lightbox.title}
                </h5>
                {lightbox.subtitle && (
                  <p className="text-xs text-slate-500 truncate">{lightbox.subtitle}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale((z) => (z === 1.8 ? 1.4 : z === 1.4 ? 1 : 1))
                  }
                  disabled={zoomScale === 1}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer disabled:cursor-not-allowed"
                  title="Perkecil"
                >
                  <ZoomOut size={15} />
                </button>
                <span className="text-xs font-mono font-bold text-slate-700 px-1.5 tabular-nums">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale((z) => (z === 1 ? 1.4 : z === 1.4 ? 1.8 : 1.8))
                  }
                  disabled={zoomScale === 1.8}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer disabled:cursor-not-allowed"
                  title="Perbesar"
                >
                  <ZoomIn size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale(1)}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                  title="Reset zoom"
                >
                  <Repeat size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="min-h-[36px] min-w-[36px] p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white cursor-pointer ml-1"
                  aria-label="Tutup pratinjau"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Scrollable Zoomable Canvas */}
            <div className="flex-1 overflow-auto bg-slate-100/80 p-4 sm:p-6 flex items-center justify-center">
              <div
                style={{ width: `${zoomScale * 100}%` }}
                className="max-w-none transition-all duration-200 bg-[#FCFBF7] rounded-2xl border border-stone-200 overflow-hidden shadow-sm"
              >
                <div className="aspect-[16/10] w-full">{lightbox.renderGraphic()}</div>
              </div>
            </div>

            {/* Caption Footer */}
            {lightbox.caption && (
              <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-700 leading-relaxed">
                {lightbox.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
