import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Facebook,
  Globe,
  Instagram,
  Link2,
  MessageCircle,
  Search,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import { ProfilPengurus } from '../../types';
import { profilPengurusService } from '../../services/profilPengurusService';
import { ProfilPengurusCard } from './ProfilPengurusCard';
import { SmartAvatarImg } from '../common/SmartAvatarImg';
import {
  buildWhatsappUrl,
  formatWhatsappDisplay,
  getProfileInitials,
  isSafeDisplayUrl,
} from '../../utils/profilPengurusUtils';

export const ProfilPengurusDirectory: React.FC = () => {
  const [profiles, setProfiles] = useState<ProfilPengurus[]>(() =>
    profilPengurusService.getLocalSnapshot().filter((p) => p.status === 'aktif')
  );
  const [loading, setLoading] = useState(() => profiles.length === 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJenjang, setSelectedJenjang] = useState<string>('semua');
  const [selectedProfile, setSelectedProfile] = useState<ProfilPengurus | null>(null);

  const sliderRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [activePage, setActivePage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    let active = true;

    const loadProfiles = async (forceRefresh = false) => {
      try {
        const list = await profilPengurusService.getPublicProfiles(forceRefresh);
        if (active) {
          setProfiles(list.filter((p) => p.status === 'aktif'));
        }
      } catch {
        // Retain current snapshot on transient error
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProfiles(true);

    const unsubscribe = profilPengurusService.subscribe(() => {
      const snap = profilPengurusService
        .getLocalSnapshot()
        .filter((p) => p.status === 'aktif');
      if (active) setProfiles(snap);
      loadProfiles(false);
    });

    const handleFocus = () => loadProfiles(true);
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const availableJenjang = useMemo(() => {
    const set = new Set<string>();
    profiles.forEach((p) => {
      (Array.isArray(p.jenjang_pelatihan) ? p.jenjang_pelatihan : []).forEach((j) => {
        if (j) set.add(j);
      });
    });
    return Array.from(set);
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (selectedJenjang !== 'semua') {
        const hasMatch = (p.jenjang_pelatihan || []).includes(selectedJenjang);
        if (!hasMatch) return false;
      }
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q) ||
        (p.jenjang_pelatihan || []).some((j) => j.toLowerCase().includes(q))
      );
    });
  }, [profiles, searchQuery, selectedJenjang]);

  const syncScrollMetrics = useCallback(() => {
    const el = sliderRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      setActivePage(0);
      setTotalPages(1);
      return;
    }

    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const hasOverflow = maxScroll > 8;
    setCanScrollLeft(hasOverflow && el.scrollLeft > 8);
    setCanScrollRight(hasOverflow && el.scrollLeft < maxScroll - 8);

    if (!hasOverflow || el.clientWidth <= 0) {
      setTotalPages(1);
      setActivePage(0);
      return;
    }

    const pages = Math.max(1, Math.ceil(el.scrollWidth / el.clientWidth - 0.05));
    const current = Math.min(
      pages - 1,
      Math.max(0, Math.round((el.scrollLeft / maxScroll) * (pages - 1)))
    );
    setTotalPages(pages);
    setActivePage(current);
  }, []);

  // Reset horizontal position when search/filter changes
  useEffect(() => {
    const el = sliderRef.current;
    if (el) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    }
    const timer = window.setTimeout(syncScrollMetrics, 60);
    return () => window.clearTimeout(timer);
  }, [searchQuery, selectedJenjang, filteredProfiles.length, syncScrollMetrics]);

  // Observe container resize to keep left/right controls accurate across breakpoints
  useEffect(() => {
    const el = sliderRef.current;
    if (!el) return;
    syncScrollMetrics();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => syncScrollMetrics());
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', syncScrollMetrics);
    return () => window.removeEventListener('resize', syncScrollMetrics);
  }, [filteredProfiles.length, loading, syncScrollMetrics]);

  const slideByViewport = (direction: -1 | 1) => {
    const el = sliderRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth, 240);
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const scrollToPage = (pageIdx: number) => {
    const el = sliderRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (totalPages <= 1 || maxScroll <= 0) return;
    const targetLeft = (pageIdx / (totalPages - 1)) * maxScroll;
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
  };

  const showSliderControls = canScrollLeft || canScrollRight || totalPages > 1;

  useEffect(() => {
    if (!selectedProfile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedProfile(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProfile]);

  const detailSocialItems = useMemo(() => {
    if (!selectedProfile) return [];
    return [
      { key: 'instagram', label: 'Instagram', url: selectedProfile.instagram, icon: Instagram },
      { key: 'facebook', label: 'Facebook', url: selectedProfile.facebook, icon: Facebook },
      { key: 'tiktok', label: 'TikTok', url: selectedProfile.tiktok, icon: Link2 },
      { key: 'youtube', label: 'YouTube', url: selectedProfile.youtube, icon: Youtube },
      { key: 'website', label: 'Website', url: selectedProfile.website, icon: Globe },
      {
        key: 'sosial_media_lain',
        label: 'Media Sosial Lainnya',
        url: selectedProfile.sosial_media_lain,
        icon: Link2,
      },
    ].filter((item) => isSafeDisplayUrl(item.url));
  }, [selectedProfile]);

  const detailWaUrl = selectedProfile ? buildWhatsappUrl(selectedProfile.whatsapp) : '';
  const detailWaDisplay = selectedProfile ? formatWhatsappDisplay(selectedProfile.whatsapp) : '';
  const detailJenjangList = useMemo(() => {
    if (!selectedProfile || !Array.isArray(selectedProfile.jenjang_pelatihan)) return [];
    return selectedProfile.jenjang_pelatihan.filter(Boolean);
  }, [selectedProfile]);

  return (
    <section
      aria-labelledby="direktori-pengurus-heading"
      className="space-y-5"
    >
      {/* Editorial Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2.5">
            <span
              className="w-1.5 h-6 rounded-full bg-gradient-to-b from-emerald-600 to-teal-600 shrink-0"
              aria-hidden="true"
            />
            <h2
              id="direktori-pengurus-heading"
              className="text-xl sm:text-2xl font-display font-bold text-slate-900 tracking-tight"
            >
              PENGURUS KWARWIL HW JATENG PERIODE MUKTAMAR ke-4
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Kenali Pengurus Kwartir Wilayah Hizbul Wathan Jawa Tengah Periode Muktamar ke-4 Hizbul Wathan
          </p>
        </div>

        {profiles.length > 0 && (
          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
              Menampilkan {filteredProfiles.length} dari {profiles.length} profil
            </span>

            {showSliderControls && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => slideByViewport(-1)}
                  disabled={!canScrollLeft}
                  aria-label="Geser ke kiri"
                  className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                >
                  <ChevronLeft size={17} />
                </button>
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-600 px-1.5 whitespace-nowrap">
                  {activePage + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => slideByViewport(1)}
                  disabled={!canScrollRight}
                  aria-label="Geser ke kanan"
                  className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter & Search Bar (shown when there are profiles) */}
      {!loading && profiles.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau jabatan pengurus..."
              className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Hapus pencarian"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {availableJenjang.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setSelectedJenjang('semua')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedJenjang === 'semua'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-800'
                }`}
              >
                Semua Jenjang
              </button>
              {availableJenjang.map((jenjang) => (
                <button
                  key={jenjang}
                  type="button"
                  onClick={() => setSelectedJenjang(jenjang)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedJenjang === jenjang
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-800'
                  }`}
                >
                  {jenjang}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Loading Skeleton (1 row, 6 cards on desktop) */}
      {loading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col items-center space-y-2.5"
            >
              <div className="w-16 h-16 rounded-full bg-slate-100 animate-pulse" />
              <div className="h-3.5 w-24 rounded bg-slate-200/70 animate-pulse" />
              <div className="h-3 w-20 rounded bg-slate-100 animate-pulse" />
              <div className="h-5 w-16 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-8 w-full rounded-xl bg-slate-100 animate-pulse mt-2" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && profiles.length === 0 && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-8 sm:p-10 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Users size={22} />
          </div>
          <p className="text-sm font-display font-bold text-slate-800">
            Data Pengurus Kwarwil Belum Tersedia
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Daftar pengurus Kwarwil HW Jateng Periode Muktamar ke-4 akan muncul di sini setelah dipublikasikan oleh Admin.
          </p>
        </div>
      )}

      {/* No Search Results */}
      {!loading && profiles.length > 0 && filteredProfiles.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">
            Tidak ada profil yang cocok dengan filter pencarian.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedJenjang('semua');
            }}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
          >
            Reset pencarian &amp; filter
          </button>
        </div>
      )}

      {/* Single-Row 6-Card Horizontal Slider (Slide Left / Right for additional profiles) */}
      {!loading && filteredProfiles.length > 0 && (
        <div className="space-y-3">
          <div className="relative">
            {/* Floating Left Arrow (desktop/tablet when scrollable left) */}
            {canScrollLeft && (
              <button
                type="button"
                onClick={() => slideByViewport(-1)}
                aria-label="Geser ke kiri"
                className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/95 border border-slate-200 text-slate-700 hover:border-emerald-500 hover:text-emerald-700 shadow-md absolute -left-3 top-1/2 -translate-y-1/2 z-10 transition-all cursor-pointer"
              >
                <ChevronLeft size={19} />
              </button>
            )}

            {/* Single-Row Horizontal Track */}
            <div
              ref={sliderRef}
              onScroll={syncScrollMetrics}
              className="flex flex-nowrap items-stretch gap-3 overflow-x-auto scroll-smooth snap-x snap-mandatory py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {filteredProfiles.map((profile) => (
                <div
                  key={profile.id}
                  className="shrink-0 snap-start flex w-[72%] sm:w-[calc((100%-24px)/3)] md:w-[calc((100%-36px)/4)] lg:w-[calc((100%-60px)/6)]"
                >
                  <ProfilPengurusCard
                    profile={profile}
                    compact
                    onViewDetail={setSelectedProfile}
                  />
                </div>
              ))}
            </div>

            {/* Floating Right Arrow (desktop/tablet when scrollable right) */}
            {canScrollRight && (
              <button
                type="button"
                onClick={() => slideByViewport(1)}
                aria-label="Geser ke kanan"
                className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/95 border border-slate-200 text-slate-700 hover:border-emerald-500 hover:text-emerald-700 shadow-md absolute -right-3 top-1/2 -translate-y-1/2 z-10 transition-all cursor-pointer"
              >
                <ChevronRight size={19} />
              </button>
            )}
          </div>

          {/* Bottom Slide Pagination Controls (shown when more profiles overflow 1 row) */}
          {showSliderControls && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => slideByViewport(-1)}
                disabled={!canScrollLeft}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft size={14} />
                <span>Kiri</span>
              </button>

              <div className="flex items-center gap-1.5 px-1">
                {Array.from({ length: totalPages }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => scrollToPage(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    aria-current={idx === activePage ? 'page' : undefined}
                    className={`h-2.5 rounded-full transition-all cursor-pointer ${
                      idx === activePage
                        ? 'w-7 bg-emerald-700'
                        : 'w-2.5 bg-slate-300 hover:bg-emerald-400'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => slideByViewport(1)}
                disabled={!canScrollRight}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Kanan</span>
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Full Profile Detail Modal */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-pengurus-title"
          onClick={() => setSelectedProfile(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-3xl border border-slate-200/90 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Banner & Close Button */}
            <div className="relative bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 px-6 pt-5 pb-14 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100">
                  Detail Profil Pengurus
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  aria-label="Tutup detail profil"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="px-6 pb-6 -mt-12 overflow-y-auto space-y-5">
              {/* Avatar + Name + Role */}
              <div className="flex flex-col items-center text-center">
                <div className="w-28 h-28 rounded-full overflow-hidden ring-4 ring-white border border-emerald-200 bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center shadow-md mb-3.5">
                  <SmartAvatarImg
                    src={selectedProfile.foto}
                    alt={`Foto ${selectedProfile.nama}`}
                    size={280}
                    className="w-full h-full object-cover"
                    fallback={
                      <span className="text-3xl font-display font-bold text-white tracking-tight select-none">
                        {getProfileInitials(selectedProfile.nama)}
                      </span>
                    }
                  />
                </div>

                <h3
                  id="detail-pengurus-title"
                  className="text-lg sm:text-xl font-display font-bold text-slate-900 leading-snug"
                >
                  {selectedProfile.nama}
                </h3>

                <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700">
                  <Briefcase size={14} className="shrink-0" />
                  <span>{selectedProfile.jabatan}</span>
                </div>
              </div>

              {/* Jenjang Pelatihan */}
              {detailJenjangList.length > 0 && (
                <div className="bg-slate-50/80 rounded-2xl border border-slate-200/70 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Award size={14} className="text-emerald-600 shrink-0" />
                    <span>Jenjang Pelatihan</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {detailJenjangList.map((jenjang) => (
                      <span
                        key={jenjang}
                        className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs font-semibold"
                      >
                        {jenjang}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* WhatsApp Contact */}
              {detailWaUrl && (
                <div className="bg-emerald-50/50 rounded-2xl border border-emerald-200/70 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Nomor WhatsApp</span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                      {detailWaDisplay}
                    </span>
                  </div>
                  <a
                    href={detailWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold transition-colors shadow-2xs"
                  >
                    <MessageCircle size={16} className="shrink-0" />
                    <span>Hubungi WhatsApp</span>
                  </a>
                </div>
              )}

              {/* Social Media & Website Links */}
              {detailSocialItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">Media Sosial &amp; Tautan</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detailSocialItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <a
                          key={item.key}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-semibold transition-colors"
                        >
                          <span className="inline-flex items-center gap-2 truncate">
                            <Icon size={15} className="shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <ExternalLink size={13} className="shrink-0 opacity-60" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
