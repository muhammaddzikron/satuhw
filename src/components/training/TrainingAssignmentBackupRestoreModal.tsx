import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  buildTrainingAssignmentBackup,
  parseTrainingAssignmentBackupFile,
  restoreTrainingAssignmentBackup,
  type AssignmentBackupFormat,
  type AssignmentBackupParseResult,
  type AssignmentRestoreMode,
  type AssignmentRestoreResult,
} from '../../services/trainingAssignmentBackupService';
import {
  extractPenugasanWajib2,
  getAppPostTestScore,
  getAppPreTestScore,
  isLegacySoloTrainingParticipant,
} from '../../utils/trainingUtils';
import type { User } from '../../types';

interface TrainingAssignmentBackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'restore' | 'backup';
  contextLabel?: string;
  trainingApps: any[];
  settings: any;
  memberLookupMap?: Map<string, any>;
  actor?: User | null;
  isPelatihScoped?: boolean;
  onSaveSettings?: (updatedSettings: any) => Promise<void>;
  onRestoreCompleted?: (result: AssignmentRestoreResult) => Promise<void> | void;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const FORMAT_LABELS: Record<AssignmentBackupFormat, string> = {
  penugasan_backup_v1: 'Backup Penugasan Pelatihan (.json)',
  satuhw_full_backup_v2: 'Backup Lengkap SATU HW (.json)',
  training_apps_json: 'Data Peserta Pelatihan (.json)',
  excel_pw1_recap: 'Export Excel Rekap Ujian PW1 (.xlsx)',
  excel_pw2_recap: 'Export Excel Rekap PW2 (.xlsx)',
};

export const TrainingAssignmentBackupRestoreModal: React.FC<
  TrainingAssignmentBackupRestoreModalProps
> = ({
  isOpen,
  onClose,
  defaultTab = 'restore',
  contextLabel = 'Semua Program Pelatihan',
  trainingApps,
  settings,
  memberLookupMap,
  actor,
  isPelatihScoped = false,
  onSaveSettings,
  onRestoreCompleted,
  showToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'restore' | 'backup'>(defaultTab);
  const [isExporting, setIsExporting] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);

  // Backup tab options
  const [backupIncludeEvaluations, setBackupIncludeEvaluations] = useState(true);

  // Restore tab state
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parseResult, setParseResult] = useState<AssignmentBackupParseResult | null>(null);
  const [restoreMode, setRestoreMode] = useState<AssignmentRestoreMode>('merge');
  const [restorePw1Submissions, setRestorePw1Submissions] = useState(true);
  const [restorePw1Settings, setRestorePw1Settings] = useState(true);
  const [restorePw2Tasks, setRestorePw2Tasks] = useState(true);
  const [restoreEvaluations, setRestoreEvaluations] = useState(true);
  const [createMissingParticipants, setCreateMissingParticipants] = useState(false);
  const [syncToCloud, setSyncToCloud] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [isOpen, defaultTab]);

  const currentStats = useMemo(() => {
    const valid = (Array.isArray(trainingApps) ? trainingApps : []).filter(
      (a) => a && !isLegacySoloTrainingParticipant(a) && a.status !== 'deleted'
    );
    const preDone = valid.filter((a) => getAppPreTestScore(a) !== null).length;
    const postDone = valid.filter((a) => getAppPostTestScore(a) !== null).length;
    const pw2Started = valid.filter((a) => extractPenugasanWajib2(a).scores.overall > 0).length;
    const pw2Done = valid.filter((a) => extractPenugasanWajib2(a).scores.overall >= 100).length;
    return {
      total: valid.length,
      preDone,
      postDone,
      pw2Started,
      pw2Done,
    };
  }, [trainingApps]);

  const allowedScopeSets = useMemo(() => {
    if (!isPelatihScoped) return { ids: undefined, names: undefined };
    const acts = Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [];
    const ids = new Set<string>(
      acts.map((a: any) => String(a?.id || '').trim().toLowerCase()).filter(Boolean)
    );
    const names = new Set<string>(
      acts
        .map((a: any) =>
          String(a?.namaKegiatan || a?.namaPelatihan || '')
            .trim()
            .toLowerCase()
            .replace(/\s+/g, ' ')
        )
        .filter(Boolean)
    );
    return { ids, names };
  }, [isPelatihScoped, settings?.trainingActivities]);

  if (!isOpen) return null;

  const resetUploadedFile = () => {
    setSelectedFileName('');
    setParseResult(null);
    setErrorMsg('');
  };

  const handleDownloadBackup = async () => {
    if (isExporting || isRestoring) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsExporting(true);
    setProgressPct(10);
    setProgressLabel('Menyiapkan backup data Penugasan Pelatihan...');

    try {
      const { payload, filename, jsonString } = await buildTrainingAssignmentBackup({
        trainingApps,
        settings,
        scopeLabel: contextLabel,
        actor,
        includeEvaluations: backupIncludeEvaluations,
        onProgress: (label, pct) => {
          setProgressLabel(label);
          setProgressPct(pct);
        },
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

      const summary = `Backup JSON berhasil diunduh (${payload.counts.participants} peserta, ${payload.counts.preTestDone} Pre Test, ${payload.counts.postTestDone} Post Test, ${payload.counts.pw2Records} Penugasan Wajib 2, ${payload.counts.trainerEvaluations + payload.counts.trainingEvaluations} evaluasi).`;
      setSuccessMsg(summary);
      showToast?.('success', 'File backup data Penugasan Pelatihan berhasil diunduh!');
    } catch (err: any) {
      const msg = err?.message || 'Gagal membuat file backup data Penugasan Pelatihan.';
      setErrorMsg(msg);
      showToast?.('error', msg);
    } finally {
      setIsExporting(false);
      setProgressPct(0);
      setProgressLabel('');
    }
  };

  const processSelectedFile = async (file: File) => {
    setErrorMsg('');
    setSuccessMsg('');
    setSelectedFileName(file.name);
    setIsParsing(true);

    try {
      const res = await parseTrainingAssignmentBackupFile(file, trainingApps, memberLookupMap);
      if (!res.valid || !res.payload) {
        setParseResult(null);
        const msg = res.error || 'File backup tidak valid.';
        setErrorMsg(msg);
        showToast?.('error', msg);
        return;
      }

      setParseResult(res);
      const c = res.payload.counts;
      setRestorePw1Submissions(c.preTestDone > 0 || c.postTestDone > 0);
      setRestorePw1Settings(Boolean(res.payload.data.testSettings) && !isPelatihScoped);
      setRestorePw2Tasks(c.pw2Records > 0 || c.syllabusTasks > 0);
      setRestoreEvaluations(c.trainerEvaluations > 0 || c.trainingEvaluations > 0);
      setCreateMissingParticipants(false);
    } catch (err: any) {
      setParseResult(null);
      const msg = err?.message || 'Gagal membaca file backup yang diunggah.';
      setErrorMsg(msg);
      showToast?.('error', msg);
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (isRestoring || isParsing) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleExecuteRestore = async () => {
    if (!parseResult?.valid || !parseResult.payload || isRestoring || isExporting) return;

    if (
      !restorePw1Submissions &&
      !restorePw1Settings &&
      !restorePw2Tasks &&
      !restoreEvaluations
    ) {
      setErrorMsg('Pilih minimal satu jenis data penugasan yang akan direstore.');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setIsRestoring(true);
    setProgressPct(5);
    setProgressLabel('Memulai restore data Penugasan Pelatihan...');

    try {
      const result = await restoreTrainingAssignmentBackup({
        payload: parseResult.payload,
        existingApps: trainingApps,
        currentSettings: settings,
        mode: restoreMode,
        restorePw1Submissions,
        restorePw1Settings: restorePw1Settings && !isPelatihScoped,
        restorePw2Tasks,
        restoreEvaluations,
        createMissingParticipants: createMissingParticipants && !isPelatihScoped,
        syncToCloud,
        allowedActivityIds: allowedScopeSets.ids,
        allowedActivityNames: allowedScopeSets.names,
        onSaveSettings,
        onProgress: (label, pct) => {
          setProgressLabel(label);
          setProgressPct(pct);
        },
      });

      await onRestoreCompleted?.(result);

      const parts: string[] = [];
      if (result.updatedParticipants > 0) parts.push(`${result.updatedParticipants} peserta diperbarui`);
      if (result.createdParticipants > 0) parts.push(`${result.createdParticipants} peserta baru ditambahkan`);
      if (result.restoredPw1Count > 0) parts.push(`${result.restoredPw1Count} data PW1 (Pre/Post Test)`);
      if (result.restoredPw2Count > 0) parts.push(`${result.restoredPw2Count} data PW2 (Syiar/Refleksi/RTL)`);
      if (result.restoredTestSettings) parts.push('Pengaturan & Bank Soal Ujian');
      if (result.restoredTrainerEvals > 0) parts.push(`${result.restoredTrainerEvals} Penilaian Pelatih`);
      if (result.restoredTrainingEvals > 0) parts.push(`${result.restoredTrainingEvals} Penilaian Pelatihan`);

      const summary =
        parts.length > 0
          ? `Restore berhasil! Dipulihkan: ${parts.join(', ')}.${
              syncToCloud
                ? ` Sinkronisasi cloud: ${result.firestoreSyncedCount} Firestore, ${result.sheetsSyncedCount} Spreadsheet.`
                : ''
            }${result.warnings.length > 0 ? ` Catatan: ${result.warnings.join('; ')}` : ''}`
          : 'Proses restore selesai, namun tidak ada perubahan baru yang diterapkan (pastikan peserta cocok atau centang opsi tambah peserta baru).';

      setSuccessMsg(summary);
      setParseResult(null);
      setSelectedFileName('');
      showToast?.('success', 'Data Penugasan Pelatihan berhasil direstore!');
    } catch (err: any) {
      const msg = err?.message || 'Gagal memulihkan data Penugasan Pelatihan.';
      setErrorMsg(msg);
      showToast?.('error', msg);
    } finally {
      setIsRestoring(false);
      setProgressPct(0);
      setProgressLabel('');
    }
  };

  const counts = parseResult?.payload?.counts;
  const hasAnyDomainSelected =
    restorePw1Submissions || restorePw1Settings || restorePw2Tasks || restoreEvaluations;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Database size={20} />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                Upload, Backup &amp; Restore Data Penugasan Pelatihan
              </h4>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Pulihkan data Penugasan Wajib 1 (Pre/Post Test &amp; Bank Soal) dan Penugasan Wajib 2 (Syiar, Refleksi, RTL &amp; Evaluasi) dari file export backup.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRestoring || isExporting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 shrink-0 cursor-pointer disabled:opacity-40"
            aria-label="Tutup modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-0 bg-white border-b border-slate-100">
          <div className="grid grid-cols-2 gap-2 pb-3">
            <button
              type="button"
              disabled={isRestoring || isExporting}
              onClick={() => {
                setActiveTab('restore');
                setErrorMsg('');
              }}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                activeTab === 'restore'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Upload size={15} />
              <span>Upload &amp; Restore Data</span>
            </button>
            <button
              type="button"
              disabled={isRestoring || isExporting}
              onClick={() => {
                setActiveTab('backup');
                setErrorMsg('');
              }}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                activeTab === 'backup'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Download size={15} />
              <span>Export Backup Penugasan (.json)</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Progress Bar */}
          {(isExporting || isRestoring || isParsing) && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-900">
                <span className="inline-flex items-center gap-2 min-w-0 truncate">
                  <Loader2 size={14} className="animate-spin text-emerald-700 shrink-0" />
                  <span className="truncate">
                    {progressLabel || (isParsing ? 'Membaca dan memvalidasi file backup...' : 'Memproses...')}
                  </span>
                </span>
                {progressPct > 0 && (
                  <span className="font-mono tabular-nums text-emerald-800 shrink-0">
                    {progressPct}%
                  </span>
                )}
              </div>
              {progressPct > 0 && (
                <div className="h-2 rounded-full bg-emerald-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(5, progressPct))}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                <span className="font-semibold leading-relaxed">{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg('')}
                className="p-1 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Success Banner */}
          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                <span className="font-semibold leading-relaxed">{successMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessMsg('')}
                className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 cursor-pointer shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* TAB 1: UPLOAD & RESTORE */}
          {activeTab === 'restore' && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json,.xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={handleDrop}
                onClick={() => !isRestoring && !isParsing && fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center transition-all cursor-pointer ${
                  isDraggingOver
                    ? 'border-emerald-500 bg-emerald-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-emerald-400 hover:bg-emerald-50/30'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-emerald-700 flex items-center justify-center mx-auto shadow-xs">
                  <Upload size={22} />
                </div>
                <div className="mt-3 text-xs sm:text-sm font-bold text-slate-900">
                  Klik untuk pilih file atau seret file export backup ke sini
                </div>
                <p className="text-[11px] text-slate-500 mt-1 max-w-lg mx-auto leading-relaxed">
                  Mendukung file <span className="font-mono font-semibold text-slate-700">.json</span> (Backup Penugasan Pelatihan atau Backup Lengkap Super Admin SATU HW) serta file{' '}
                  <span className="font-mono font-semibold text-slate-700">.xlsx / .xls</span> (Export Rekap Ujian PW1 &amp; Export Rekap/Jawaban Lengkap PW2).
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold">
                    <FileJson size={12} className="text-emerald-700" /> Backup Penugasan / Full JSON
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold">
                    <FileSpreadsheet size={12} className="text-teal-700" /> Export Excel PW1 &amp; PW2
                  </span>
                </div>
              </div>

              {/* Preview & Confirmation */}
              {parseResult?.valid && parseResult.payload && counts && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5 space-y-4">
                  {/* File Metadata */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-amber-200/80">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {selectedFileName || 'backup.json'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-[10px] font-bold">
                          {FORMAT_LABELS[parseResult.payload.sourceFormat]}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Cakupan: <span className="font-semibold">{parseResult.payload.scopeLabel}</span>
                        {parseResult.payload.exportedAt && (
                          <>
                            {' · '}Diekspor:{' '}
                            <span className="font-semibold tabular-nums">
                              {new Date(parseResult.payload.exportedAt).toLocaleString('id-ID')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={resetUploadedFile}
                      disabled={isRestoring}
                      className="self-start sm:self-auto px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      Ganti File
                    </button>
                  </div>

                  {/* Warnings */}
                  {parseResult.warnings.length > 0 && (
                    <div className="p-3 rounded-xl bg-white/90 border border-amber-300 text-[11px] text-amber-900 space-y-1">
                      {parseResult.warnings.map((w, i) => (
                        <div key={i} className="leading-relaxed">
                          • {w}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Detected Counts */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {[
                      { label: 'Peserta Cocok', value: parseResult.matchedCount, tone: 'text-emerald-700' },
                      { label: 'Peserta Belum Ada', value: parseResult.unmatchedCount, tone: 'text-amber-700' },
                      { label: 'Data Pre Test', value: counts.preTestDone, tone: 'text-blue-700' },
                      { label: 'Data Post Test', value: counts.postTestDone, tone: 'text-teal-700' },
                      { label: 'Data PW2 (Syiar/RTL)', value: counts.pw2Records, tone: 'text-indigo-700' },
                      { label: 'Bank Soal Pre/Post', value: counts.preQuestions + counts.postQuestions, tone: 'text-slate-800' },
                      { label: 'Penilaian Pelatih', value: counts.trainerEvaluations, tone: 'text-emerald-800' },
                      { label: 'Penilaian Pelatihan', value: counts.trainingEvaluations, tone: 'text-cyan-800' },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="bg-white px-3 py-2 rounded-xl border border-amber-200/80 flex items-center justify-between gap-2"
                      >
                        <span className="text-[11px] font-medium text-slate-600 truncate">
                          {stat.label}
                        </span>
                        <span className={`text-xs font-black tabular-nums shrink-0 ${stat.tone}`}>
                          {stat.value}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Sample Participant Preview */}
                  {parseResult.matches.length > 0 && (
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold text-slate-700">
                        <span>Pratinjau Data Peserta dalam File ({parseResult.matches.length} baris)</span>
                        <span className="text-slate-500 font-medium">
                          Menampilkan {Math.min(6, parseResult.matches.length)} teratas
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto text-[11px]">
                        {parseResult.matches.slice(0, 6).map((m, idx) => (
                          <div
                            key={`${m.incoming.id || m.incoming.nama}-${idx}`}
                            className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {m.incoming.nama}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {m.incoming.pelatihanAkanDiikuti || 'Program tidak tercantum'}
                                {m.incoming.noKta ? ` · KTA: ${m.incoming.noKta}` : ''}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1 shrink-0">
                              {m.hasPreTest && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-200">
                                  Pre
                                </span>
                              )}
                              {m.hasPostTest && (
                                <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 font-semibold border border-teal-200">
                                  Post
                                </span>
                              )}
                              {m.hasPw2 && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200">
                                  PW2
                                </span>
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded font-bold ${
                                  m.matchedExistingId
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {m.matchedExistingId ? 'Cocok' : 'Baru'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Granular Domain Checkboxes */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                    <div className="text-xs font-bold text-slate-900">
                      Pilih Bagian Data yang Akan Direstore
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <label className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={restorePw1Submissions}
                          onChange={(e) => setRestorePw1Submissions(e.target.checked)}
                          disabled={counts.preTestDone === 0 && counts.postTestDone === 0}
                          className="mt-0.5 w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 block">
                            Penugasan Wajib 1 · Hasil Pre &amp; Post Test
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {counts.preTestDone} Pre Test, {counts.postTestDone} Post Test
                          </span>
                        </div>
                      </label>

                      <label className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={restorePw2Tasks}
                          onChange={(e) => setRestorePw2Tasks(e.target.checked)}
                          disabled={counts.pw2Records === 0 && counts.syllabusTasks === 0}
                          className="mt-0.5 w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 block">
                            Penugasan Wajib 2 · Syiar, Refleksi &amp; RTL
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {counts.pw2Records} peserta PW2, {counts.syllabusTasks} tugas silabus
                          </span>
                        </div>
                      </label>

                      {!isPelatihScoped && (
                        <label className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={restorePw1Settings}
                            onChange={(e) => setRestorePw1Settings(e.target.checked)}
                            disabled={!parseResult.payload.data.testSettings}
                            className="mt-0.5 w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800 block">
                              Pengaturan &amp; Bank Soal Pre/Post Test
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {parseResult.payload.data.testSettings
                                ? `${counts.preQuestions} soal Pre, ${counts.postQuestions} soal Post`
                                : 'Tidak ada dalam file ini'}
                            </span>
                          </div>
                        </label>
                      )}

                      <label className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={restoreEvaluations}
                          onChange={(e) => setRestoreEvaluations(e.target.checked)}
                          disabled={counts.trainerEvaluations === 0 && counts.trainingEvaluations === 0}
                          className="mt-0.5 w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 block">
                            Evaluasi Pelatih &amp; Pelatihan (Bagian 5 &amp; 6)
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {counts.trainerEvaluations} nilai pelatih, {counts.trainingEvaluations} nilai pelatihan
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Restore Mode & Cloud Sync Options */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3 text-xs">
                    <div className="font-bold text-slate-900">Mode Pemulihan Data</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label
                        className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer ${
                          restoreMode === 'merge'
                            ? 'bg-emerald-50/70 border-emerald-400'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <input
                          type="radio"
                          name="assignmentRestoreMode"
                          checked={restoreMode === 'merge'}
                          onChange={() => setRestoreMode('merge')}
                          className="mt-0.5 accent-emerald-700 cursor-pointer"
                        />
                        <div>
                          <span className="font-bold text-slate-900 block">
                            Gabungkan / Merge (Disarankan)
                          </span>
                          <span className="text-[11px] text-slate-600">
                            Memperbarui &amp; melengkapi data dari backup tanpa menghapus penugasan peserta lain yang sudah ada.
                          </span>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer ${
                          restoreMode === 'overwrite'
                            ? 'bg-amber-50 border-amber-400'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <input
                          type="radio"
                          name="assignmentRestoreMode"
                          checked={restoreMode === 'overwrite'}
                          onChange={() => setRestoreMode('overwrite')}
                          className="mt-0.5 accent-amber-700 cursor-pointer"
                        />
                        <div>
                          <span className="font-bold text-slate-900 block">
                            Timpa Data Terkait (Overwrite)
                          </span>
                          <span className="text-[11px] text-slate-600">
                            Mengganti data penugasan peserta yang cocok dengan isi persis dari file backup.
                          </span>
                        </div>
                      </label>
                    </div>

                    {parseResult.unmatchedCount > 0 && !isPelatihScoped && (
                      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-amber-50/60 border border-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createMissingParticipants}
                          onChange={(e) => setCreateMissingParticipants(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded accent-amber-700 cursor-pointer shrink-0"
                        />
                        <div>
                          <span className="font-semibold text-amber-950 block">
                            Tambahkan {parseResult.unmatchedCount} peserta yang belum terdaftar di sistem
                          </span>
                          <span className="text-[11px] text-amber-800">
                            Jika tidak dicentang, hanya {parseResult.matchedCount} peserta yang sudah cocok di daftar pelatihan yang diperbarui.
                          </span>
                        </div>
                      </label>
                    )}

                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncToCloud}
                        onChange={(e) => setSyncToCloud(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded accent-emerald-700 cursor-pointer shrink-0"
                      />
                      <div>
                        <span className="font-semibold text-slate-800 block">
                          Sinkronkan hasil restore ke Cloud (Firestore &amp; Google Spreadsheet)
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Perubahan langsung tampil di Admin &amp; Portal Peserta secara realtime serta tersimpan permanen.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BACKUP DATA PENUGASAN */}
          {activeTab === 'backup' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Ringkasan Data Penugasan Saat Ini
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Cakupan: <span className="font-semibold text-slate-700">{contextLabel}</span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                    <ShieldCheck size={11} /> Format JSON Lengkap
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <div className="text-[11px] text-slate-500">Total Peserta</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {currentStats.total}
                    </div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <div className="text-[11px] text-slate-500">Selesai Pre Test</div>
                    <div className="text-lg font-bold text-blue-700 tabular-nums mt-0.5">
                      {currentStats.preDone}
                    </div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <div className="text-[11px] text-slate-500">Selesai Post Test</div>
                    <div className="text-lg font-bold text-teal-700 tabular-nums mt-0.5">
                      {currentStats.postDone}
                    </div>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <div className="text-[11px] text-slate-500">Isi PW2 (Lengkap)</div>
                    <div className="text-lg font-bold text-indigo-700 tabular-nums mt-0.5">
                      {currentStats.pw2Started}{' '}
                      <span className="text-xs font-semibold text-emerald-700">
                        ({currentStats.pw2Done})
                      </span>
                    </div>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-slate-200 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={backupIncludeEvaluations}
                    onChange={(e) => setBackupIncludeEvaluations(e.target.checked)}
                    disabled={isExporting}
                    className="mt-0.5 w-4 h-4 rounded accent-emerald-700 cursor-pointer shrink-0"
                  />
                  <div>
                    <span className="font-semibold text-slate-800 block">
                      Sertakan data Penilaian Pelatih &amp; Penilaian Pelatihan (Bagian 5 &amp; 6)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Menyimpan seluruh evaluasi kinerja pelatih dan evaluasi penyelenggaraan pelatihan ke dalam satu file arsip JSON.
                    </span>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={isExporting || isRestoring}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isExporting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Download size={16} />
                  )}
                  {isExporting
                    ? 'Menyusun File Backup JSON...'
                    : 'Unduh File Backup Penugasan Pelatihan (.json)'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            {isPelatihScoped
              ? 'Mode Pelatih: Restore dibatasi hanya pada program pelatihan yang ditugaskan kepada Anda.'
              : 'Data restore aman dan non-destruktif terhadap data kehadiran & pembayaran peserta.'}
          </div>
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={isRestoring || isExporting}
              onClick={onClose}
              className="px-4 py-2 min-h-[38px] rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            >
              Tutup
            </button>
            {activeTab === 'restore' && parseResult?.valid && (
              <button
                type="button"
                disabled={isRestoring || isExporting || !hasAnyDomainSelected}
                onClick={handleExecuteRestore}
                className="px-5 py-2 min-h-[38px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isRestoring ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RotateCcw size={14} />
                )}
                {isRestoring ? 'Memulihkan Data...' : 'Terapkan Restore Sekarang'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
