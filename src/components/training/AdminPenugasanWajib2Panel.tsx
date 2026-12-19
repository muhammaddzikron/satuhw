import React, { useState, useMemo } from 'react';
import {
  Search, CheckCircle2, Clock, Eye, X, RefreshCw, Share2, BookOpen, ClipboardCheck, Compass, UserCheck, FileSpreadsheet, FileText, Star, Upload, Users
} from 'lucide-react';
import {
  extractPenugasanWajib2,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
  getUnifiedParticipantIdentity
} from '../../utils/trainingUtils';
import {
  exportPw2RecapExcel,
  exportPw2RecapPdf,
  exportPw2ParticipantDetailExcel,
  exportPw2ParticipantDetailPdf
} from '../../utils/trainingReportExport';
import type { User } from '../../types';
import { TrainingAssignmentBackupRestoreModal } from './TrainingAssignmentBackupRestoreModal';
import type { AssignmentRestoreResult } from '../../services/trainingAssignmentBackupService';

interface AdminPenugasanWajib2PanelProps {
  trainingApps: any[];
  memberLookupMap: Map<string, any>;
  settings: any;
  onRefreshLive?: () => Promise<void>;
  onOpenSubmissionViewer?: (app: any) => void;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
  trainerEvaluationContent?: React.ReactNode;
  trainingEvaluationContent?: React.ReactNode;
  peerEvaluationContent?: React.ReactNode;
  actor?: User | null;
  isPelatihScoped?: boolean;
  onSaveSettings?: (updatedSettings: any) => Promise<void>;
  onRestoreCompleted?: (result: AssignmentRestoreResult) => Promise<void> | void;
}

const REFLEKSI_LABELS = [
  '1. Kegiatan yang diikuti pada hari ini',
  '2. Hal yang paling berkesan dari kegiatan hari ini',
  '3. Kesulitan/kendala yang dialami & cara mengatasinya',
  '4. Pelajaran atau nilai yang dapat diambil hari ini',
  '5. Hal yang akan diperbaiki/ditingkatkan untuk kegiatan selanjutnya'
];

const RTL_LABELS = [
  '1. Langkah yang akan dilakukan setelah mengikuti pelatihan ini',
  '2. Potensi dan dukungan yang mempermudah RTL',
  '3. Perkiraan hambatan yang menghadang RTL (Internal / Eksternal)',
  '4. Kegiatan kongkrit yang akan diadakan sebagai RTL'
];

export const AdminPenugasanWajib2Panel: React.FC<AdminPenugasanWajib2PanelProps> = ({
  trainingApps,
  memberLookupMap,
  settings,
  onRefreshLive,
  onOpenSubmissionViewer,
  showToast,
  trainerEvaluationContent,
  trainingEvaluationContent,
  peerEvaluationContent,
  actor = null,
  isPelatihScoped = false,
  onSaveSettings,
  onRestoreCompleted
}) => {
  const [pw2SectionView, setPw2SectionView] = useState<'tugas_1_4' | 'penilaian_pelatih' | 'penilaian_pelatihan' | 'penilaian_peserta'>('tugas_1_4');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterActivity, setFilterActivity] = useState('Semua');
  const [filterCompletion, setFilterCompletion] = useState<'Semua' | 'lengkap' | 'proses' | 'belum'>('Semua');
  const [detailAppId, setDetailAppId] = useState<string | null>(null);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  const activityOptions = useMemo(() => {
    const set = new Set<string>();
    const acts = Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [];
    acts.forEach((a: any) => {
      if (a?.namaKegiatan && !isLegacySoloOrPlainJayaMelati1Activity(a)) set.add(String(a.namaKegiatan));
    });
    trainingApps.forEach((app) => {
      if (
        app?.pelatihanAkanDiikuti &&
        !isLegacySoloTrainingParticipant(app) &&
        !isLegacySoloOrPlainJayaMelati1Activity(app.pelatihanAkanDiikuti)
      ) {
        set.add(String(app.pelatihanAkanDiikuti));
      }
    });
    return Array.from(set);
  }, [settings?.trainingActivities, trainingApps]);

  const rows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return trainingApps
      .filter((app) => {
        if (isLegacySoloTrainingParticipant(app)) return false;
        const st = String(app?.status || '').toLowerCase();
        return st === 'approved' || st === 'aktif' || st === 'terverifikasi' || st === 'disetujui';
      })
      .map((app) => {
        const pw2 = extractPenugasanWajib2(app);
        return { app, pw2 };
      })
      .filter(({ app, pw2 }) => {
        if (filterActivity !== 'Semua' && String(app.pelatihanAkanDiikuti || '') !== filterActivity) {
          return false;
        }
        if (filterCompletion === 'lengkap' && pw2.scores.overall < 100) return false;
        if (filterCompletion === 'proses' && (pw2.scores.overall === 0 || pw2.scores.overall >= 100)) return false;
        if (filterCompletion === 'belum' && pw2.scores.overall > 0) return false;

        if (q) {
          const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
          const matchAny =
            idn.nama.toLowerCase().includes(q) ||
            idn.noKta.toLowerCase().includes(q) ||
            idn.noWa.toLowerCase().includes(q) ||
            idn.email.toLowerCase().includes(q) ||
            idn.asalDaerah.toLowerCase().includes(q) ||
            idn.qabilah.toLowerCase().includes(q) ||
            idn.programPelatihan.toLowerCase().includes(q);
          if (!matchAny) return false;
        }
        return true;
      });
  }, [trainingApps, filterActivity, filterCompletion, searchQuery, memberLookupMap]);

  const kpi = useMemo(() => {
    const total = rows.length;
    const syiarDone = rows.filter((r) => r.pw2.scores.syiar >= 100).length;
    const ref1Done = rows.filter((r) => r.pw2.scores.refleksi1 >= 100).length;
    const ref2Done = rows.filter((r) => r.pw2.scores.refleksi2 >= 100).length;
    const rtlDone = rows.filter((r) => r.pw2.scores.rtl >= 100).length;
    const fullDone = rows.filter((r) => r.pw2.scores.overall >= 100).length;
    const avgPct = total > 0
      ? Math.round(rows.reduce((sum, r) => sum + r.pw2.scores.overall, 0) / total)
      : 0;
    return { total, syiarDone, ref1Done, ref2Done, rtlDone, fullDone, avgPct };
  }, [rows]);

  const detailRow = useMemo(() => {
    if (!detailAppId) return null;
    const found = trainingApps.find((a) => String(a.id) === String(detailAppId));
    if (!found) return null;
    return { app: found, pw2: extractPenugasanWajib2(found) };
  }, [trainingApps, detailAppId]);

  const renderScoreBadge = (score: number, subLabel?: string) => (
    <div className="inline-flex flex-col items-center gap-0.5">
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums border ${
          score >= 100
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : score > 0
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-slate-50 text-slate-500 border-slate-200'
        }`}
      >
        {score >= 100 ? <CheckCircle2 size={11} /> : <Clock size={11} />}
        {score}%
      </span>
      {subLabel && (
        <span className="text-[10px] text-slate-500 max-w-[120px] truncate" title={subLabel}>
          {subLabel}
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-4 text-left">
      {/* Sub-navigation Penugasan Wajib 2: 1-4 Syiar/Refleksi/RTL vs 5. Penilaian Pelatih vs 6. Penilaian Pelatihan vs 7. Penilaian Peserta */}
      {(trainerEvaluationContent || trainingEvaluationContent || peerEvaluationContent) && (
        <div
          className={`bg-white border border-slate-200 rounded-xl p-2 shadow-xs grid grid-cols-1 gap-2 ${
            [trainerEvaluationContent, trainingEvaluationContent, peerEvaluationContent].filter(Boolean).length >= 3
              ? 'sm:grid-cols-2 lg:grid-cols-4'
              : [trainerEvaluationContent, trainingEvaluationContent, peerEvaluationContent].filter(Boolean).length === 2
                ? 'sm:grid-cols-3'
                : 'sm:grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => setPw2SectionView('tugas_1_4')}
            className={`px-4 py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
              pw2SectionView === 'tugas_1_4'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
            }`}
          >
            <ClipboardCheck size={15} />
            <span>1–4. Rekap Syiar, Refleksi &amp; RTL</span>
          </button>
          {trainerEvaluationContent && (
            <button
              type="button"
              onClick={() => setPw2SectionView('penilaian_pelatih')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                pw2SectionView === 'penilaian_pelatih'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <Star size={15} />
              <span>5. Penilaian Pelatih</span>
            </button>
          )}
          {trainingEvaluationContent && (
            <button
              type="button"
              onClick={() => setPw2SectionView('penilaian_pelatihan')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                pw2SectionView === 'penilaian_pelatihan'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <ClipboardCheck size={15} />
              <span>6. Penilaian Pelatihan</span>
            </button>
          )}
          {peerEvaluationContent && (
            <button
              type="button"
              onClick={() => setPw2SectionView('penilaian_peserta')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                pw2SectionView === 'penilaian_peserta'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <Users size={15} />
              <span>7. Penilaian Peserta</span>
            </button>
          )}
        </div>
      )}

      {pw2SectionView === 'penilaian_pelatih' && trainerEvaluationContent ? (
        trainerEvaluationContent
      ) : pw2SectionView === 'penilaian_pelatihan' && trainingEvaluationContent ? (
        trainingEvaluationContent
      ) : pw2SectionView === 'penilaian_peserta' && peerEvaluationContent ? (
        peerEvaluationContent
      ) : (
        <>
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Rekap Penugasan Wajib 2 (Syiar, Refleksi 1, Refleksi 2 &amp; RTL)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau penyelesaian Syiar media sosial HW Jateng, Refleksi Harian, dan Rencana Tindak Lanjut peserta secara realtime (Bobot Evaluasi Piagam: 25%).
            </p>
          </div>
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
            {onRefreshLive && (
              <button
                type="button"
                disabled={isRefreshingLive}
                onClick={async () => {
                  setIsRefreshingLive(true);
                  try {
                    await onRefreshLive();
                  } finally {
                    setIsRefreshingLive(false);
                  }
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={isRefreshingLive ? 'animate-spin' : ''} />
                {isRefreshingLive ? 'Menyinkronkan...' : 'Refresh Live'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload size={14} /> Upload &amp; Restore Data
            </button>
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportPw2RecapExcel(rows, filterActivity, memberLookupMap);
                  showToast?.('success', 'Rekap Penugasan Wajib 2 berhasil diekspor ke Excel.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  exportPw2RecapPdf(rows, filterActivity, memberLookupMap);
                  showToast?.('success', 'Rekap Penugasan Wajib 2 berhasil diekspor ke PDF.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText size={14} className="text-rose-600" /> Export PDF
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama peserta, Nomor KTA HW Jateng, Kwarda..."
              className="w-full pl-8 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                title="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            value={filterActivity}
            onChange={(e) => setFilterActivity(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Program Pelatihan</option>
            {activityOptions.map((act) => (
              <option key={act} value={act}>{act}</option>
            ))}
          </select>

          <select
            value={filterCompletion}
            onChange={(e) => setFilterCompletion(e.target.value as any)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status Kelengkapan</option>
            <option value="lengkap">Lengkap 100% (4/4)</option>
            <option value="proses">Sedang Dikerjakan (1–99%)</option>
            <option value="belum">Belum Mulai (0%)</option>
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Peserta Aktif</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">1. Syiar (100%)</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{kpi.syiarDone}/{kpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">2. Refleksi 1</div>
          <div className="text-xl font-bold text-teal-700 mt-1 tabular-nums">{kpi.ref1Done}/{kpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">3. Refleksi 2</div>
          <div className="text-xl font-bold text-cyan-700 mt-1 tabular-nums">{kpi.ref2Done}/{kpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">4. RTL (100%)</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{kpi.rtlDone}/{kpi.total}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-semibold text-emerald-800">Rata-rata PW2</div>
          <div className="text-xl font-bold text-emerald-900 mt-1 tabular-nums">{kpi.avgPct}%</div>
        </div>
      </div>

      {/* List (Mobile Cards + Desktop Table) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Mobile Card View */}
        <div className="lg:hidden divide-y divide-slate-100">
          {rows.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Belum ada peserta aktif yang sesuai filter Penugasan Wajib 2.
            </div>
          ) : (
            rows.map(({ app, pw2 }, idx) => {
              const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
              const nama = idn.nama;
              const syiarData = pw2.syiar?.data || {};
              const syiarChips = [
                syiarData.instagram ? 'IG' : '',
                syiarData.tiktok ? 'TT' : '',
                syiarData.youtube ? 'YT' : ''
              ].filter(Boolean).join('·') || 'Belum';

              const ref1Time = pw2.refleksi1?.data?.tanggal
                ? `${pw2.refleksi1.data.tanggal}${pw2.refleksi1.data.jam ? ` ${pw2.refleksi1.data.jam}` : ''}`
                : '';
              const ref2Time = pw2.refleksi2?.data?.tanggal
                ? `${pw2.refleksi2.data.tanggal}${pw2.refleksi2.data.jam ? ` ${pw2.refleksi2.data.jam}` : ''}`
                : '';
              const rtlMentor = pw2.rtl?.data?.pelatihMonitoring || '';

              return (
                <div key={app.id} className="p-4 space-y-3 hover:bg-slate-50/50 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums border ${
                      pw2.scores.overall >= 100
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : pw2.scores.overall > 0
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}>
                      PW2: {pw2.scores.overall}% · {pw2.scores.completedCount}/4
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                      {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : nama.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 break-words leading-snug">
                        {nama}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-words">
                        KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50/80 border border-slate-100 px-3 py-2 text-xs space-y-0.5">
                    <div className="font-semibold text-slate-800 break-words leading-snug">
                      {idn.programPelatihan}
                    </div>
                    <div className="text-[11px] text-slate-500 break-words">
                      {idn.asalDaerah}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2 flex flex-col items-center text-center gap-1">
                      <span className="text-[10px] font-semibold text-slate-500">1. Syiar</span>
                      {renderScoreBadge(pw2.scores.syiar, syiarChips)}
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2 flex flex-col items-center text-center gap-1">
                      <span className="text-[10px] font-semibold text-slate-500">2. Refleksi 1</span>
                      {renderScoreBadge(pw2.scores.refleksi1, ref1Time)}
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2 flex flex-col items-center text-center gap-1">
                      <span className="text-[10px] font-semibold text-slate-500">3. Refleksi 2</span>
                      {renderScoreBadge(pw2.scores.refleksi2, ref2Time)}
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2 flex flex-col items-center text-center gap-1">
                      <span className="text-[10px] font-semibold text-slate-500">4. RTL</span>
                      {renderScoreBadge(pw2.scores.rtl, rtlMentor ? `Monitor: ${rtlMentor}` : '')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] font-medium text-slate-500 shrink-0">Skor Total</span>
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          pw2.scores.overall >= 100
                            ? 'bg-emerald-600'
                            : pw2.scores.overall > 0
                              ? 'bg-amber-500'
                              : 'bg-slate-300'
                        }`}
                        style={{ width: `${Math.min(100, pw2.scores.overall)}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-slate-900 tabular-nums w-10 text-right">
                      {pw2.scores.overall}%
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDetailAppId(app.id)}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <Eye size={14} /> Lihat Jawaban
                    </button>
                    <button
                      type="button"
                      title={`Export Excel Detail PW2 — ${nama}`}
                      onClick={() => {
                        exportPw2ParticipantDetailExcel(app, pw2, memberLookupMap);
                        showToast?.('success', `Detail PW2 ${nama} diekspor ke Excel.`);
                      }}
                      className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white border border-slate-200 hover:bg-emerald-50 hover:border-emerald-200 text-emerald-700 text-xs font-semibold cursor-pointer"
                    >
                      <FileSpreadsheet size={14} />
                      <span>Excel</span>
                    </button>
                    <button
                      type="button"
                      title={`Export PDF Detail PW2 — ${nama}`}
                      onClick={() => {
                        exportPw2ParticipantDetailPdf(app, pw2, memberLookupMap);
                        showToast?.('success', `Detail PW2 ${nama} diekspor ke PDF.`);
                      }}
                      className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-rose-600 text-xs font-semibold cursor-pointer"
                    >
                      <FileText size={14} />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-3 w-10 text-center">No</th>
                <th className="py-3 px-4">Peserta</th>
                <th className="py-3 px-4">Program Pelatihan</th>
                <th className="py-3 px-3 text-center">1. Syiar</th>
                <th className="py-3 px-3 text-center">2. Refleksi 1</th>
                <th className="py-3 px-3 text-center">3. Refleksi 2</th>
                <th className="py-3 px-3 text-center">4. RTL</th>
                <th className="py-3 px-4">Skor Total PW2</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    Belum ada peserta aktif yang sesuai filter Penugasan Wajib 2.
                  </td>
                </tr>
              ) : (
                rows.map(({ app, pw2 }, idx) => {
                  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                  const nama = idn.nama;
                  const syiarData = pw2.syiar?.data || {};
                  const syiarChips = [
                    syiarData.instagram ? 'IG' : '',
                    syiarData.tiktok ? 'TT' : '',
                    syiarData.youtube ? 'YT' : ''
                  ].filter(Boolean).join('·') || 'Belum';

                  const ref1Time = pw2.refleksi1?.data?.tanggal
                    ? `${pw2.refleksi1.data.tanggal}${pw2.refleksi1.data.jam ? ` ${pw2.refleksi1.data.jam}` : ''}`
                    : '';
                  const ref2Time = pw2.refleksi2?.data?.tanggal
                    ? `${pw2.refleksi2.data.tanggal}${pw2.refleksi2.data.jam ? ` ${pw2.refleksi2.data.jam}` : ''}`
                    : '';
                  const rtlMentor = pw2.rtl?.data?.pelatihMonitoring || '';

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 text-center font-semibold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                            {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : nama.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{nama}</div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 max-w-[190px] truncate" title={idn.programPelatihan}>
                          {idn.programPelatihan}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[190px]">
                          {idn.asalDaerah} · Selesai: {pw2.scores.completedCount}/4
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderScoreBadge(pw2.scores.syiar, syiarChips)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderScoreBadge(pw2.scores.refleksi1, ref1Time)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderScoreBadge(pw2.scores.refleksi2, ref2Time)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {renderScoreBadge(pw2.scores.rtl, rtlMentor ? `Monitor: ${rtlMentor}` : '')}
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                pw2.scores.overall >= 100
                                  ? 'bg-emerald-600'
                                  : pw2.scores.overall > 0
                                    ? 'bg-amber-500'
                                    : 'bg-slate-300'
                              }`}
                              style={{ width: `${Math.min(100, pw2.scores.overall)}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-900 tabular-nums w-10 text-right">
                            {pw2.scores.overall}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailAppId(app.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Eye size={13} /> Lihat Jawaban
                          </button>
                          <button
                            type="button"
                            title={`Export Excel Detail PW2 — ${nama}`}
                            onClick={() => {
                              exportPw2ParticipantDetailExcel(app, pw2, memberLookupMap);
                              showToast?.('success', `Detail PW2 ${nama} diekspor ke Excel.`);
                            }}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-emerald-50 hover:border-emerald-200 text-emerald-700 cursor-pointer"
                          >
                            <FileSpreadsheet size={14} />
                          </button>
                          <button
                            type="button"
                            title={`Export PDF Detail PW2 — ${nama}`}
                            onClick={() => {
                              exportPw2ParticipantDetailPdf(app, pw2, memberLookupMap);
                              showToast?.('success', `Detail PW2 ${nama} diekspor ke PDF.`);
                            }}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-rose-600 cursor-pointer"
                          >
                            <FileText size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Detail Modal */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 flex items-start sm:items-center justify-between gap-3 bg-emerald-50/50">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900 break-words">
                  Detail Penugasan Wajib 2 — {getUnifiedParticipantIdentity(detailRow.app, memberLookupMap).nama}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5 break-words">
                  KTA HW Jateng: {getUnifiedParticipantIdentity(detailRow.app, memberLookupMap).noKta} · {getUnifiedParticipantIdentity(detailRow.app, memberLookupMap).programPelatihan} · Skor Total PW2:{' '}
                  <span className="font-bold text-emerald-700">{detailRow.pw2.scores.overall}%</span> ({detailRow.pw2.scores.completedCount}/4 Lengkap)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailAppId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {/* 1. Syiar */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Share2 size={15} className="text-emerald-700" /> 1. Syiar Media Sosial HW Jateng
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    detailRow.pw2.scores.syiar >= 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                  }`}>
                    Skor: {detailRow.pw2.scores.syiar}%
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {[
                    { key: 'instagram', label: 'Instagram (@hwjateng)' },
                    { key: 'tiktok', label: 'TikTok (@hwjateng)' },
                    { key: 'youtube', label: 'YouTube (@hwjateng)' }
                  ].map((item) => {
                    const checked = Boolean(detailRow.pw2.syiar?.data?.[item.key]);
                    return (
                      <div
                        key={item.key}
                        className={`px-3 py-2 rounded-lg border flex items-center justify-between ${
                          checked ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <span className="font-medium">{item.label}</span>
                        <span className="font-bold">{checked ? 'Sudah ✓' : 'Belum'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Refleksi 1 & 3. Refleksi 2 */}
              {[
                { title: '2. Refleksi 1', item: detailRow.pw2.refleksi1, score: detailRow.pw2.scores.refleksi1, icon: BookOpen },
                { title: '3. Refleksi 2', item: detailRow.pw2.refleksi2, score: detailRow.pw2.scores.refleksi2, icon: ClipboardCheck }
              ].map(({ title, item, score, icon: Icon }) => (
                <div key={title} className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <Icon size={15} className="text-teal-700" /> {title}
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      {item?.data?.tanggal && (
                        <span className="text-slate-500 tabular-nums">
                          {item.data.tanggal}{item.data.jam ? ` · ${item.data.jam}` : ''}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-md font-bold ${
                        score >= 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}>
                        Skor: {score}%
                      </span>
                    </div>
                  </div>
                  {item?.data ? (
                    <div className="space-y-2 text-xs">
                      {REFLEKSI_LABELS.map((label, idx) => {
                        const val = item.data[`q${idx + 1}`];
                        return (
                          <div key={label} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                            <div className="text-[11px] font-semibold text-slate-600">{label}</div>
                            <div className="text-slate-900 mt-1 whitespace-pre-wrap">{val || '-'}</div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 italic">Peserta belum mengisi {title}.</div>
                  )}
                </div>
              ))}

              {/* 4. RTL */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Compass size={15} className="text-amber-700" /> 4. Rencana Tindak Lanjut (RTL)
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    detailRow.pw2.scores.rtl >= 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                  }`}>
                    Skor: {detailRow.pw2.scores.rtl}%
                  </span>
                </div>
                {detailRow.pw2.rtl?.data ? (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                        <div className="text-[11px] font-semibold text-emerald-800">Penyelenggara Pelatihan</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {detailRow.pw2.rtl.data.penyelenggara || detailRow.app.pelatihanAkanDiikuti || '-'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200">
                        <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                          <UserCheck size={12} /> Pelatih Pemantau / Monitoring RTL
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {detailRow.pw2.rtl.data.pelatihMonitoring || '-'}
                        </div>
                      </div>
                    </div>
                    {RTL_LABELS.map((label, idx) => {
                      const val = detailRow.pw2.rtl.data[`q${idx + 1}`];
                      return (
                        <div key={label} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                          <div className="text-[11px] font-semibold text-slate-600">{label}</div>
                          <div className="text-slate-900 mt-1 whitespace-pre-wrap">{val || '-'}</div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic">Peserta belum mengisi Rencana Tindak Lanjut (RTL).</div>
                )}
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const pName = detailRow.app.nama || detailRow.app.namaLengkap || 'Peserta';
                    exportPw2ParticipantDetailExcel(detailRow.app, detailRow.pw2, memberLookupMap);
                    showToast?.('success', `Detail Penugasan Wajib 2 ${pName} diekspor ke Excel.`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const pName = detailRow.app.nama || detailRow.app.namaLengkap || 'Peserta';
                    exportPw2ParticipantDetailPdf(detailRow.app, detailRow.pw2, memberLookupMap);
                    showToast?.('success', `Detail Penugasan Wajib 2 ${pName} diekspor ke PDF.`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileText size={14} className="text-rose-600" /> Export PDF
                </button>
                {onOpenSubmissionViewer && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetApp = detailRow.app;
                      setDetailAppId(null);
                      onOpenSubmissionViewer(targetApp);
                    }}
                    className="col-span-2 sm:col-span-1 px-3.5 py-2 min-h-[38px] rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Buka Rekap Lengkap Peserta (Ujian + Tugas)
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailAppId(null)}
                className="w-full sm:w-auto px-4 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      <TrainingAssignmentBackupRestoreModal
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        defaultTab="restore"
        contextLabel={filterActivity === 'Semua' ? 'Semua Program Pelatihan' : filterActivity}
        trainingApps={trainingApps}
        settings={settings}
        memberLookupMap={memberLookupMap}
        actor={actor}
        isPelatihScoped={isPelatihScoped}
        onSaveSettings={onSaveSettings}
        onRestoreCompleted={onRestoreCompleted}
        showToast={showToast}
      />
    </div>
  );
};
