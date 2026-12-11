import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Eye,
  History,
  RefreshCw,
  School,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { KwardaPtmaEntity, SktBundleData, SktExamSession } from '../../types';
import { sktService } from '../../services/sktService';
import { useAuthStore } from '../../store/useAuthStore';
import {
  formatIndonesianDateTime,
  getSktFullLabel,
  getSktStatusMeta,
  normalizeQabilahCompare,
} from '../../utils/sktUtils';

interface KwardaUktQabilahPanelProps {
  org: KwardaPtmaEntity;
}

interface QabilahUktSummaryRow {
  qabilahKey: string;
  qabilahName: string;
  pelatihNames: string[];
  totalPeserta: number;
  lulus: number;
  belumTuntas: number;
  exams: SktExamSession[];
}

export const KwardaUktQabilahPanel: React.FC<KwardaUktQabilahPanelProps> = ({ org }) => {
  const { user } = useAuthStore();
  const [bundle, setBundle] = useState<SktBundleData>(() => sktService.getLocalSnapshot());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedQabilah, setSelectedQabilah] = useState<QabilahUktSummaryRow | null>(null);
  const [detailTab, setDetailTab] = useState<'peserta' | 'riwayat'>('peserta');

  const loadData = async (force = false) => {
    setLoading(true);
    try {
      const data = await sktService.getBundle({
        forceRefresh: force,
        orgCode: org.code,
        actor: user,
      });
      setBundle(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
    return sktService.subscribe((info) => {
      setBundle(sktService.getLocalSnapshot());
      if (info?.forceRefresh) {
        loadData(true);
      }
    });
  }, [org.code]);

  // STRICT RBAC SCOPING: Only records belonging to this Kwarda / Qabilah PTMA (`org.code`)
  const scopedPelatih = useMemo(
    () => bundle.pelatihList.filter((p) => p.orgCode === org.code && p.status === 'aktif'),
    [bundle.pelatihList, org.code]
  );

  const scopedExams = useMemo(
    () => bundle.ujian.filter((u) => u.orgCode === org.code),
    [bundle.ujian, org.code]
  );

  const scopedStls = useMemo(
    () => bundle.stlList.filter((s) => s.orgCode === org.code),
    [bundle.stlList, org.code]
  );

  // Aggregate monitoring per Qabilah
  const qabilahRows = useMemo<QabilahUktSummaryRow[]>(() => {
    const map = new Map<string, QabilahUktSummaryRow>();

    const ensureRow = (name: string) => {
      const key = normalizeQabilahCompare(name) || name.toLowerCase();
      let row = map.get(key);
      if (!row) {
        row = {
          qabilahKey: key,
          qabilahName: name,
          pelatihNames: [],
          totalPeserta: 0,
          lulus: 0,
          belumTuntas: 0,
          exams: [],
        };
        map.set(key, row);
      }
      return row;
    };

    scopedPelatih.forEach((p) => {
      const row = ensureRow(p.qabilahName);
      if (!row.pelatihNames.includes(p.namaLengkap)) {
        row.pelatihNames.push(p.namaLengkap);
      }
    });

    scopedExams.forEach((ex) => {
      const row = ensureRow(ex.qabilahName);
      row.totalPeserta += 1;
      if (ex.status === 'lulus') row.lulus += 1;
      else row.belumTuntas += 1;
      row.exams.push(ex);
      if (ex.pelatihName && !row.pelatihNames.includes(ex.pelatihName)) {
        row.pelatihNames.push(ex.pelatihName);
      }
    });

    return Array.from(map.values()).sort((a, b) => b.totalPeserta - a.totalPeserta);
  }, [scopedPelatih, scopedExams]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return qabilahRows;
    return qabilahRows.filter(
      (r) =>
        r.qabilahName.toLowerCase().includes(q) ||
        r.pelatihNames.some((n) => n.toLowerCase().includes(q))
    );
  }, [qabilahRows, search]);

  const stats = useMemo(() => {
    const qabilahWithUkt = qabilahRows.filter((r) => r.totalPeserta > 0).length;
    return {
      totalQabilahUkt: qabilahWithUkt,
      totalPelatih: scopedPelatih.length,
      totalPeserta: scopedExams.length,
      totalLulus: scopedExams.filter((e) => e.status === 'lulus').length,
      totalBelumTuntas: scopedExams.filter((e) => e.status !== 'lulus').length,
      totalStl: scopedStls.length,
    };
  }, [qabilahRows, scopedPelatih, scopedExams, scopedStls]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold mb-1.5">
              <Award size={13} />
              Monitoring UKT Qabilah · {org.name} (Read-Only)
            </span>
            <h3 className="text-lg font-display font-black text-slate-900">
              Pelaksanaan Ujian Kenaikan Tingkat (UKT) Wilayah {org.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau perkembangan ujian kenaikan tingkat, tingkat kelulusan, dan penerbitan STL pada seluruh Qabilah di wilayah kewenangan Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Segarkan Data</span>
          </button>
        </div>

        {/* 6 KPI Statistics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-700">
              <span>Qabilah UKT</span>
              <School size={14} />
            </div>
            <p className="text-2xl font-black mt-1">{stats.totalQabilahUkt}</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-indigo-700">
              <span>Pelatih Qabilah</span>
              <Shield size={14} />
            </div>
            <p className="text-2xl font-black mt-1">{stats.totalPelatih}</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-600">
              <span>Total Peserta</span>
              <Users size={14} />
            </div>
            <p className="text-2xl font-black mt-1">{stats.totalPeserta}</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              <span>Lulus</span>
              <CheckCircle2 size={14} />
            </div>
            <p className="text-2xl font-black mt-1">{stats.totalLulus}</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-200 text-orange-900">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-orange-700">
              <span>Belum Tuntas</span>
              <AlertCircle size={14} />
            </div>
            <p className="text-2xl font-black mt-1">{stats.totalBelumTuntas}</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-700">
              <span>STL Terbit</span>
              <Award size={14} />
            </div>
            <p className="text-2xl font-black mt-1">{stats.totalStl}</p>
          </div>
        </div>
      </div>

      {/* Monitoring Per Qabilah Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="text-sm font-bold text-slate-900">
            Monitoring UKT Per Qabilah ({filteredRows.length})
          </h4>
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Qabilah / Sekolah / Kampus atau Pelatih..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4 w-12 text-center">No</th>
                <th className="py-3.5 px-4">Asal Qabilah / Sekolah / Kampus</th>
                <th className="py-3.5 px-4">Pelatih Qabilah</th>
                <th className="py-3.5 px-3 text-center">Total Peserta</th>
                <th className="py-3.5 px-3 text-center">Lulus</th>
                <th className="py-3.5 px-3 text-center">Belum Tuntas</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Belum ada Qabilah yang melaksanakan UKT di wilayah {org.name}.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr key={row.qabilahKey} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 text-center font-bold text-slate-500">{idx + 1}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">{row.qabilahName}</td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {row.pelatihNames.length > 0 ? row.pelatihNames.join(', ') : '-'}
                    </td>
                    <td className="py-3.5 px-3 text-center font-black text-slate-800">{row.totalPeserta}</td>
                    <td className="py-3.5 px-3 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">
                        {row.lulus}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700 font-bold">
                        {row.belumTuntas}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedQabilah(row);
                          setDetailTab('peserta');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={13} /> Lihat Peserta
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Qabilah Drilldown Modal (Strictly Read-Only) */}
      {selectedQabilah && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-900 to-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-black text-base">
                  Detail UKT — Qabilah {selectedQabilah.qabilahName}
                </h3>
                <p className="text-xs text-emerald-100">
                  Pelatih: {selectedQabilah.pelatihNames.join(', ') || '-'} · Mode Monitoring (Read-Only)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQabilah(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDetailTab('peserta')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  detailTab === 'peserta' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                Daftar Peserta ({selectedQabilah.exams.length})
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('riwayat')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                  detailTab === 'riwayat' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                <History size={13} /> Riwayat Pelaksanaan UKT
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {detailTab === 'peserta' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                        <th className="py-2.5 px-3">No</th>
                        <th className="py-2.5 px-3">Nama Peserta</th>
                        <th className="py-2.5 px-3">Jenjang / Tingkat</th>
                        <th className="py-2.5 px-3 text-center">Score</th>
                        <th className="py-2.5 px-3 min-w-[130px]">Progress</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedQabilah.exams.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-400">
                            Belum ada peserta terdaftar di Qabilah ini.
                          </td>
                        </tr>
                      ) : (
                        selectedQabilah.exams.map((ex, i) => {
                          const st = getSktStatusMeta(ex.status);
                          return (
                            <tr key={ex.id}>
                              <td className="py-3 px-3 font-bold text-slate-500">{i + 1}</td>
                              <td className="py-3 px-3 font-bold text-slate-900">{ex.namaLengkap}</td>
                              <td className="py-3 px-3 text-slate-700">
                                {getSktFullLabel(ex.jenjang, ex.tingkat)}
                              </td>
                              <td className="py-3 px-3 text-center font-black text-teal-700">
                                {ex.scorePercent}%
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex justify-between text-[10px] font-bold text-slate-600 mb-1">
                                  <span>{ex.tuntasCount}/{ex.totalQuestions}</span>
                                  <span>{ex.progressPercent}%</span>
                                </div>
                                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      ex.status === 'lulus' ? 'bg-emerald-500' : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${ex.progressPercent}%` }}
                                  />
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.badgeClass}`}>
                                  {st.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedQabilah.exams.flatMap((ex) =>
                    (ex.attemptHistory || []).map((att) => ({
                      key: `${ex.id}-${att.attemptNo}`,
                      date: att.date,
                      peserta: ex.namaLengkap,
                      level: getSktFullLabel(ex.jenjang, ex.tingkat),
                      attemptNo: att.attemptNo,
                      pelatih: att.pelatihName,
                      progress: att.progressPercent,
                      tuntas: att.tuntasCount,
                      total: att.totalQuestions,
                      status: att.status,
                    }))
                  ).sort((a, b) => String(b.date).localeCompare(String(a.date))).length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      Belum ada riwayat sesi ujian pada Qabilah ini.
                    </p>
                  ) : (
                    selectedQabilah.exams
                      .flatMap((ex) =>
                        (ex.attemptHistory || []).map((att) => ({
                          key: `${ex.id}-${att.attemptNo}`,
                          date: att.date,
                          peserta: ex.namaLengkap,
                          level: getSktFullLabel(ex.jenjang, ex.tingkat),
                          attemptNo: att.attemptNo,
                          pelatih: att.pelatihName,
                          progress: att.progressPercent,
                          tuntas: att.tuntasCount,
                          total: att.totalQuestions,
                          status: att.status,
                        }))
                      )
                      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
                      .map((item) => {
                        const st = getSktStatusMeta(item.status);
                        return (
                          <div
                            key={item.key}
                            className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <p className="font-bold text-slate-900">
                                {item.peserta} · <span className="text-emerald-700">{item.level}</span>
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Percobaan #{item.attemptNo} · {formatIndonesianDateTime(item.date)} · Pelatih: {item.pelatih}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-teal-700">
                                {item.tuntas}/{item.total} ({item.progress}%)
                              </span>
                              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${st.badgeClass}`}>
                                {st.label}
                              </span>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
