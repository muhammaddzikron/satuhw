import React from 'react';
import {
  Eye,
  Facebook,
  Globe,
  Instagram,
  Link2,
  MessageCircle,
  Youtube,
} from 'lucide-react';
import { ProfilPengurus } from '../../types';
import { SmartAvatarImg } from '../common/SmartAvatarImg';
import {
  buildWhatsappUrl,
  formatJenjangListDisplay,
  getJenjangColorStyle,
  getProfileInitials,
  isSafeDisplayUrl,
} from '../../utils/profilPengurusUtils';

interface ProfilPengurusCardProps {
  profile: ProfilPengurus;
  showStatusBadge?: boolean;
  compact?: boolean;
  colorIndex?: number;
  onViewDetail?: (profile: ProfilPengurus) => void;
}

interface CardColorTheme {
  cardSurface: string;
  bannerBg: string;
  bannerAccentLeft: string;
  bannerAccentRight: string;
  avatarFallback: string;
  avatarRingGlow: string;
  roleText: string;
  divider: string;
  waButton: string;
  viewButton: string;
}

const CARD_COLOR_THEMES: CardColorTheme[] = [
  {
    // 1. Hijau Zamrud Khas HW (Pure HW Emerald)
    cardSurface:
      'bg-gradient-to-b from-white via-white to-emerald-50/60 border-emerald-200/90 hover:border-emerald-400 hover:shadow-emerald-200/50',
    bannerBg: 'bg-gradient-to-br from-emerald-700 via-emerald-600 to-green-500',
    bannerAccentLeft: 'bg-lime-300/25',
    bannerAccentRight: 'bg-emerald-200/25',
    avatarFallback: 'bg-gradient-to-br from-emerald-700 to-green-600',
    avatarRingGlow: 'shadow-emerald-700/20',
    roleText: 'text-emerald-700',
    divider: 'border-emerald-100/90',
    waButton:
      'bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-800 hover:to-emerald-700 text-white shadow-emerald-700/20',
    viewButton:
      'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200/90',
  },
  {
    // 2. Hijau Gradasi Emas (HW Green + Subtle Gold)
    cardSurface:
      'bg-gradient-to-b from-white via-white to-amber-50/45 border-emerald-200/85 hover:border-amber-400 hover:shadow-amber-200/45',
    bannerBg: 'bg-gradient-to-br from-emerald-700 via-emerald-600 to-amber-400',
    bannerAccentLeft: 'bg-emerald-200/25',
    bannerAccentRight: 'bg-yellow-200/35',
    avatarFallback: 'bg-gradient-to-br from-emerald-700 to-amber-500',
    avatarRingGlow: 'shadow-emerald-700/20',
    roleText: 'text-emerald-800',
    divider: 'border-emerald-100/90',
    waButton:
      'bg-gradient-to-r from-emerald-700 via-emerald-600 to-amber-500 hover:from-emerald-800 hover:via-emerald-700 hover:to-amber-600 text-white shadow-emerald-700/20',
    viewButton:
      'bg-amber-50/80 hover:bg-amber-100 text-emerald-800 border-amber-200/90',
  },
  {
    // 3. Hijau Gradasi Biru (HW Green + Subtle Ocean Blue)
    cardSurface:
      'bg-gradient-to-b from-white via-white to-sky-50/45 border-teal-200/85 hover:border-sky-400 hover:shadow-sky-200/45',
    bannerBg: 'bg-gradient-to-br from-emerald-700 via-teal-600 to-sky-500',
    bannerAccentLeft: 'bg-emerald-200/25',
    bannerAccentRight: 'bg-sky-200/30',
    avatarFallback: 'bg-gradient-to-br from-emerald-700 to-sky-600',
    avatarRingGlow: 'shadow-teal-700/20',
    roleText: 'text-teal-700',
    divider: 'border-teal-100/90',
    waButton:
      'bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 hover:from-emerald-800 hover:via-teal-700 hover:to-sky-700 text-white shadow-teal-700/20',
    viewButton:
      'bg-sky-50/80 hover:bg-sky-100 text-teal-800 border-sky-200/90',
  },
  {
    // 4. Hijau Gradasi Oranye (HW Green + Subtle Warm Orange)
    cardSurface:
      'bg-gradient-to-b from-white via-white to-orange-50/40 border-emerald-200/85 hover:border-orange-300 hover:shadow-orange-200/40',
    bannerBg: 'bg-gradient-to-br from-emerald-700 via-green-600 to-orange-400',
    bannerAccentLeft: 'bg-emerald-200/25',
    bannerAccentRight: 'bg-orange-200/35',
    avatarFallback: 'bg-gradient-to-br from-emerald-700 to-orange-500',
    avatarRingGlow: 'shadow-emerald-700/20',
    roleText: 'text-emerald-700',
    divider: 'border-emerald-100/90',
    waButton:
      'bg-gradient-to-r from-emerald-700 via-emerald-600 to-orange-500 hover:from-emerald-800 hover:via-emerald-700 hover:to-orange-600 text-white shadow-emerald-700/20',
    viewButton:
      'bg-orange-50/80 hover:bg-orange-100 text-emerald-800 border-orange-200/90',
  },
  {
    // 5. Hijau Toska Gradasi Biru (HW Teal-Green + Blue)
    cardSurface:
      'bg-gradient-to-b from-white via-white to-teal-50/55 border-teal-200/90 hover:border-blue-400 hover:shadow-teal-200/50',
    bannerBg: 'bg-gradient-to-br from-teal-700 via-emerald-600 to-blue-500',
    bannerAccentLeft: 'bg-teal-200/25',
    bannerAccentRight: 'bg-blue-200/30',
    avatarFallback: 'bg-gradient-to-br from-teal-700 to-blue-600',
    avatarRingGlow: 'shadow-teal-700/20',
    roleText: 'text-teal-800',
    divider: 'border-teal-100/90',
    waButton:
      'bg-gradient-to-r from-teal-700 via-emerald-600 to-blue-600 hover:from-teal-800 hover:via-emerald-700 hover:to-blue-700 text-white shadow-teal-700/20',
    viewButton:
      'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-200/90',
  },
  {
    // 6. Hijau Daun Gradasi Emas Hangat (HW Forest Green + Warm Gold)
    cardSurface:
      'bg-gradient-to-b from-white via-white to-emerald-50/55 border-emerald-200/90 hover:border-amber-400 hover:shadow-emerald-200/50',
    bannerBg: 'bg-gradient-to-br from-green-700 via-emerald-600 to-yellow-500',
    bannerAccentLeft: 'bg-lime-200/25',
    bannerAccentRight: 'bg-amber-200/35',
    avatarFallback: 'bg-gradient-to-br from-green-700 to-amber-500',
    avatarRingGlow: 'shadow-green-700/20',
    roleText: 'text-green-800',
    divider: 'border-emerald-100/90',
    waButton:
      'bg-gradient-to-r from-green-700 via-emerald-600 to-amber-500 hover:from-green-800 hover:via-emerald-700 hover:to-amber-600 text-white shadow-green-700/20',
    viewButton:
      'bg-emerald-50 hover:bg-emerald-100 text-green-800 border-emerald-200/90',
  },
];

function resolveCardTheme(profile: ProfilPengurus, colorIndex?: number): CardColorTheme {
  if (typeof colorIndex === 'number' && Number.isFinite(colorIndex)) {
    const idx = ((Math.floor(colorIndex) % CARD_COLOR_THEMES.length) + CARD_COLOR_THEMES.length) % CARD_COLOR_THEMES.length;
    return CARD_COLOR_THEMES[idx];
  }
  const order = Number(profile.urutan);
  if (Number.isFinite(order) && order > 0) {
    return CARD_COLOR_THEMES[(Math.floor(order) - 1) % CARD_COLOR_THEMES.length];
  }
  let hash = 0;
  const seed = profile.id || profile.nama || '';
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return CARD_COLOR_THEMES[hash % CARD_COLOR_THEMES.length];
}

const TikTokIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
  </svg>
);

export const ProfilPengurusCard: React.FC<ProfilPengurusCardProps> = ({
  profile,
  showStatusBadge = false,
  compact = false,
  colorIndex,
  onViewDetail,
}) => {
  const theme = resolveCardTheme(profile, colorIndex);
  const waUrl = buildWhatsappUrl(profile.whatsapp);
  const jenjangList = formatJenjangListDisplay(profile.jenjang_pelatihan);

  const socialItems = [
    {
      key: 'instagram',
      label: 'Instagram',
      url: profile.instagram,
      icon: Instagram,
      baseClass: 'bg-pink-50/80 border-pink-200/80 text-pink-600 hover:bg-pink-600 hover:text-white hover:border-pink-600',
    },
    {
      key: 'facebook',
      label: 'Facebook',
      url: profile.facebook,
      icon: Facebook,
      baseClass: 'bg-blue-50/80 border-blue-200/80 text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600',
    },
    {
      key: 'tiktok',
      label: 'TikTok',
      url: profile.tiktok,
      icon: TikTokIcon,
      baseClass: 'bg-slate-100/90 border-slate-200 text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900',
    },
    {
      key: 'youtube',
      label: 'YouTube',
      url: profile.youtube,
      icon: Youtube,
      baseClass: 'bg-red-50/80 border-red-200/80 text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600',
    },
    {
      key: 'website',
      label: 'Website',
      url: profile.website,
      icon: Globe,
      baseClass: 'bg-emerald-50/80 border-emerald-200/80 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600',
    },
    {
      key: 'sosial_media_lain',
      label: 'Media Sosial Lainnya',
      url: profile.sosial_media_lain,
      icon: Link2,
      baseClass: 'bg-teal-50/80 border-teal-200/80 text-teal-700 hover:bg-teal-600 hover:text-white hover:border-teal-600',
    },
  ].filter((item) => isSafeDisplayUrl(item.url));

  const initials = getProfileInitials(profile.nama);
  const displayedJenjang = compact ? jenjangList.slice(0, 2) : jenjangList;
  const remainingJenjangCount = compact ? Math.max(0, jenjangList.length - 2) : 0;

  return (
    <article
      className={`group relative overflow-hidden rounded-2xl border shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between text-center w-full h-full ${theme.cardSurface} ${
        compact ? 'min-h-[326px]' : ''
      }`}
    >
      {/* Colorful Top Header Ribbon */}
      <div
        className={`relative w-full overflow-hidden shrink-0 ${theme.bannerBg} ${
          compact ? 'h-14 sm:h-[60px]' : 'h-20'
        }`}
      >
        <div
          className={`pointer-events-none absolute -top-6 -left-6 w-20 h-20 rounded-full blur-lg ${theme.bannerAccentLeft}`}
          aria-hidden="true"
        />
        <div
          className={`pointer-events-none absolute -bottom-8 -right-4 w-24 h-24 rounded-full blur-lg ${theme.bannerAccentRight}`}
          aria-hidden="true"
        />

        {/* Optional Status Indicator (used in Admin preview) */}
        {showStatusBadge && (
          <div className="relative z-10 flex justify-end p-2.5">
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md backdrop-blur-xs ${
                profile.status === 'aktif'
                  ? 'bg-white/90 text-emerald-800 shadow-2xs'
                  : 'bg-slate-900/70 text-white'
              }`}
            >
              {profile.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div
        className={`flex flex-col flex-1 justify-between w-full ${
          compact ? 'px-3.5 pb-3.5 sm:px-4 sm:pb-4' : 'px-6 pb-6'
        }`}
      >
        <div className="flex flex-col items-center w-full">
          {/* Circular 1:1 Profile Avatar Overlapping Colorful Ribbon */}
          <div
            className={`relative z-10 rounded-full overflow-hidden ring-4 ring-white shadow-md flex items-center justify-center shrink-0 ${theme.avatarFallback} ${theme.avatarRingGlow} ${
              compact
                ? '-mt-9 sm:-mt-10 w-[72px] h-[72px] sm:w-[78px] sm:h-[78px] mb-2.5'
                : '-mt-12 w-24 h-24 sm:w-28 sm:h-28 mb-4'
            }`}
          >
            <SmartAvatarImg
              src={profile.foto}
              alt={`Foto ${profile.nama}`}
              size={compact ? 240 : 320}
              className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
              fallback={
                <span
                  className={`font-display font-bold text-white tracking-tight select-none ${
                    compact ? 'text-lg' : 'text-2xl'
                  }`}
                >
                  {initials}
                </span>
              }
            />
          </div>

          {/* Full Name */}
          {compact ? (
            <div className="min-h-[2.45rem] flex items-center justify-center w-full">
              <h3
                title={profile.nama}
                className="font-display font-bold text-slate-900 leading-snug break-words w-full text-[13px] sm:text-sm line-clamp-2"
              >
                {profile.nama}
              </h3>
            </div>
          ) : (
            <h3
              title={profile.nama}
              className="font-display font-bold text-slate-900 leading-snug break-words w-full text-base sm:text-[17px]"
            >
              {profile.nama}
            </h3>
          )}

          {/* Organizational Role */}
          <p
            title={profile.jabatan}
            className={`font-semibold leading-snug break-words w-full ${theme.roleText} ${
              compact
                ? 'mt-0.5 text-[11px] sm:text-xs line-clamp-2 min-h-[2rem]'
                : 'mt-1 text-xs sm:text-sm'
            }`}
          >
            {profile.jabatan}
          </p>

          {/* Clean Color-Coded Training Levels (No Abbreviations) */}
          {compact ? (
            <div className="mt-2 min-h-[44px] flex flex-wrap items-start content-start justify-center gap-1 w-full">
              {displayedJenjang.map((jenjang) => {
                const levelStyle = getJenjangColorStyle(jenjang);
                return (
                  <span
                    key={jenjang}
                    title={jenjang}
                    className={`inline-flex items-center max-w-full truncate px-2 py-0.5 rounded-md border text-[10px] font-semibold leading-tight ${levelStyle.badge}`}
                  >
                    {jenjang}
                  </span>
                );
              })}
              {remainingJenjangCount > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold leading-tight">
                  +{remainingJenjangCount}
                </span>
              )}
            </div>
          ) : (
            jenjangList.length > 0 && (
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
                {jenjangList.map((jenjang) => {
                  const levelStyle = getJenjangColorStyle(jenjang);
                  return (
                    <span
                      key={jenjang}
                      className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold leading-tight ${levelStyle.badge}`}
                    >
                      {jenjang}
                    </span>
                  );
                })}
              </div>
            )
          )}
        </div>

        {/* Contact, View Detail & Social Actions Footer */}
        {(compact || waUrl || socialItems.length > 0 || onViewDetail) && (
          <div
            className={`border-t w-full ${theme.divider} ${
              compact ? 'mt-auto pt-3 space-y-2' : 'mt-5 pt-4 space-y-3'
            }`}
          >
            {/* Action Buttons Row: Hubungi WA + View Detail on the right */}
            {(waUrl || onViewDetail) && (
              <div className="flex items-center gap-1.5 w-full">
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex-1 min-w-0 inline-flex items-center justify-center rounded-xl font-semibold transition-all shadow-xs whitespace-nowrap ${theme.waButton} ${
                      compact
                        ? 'gap-1 px-2 h-8 text-[11px]'
                        : 'gap-2 px-4 py-2.5 text-xs'
                    }`}
                  >
                    <MessageCircle size={compact ? 13 : 15} className="shrink-0" />
                    <span className="truncate">{compact ? 'Hubungi WA' : 'Hubungi WhatsApp'}</span>
                  </a>
                )}

                {onViewDetail && (
                  <button
                    type="button"
                    onClick={() => onViewDetail(profile)}
                    title="Lihat profil lengkap"
                    aria-label={`Lihat profil lengkap ${profile.nama}`}
                    className={`inline-flex items-center justify-center rounded-xl border font-semibold transition-colors cursor-pointer shrink-0 ${theme.viewButton} ${
                      waUrl
                        ? compact
                          ? 'w-8 h-8'
                          : 'px-3 py-2.5 gap-1.5 text-xs'
                        : compact
                          ? 'flex-1 h-8 gap-1.5 px-2.5 text-[11px]'
                          : 'flex-1 py-2.5 gap-1.5 px-4 text-xs'
                    }`}
                  >
                    <Eye size={compact ? 14 : 15} className="shrink-0" />
                    {(!waUrl || !compact) && <span>{waUrl ? 'View' : 'Lihat Detail'}</span>}
                  </button>
                )}
              </div>
            )}

            {/* Social Icons Row (fixed min-height in compact mode for uniform card height) */}
            {compact ? (
              <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-[28px] pt-0.5">
                {socialItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.key}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={item.label}
                      aria-label={`${item.label} ${profile.nama}`}
                      className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center transition-all ${item.baseClass}`}
                    >
                      <Icon size={13} />
                    </a>
                  );
                })}
              </div>
            ) : (
              socialItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  {socialItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <a
                        key={item.key}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={item.label}
                        aria-label={`${item.label} ${profile.nama}`}
                        className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-all ${item.baseClass}`}
                      >
                        <Icon size={16} />
                      </a>
                    );
                  })}
                </div>
              )
            )}
          </div>
        )}
      </div>
    </article>
  );
};
