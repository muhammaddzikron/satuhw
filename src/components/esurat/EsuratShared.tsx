import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  Lock,
  X,
} from 'lucide-react';
import {
  ESURAT_PENGAJUAN_STATUS_META,
  EsuratHistoryEntry,
  EsuratKeluarStatus,
  EsuratPengajuanStatus,
  formatEsuratDate,
  getGoogleDriveDownloadUrl,
  isValidSafeHttpUrl,
} from '../../types/esurat';

export const EsuratPengajuanBadge: React.FC<{ status: EsuratPengajuanStatus }> = ({ status }) => {
  const meta = ESURAT_PENGAJUAN_STATUS_META[status] || ESURAT_PENGAJUAN_STATUS_META['Menunggu Verifikasi'];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {status}
    </span>
  );
};

export const EsuratKeluarBadge: React.FC<{ status: EsuratKeluarStatus; locked?: boolean }> = ({ status, locked }) => {
  const cls =
    status === 'terbit'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'arsip'
      ? 'bg-slate-100 text-slate-700 border-slate-300'
      : 'bg-amber-50 text-amber-700 border-amber-200';
  const label = status === 'terbit' ? 'Terbit' : status === 'arsip' ? 'Arsip' : 'Draft';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {locked && <Lock className="h-3 w-3" />}
      {label}
    </span>
  );
};

export const EsuratModalShell: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, onClose, maxWidthClass = 'max-w-2xl', children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-4 backdrop-blur-[2px]">
    <div className={`relative flex max-h-[92vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl`}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-emerald-900 via-teal-800 to-emerald-800 px-5 py-4 text-white">
        <div className="min-w-0">
          {subtitle && <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">{subtitle}</p>}
          <h3 className="truncate text-base sm:text-lg font-bold">{title}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
          aria-label="Tutup"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
    </div>
  </div>
);

export const EsuratConfirmModal: React.FC<{
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ title, message, confirmLabel = 'Ya, Lanjutkan', danger = false, loading = false, onConfirm, onCancel }) => (
  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
      <div className="flex items-start gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${danger ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'}`}>
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h4 className="text-base font-bold text-slate-900">{title}</h4>
          <p className="mt-1 text-sm text-slate-600 leading-relaxed">{message}</p>
        </div>
      </div>
      <div className="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={onCancel}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className={`rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50 ${
            danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-700 hover:bg-emerald-800'
          }`}
        >
          {loading ? 'Memproses...' : confirmLabel}
        </button>
      </div>
    </div>
  </div>
);

export const EsuratDriveLinks: React.FC<{
  url?: string;
  fileName?: string;
  compact?: boolean;
}> = ({ url, fileName, compact = false }) => {
  if (!url || !isValidSafeHttpUrl(url)) {
    return <span className="text-xs text-slate-400">Belum ada tautan dokumen</span>;
  }
  const downloadUrl = getGoogleDriveDownloadUrl(url);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 transition hover:bg-emerald-100 ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`}
      >
        <ExternalLink className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        {fileName ? `Buka (${fileName.slice(0, 22)})` : 'Lihat Dokumen'}
      </a>
      {downloadUrl && (
        <a
          href={downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 font-semibold text-sky-700 transition hover:bg-sky-100 ${
            compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <Download className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          Unduh
        </a>
      )}
    </div>
  );
};

export const EsuratCopyButton: React.FC<{ text: string; label?: string }> = ({ text, label = 'Salin' }) => {
  const [copied, setCopied] = React.useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };
  if (!text) return null;
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
      title={`Salin ${text}`}
    >
      {copied ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
      {copied ? 'Disalin' : label}
    </button>
  );
};

export const EsuratHistoryTimeline: React.FC<{ entries: EsuratHistoryEntry[] }> = ({ entries }) => {
  if (!entries || entries.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
        Belum ada riwayat perubahan tercatat.
      </div>
    );
  }
  const sorted = [...entries].reverse();
  return (
    <div className="space-y-3">
      {sorted.map((item, idx) => (
        <div key={`${item.timestamp}-${idx}`} className="relative flex gap-3 pl-1">
          <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <History className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs font-bold text-slate-800">{item.status || item.action}</span>
              <span className="text-[11px] text-slate-500">{formatEsuratDate(item.timestamp, true)}</span>
            </div>
            {item.note && <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.note}</p>}
            <p className="mt-1 text-[11px] text-slate-400">
              Oleh: {item.actor_name} {item.actor_role ? `(${item.actor_role})` : ''}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};

export const EsuratToastBanner: React.FC<{
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  if (!toast) return null;
  const cls =
    toast.type === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : toast.type === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : 'border-sky-200 bg-sky-50 text-sky-800';
  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-sm ${cls}`}>
      <span>{toast.message}</span>
      <button type="button" onClick={onDismiss} className="rounded p-0.5 hover:bg-black/5">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
