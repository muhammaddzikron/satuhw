import React, { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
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

type SignalMenuId = 'sandi' | 'semafor' | 'morse';

interface SignalMenuItem {
  id: SignalMenuId;
  title: string;
  subtitle: string;
  meta: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  iconBg: string;
  activeBorder: string;
  keywords: string[];
}

const SIGNAL_MENUS: SignalMenuItem[] = [
  {
    id: 'sandi',
    title: 'Sandi',
    subtitle: 'Konverter, ensiklopedia, referensi & latihan 22 sandi HW',
    meta: '22 Jenis Sandi · 2 Arah',
    icon: KeyRound,
    iconBg: 'from-emerald-800 to-teal-900 text-amber-200',
    activeBorder: 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/40',
    keywords: [
      'sandi', 'kode', 'az', 'caesar', 'terbalik', 'angka', 'geser', 'nomor',
      'kotak', 'pigpen', 'simbol', 'rumput', 'gambar', 'cermin', 'baca',
      'koordinat', 'matematika', 'kimia', 'jejak', 'isyarat', 'tubuh', 'peluit', 'cahaya', 'kepanduan'
    ],
  },
  {
    id: 'semafor',
    title: 'Semafor',
    subtitle: 'Penerjemah teks ke isyarat bendera semafor',
    meta: 'Visualisasi 2 lengan · Bendera',
    icon: Flag,
    iconBg: 'from-slate-800 to-slate-950 text-emerald-300',
    activeBorder: 'border-teal-600 ring-2 ring-teal-500/20 bg-teal-50/40',
    keywords: ['semafor', 'semaphore', 'semafora', 'bendera', 'lengan', 'isyarat', 'penerjemah', 'translate'],
  },
  {
    id: 'morse',
    title: 'Morse',
    subtitle: 'Penerjemah teks ke sandi titik dan garis',
    meta: 'Titik (.) · Garis (-)',
    icon: Zap,
    iconBg: 'from-amber-500 to-amber-700 text-white',
    activeBorder: 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/40',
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
                    'group text-left p-5 rounded-2xl border transition-all duration-200 flex items-start gap-4 cursor-pointer touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
                    isActive
                      ? item.activeBorder
                      : 'bg-white border-slate-200/90 hover:border-emerald-300 hover:shadow-md hover:-translate-y-0.5'
                  )}
                >
                  <div
                    className={cn(
                      'w-12 h-12 rounded-xl bg-gradient-to-br flex items-center justify-center shrink-0 shadow-sm ring-1 ring-inset ring-white/20 transition-transform duration-200 group-hover:scale-105',
                      item.iconBg
                    )}
                  >
                    <Icon size={22} strokeWidth={2} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-slate-900">
                        {item.title}
                      </h3>
                      <ChevronRight
                        size={17}
                        className={cn(
                          'shrink-0 transition-transform duration-200',
                          isActive
                            ? 'text-emerald-700 translate-x-0.5'
                            : 'text-slate-400 group-hover:text-emerald-700 group-hover:translate-x-0.5'
                        )}
                      />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.subtitle}</p>
                    <p className="text-xs font-medium text-slate-500 pt-0.5">{item.meta}</p>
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
