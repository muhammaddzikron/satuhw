import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  MessageCircle,
  Phone,
  Mail,
  HelpCircle,
  Info,
} from 'lucide-react';
import { FinancePaymentStatus, FinanceTreasurerContact } from '../../../types';
import {
  buildBendaharaGeneralWaUrl,
  formatWhatsappDisplay,
  getPaymentStatusLabel,
} from '../../../utils/keuanganUtils';
import { SmartAvatarImg } from '../../common/SmartAvatarImg';

interface FinanceStatusBadgeProps {
  status: FinancePaymentStatus;
  emptyLabel?: string;
  hasBills?: boolean;
  size?: 'sm' | 'md';
}

export const FinanceStatusBadge: React.FC<FinanceStatusBadgeProps> = ({
  status,
  emptyLabel = 'Belum Ada Tagihan',
  hasBills = true,
  size = 'sm',
}) => {
  const padClass = size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[11px]';

  if (!hasBills) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 font-bold whitespace-nowrap ${padClass}`}
      >
        <Info size={size === 'md' ? 14 : 12} className="shrink-0" />
        <span>{emptyLabel}</span>
      </span>
    );
  }

  if (status === 'lunas') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 font-bold whitespace-nowrap ${padClass}`}
      >
        <CheckCircle2 size={size === 'md' ? 14 : 12} className="shrink-0 text-emerald-600" />
        <span>{getPaymentStatusLabel(status)}</span>
      </span>
    );
  }

  if (status === 'kurang') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 text-orange-700 font-bold whitespace-nowrap ${padClass}`}
      >
        <Clock size={size === 'md' ? 14 : 12} className="shrink-0 text-orange-600" />
        <span>{getPaymentStatusLabel(status)}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border border-yellow-300 bg-yellow-50 text-yellow-800 font-bold whitespace-nowrap ${padClass}`}
    >
      <AlertTriangle size={size === 'md' ? 14 : 12} className="shrink-0 text-yellow-600" />
      <span>{getPaymentStatusLabel(status)}</span>
    </span>
  );
};

interface BendaharaContactCardProps {
  treasurer: FinanceTreasurerContact | null;
  orgName: string;
  compact?: boolean;
}

export const BendaharaContactCard: React.FC<BendaharaContactCardProps> = ({
  treasurer,
  orgName,
  compact = false,
}) => {
  const isAvailable = Boolean(
    treasurer &&
      treasurer.status === 'aktif' &&
      treasurer.namaBendahara &&
      treasurer.noWhatsapp &&
      treasurer.noWhatsapp.length >= 9
  );

  const waUrl = isAvailable && treasurer
    ? buildBendaharaGeneralWaUrl(treasurer.noWhatsapp, orgName)
    : '';

  return (
    <div
      className={`bg-white rounded-3xl border border-emerald-100 shadow-xs overflow-hidden ${
        compact ? 'p-5' : 'p-6'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4 min-w-0">
          {isAvailable && treasurer ? (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border border-emerald-200 bg-emerald-50 shrink-0 flex items-center justify-center">
              <SmartAvatarImg
                src={treasurer.fotoUrl}
                name={treasurer.namaBendahara}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 text-slate-500 shrink-0 flex items-center justify-center">
              <HelpCircle size={26} />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[11px] font-bold text-emerald-700 tracking-wide">
              BUTUH BANTUAN KEUANGAN?
            </p>

            {isAvailable && treasurer ? (
              <>
                <h4 className="text-base sm:text-lg font-display font-black text-slate-900 leading-snug truncate">
                  {treasurer.namaBendahara}
                </h4>
                <p className="text-xs font-semibold text-slate-600">
                  {treasurer.jabatan || 'Bendahara Kwartir Wilayah'}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-emerald-800">
                    <Phone size={13} className="text-emerald-600 shrink-0" />
                    {formatWhatsappDisplay(treasurer.noWhatsapp)}
                  </span>
                  {treasurer.email && (
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Mail size={13} className="text-slate-400 shrink-0" />
                      {treasurer.email}
                    </span>
                  )}
                </div>

                {treasurer.keterangan && (
                  <p className="text-xs text-slate-500 leading-relaxed pt-1">
                    {treasurer.keterangan}
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-1 pt-0.5">
                <h4 className="text-sm sm:text-base font-bold text-slate-800">
                  Kontak Bendahara belum tersedia
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Kontak Bendahara Wilayah sedang belum diatur atau dinonaktifkan. Apabila terdapat
                  pertanyaan atau ketidaksesuaian data keuangan, silakan hubungi administrator SATU HW Jateng.
                </p>
              </div>
            )}
          </div>
        </div>

        {isAvailable && waUrl && (
          <div className="shrink-0 flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-1.5">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
            >
              <MessageCircle size={16} />
              <span>HUBUNGI BENDAHARA</span>
            </a>
            <span className="text-[10px] text-slate-400 text-center md:text-right">
              Pesan WhatsApp otomatis terisi identitas {orgName}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
