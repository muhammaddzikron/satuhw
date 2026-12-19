import React, { useState, useMemo, useEffect } from 'react';
import {
  Search, FileSpreadsheet, FileText, CheckCircle2, Eye, X, CalendarCheck2, AlertCircle, RefreshCw, LogOut
} from 'lucide-react';
import {
  DEFAULT_JENJANG_CONFIGS,
  resolveJenjangKey,
  resolveProgramAndCurriculum
} from '../../data/trainingData';
import {
  getAttendanceStatsForApp,
  normalizeTrainingKey,
  isLegacySoloOrPlainJayaMelati1Activity,
  isLegacySoloTrainingParticipant,
  getUnifiedParticipantIdentity
} from '../../utils/trainingUtils';
import {
  exportAttendanceSummaryExcel,
  exportAttendanceSummaryPdf,
  exportParticipantAttendanceDetailExcel,
  exportParticipantAttendanceDetailPdf
} from '../../utils/trainingReportExport';
import {
  TravelPermitRecord,
  formatDurationIndonesian,
  formatWibDate,
  formatWibTime,
  getEffectiveTravelStatus,
  getLateMinutes,
} from '../../types/travelBook';
import { travelBookService } from '../../services/travelBookService';
import {
  resolveCanonicalParticipantId,
  slugifyEvaluationKey,
} from '../../services/trainerEvaluationService';

interface RekapPresensiPanelProps {
  trainingApps: any[];
  memberLookupMap: Map<string, any>;
  settings: any;
  onUpdateAttendance: (
    app: any,
    sessionId: string,
    newStatus: 'hadir' | 'izin' | 'absen' | null,
    note?: string
  ) => Promise<void>;
  onSaveSettings?: (updatedSettings: any) => Promise<void>;
  onRefreshLive?: () => Promise<void>;
  onExportExcel?: (rows: any[], levelLabel: string) => void;
  onExportPdf?: (rows: any[], levelLabel: string) => void;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const RekapPresensiPanel: React.FC<RekapPresensiPanelProps> = ({
  trainingApps,
  memberLookupMap,
  settings,
  onUpdateAttendance,
  onSaveSettings,
  onRefreshLive,
  showToast
}) => {
  const jenjangList = useMemo(() => {
    return Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0
      ? settings.trainingJenjangs
      : DEFAULT_JENJANG_CONFIGS;
  }, [settings?.trainingJenjangs]);

  const [selectedJenjang, setSelectedJenjang] = useState<string>('semua');
  const [selectedActivity, setSelectedActivity] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'memenuhi' | 'kurang'>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailAppId, setDetailAppId] = useState<string | null>(null);
  const [updatingSessionKey, setUpdatingSessionKey] = useState<string | null>(null);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [travelPermits, setTravelPermits] = useState<TravelPermitRecord[]>([]);

  // Informative read-only subscription to Buku Bepergian Peserta (does not modify attendance data)
  useEffect(() => {
    const unsub = travelBookService.subscribeAllPermits((records) => {
      setTravelPermits(records);
    });
    return () => unsub();
  }, []);

  const activeOutsidePermitByParticipant = useMemo(() => {
    const map = new Map<string, TravelPermitRecord>();
    for (const p of travelPermits) {
      if (p.status === 'out') {
        map.set(slugifyEvaluationKey(p.participant_id, 100), p);
      }
    }
    return map;
  }, [travelPermits]);

  const permitsByParticipant = useMemo(() => {
    const map = new Map<string, TravelPermitRecord[]>();
    for (const p of travelPermits) {
      const slug = slugifyEvaluationKey(p.participant_id, 100);
      const list = map.get(slug) || [];
      list.push(p);
      map.set(slug, list);
    }
    return map;
  }, [travelPermits]);

  const allValidActivities = useMemo(() => {
    return (Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [])
      .filter((a: any) => a && a.namaKegiatan && !isLegacySoloOrPlainJayaMelati1Activity(a));
  }, [settings?.trainingActivities]);

  const activitiesForJenjang = useMemo(() => {
    if (selectedJenjang === 'semua') return allValidActivities;
    return allValidActivities.filter((a: any) => {
      const key = resolveJenjangKey(a.jenisPelatihan || a.namaKegiatan, allValidActivities);
      return key === selectedJenjang;
    });
  }, [allValidActivities, selectedJenjang]);

  const activeCurriculum = useMemo(() => {
    const targetInput =
      selectedActivity !== 'Semua'
        ? selectedActivity
        : selectedJenjang === 'semua'
          ? 'jati1'
          : selectedJenjang;
    return resolveProgramAndCurriculum(settings, targetInput);
  }, [settings, selectedJenjang, selectedActivity]);

  const approvedParticipants = useMemo(() => {
    const acts = (Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [])
      .filter((a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a));
    const q = searchQuery.toLowerCase().trim();

    return trainingApps
      .filter((app) => {
        if (isLegacySoloTrainingParticipant(app)) return false;
        const st = String(app.status || '').toLowerCase();
        if (st !== 'approved' && st !== 'aktif' && st !== 'terverifikasi' && st !== 'disetujui') return false;

        if (selectedJenjang !== 'semua') {
          const appJenjang = resolveJenjangKey(
            app.jenisPelatihan || app.pelatihanAkanDiikuti || app.tingkatan || app.activityId,
            acts
          );
          if (appJenjang !== selectedJenjang) return false;
        }

        if (selectedActivity !== 'Semua' && String(app.pelatihanAkanDiikuti || '') !== selectedActivity) {
          return false;
        }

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
      })
      .map((app) => {
        const rowCurriculum = resolveProgramAndCurriculum(
          settings,
          app.activityId || app.pelatihanAkanDiikuti || app.jenisPelatihan || app.tingkatan || 'jati1'
        );
        const stats = getAttendanceStatsForApp(app, rowCurriculum.sessions);
        const meetsMin = stats.percentage >= rowCurriculum.minAttendancePercent;
        return {
          app,
          curriculum: rowCurriculum,
          stats,
          meetsMin
        };
      })
      .filter((row) => {
        if (statusFilter === 'memenuhi') return row.meetsMin;
        if (statusFilter === 'kurang') return !row.meetsMin;
        return true;
      });
  }, [trainingApps, settings, selectedJenjang, selectedActivity, searchQuery, statusFilter, memberLookupMap]);

  const summaryKpi = useMemo(() => {
    const total = approvedParticipants.length;
    const avgPct = total > 0
      ? Math.round(approvedParticipants.reduce((acc, r) => acc + r.stats.percentage, 0) / total)
      : 0;
    const meetingReq = approvedParticipants.filter((r) => r.meetsMin).length;
    return {
      total,
      avgPct,
      meetingReq,
      needAttention: Math.max(0, total - meetingReq)
    };
  }, [approvedParticipants]);

  const detailRow = useMemo(() => {
    if (!detailAppId) return null;
    return approvedParticipants.find((r) => String(r.app.id) === String(detailAppId)) || null;
  }, [approvedParticipants, detailAppId]);

  const handleToggleSessionStatus = async (
    app: any,
    sessionId: string,
    newStatus: 'hadir' | 'izin' | 'absen' | null
  ) => {
    const key = `${app.id}:${sessionId}`;
    setUpdatingSessionKey(key);
    try {
      await onUpdateAttendance(app, sessionId, newStatus);
    } finally {
      setUpdatingSessionKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Jenjang Isolation Header + Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Rekap Presensi Peserta Pelatihan (Realtime)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedJenjang === 'semua'
                ? 'Menampilkan seluruh peserta aktif dengan kurikulum masing-masing program pelatihan · Bobot Evaluasi Piagam: 25%'
                : <>Kurikulum aktif: <span className="font-semibold text-slate-800">{activeCurriculum.subtitle} ({activeCurriculum.id})</span> · {activeCurriculum.sessions.length} Sesi Materi · Min. Syarat {activeCurriculum.minAttendancePercent}%</>}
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
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const label = selectedActivity !== 'Semua'
                    ? selectedActivity
                    : selectedJenjang === 'semua'
                      ? 'Semua Jenjang'
                      : activeCurriculum.subtitle;
                  exportAttendanceSummaryExcel(approvedParticipants, label, memberLookupMap);
                  showToast?.('success', 'Rekap Presensi berhasil diekspor ke Excel.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  const label = selectedActivity !== 'Semua'
                    ? selectedActivity
                    : selectedJenjang === 'semua'
                      ? 'Semua Jenjang'
                      : activeCurriculum.subtitle;
                  exportAttendanceSummaryPdf(approvedParticipants, label, memberLookupMap);
                  showToast?.('success', 'Rekap Presensi berhasil diekspor ke PDF.');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText size={14} className="text-rose-600" /> Export PDF
              </button>
            </div>
          </div>
        </div>

        {/* Jenjang Selector Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedJenjang('semua');
              setSelectedActivity('Semua');
              setDetailAppId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedJenjang === 'semua'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua Jenjang
          </button>
          {jenjangList.map((j: any) => {
            const normId = normalizeTrainingKey(j.id || j.code || j.name) || j.id;
            const active = selectedJenjang === normId;
            return (
              <button
                key={j.id}
                type="button"
                onClick={() => {
                  setSelectedJenjang(normId);
                  setSelectedActivity('Semua');
                  setDetailAppId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {j.name} ({j.code})
              </button>
            );
          })}
        </div>

        {/* Secondary Filters */}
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
            value={selectedActivity}
            onChange={(e) => setSelectedActivity(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Program Pelatihan</option>
            {activitiesForJenjang.map((a: any) => (
              <option key={a.id} value={a.namaKegiatan}>{a.namaKegiatan}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status Kehadiran</option>
            <option value="memenuhi">Memenuhi Syarat ({activeCurriculum.minAttendancePercent}%+)</option>
            <option value="kurang">Di Bawah Syarat (&lt;{activeCurriculum.minAttendancePercent}%)</option>
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">
            Peserta Aktif ({selectedJenjang === 'semua' ? 'Semua' : activeCurriculum.id})
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summaryKpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Rata-rata Kehadiran</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{summaryKpi.avgPct}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Memenuhi Syarat ({activeCurriculum.minAttendancePercent}%+)</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{summaryKpi.meetingReq}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Perlu Perhatian</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{summaryKpi.needAttention}</div>
        </div>
      </div>

      {/* Attendance List (Mobile Cards + Desktop Table) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Mobile Card View */}
        <div className="lg:hidden divide-y divide-slate-100">
          {approvedParticipants.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Belum ada peserta terverifikasi pada jenjang {activeCurriculum.subtitle}.
            </div>
          ) : (
            approvedParticipants.map(({ app, stats, meetsMin }, idx) => {
              const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
              return (
                <div key={app.id} className="p-4 space-y-3 hover:bg-slate-50/50 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      meetsMin
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {meetsMin ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                      {meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                      {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : idn.nama.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 break-words leading-snug">
                        {idn.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-words">
                        KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                      </div>
                      {(() => {
                        const outPermit = activeOutsidePermitByParticipant.get(
                          slugifyEvaluationKey(resolveCanonicalParticipantId(app), 100)
                        );
                        if (!outPermit) return null;
                        const isLate = getEffectiveTravelStatus(outPermit) === 'late';
                        return (
                          <div className="mt-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                isLate
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}
                            >
                              <LogOut size={10} />
                              {isLate
                                ? `Izin Keluar Zona · Terlambat ${formatDurationIndonesian(getLateMinutes(outPermit))}`
                                : `Izin Keluar Zona Pelatihan (Est. ${formatWibTime(outPermit.estimated_return_time)})`}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50/80 border border-slate-100 px-3 py-2 text-xs space-y-0.5">
                    <div className="font-semibold text-slate-800 break-words leading-snug">
                      {idn.programPelatihan}
                    </div>
                    <div className="text-[11px] text-slate-500 break-words">
                      {idn.asalDaerah}{idn.qabilah !== '-' ? ` · ${idn.qabilah}` : ''}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {stats.hadirCount} / {stats.totalSessions} Sesi Hadir
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        Izin: {stats.izinCount} · Absen: {stats.absenCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${meetsMin ? 'bg-emerald-600' : 'bg-amber-500'}`}
                          style={{ width: `${Math.min(100, stats.percentage)}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-900 tabular-nums w-10 text-right">
                        {stats.percentage}%
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDetailAppId(app.id)}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <Eye size={14} /> Detail Per Materi
                  </button>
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
                <th className="py-3 px-4">Kegiatan &amp; Kwarda</th>
                <th className="py-3 px-4">Hadir / Sesi</th>
                <th className="py-3 px-4">Izin / Absen</th>
                <th className="py-3 px-4">Persentase</th>
                <th className="py-3 px-4">Status Syarat</th>
                <th className="py-3 px-4 text-right">Rincian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {approvedParticipants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Belum ada peserta terverifikasi pada jenjang {activeCurriculum.subtitle}.
                  </td>
                </tr>
              ) : (
                approvedParticipants.map(({ app, stats, meetsMin }, idx) => {
                  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 text-center font-semibold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                            {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : idn.nama.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{idn.nama}</div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                            </div>
                            {(() => {
                              const outPermit = activeOutsidePermitByParticipant.get(
                                slugifyEvaluationKey(resolveCanonicalParticipantId(app), 100)
                              );
                              if (!outPermit) return null;
                              const isLate = getEffectiveTravelStatus(outPermit) === 'late';
                              return (
                                <span
                                  className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap ${
                                    isLate
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                                  }`}
                                  title={`Tujuan: ${outPermit.destination} (${outPermit.reason})`}
                                >
                                  <LogOut size={10} />
                                  {isLate
                                    ? `Izin Keluar Zona · Telat ${formatDurationIndonesian(getLateMinutes(outPermit))}`
                                    : `Izin Keluar Zona Pelatihan (${formatWibTime(outPermit.actual_departure_time || outPermit.departure_time)})`}
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 max-w-[200px] truncate" title={idn.programPelatihan}>
                          {idn.programPelatihan}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {idn.asalDaerah}{idn.qabilah !== '-' ? ` · ${idn.qabilah}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                        {stats.hadirCount} / {stats.totalSessions} Sesi
                      </td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums">
                        Izin: {stats.izinCount} · Absen: {stats.absenCount}
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${meetsMin ? 'bg-emerald-600' : 'bg-amber-500'}`}
                              style={{ width: `${Math.min(100, stats.percentage)}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-900 tabular-nums w-10 text-right">{stats.percentage}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                          meetsMin
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}>
                          {meetsMin ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                          {meetsMin ? 'Memenuhi Syarat' : 'Belum Memenuhi'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailAppId(app.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Eye size={13} /> Detail Per Materi
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail Per Materi */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 flex items-start sm:items-center justify-between gap-2">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <CalendarCheck2 size={18} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 break-words">
                    Presensi Per Materi — {getUnifiedParticipantIdentity(detailRow.app, memberLookupMap).nama}
                  </h4>
                  <p className="text-xs text-slate-500 tabular-nums break-words mt-0.5">
                    KTA HW Jateng: {getUnifiedParticipantIdentity(detailRow.app, memberLookupMap).noKta} · Kurikulum {detailRow.curriculum.subtitle} · Hadir {detailRow.stats.hadirCount}/{detailRow.stats.totalSessions} Sesi ({detailRow.stats.percentage}%)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailAppId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {(() => {
              const pSlug = slugifyEvaluationKey(
                resolveCanonicalParticipantId(detailRow.app),
                100
              );
              const recentPermits = (permitsByParticipant.get(pSlug) || []).slice(0, 3);
              if (recentPermits.length === 0) return null;
              return (
                <div className="px-4 sm:px-5 py-2.5 bg-blue-50/70 border-b border-blue-100 text-[11px] space-y-1">
                  <div className="font-bold text-blue-900 flex items-center gap-1.5">
                    <LogOut size={12} /> Info Pendukung Buku Bepergian Peserta (Read-only)
                  </div>
                  {recentPermits.map((tp) => {
                    const eff = getEffectiveTravelStatus(tp);
                    return (
                      <div key={tp.id} className="text-blue-950/90 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span className="font-semibold">{formatWibDate(tp.travel_date)}:</span>
                        <span>{tp.destination}</span>
                        <span>
                          · Keluar: <strong>{formatWibTime(tp.actual_departure_time || tp.departure_time)}</strong>
                        </span>
                        <span>
                          · {tp.actual_return_time
                            ? `Kembali: ${formatWibTime(tp.actual_return_time)}`
                            : `Est. Kembali: ${formatWibTime(tp.estimated_return_time)}`}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                            eff === 'late'
                              ? 'bg-rose-100 text-rose-800'
                              : eff === 'out'
                                ? 'bg-blue-100 text-blue-800'
                                : eff === 'returned'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {eff === 'out'
                            ? 'Sedang Bepergian'
                            : eff === 'late'
                              ? 'Terlambat Kembali'
                              : eff === 'returned'
                                ? 'Sudah Kembali'
                                : tp.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {detailRow.stats.sessionStatuses.map((s, idx) => {
                const key = `${detailRow.app.id}:${s.sessionId}`;
                const isBusy = updatingSessionKey === key;
                const entryObj = typeof s.entry === 'object' && s.entry !== null ? s.entry : null;
                const dateLabel = entryObj?.date
                  ? `${entryObj.date}${entryObj.time ? ` · ${entryObj.time}` : ''}`
                  : entryObj?.timestamp
                    ? new Date(entryObj.timestamp).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
                    : '';

                return (
                  <div key={s.sessionId} className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 hover:bg-slate-50/70">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 break-words">
                        <span className="font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                        {s.title}
                      </div>
                      {dateLabel && (
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Tercatat: {dateLabel}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 sm:flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                      {(['hadir', 'izin', 'absen'] as const).map((statusVal) => {
                        const active = s.status === statusVal;
                        return (
                          <button
                            key={statusVal}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleSessionStatus(detailRow.app, s.sessionId, active ? null : statusVal)}
                            className={`px-2.5 py-1.5 min-h-[36px] sm:min-h-0 sm:py-1 rounded-md text-[11px] font-semibold capitalize text-center transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? statusVal === 'hadir'
                                  ? 'bg-emerald-700 text-white'
                                  : statusVal === 'izin'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {statusVal}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportParticipantAttendanceDetailExcel(detailRow, memberLookupMap);
                    showToast?.('success', `Detail presensi ${detailRow.app.nama || detailRow.app.namaLengkap} diekspor ke Excel.`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportParticipantAttendanceDetailPdf(detailRow, memberLookupMap);
                    showToast?.('success', `Detail presensi ${detailRow.app.nama || detailRow.app.namaLengkap} diekspor ke PDF.`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileText size={14} className="text-rose-600" /> Export PDF
                </button>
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
    </div>
  );
};
