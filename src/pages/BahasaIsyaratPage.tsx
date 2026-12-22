import React, { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flag,
  Hand,
  KeyRound,
  Search,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '../lib/utils';
import {
  MorseTranslator,
  SemaforTranslator,
  convertToMorse,
} from '../components/tools/PanduSignalTranslators';
import { SandiKepanduanModule } from '../components/sandi/SandiKepanduanModule';
import bgSandiImg from '../assets/images/bg_isyarat_sandi_1797914548356.jpg';
import bgSemaforImg from '../assets/images/bg_hw_semafor_hijau_tongkat.jpg';
import bgMorseImg from '../assets/images/bg_isyarat_morse_1797914551005.jpg';

type SignalMenuId = 'sandi' | 'semafor' | 'morse';

interface SignalMenuItem {
  id: SignalMenuId;
  number: string;
  title: string;
  subtitle: string;
  meta: string;
  ctaLabel: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  cardBg: string;
  scrimBg: string;
  ctaText: string;
  activeRing: string;
  image: string;
  imageAlt: string;
  imagePosition?: string;
  keywords: string[];
}

const SIGNAL_MENUS: SignalMenuItem[] = [
  {
    id: 'sandi',
    number: '01',
    title: 'Sandi',
    subtitle: 'Konverter, ensiklopedia, referensi & latihan 22 sandi kepanduan Hizbul Wathan secara dua arah.',
    meta: '22 Jenis Sandi · 2 Arah',
    ctaLabel: 'Buka Sandi',
    icon: KeyRound,
    cardBg: 'from-emerald-700 via-emerald-800 to-green-900',
    scrimBg: 'from-emerald-950/90 via-emerald-800/74 to-green-600/36',
    ctaText: 'text-emerald-800',
    activeRing: 'ring-4 ring-emerald-500/40 border-white/60 shadow-xl',
    image: bgSandiImg,
    imageAlt: 'Ilustrasi buku catatan sandi kepanduan, roda sandi, dan kunci kuningan',
    keywords: [
      'sandi', 'kode', 'az', 'caesar', 'terbalik', 'angka', 'geser', 'nomor',
      'kotak', 'pigpen', 'simbol', 'rumput', 'gambar', 'cermin', 'baca',
      'koordinat', 'matematika', 'kimia', 'jejak', 'isyarat', 'tubuh', 'peluit', 'cahaya', 'kepanduan'
    ],
  },
  {
    id: 'semafor',
    number: '02',
    title: 'Semafor',
    subtitle: 'Penerjemah teks ke isyarat bendera semafor lengkap dengan visualisasi posisi dua lengan per karakter.',
    meta: 'Visualisasi 2 Lengan · Bendera',
    ctaLabel: 'Buka Semafor',
    icon: Flag,
    cardBg: 'from-blue-700 via-sky-700 to-cyan-800',
    scrimBg: 'from-blue-950/90 via-sky-800/74 to-cyan-500/35',
    ctaText: 'text-blue-800',
    activeRing: 'ring-4 ring-sky-500/40 border-white/60 shadow-xl',
    image: bgSemaforImg,
    imageAlt: 'Ilustrasi pandu Hizbul Wathan mengibarkan dua bendera semafor hijau kuning',
    imagePosition: 'object-[80%_20%]',
    keywords: ['semafor', 'semaphore', 'semafora', 'bendera', 'lengan', 'isyarat', 'penerjemah', 'translate'],
  },
  {
    id: 'morse',
    number: '03',
    title: 'Morse',
    subtitle: 'Penerjemah teks ke sandi titik dan garis Morse untuk latihan komunikasi peluit, senter, dan semboyan.',
    meta: 'Titik (.) · Garis (-)',
    ctaLabel: 'Buka Morse',
    icon: Zap,
    cardBg: 'from-orange-600 via-orange-700 to-amber-800',
    scrimBg: 'from-orange-950/90 via-orange-700/75 to-amber-500/36',
    ctaText: 'text-orange-800',
    activeRing: 'ring-4 ring-orange-500/40 border-white/60 shadow-xl',
    image: bgMorseImg,
    imageAlt: 'Ilustrasi peluit, senter, dan kunci telegraf sandi Morse di perkemahan',
    keywords: ['morse', 'peluit', 'senter', 'titik', 'garis', 'dot', 'dash', 'penerjemah', 'translate'],
  },
];

const isValidMenu = (value: string | null): value is SignalMenuId =>
  value === 'sandi' || value === 'semafor' || value === 'morse';

export default function BahasaIsyaratPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const menuParam = searchParams.get('menu');
  const activeMenu: SignalMenuId | null = isValidMenu(menuParam) ? menuParam : null;

  const [searchQuery, setSearchQuery] = useState('');
  const [prefillText, setPrefillText] = useState('');
  const [prefillNonce, setPrefillNonce] = useState(0);

  const trimmedQuery = searchQuery.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const filteredMenus = useMemo(() => {
    if (!normalizedQuery) return SIGNAL_MENUS;
    return SIGNAL_MENUS.filter((item) => {
      const haystack = `${item.title} ${item.subtitle} ${item.meta} ${item.keywords.join(' ')}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const quickMorsePreview = useMemo(() => {
    if (!trimmedQuery) return '';
    return convertToMorse(trimmedQuery);
  }, [trimmedQuery]);

  const handleSelectMenu = (menuId: SignalMenuId, initialText?: string) => {
    if (typeof initialText === 'string') {
      setPrefillText(initialText);
      setPrefillNonce((n) => n + 1);
    }
    setSearchParams({ menu: menuId }, { replace: true });
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  const activeMenuObj = SIGNAL_MENUS.find((m) => m.id === activeMenu) || null;

  return (
    <div className="space-y-6 pb-20">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 text-white p-5 sm:p-6 rounded-3xl shadow-lg shadow-teal-600/15">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Kembali ke Beranda"
              className="min-w-[44px] min-h-[44px] bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="w-11 h-11 bg-white/15 rounded-2xl flex items-center justify-center text-white shrink-0">
              <Hand size={22} />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-display font-bold text-white leading-tight truncate">
                Bahasa Isyarat
              </h1>
              <p className="text-xs sm:text-sm text-emerald-50/90 mt-0.5">
                Sandi, Semafor, dan Morse kepanduan Hizbul Wathan
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Kolom Pencarian dengan tombol X clear isi kolom */}
      <section aria-label="Pencarian Bahasa Isyarat" className="space-y-3">
        <div className="relative flex items-center bg-white border border-slate-200 rounded-2xl shadow-xs focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 transition-all">
          <Search
            size={18}
            className="ml-4 text-slate-400 shrink-0 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari Sandi, Semafor, Morse, atau ketik kata untuk diterjemahkan..."
            aria-label="Kolom pencarian Bahasa Isyarat"
            className="w-full min-h-[50px] bg-transparent px-3 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={handleClearSearch}
            aria-label="Hapus isi kolom pencarian"
            title="Hapus pencarian"
            className={cn(
              'mr-1.5 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer',
              searchQuery
                ? 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-600'
                : 'text-slate-300 hover:text-slate-500 hover:bg-slate-50'
            )}
          >
            <X size={18} />
          </button>
        </div>

        {/* Pratinjau cepat jika pengguna mengetik teks terjemahan di kolom pencarian */}
        {trimmedQuery && quickMorsePreview && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="text-xs text-slate-500">
                Pratinjau cepat untuk <span className="font-semibold text-slate-800">&ldquo;{trimmedQuery}&rdquo;</span>
              </div>
              <div className="font-mono text-sm font-semibold text-teal-800 break-all tracking-wider">
                {quickMorsePreview}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectMenu('sandi', trimmedQuery)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka di Sandi
              </button>
              <button
                type="button"
                onClick={() => handleSelectMenu('semafor', trimmedQuery)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lihat di Semafor
              </button>
              <button
                type="button"
                onClick={() => handleSelectMenu('morse', trimmedQuery)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka di Morse
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 3 Menu Utama: Sandi, Semafor, dan Morse */}
      <section aria-label="Menu Utama Bahasa Isyarat" className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 via-emerald-700 to-slate-900 shrink-0"
              aria-hidden="true"
            />
            <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
              Menu Utama
            </h2>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {filteredMenus.length} dari {SIGNAL_MENUS.length} menu
          </span>
        </div>

        {filteredMenus.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
            {filteredMenus.map((item) => {
              const Icon = item.icon;
              const isActive = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMenu(item.id)}
                  aria-pressed={isActive}
                  className={cn(
                    'relative overflow-hidden group text-left rounded-2xl sm:rounded-3xl p-5 sm:p-6 bg-gradient-to-br text-white border transition-all duration-200 flex flex-col justify-between gap-5 min-h-[250px] sm:min-h-[270px] cursor-pointer touch-manipulation focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-600/40 active:scale-[0.99]',
                    item.cardBg,
                    isActive
                      ? item.activeRing
                      : 'border-white/15 shadow-sm hover:shadow-xl hover:-translate-y-0.5'
                  )}
                >
                  {/* Themed Background Image + Colorful Directional Scrim */}
                  <img
                    src={item.image}
                    alt={item.imageAlt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className={cn(
                      'pointer-events-none absolute inset-0 w-full h-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-105',
                      item.imagePosition || 'object-center'
                    )}
                  />
                  <div
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute inset-0 bg-gradient-to-br',
                      item.scrimBg
                    )}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/15"
                  />

                  {/* Top + Body Content */}
                  <div className="relative z-10 space-y-4 w-full">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 backdrop-blur-xs transition-transform duration-200 group-hover:scale-105">
                        <Icon size={23} strokeWidth={2} />
                      </div>
                      <span className="font-mono text-base font-black tabular-nums text-white/85">
                        {item.number}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] sm:text-xs font-semibold text-white/85">
                        {item.meta}
                      </div>
                      <h3 className="font-display font-extrabold text-xl sm:text-2xl text-white leading-tight">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Responsive Bottom Action Bar */}
                  <div className="relative z-10 pt-3.5 border-t border-white/20 w-full flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'w-full inline-flex items-center justify-between gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-[13px] font-extrabold transition-all shadow-xs',
                        isActive
                          ? 'bg-white text-slate-900'
                          : cn('bg-white/95 group-hover:bg-white', item.ctaText)
                      )}
                    >
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        {isActive && <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />}
                        <span>{isActive ? `${item.title} Aktif` : item.ctaLabel}</span>
                      </span>
                      <ArrowRight
                        size={15}
                        className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              Menu &ldquo;{trimmedQuery}&rdquo; tidak ditemukan
            </p>
            <p className="text-xs text-slate-500">
              Coba kata kunci lain seperti Sandi, Semafor, atau Morse, atau hapus isi pencarian.
            </p>
            <button
              type="button"
              onClick={handleClearSearch}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <X size={14} />
              <span>Bersihkan Pencarian</span>
            </button>
          </div>
        )}
      </section>

      {/* Panel Isi Menu Aktif */}
      <div ref={workspaceRef} className="pt-1">
        {activeMenu === 'sandi' && (
          <SandiKepanduanModule initialInput={prefillText} prefillKey={prefillNonce} />
        )}

        {activeMenu === 'semafor' && (
          <section
            aria-label="Penerjemah Semafor"
            className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-800 to-slate-950 text-emerald-300 flex items-center justify-center shrink-0">
                  <Flag size={18} />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">
                    Penerjemah Semafor
                  </h3>
                  <p className="text-xs text-slate-500">
                    Visualisasi posisi bendera semafor per karakter
                  </p>
                </div>
              </div>
            </div>
            <SemaforTranslator initialInput={prefillText} />
          </section>
        )}

        {activeMenu === 'morse' && (
          <section
            aria-label="Penerjemah Sandi Morse"
            className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center shrink-0">
                  <Zap size={18} />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">
                    Penerjemah Sandi Morse
                  </h3>
                  <p className="text-xs text-slate-500">
                    Konversi teks ke kode titik (.) dan garis (-) secara instan
                  </p>
                </div>
              </div>
            </div>
            <MorseTranslator initialInput={prefillText} />
          </section>
        )}

        {!activeMenuObj && (
          <div className="bg-slate-100/70 border border-slate-200/80 rounded-2xl p-5 sm:p-6 text-center">
            <p className="text-sm text-slate-600">
              Pilih salah satu menu utama di atas — <strong className="text-slate-900">Sandi</strong>,{' '}
              <strong className="text-slate-900">Semafor</strong>, atau{' '}
              <strong className="text-slate-900">Morse</strong> — untuk membuka perangkat Bahasa Isyarat.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
