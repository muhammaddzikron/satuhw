import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
  AlertTriangle
} from 'lucide-react';
import {
  buildFullAppBackup,
  parseFullAppBackupFile,
  restoreFullAppBackup,
  type BackupPreviewInfo,
  type FullAppBackupPayload
} from '../../services/fullBackupService';
import type { User } from '../../types';

interface SuperAdminJsonBackupCardProps {
  user: User | null;
  lastJsonBackup?: string;
  onBackupCompleted?: (timestampLabel: string) => void;
  onRestoreCompleted?: (payload: FullAppBackupPayload) => Promise<void> | void;
  showToast?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SuperAdminJsonBackupCard: React.FC<SuperAdminJsonBackupCardProps> = ({
  user,
  lastJsonBackup,
  onBackupCompleted,
  onRestoreCompleted,
  showToast
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);

  const [selectedFileName, setSelectedFileName] = useState('');
  const [previewInfo, setPreviewInfo] = useState<BackupPreviewInfo | null>(null);
  const [syncToCloud, setSyncToCloud] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleDownloadJsonBackup = async () => {
    if (isExporting || isRestoring) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsExporting(true);
    setProgressPct(5);
    setProgressLabel('Menyiapkan backup lengkap aplikasi...');

    try {
      const { payload, filename, jsonString } = await buildFullAppBackup({
        actor: user,
        onProgress: (label, pct) => {
          setProgressLabel(label);
          setProgressPct(pct);
        }
      });

      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const nowLabel = new Date().toLocaleString('id-ID');
      onBackupCompleted?.(nowLabel);

      const summaryText = `Backup JSON berhasil diunduh (${payload.counts.members} anggota, ${payload.counts.trainingApplications} pelatihan, ${payload.counts.activities} kegiatan, ${payload.counts.keuanganBills + payload.counts.keuanganPayments} data keuangan).`;
      setSuccessMsg(summaryText);
      showToast?.('success', 'File backup JSON lengkap berhasil diunduh!');
    } catch (err: any) {
      const msg = err?.message || 'Gagal membuat file backup JSON.';
      setErrorMsg(msg);
      showToast?.('error', msg);
    } finally {
      setIsExporting(false);
      setProgressPct(0);
      setProgressLabel('');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setSuccessMsg('');
    setSelectedFileName(file.name);

    try {
      const text = await file.text();
      const parsed = parseFullAppBackupFile(text);
      if (!parsed.valid || !parsed.payload) {
        setPreviewInfo(null);
        const msg = parsed.error || 'File JSON tidak valid.';
        setErrorMsg(msg);
        showToast?.('error', msg);
        return;
      }
      setPreviewInfo(parsed);
    } catch (err: any) {
      setPreviewInfo(null);
      const msg = err?.message || 'Gagal membaca file JSON yang diunggah.';
      setErrorMsg(msg);
      showToast?.('error', msg);
    }
  };

  const handleExecuteRestore = async () => {
    if (!previewInfo?.valid || !previewInfo.payload || isRestoring || isExporting) return;

    setErrorMsg('');
    setSuccessMsg('');
    setIsRestoring(true);
    setProgressPct(5);
    setProgressLabel('Memulai proses restore data...');

    try {
      const result = await restoreFullAppBackup({
        payload: previewInfo.payload,
        actor: user,
        syncToCloud,
        onProgress: (label, pct) => {
          setProgressLabel(label);
          setProgressPct(pct);
        }
      });

      await onRestoreCompleted?.(previewInfo.payload);

      const syncNotes: string[] = [];
      if (result.firestoreSynced) syncNotes.push('Firestore');
      if (result.sheetsSynced) syncNotes.push('Google Spreadsheet');
      if (result.qrRestored) syncNotes.push('Server QR Presensi');

      const summary = `Restore berhasil! Dipulihkan: ${result.restoredDomains.join(', ')}.${
        syncNotes.length > 0 ? ` Tersinkron ke: ${syncNotes.join(', ')}.` : ''
      }${result.warnings.length > 0 ? ` Catatan: ${result.warnings.join('; ')}` : ''}`;

      setSuccessMsg(summary);
      setPreviewInfo(null);
      setSelectedFileName('');
      showToast?.('success', 'Seluruh data backup JSON berhasil direstore!');
    } catch (err: any) {
      const msg = err?.message || 'Gagal memulihkan data dari file JSON.';
      setErrorMsg(msg);
      showToast?.('error', msg);
    } finally {
      setIsRestoring(false);
      setProgressPct(0);
      setProgressLabel('');
    }
  };

  const counts = previewInfo?.payload?.counts;

  return (
    <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0 shadow-sm">
            <FileJson size={24} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h5 className="text-sm sm:text-base font-black text-slate-900">
                Backup &amp; Restore Seluruh Data (JSON)
              </h5>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                <ShieldCheck size={11} /> Khusus Super Admin
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Unduh arsip penuh seluruh data aplikasi dalam format <span className="font-mono font-semibold text-slate-700">.json</span> (Anggota, Pelatihan, Kegiatan, Materi, Konten, Kwarda/PTMA, Keuangan Firestore, SKT HW, Artikel, Pengurus, GPT HW, QR Presensi, &amp; Pengaturan), atau unggah file JSON untuk restore data.
            </p>
            {lastJsonBackup && (
              <p className="text-[11px] font-semibold text-emerald-700 mt-1 tabular-nums">
                Backup JSON terakhir: {lastJsonBackup}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Action Boxy Grid */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handleDownloadJsonBackup}
          disabled={isExporting || isRestoring}
          className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 hover:border-emerald-400 text-left flex items-center gap-3.5 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed group"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
            {isExporting ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-slate-900">
              {isExporting ? 'Menyusun Backup JSON...' : 'Backup Seluruh Data (JSON)'}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              Unduh file <span className="font-mono">.json</span> lengkap ke perangkat Anda
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isExporting || isRestoring}
          className="p-4 rounded-2xl border border-blue-200 bg-blue-50/60 hover:bg-blue-50 hover:border-blue-400 text-left flex items-center gap-3.5 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed group"
        >
          <div className="w-11 h-11 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
            {isRestoring ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-slate-900">
              {isRestoring ? 'Sedang Memulihkan Data...' : 'Upload & Restore JSON'}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              Pilih file backup <span className="font-mono">.json</span> untuk memulihkan data
            </div>
          </div>
        </button>
      </div>

      {/* Progress Bar */}
      {(isExporting || isRestoring) && progressLabel && (
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-2 min-w-0 truncate">
              <Loader2 size={14} className="animate-spin text-emerald-700 shrink-0" />
              <span className="truncate">{progressLabel}</span>
            </span>
            <span className="font-mono tabular-nums text-emerald-700 shrink-0">{progressPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-200"
              style={{ width: `${Math.min(100, Math.max(5, progressPct))}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Alert */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
            <span className="font-semibold leading-relaxed">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer shrink-0"
            aria-label="Tutup pesan error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Success Alert */}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            <span className="font-semibold leading-relaxed">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 cursor-pointer shrink-0"
            aria-label="Tutup pesan sukses"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Uploaded JSON Preview & Confirmation Panel */}
      {previewInfo?.valid && previewInfo.payload && counts && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-amber-200/80">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-black text-amber-900">
                <Database size={15} className="text-amber-700 shrink-0" />
                <span className="truncate">Pratinjau File Backup: {selectedFileName || 'backup.json'}</span>
              </div>
              <div className="text-[11px] text-amber-800 mt-0.5">
                Diekspor pada:{' '}
                <span className="font-semibold tabular-nums">
                  {previewInfo.payload.exportedAt
                    ? new Date(previewInfo.payload.exportedAt).toLocaleString('id-ID')
                    : '-'}
                </span>
                {' · '}Oleh: <span className="font-semibold">{previewInfo.payload.exportedBy || 'Super Admin'}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewInfo(null);
                setSelectedFileName('');
              }}
              disabled={isRestoring}
              className="self-start sm:self-auto px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-900 text-[11px] font-semibold hover:bg-amber-100 cursor-pointer"
            >
              Tutup
            </button>
          </div>

          {previewInfo.warnings.length > 0 && (
            <div className="p-2.5 rounded-xl bg-white/80 border border-amber-300 text-[11px] text-amber-900 font-medium">
              {previewInfo.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-xs">
            {[
              { label: 'Anggota', value: counts.members },
              { label: 'Peserta Pelatihan', value: counts.trainingApplications },
              { label: 'Kegiatan & Pelatihan', value: counts.activities },
              { label: 'Peserta Kegiatan', value: counts.activityApplications },
              { label: 'Materi & Konten', value: counts.materi + counts.contents },
              { label: 'Kwarda / PTMA', value: counts.kwardaPtmaTotal },
              { label: 'Keuangan Kwarda', value: counts.keuanganFeeTypes + counts.keuanganBills + counts.keuanganPayments },
              { label: 'SKT HW', value: counts.sktTotal },
              { label: 'Artikel Berita', value: counts.articles },
              { label: 'Profil Pengurus', value: counts.profilPengurus },
              { label: 'QR Presensi', value: counts.qrRecords + counts.qrAttendances },
              { label: 'Key Lokal', value: counts.localStorageKeys }
            ].map((stat) => (
              <div
                key={stat.label}
                className="bg-white px-3 py-2 rounded-xl border border-amber-200/80 flex items-center justify-between gap-2"
              >
                <span className="text-[11px] font-medium text-slate-600 truncate">{stat.label}</span>
                <span className="text-xs font-black text-slate-900 tabular-nums shrink-0">{stat.value}</span>
              </div>
            ))}
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-800 bg-white/90 p-3 rounded-xl border border-amber-200/80 cursor-pointer">
            <input
              type="checkbox"
              checked={syncToCloud}
              onChange={(e) => setSyncToCloud(e.target.checked)}
              disabled={isRestoring}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-700 accent-emerald-700 cursor-pointer shrink-0"
            />
            <div>
              <span className="font-bold block">Sinkronkan hasil restore ke Firestore, Server QR &amp; Google Spreadsheet</span>
              <span className="text-[11px] text-slate-500">
                Data langsung diperbarui ke penyimpanan lokal perangkat sekaligus disinkronkan ke cloud database aplikasi.
              </span>
            </div>
          </label>

          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setPreviewInfo(null);
                setSelectedFileName('');
              }}
              disabled={isRestoring}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Batalkan
            </button>
            <button
              type="button"
              onClick={handleExecuteRestore}
              disabled={isRestoring}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isRestoring ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              {isRestoring ? 'Memulihkan Data...' : 'Terapkan Restore Data Sekarang'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
