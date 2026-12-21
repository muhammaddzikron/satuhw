import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, ArrowRight, ShieldCheck, Trophy } from 'lucide-react';
import { HW_GO_HERO_IMAGE } from '../../data/hwGoAssets';

export const HwGoHomeCard: React.FC = () => {
  return (
    <section
      aria-label="Menu Permainan HW GO"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-8 sm:my-10"
    >
      <div className="relative overflow-hidden rounded-[2rem] bg-[#0B2336] border border-emerald-500/25 shadow-xl shadow-slate-900/15 group">
        {/* Background illustration */}
        <img
          src={HW_GO_HERO_IMAGE}
          alt="Ilustrasi petualangan alam Indonesia HW GO"
          className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          loading="lazy"
        />
        {/* Clean contrast scrim */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#071D2E]/95 via-[#072B24]/82 to-[#071D2E]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#061826]/80 via-transparent to-transparent" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center p-6 sm:p-8 lg:p-10">
          <div className="lg:col-span-8 space-y-3.5 text-white">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-400" />
              <span>Game Edukasi</span>
              <span className="text-white/40">·</span>
              <span className="text-emerald-300">Khusus Anggota Ber-KTA HW Jateng</span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-white leading-none">
                HW GO
              </h2>
              <span className="text-sm sm:text-base font-semibold text-emerald-200 tracking-wide">
                Survival Adventure – Petualangan Alam Indonesia
              </span>
            </div>

            <p className="text-sm sm:text-base text-slate-200/95 max-w-2xl leading-relaxed">
              &ldquo;Berani Bertualang, Cerdas Bertindak, Tangguh Menghadapi Tantangan.&rdquo;
              Uji kesiapan perlengkapan berkemah, hadapi situasi darurat di hutan, gunung, sungai,
              hingga pesisir Nusantara, dan kumpulkan XP serta lencana Pandu.
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs sm:text-sm text-slate-200/90">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Compass className="w-4 h-4 text-emerald-300" />
                5 Ekosistem Alam Indonesia
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ShieldCheck className="w-4 h-4 text-amber-300" />
                Simulasi Keselamatan &amp; Darurat
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Trophy className="w-4 h-4 text-amber-300" />
                7 Lencana &amp; Papan Peringkat
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-end gap-3">
            <Link
              to="/hw-go"
              className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-[#071D2E] font-extrabold text-sm sm:text-base tracking-wide shadow-lg shadow-amber-950/30 transition-all duration-200 w-full sm:w-auto"
            >
              <span>MAIN SEKARANG</span>
              <ArrowRight className="w-5 h-5" />
            </Link>
            <p className="text-[11px] sm:text-xs text-slate-300/90 lg:text-right">
              Terintegrasi dengan akun anggota &amp; KTA HW Jawa Tengah
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
