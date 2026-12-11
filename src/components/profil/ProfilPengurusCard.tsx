import React from 'react';
import {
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
  formatWhatsappDisplay,
  getProfileInitials,
  isSafeDisplayUrl,
} from '../../utils/profilPengurusUtils';

interface ProfilPengurusCardProps {
  profile: ProfilPengurus;
  showStatusBadge?: boolean;
  compact?: boolean;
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
}) => {
  const waUrl = buildWhatsappUrl(profile.whatsapp);
  const waDisplay = formatWhatsappDisplay(profile.whatsapp);
  const jenjangList = Array.isArray(profile.jenjang_pelatihan)
    ? profile.jenjang_pelatihan.filter(Boolean)
    : [];

  const socialItems = [
    {
      key: 'instagram',
      label: 'Instagram',
      url: profile.instagram,
      icon: Instagram,
      hoverClass: 'hover:bg-pink-50 hover:text-pink-600 hover:border-pink-200',
    },
    {
      key: 'facebook',
      label: 'Facebook',
      url: profile.facebook,
      icon: Facebook,
      hoverClass: 'hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200',
    },
    {
      key: 'tiktok',
      label: 'TikTok',
      url: profile.tiktok,
      icon: TikTokIcon,
      hoverClass: 'hover:bg-slate-900 hover:text-white hover:border-slate-900',
    },
    {
      key: 'youtube',
      label: 'YouTube',
      url: profile.youtube,
      icon: Youtube,
      hoverClass: 'hover:bg-red-50 hover:text-red-600 hover:border-red-200',
    },
    {
      key: 'website',
      label: 'Website',
      url: profile.website,
      icon: Globe,
      hoverClass: 'hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200',
    },
    {
      key: 'sosial_media_lain',
      label: 'Media Sosial Lainnya',
      url: profile.sosial_media_lain,
      icon: Link2,
      hoverClass: 'hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200',
    },
  ].filter((item) => isSafeDisplayUrl(item.url));

  const initials = getProfileInitials(profile.nama);

  return (
    <article
      className={`group bg-white rounded-2xl border border-slate-200/85 shadow-xs hover:shadow-md hover:border-emerald-300/80 transition-all duration-200 flex flex-col justify-between text-center h-full ${
        compact ? 'p-3.5 sm:p-4' : 'p-6'
      }`}
    >
      <div className="flex flex-col items-center">
        {/* Optional Status Indicator (used in Admin preview) */}
        {showStatusBadge && (
          <div className="w-full flex justify-end mb-2">
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md ${
                profile.status === 'aktif'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              {profile.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>
        )}

        {/* Circular 1:1 Profile Avatar */}
        <div
          className={`relative rounded-full overflow-hidden border border-emerald-200/80 bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center shrink-0 shadow-xs ${
            compact
              ? 'w-16 h-16 sm:w-[74px] sm:h-[74px] ring-2 ring-emerald-50 mb-3'
              : 'w-24 h-24 sm:w-28 sm:h-28 ring-4 ring-emerald-50 mb-4'
          }`}
        >
          <SmartAvatarImg
            src={profile.foto}
            alt={`Foto ${profile.nama}`}
            size={compact ? 180 : 280}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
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
        <h3
          className={`font-display font-bold text-slate-900 leading-snug break-words w-full ${
            compact ? 'text-[13px] sm:text-sm' : 'text-base sm:text-[17px]'
          }`}
        >
          {profile.nama}
        </h3>

        {/* Organizational Role */}
        <p
          className={`font-medium text-emerald-700 leading-snug break-words w-full ${
            compact ? 'mt-0.5 text-[11px] sm:text-xs' : 'mt-1 text-xs sm:text-sm'
          }`}
        >
          {profile.jabatan}
        </p>

        {/* Training Level Badges */}
        {jenjangList.length > 0 && (
          <div
            className={`flex flex-wrap items-center justify-center ${
              compact ? 'mt-2.5 gap-1' : 'mt-3.5 gap-1.5'
            }`}
          >
            {jenjangList.map((jenjang) => (
              <span
                key={jenjang}
                className={`inline-flex items-center rounded-lg bg-emerald-50/90 text-emerald-800 border border-emerald-200/70 font-semibold leading-tight ${
                  compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
                }`}
              >
                {jenjang}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Contact & Social Actions Footer (only rendered when filled) */}
      {(waUrl || socialItems.length > 0) && (
        <div
          className={`border-t border-slate-100 ${
            compact ? 'mt-3.5 pt-3 space-y-2' : 'mt-5 pt-4 space-y-3'
          }`}
        >
          {waUrl && (
            <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
              <p
                className={`font-mono tabular-nums text-slate-500 truncate ${
                  compact ? 'text-[10px]' : 'text-xs'
                }`}
              >
                {waDisplay}
              </p>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`w-full inline-flex items-center justify-center rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors shadow-2xs whitespace-nowrap ${
                  compact
                    ? 'gap-1.5 px-2.5 py-2 text-[11px]'
                    : 'gap-2 px-4 py-2.5 text-xs'
                }`}
              >
                <MessageCircle size={compact ? 13 : 15} className="shrink-0" />
                <span>{compact ? 'Hubungi WA' : 'Hubungi WhatsApp'}</span>
              </a>
            </div>
          )}

          {socialItems.length > 0 && (
            <div
              className={`flex flex-wrap items-center justify-center pt-0.5 ${
                compact ? 'gap-1.5' : 'gap-2'
              }`}
            >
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
                    className={`bg-slate-50 border border-slate-200/90 text-slate-600 inline-flex items-center justify-center transition-all ${
                      compact ? 'w-7 h-7 sm:w-8 sm:h-8 rounded-lg' : 'w-9 h-9 rounded-xl'
                    } ${item.hoverClass}`}
                  >
                    <Icon size={compact ? 14 : 16} />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
};
