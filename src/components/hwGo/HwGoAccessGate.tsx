import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, IdCard, Lock, RefreshCw, ShieldAlert, LogIn, ArrowLeft } from 'lucide-react';
import { HwGoAccessStatus } from '../../types/hwGo';
import { HW_GO_HERO_IMAGE } from '../../data/hwGoAssets';

interface HwGoAccessGateProps {
  status: HwGoAccessStatus;
  loading: boolean;
  onRetry: () => void;
  children: React.ReactNode;
}

export const HwGoAccessGate: React.FC<HwGoAccessGateProps> = ({
  status,
  loading,
  onRetry,
  children,
}) => {
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
        <div className="text-center space-y-4 max-w-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 animate-pulse">
            <Compass className="w-7 h-7" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Memeriksa Akses HW GO
          </h2>
          <p className="text-sm text-slate-600">
            Memverifikasi status akun dan KTA HW Jawa Tengah Anda...
          </p>
        </div>
      </div>
    );
  }

  if (status.allowed) {
    return <>{children}</>;
  }

  const isUnauth = status.reason === 'unauthenticated';
  const isMissingKta = status.reason === 'missing_kta';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
      <div className="overflow-hidden rounded-[2rem] bg-white border border-slate-200/90 shadow-xl shadow-slate-900/5">
        <div className="relative h-44 sm:h-52 overflow-hidden bg-[#0B2336]">
          <img
            src={HW_GO_HERO_IMAGE}
            alt="HW GO Petualangan Alam Indonesia"
            className="w-full h-full object-cover object-[72%_52%] scale-[1.36] brightness-[0.65] contrast-[1.05]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#04121E]/95 via-[#051F1B]/68 to-[#04121E]/45" />
          <div className="absolute bottom-5 left-6 right-6 text-white">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
              HW GO · Survival Adventure
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
              Gerbang Petualangan Anggota HW
            </h1>
          </div>
        </div>

        <div className="p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <div
              className={`w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center ${
                isUnauth
                  ? 'bg-emerald-50 text-emerald-700'
                  : isMissingKta
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isUnauth ? (
                <Lock className="w-6 h-6" />
              ) : isMissingKta ? (
                <IdCard className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6" />
              )}
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-xl font-bold text-slate-900">
                {isUnauth
                  ? 'Silakan Login Terlebih Dahulu'
                  : isMissingKta
                    ? 'Diperlukan KTA HW Jawa Tengah'
                    : 'Verifikasi KTA Sementara Tertunda'}
              </h2>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                {status.message}
              </p>
              {isMissingKta && (
                <p className="text-xs sm:text-sm text-slate-500">
                  Lengkapi nomor KTA HW Jawa Tengah pada halaman profil Anda, lalu kembali ke HW GO
                  untuk memulai ekspedisi.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            {isUnauth && (
              <button
                type="button"
                onClick={() => navigate('/login', { state: { redirectTo: '/hw-go' } })}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>LOGIN</span>
              </button>
            )}

            {isMissingKta && (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071D2E] font-extrabold text-sm transition-colors cursor-pointer"
              >
                <IdCard className="w-4 h-4" />
                <span>LENGKAPI DATA KTA</span>
              </button>
            )}

            {status.reason === 'unverified_kta' && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Coba Verifikasi Lagi</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Beranda</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
