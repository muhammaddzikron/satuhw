import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, ArrowRight, ShieldCheck, Trophy } from 'lucide-react';
import { HW_GO_HERO_IMAGE } from '../../data/hwGoAssets';

export const HwGoHomeCard: React.FC = () => {
  return (
    <section aria-label="Menu Permainan HW GO" className="w-full">
      <div className="relative overflow-hidden rounded-3xl bg-[#0B2336] border border-emerald-500/25 shadow-[0_22px_54px_rgba(2,6,23,0.18)] group">
        {/* Background illustration */}
        <img
          src={HW_GO_HERO_IMAGE}
          alt="Ilustrasi petualangan alam Indonesia HW GO"
          className="absolute inset-0 w-full h-full object-cover object-[72%_52%] scale-[1.38] brightness-[0.82] contrast-[1.06] transition-transform duration-700 ease-out group-hover:scale-[1.42]"
          loading="lazy"
        />
        {/* Deep dark contrast scrim on left, gently transparent on right so cartoon scouts stay subtly visible */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#04121E]/96 via-[#051F1B]/80 via-55% to-[#04121E]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#030D17]/65 via-transparent to-[#04141D]/25" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 p-5 sm:p-7 lg:p-9">
          <div className="flex-1 min-w-0 space-y-3 text-white">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              <span>Game Edukasi</span>
              <span className="text-white/40 hidden sm:inline">·</span>
              <span className="text-emerald-300">Khusus Anggota Ber-KTA HW Jateng</span>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-white leading-none">
                HW GO
              </h2>
              <span className="text-sm sm:text-base font-semibold text-emerald-200 tracking-wide">
                Survival Adventure – Petualangan Alam Indonesia
              </span>
            </div>

            <p className="text-sm sm:text-[15px] text-slate-200/95 max-w-2xl leading-relaxed">
              &ldquo;Berani Bertualang, Cerdas Bertindak, Tangguh Menghadapi Tantangan.&rdquo;
              Uji kesiapan perlengkapan berkemah, hadapi situasi darurat di hutan, gunung, sungai,
              hingga pesisir Nusantara, dan kumpulkan XP serta lencana Pandu.
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs sm:text-sm text-slate-100/95">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
                5 Ekosistem Alam Indonesia
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                Simulasi Keselamatan &amp; Darurat
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                7 Lencana &amp; Papan Peringkat
              </span>
            </div>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-end gap-2.5 lg:max-w-[270px]">
            <Link
              to="/hw-go"
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 sm:py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-[#071D2E] font-extrabold text-sm sm:text-base tracking-wide shadow-lg shadow-slate-950/40 transition-all duration-200 whitespace-nowrap"
            >
              <span>MAIN SEKARANG</span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </Link>
            <p className="text-[11px] sm:text-xs text-slate-200/90 text-center sm:text-left lg:text-right drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              Terintegrasi dengan akun anggota &amp; KTA HW Jawa Tengah
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
