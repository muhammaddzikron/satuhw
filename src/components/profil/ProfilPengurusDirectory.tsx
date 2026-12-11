import React, { useEffect, useMemo, useState } from 'react';
import { Search, Users, X } from 'lucide-react';
import { ProfilPengurus } from '../../types';
import { profilPengurusService } from '../../services/profilPengurusService';
import { ProfilPengurusCard } from './ProfilPengurusCard';

export const ProfilPengurusDirectory: React.FC = () => {
  const [profiles, setProfiles] = useState<ProfilPengurus[]>(() =>
    profilPengurusService.getLocalSnapshot().filter((p) => p.status === 'aktif')
  );
  const [loading, setLoading] = useState(() => profiles.length === 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJenjang, setSelectedJenjang] = useState<string>('semua');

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

  return (
    <section
      aria-labelledby="direktori-pengurus-heading"
      className="pt-8 border-t border-slate-200/80 space-y-6"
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
              PENGURUS &amp; PELATIH HW JAWA TENGAH
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Kenali jajaran pengurus dan pelatih Hizbul Wathan Jawa Tengah yang berperan dalam menggerakkan organisasi, mengembangkan sumber daya manusia, serta memperkuat gerakan kepanduan Hizbul Wathan.
          </p>
        </div>

        {profiles.length > 0 && (
          <div className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
            Menampilkan {filteredProfiles.length} dari {profiles.length} profil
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

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col items-center space-y-3"
            >
              <div className="w-24 h-24 rounded-full bg-slate-100 animate-pulse" />
              <div className="h-4 w-36 rounded bg-slate-200/70 animate-pulse" />
              <div className="h-3.5 w-28 rounded bg-slate-100 animate-pulse" />
              <div className="h-6 w-24 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-9 w-full rounded-xl bg-slate-100 animate-pulse mt-3" />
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
            Data Pengurus &amp; Pelatih Belum Tersedia
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Daftar pengurus dan pelatih Hizbul Wathan Jawa Tengah akan muncul di sini setelah dipublikasikan oleh Admin.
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

      {/* Responsive Card Grid */}
      {!loading && filteredProfiles.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredProfiles.map((profile) => (
            <ProfilPengurusCard key={profile.id} profile={profile} />
          ))}
        </div>
      )}
    </section>
  );
};
