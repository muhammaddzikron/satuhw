import React, { useState, useMemo } from 'react';
import {
  Search, FileSpreadsheet, FileText, Award, Eye, Edit3, CheckCircle2
} from 'lucide-react';
import {
  DEFAULT_JENJANG_CONFIGS,
  resolveJenjangKey,
  resolveProgramAndCurriculum
} from '../../data/trainingData';
import { getTestConfigForTarget } from '../../data/trainingQuestions';
import {
  computeConsolidatedEvaluation,
  normalizeTrainingKey
} from '../../utils/trainingUtils';

interface RekapEvaluasiPanelProps {
  trainingApps: any[];
  memberLookupMap: Map<string, any>;
  settings: any;
  onOpenSubmissionViewer: (app: any) => void;
  onOpenGradingModal: (app: any) => void;
  onOpenPiagamModal: (app: any) => void;
  onExportExcel: (rows: any[]) => void;
  onExportPdf: (rows: any[]) => void;
}

export const RekapEvaluasiPanel: React.FC<RekapEvaluasiPanelProps> = ({
  trainingApps,
  memberLookupMap,
  settings,
  onOpenSubmissionViewer,
  onOpenGradingModal,
  onOpenPiagamModal,
  onExportExcel,
  onExportPdf
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenjang, setFilterJenjang] = useState('Semua');
  const [filterActivity, setFilterActivity] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua');

  const jenjangList = useMemo(() => {
    return Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0
      ? settings.trainingJenjangs
      : DEFAULT_JENJANG_CONFIGS;
  }, [settings?.trainingJenjangs]);

  const activityOptions = useMemo(() => {
    const set = new Set<string>();
    (settings?.trainingActivities || []).forEach((a: any) => {
      if (a?.namaKegiatan) set.add(a.namaKegiatan);
    });
    trainingApps.forEach((app) => {
      if (app.pelatihanAkanDiikuti) set.add(app.pelatihanAkanDiikuti);
    });
    return Array.from(set);
  }, [settings?.trainingActivities, trainingApps]);

  const evaluatedRows = useMemo(() => {
    const acts = Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [];
    const q = searchQuery.toLowerCase().trim();

    return trainingApps
      .filter((app) => {
        const st = String(app.status || '').toLowerCase();
        return st === 'approved' || st === 'aktif' || st === 'terverifikasi';
      })
      .map((app) => {
        const jenjangKey = resolveJenjangKey(
          app.jenisPelatihan || app.pelatihanAkanDiikuti || app.tingkatan || app.activityId,
          acts
        );
        const curriculum = resolveProgramAndCurriculum(
          settings,
          app.activityId || app.pelatihanAkanDiikuti || jenjangKey
        );
        const postCfg = getTestConfigForTarget(settings, app.activityId || jenjangKey, 'post_test');
        const kkm = postCfg?.passingScore || curriculum.defaultKkm || 70;
        const evalData = computeConsolidatedEvaluation(
          app,
          curriculum.sessions,
          curriculum.assignments.length,
          kkm,
          curriculum.minAttendancePercent
        );
        return {
          app,
          jenjangKey,
          curriculum,
          evalData
        };
      })
      .filter(({ app, jenjangKey, evalData }) => {
        if (filterJenjang !== 'Semua' && jenjangKey !== filterJenjang) return false;
        if (filterActivity !== 'Semua' && String(app.pelatihanAkanDiikuti || '') !== filterActivity) return false;
        if (filterStatus !== 'Semua' && evalData.displayStatus !== filterStatus) return false;

        if (q) {
          const nama = String(app.nama || app.namaLengkap || '').toLowerCase();
          const kwarda = String(app.asalDaerah || '').toLowerCase();
          const kta = String(app.noKta || app.nomorKta || app.nbm || '').toLowerCase();
          if (!nama.includes(q) && !kwarda.includes(q) && !kta.includes(q)) return false;
        }
        return true;
      });
  }, [trainingApps, settings, filterJenjang, filterActivity, filterStatus, searchQuery]);

  const kpi = useMemo(() => {
    const total = evaluatedRows.length;
    const lulus = evaluatedRows.filter((r) => r.evalData.displayStatus === 'Lulus').length;
    const bersyarat = evaluatedRows.filter((r) => r.evalData.displayStatus === 'Lulus Bersyarat').length;
    const avgFinal = total > 0
      ? Math.round(evaluatedRows.reduce((s, r) => s + r.evalData.finalScore, 0) / total)
      : 0;
    return { total, lulus, bersyarat, avgFinal };
  }, [evaluatedRows]);

  const resolveMemberPhoto = (app: any) => {
    if (app.photo) return app.photo;
    if (app.userId && memberLookupMap.has(`id:${app.userId}`)) {
      return memberLookupMap.get(`id:${app.userId}`)?.photo || '';
    }
    return '';
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Peserta Dievaluasi</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpi.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Lulus Penuh</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{kpi.lulus}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Lulus Bersyarat</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{kpi.bersyarat}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Rata-rata Nilai Akhir</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpi.avgFinal}</div>
        </div>
      </div>

      {/* Filters & Exports */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama peserta, Nomor KTA HW Jateng, atau Kwarda..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onExportExcel(evaluatedRows.map((r) => r.app))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel Evaluasi
            </button>
            <button
              type="button"
              onClick={() => onExportPdf(evaluatedRows.map((r) => r.app))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText size={14} className="text-rose-600" /> Export PDF Evaluasi
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
          <select
            value={filterJenjang}
            onChange={(e) => setFilterJenjang(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Jenjang</option>
            {jenjangList.map((j: any) => {
              const norm = normalizeTrainingKey(j.id || j.code || j.name) || j.id;
              return <option key={j.id} value={norm}>{j.name} ({j.code})</option>;
            })}
          </select>

          <select
            value={filterActivity}
            onChange={(e) => setFilterActivity(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Kegiatan Pelatihan</option>
            {activityOptions.map((act) => (
              <option key={act} value={act}>{act}</option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="Semua">Semua Status Kelulusan</option>
            <option value="Lulus">Lulus</option>
            <option value="Lulus Bersyarat">Lulus Bersyarat</option>
            <option value="Tidak Lulus">Tidak Lulus</option>
            <option value="Proses Pelatihan">Proses Pelatihan</option>
          </select>
        </div>
      </div>

      {/* Combined Evaluation Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Peserta</th>
                <th className="py-3 px-4">Jenjang &amp; Pelatihan</th>
                <th className="py-3 px-4 text-center">Pre Test</th>
                <th className="py-3 px-4 text-center">Post Test</th>
                <th className="py-3 px-4 text-center">Presensi</th>
                <th className="py-3 px-4 text-center">Tugas</th>
                <th className="py-3 px-4 text-center">Nilai Akhir</th>
                <th className="py-3 px-4">Kelulusan</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {evaluatedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    Belum ada data evaluasi peserta yang sesuai filter.
                  </td>
                </tr>
              ) : (
                evaluatedRows.map(({ app, curriculum, evalData }) => {
                  const photo = resolveMemberPhoto(app);
                  const nama = app.nama || app.namaLengkap || 'Tanpa Nama';
                  const st = evalData.displayStatus;
                  const canPiagam = st === 'Lulus' || st === 'Lulus Bersyarat';

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                            {photo ? <img src={photo} alt="" className="w-full h-full object-cover" /> : nama.charAt(0)}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{nama}</div>
                            <div className="text-[11px] text-slate-500">{app.asalDaerah || '-'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 max-w-[180px] truncate">{app.pelatihanAkanDiikuti}</div>
                        <div className="text-[11px] text-slate-500">{curriculum.subtitle}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-semibold tabular-nums text-slate-800">
                        {evalData.preScore !== null ? evalData.preScore : '-'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-semibold tabular-nums text-slate-800">
                        {evalData.postScore !== null ? evalData.postScore : '-'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700">
                        {evalData.attendancePct}%
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700">
                        <div className="font-semibold text-slate-800">{evalData.taskPct}%</div>
                        {evalData.pw2Scores && (
                          <div className="text-[10px] font-sans text-slate-500" title={`Syiar: ${evalData.pw2Scores.syiar}% · Ref1: ${evalData.pw2Scores.refleksi1}% · Ref2: ${evalData.pw2Scores.refleksi2}% · RTL: ${evalData.pw2Scores.rtl}%`}>
                            PW2: {evalData.pw2Scores.completedCount}/4
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold tabular-nums text-slate-900">
                        {evalData.finalScore}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                          st === 'Lulus'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : st === 'Lulus Bersyarat'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : st === 'Tidak Lulus'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-slate-100 text-slate-600'
                        }`}>
                          {st === 'Lulus' && <CheckCircle2 size={11} />}
                          {st}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenSubmissionViewer(app)}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="Lihat Detail Pengerjaan"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenGradingModal(app)}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="Edit Nilai & Kelulusan"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPiagamModal(app)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              canPiagam
                                ? 'text-amber-600 hover:bg-amber-50'
                                : 'text-slate-300 hover:text-slate-500'
                            }`}
                            title={canPiagam ? 'Lihat & Cetak Piagam' : 'Piagam tersedia setelah Lulus'}
                          >
                            <Award size={14} />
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
    </div>
  );
};
