import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ShieldCheck,
  Link2,
  ExternalLink,
  CheckCircle2,
  MessageCircle,
  Loader2,
  AlertCircle,
  CreditCard,
  Award,
  Clock
} from 'lucide-react';
import { User } from '../../types';
import { sheetsService } from '../../services/sheetsService';
import {
  getRoleUpgradeConfig,
  isValidSafeExternalUrl,
  buildMedkomUpgradeWaUrl,
  KTA_REGISTRATION_URL,
  DEFAULT_MEDKOM_WA
} from '../../utils/roleUpgradeConfig';

export interface RoleUpgradeTarget {
  id: string;
  label?: string;
  price?: string;
}

interface RoleUpgradeRequestModalProps {
  isOpen: boolean;
  role: RoleUpgradeTarget | null;
  user: User | null;
  waNumber?: string;
  onClose: () => void;
  onSubmitted?: (result: {
    roleId: string;
    roleLabel: string;
    noKta: string;
    documentUrl: string;
    upgradeRequests: string[];
    upgradeRequestDetails?: Record<string, any>;
    synced?: boolean;
  }) => void;
}

export default function RoleUpgradeRequestModal({
  isOpen,
  role,
  user,
  waNumber = DEFAULT_MEDKOM_WA,
  onClose,
  onSubmitted,
}: RoleUpgradeRequestModalProps) {
  const config = React.useMemo(
    () => (role ? getRoleUpgradeConfig(role.id, role.label, role.price) : null),
    [role]
  );

  const [noKta, setNoKta] = React.useState('');
  const [documentUrl, setDocumentUrl] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submittedInfo, setSubmittedInfo] = React.useState<{
    roleLabel: string;
    fee: string;
    noKta: string;
    documentUrl: string;
    documentLabel: string;
    synced: boolean;
  } | null>(null);

  React.useEffect(() => {
    if (isOpen && role) {
      const existingKta = String(
        (user as any)?.noKta || (user as any)?.nomorKta || (user as any)?.nbm || ''
      ).trim();
      setNoKta(existingKta);
      setDocumentUrl('');
      setError(null);
      setSubmittedInfo(null);
      setSubmitting(false);
    }
  }, [isOpen, role?.id, user]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !role || !config || !user) return null;

  const cleanNoKta = noKta.trim();
  const cleanDocUrl = documentUrl.trim();
  const isFormComplete = cleanNoKta.length > 0 && cleanDocUrl.length > 0;
  const effectiveFee = role.price || config.defaultFee;
  const isFreeRole =
    effectiveFee.replace(/\s+/g, '').toLowerCase() === 'rp0' ||
    effectiveFee.toLowerCase().includes('gratis') ||
    effectiveFee.toLowerCase().includes('free');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!cleanNoKta) {
      setError('Nomor KTA HW wajib diisi terlebih dahulu.');
      return;
    }
    if (!cleanDocUrl) {
      setError(`${config.inputLabel} wajib diisi.`);
      return;
    }
    if (!isValidSafeExternalUrl(cleanDocUrl)) {
      setError('Link Drive harus berupa URL valid yang diawali https:// (contoh: https://drive.google.com/...).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await sheetsService.requestUpgrade(user.id, config.id, user, {
        noKta: cleanNoKta,
        documentUrl: cleanDocUrl,
        roleLabel: config.label,
        documentLabel: config.inputLabel,
        fee: effectiveFee,
      });

      if (!res?.success) {
        setError(res?.message || 'Gagal mengirim pengajuan hak akses role. Coba lagi.');
        return;
      }

      const currentReqs = Array.isArray(user.upgradeRequests) ? user.upgradeRequests : [];
      const nextReqs = Array.isArray(res.upgradeRequests)
        ? res.upgradeRequests
        : currentReqs.includes(config.id)
        ? currentReqs
        : [...currentReqs, config.id];

      setSubmittedInfo({
        roleLabel: config.label,
        fee: effectiveFee,
        noKta: cleanNoKta,
        documentUrl: cleanDocUrl,
        documentLabel: config.inputLabel,
        synced: Boolean(res.synced),
      });

      onSubmitted?.({
        roleId: config.id,
        roleLabel: config.label,
        noKta: cleanNoKta,
        documentUrl: cleanDocUrl,
        upgradeRequests: nextReqs,
        upgradeRequestDetails: res.upgradeRequestDetails,
        synced: Boolean(res.synced),
      });
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat mengirim pengajuan.');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappUrl = submittedInfo
    ? buildMedkomUpgradeWaUrl({
        waNumber,
        roleLabel: submittedInfo.roleLabel,
        fee: submittedInfo.fee,
        namaLengkap: user.namaLengkap || '',
        email: user.email || '',
        asalKwarda: user.asalKwarda || user.qabilah || '',
        noKta: submittedInfo.noKta,
        documentLabel: submittedInfo.documentLabel,
        documentUrl: submittedInfo.documentUrl,
      })
    : '';

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="role-upgrade-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !submitting) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.18 }}
          className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-4 bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                {submittedInfo ? <CheckCircle2 size={20} /> : <Award size={20} />}
              </div>
              <div className="min-w-0">
                <h3
                  id="role-upgrade-modal-title"
                  className="text-base font-display font-black leading-tight truncate"
                >
                  {submittedInfo ? 'Pengajuan Hak Akses Terkirim' : 'Pengajuan Hak Akses Role'}
                </h3>
                <p className="text-[11px] text-emerald-50/90 font-medium truncate">
                  {submittedInfo
                    ? 'Tersimpan realtime ke Database SATU HW'
                    : 'Lengkapi persyaratan pengajuan role di bawah ini'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              aria-label="Tutup"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto space-y-5">
            {!submittedInfo ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Nama Role (Otomatis) */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center justify-between">
                    <span>Nama Role</span>
                    <span className="text-teal-700 normal-case font-extrabold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                      Biaya: {isFreeRole ? 'Gratis (Rp 0)' : effectiveFee}
                    </span>
                  </label>
                  <div className="w-full px-4 py-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-sm font-black text-emerald-950 flex items-center justify-between gap-2">
                    <span>{config.label}</span>
                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                  </div>
                </div>

                {/* Nomor KTA HW */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="upgrade-no-kta"
                    className="text-[11px] font-black text-slate-600 uppercase tracking-wider block"
                  >
                    Nomor KTA HW <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="upgrade-no-kta"
                    type="text"
                    required
                    value={noKta}
                    onChange={(e) => setNoKta(e.target.value)}
                    placeholder="Masukkan Nomor KTA HW Anda (contoh: 11.33.0001)"
                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:bg-white transition-all"
                  />
                  <p className="text-[11px] text-slate-600 leading-relaxed pl-1">
                    Jika belum mempunyai silahkan buat di:{' '}
                    <a
                      href={KTA_REGISTRATION_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 inline-flex items-center gap-0.5"
                    >
                      {KTA_REGISTRATION_URL}
                      <ExternalLink size={11} />
                    </a>
                  </p>
                </div>

                {/* Dynamic Requirement Drive Link */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="upgrade-doc-url"
                    className="text-[11px] font-black text-slate-600 uppercase tracking-wider block"
                  >
                    {config.inputLabel} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Link2
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      id="upgrade-doc-url"
                      type="url"
                      required
                      value={documentUrl}
                      onChange={(e) => setDocumentUrl(e.target.value)}
                      placeholder={config.inputPlaceholder}
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:bg-white transition-all"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed pl-1">
                    Syarat: <strong>{config.requirementLabel}</strong>. Pastikan akses link Google Drive disetel ke{' '}
                    <span className="font-semibold text-slate-700">"Siapa saja yang memiliki link dapat melihat"</span>.
                  </p>
                </div>

                {/* Error Notice */}
                {error && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-start gap-2.5">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !isFormComplete}
                    className="flex-1 sm:flex-none px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        Mengirim Ajuan...
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={15} />
                        Ajukan
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              /* Post-Submit Notification: Payment & Verification Info + WhatsApp Medkom HW Jateng */
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-950 space-y-1">
                    <p className="font-black text-sm text-emerald-900">
                      Ajuan Role {submittedInfo.roleLabel} Berhasil Dikirim!
                    </p>
                    <p className="leading-relaxed text-emerald-800">
                      Data pengajuan Anda telah tersimpan{' '}
                      {submittedInfo.synced ? 'secara realtime di Google Spreadsheet' : 'dan masuk antrian sinkronisasi'}.
                    </p>
                  </div>
                </div>

                {/* Summary of Submitted Data */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-semibold">Nama Role</span>
                    <span className="font-black text-slate-900 text-right">{submittedInfo.roleLabel}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-semibold">Nomor KTA HW</span>
                    <span className="font-mono font-bold text-slate-900 text-right">{submittedInfo.noKta}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-semibold shrink-0">Dokumen</span>
                    <a
                      href={submittedInfo.documentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-teal-700 hover:text-teal-800 underline underline-offset-2 inline-flex items-center gap-1 truncate max-w-[230px]"
                    >
                      <span className="truncate">Lihat Link Drive</span>
                      <ExternalLink size={12} className="shrink-0" />
                    </a>
                  </div>
                </div>

                {/* Payment Upgrade Notification */}
                <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                      <CreditCard size={15} className="text-amber-600" />
                      Informasi Pembayaran Upgrade
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 text-xs font-black">
                      {isFreeRole ? 'Gratis (Rp 0)' : submittedInfo.fee}
                    </span>
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    {isFreeRole ? (
                      <>
                        Biaya upgrade untuk role <strong>{submittedInfo.roleLabel}</strong> adalah{' '}
                        <strong>Gratis (Rp 0)</strong> dengan melampirkan SK yang sah.
                      </>
                    ) : (
                      <>
                        Biaya upgrade untuk role <strong>{submittedInfo.roleLabel}</strong> adalah{' '}
                        <strong>{submittedInfo.fee}</strong>.
                      </>
                    )}
                  </p>
                  <div className="p-2.5 rounded-xl bg-white/80 border border-amber-200/90 text-[11px] font-bold text-emerald-800 leading-relaxed">
                    Bagi Peserta Pelatihan di Jawa Tengah dan telah Lulus biaya Free.
                  </div>
                </div>

                {/* Verification & WhatsApp Notice */}
                <div className="p-4 rounded-2xl bg-sky-50/80 border border-sky-200 flex items-start gap-2.5 text-xs text-sky-950">
                  <Clock size={16} className="text-sky-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Tunggu Verifikasi dan Persetujuan dari Admin</strong>, silakan lakukan konfirmasi ke{' '}
                    <strong>WhatsApp Medkom HW Jateng</strong> melalui tombol di bawah ini.
                  </p>
                </div>

                {/* CTA Buttons */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
                  >
                    <MessageCircle size={16} />
                    Konfirmasi ke WhatsApp Medkom HW Jateng
                  </a>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
