import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  CheckCircle2,
  Clock,
  FileInput,
  FileOutput,
  FileText,
  History,
  Inbox,
  Mail,
  RefreshCw,
  Send,
  Settings,
  XCircle,
} from 'lucide-react';
import { User } from '../../types';
import { EsuratBundle, formatEsuratDate } from '../../types/esurat';
import {
  ESURAT_SYNC_CHANNEL,
  countAdminPendingPengajuan,
  fetchEsuratBundle,
  getCachedEsuratBundle,
  isAutoDistribusiId,
  saveEsuratKonfigurasi,
} from '../../services/esuratService';
import { EsuratMasukTab } from './EsuratMasukTab';
import { EsuratKeluarTab } from './EsuratKeluarTab';
import { EsuratPengajuanTab } from './EsuratPengajuanTab';
import { EsuratDistribusiTab } from './EsuratDistribusiTab';
import { EsuratArsipTab } from './EsuratArsipTab';
import { EsuratLaporanTab } from './EsuratLaporanTab';
import { EsuratModalShell, EsuratToastBanner } from './EsuratShared';

type AdminEsuratSubTab = 'masuk' | 'keluar' | 'pengajuan' | 'distribusi' | 'arsip' | 'laporan';

interface Props {
  currentUser?: User | null;
  onPendingCountChange?: (count: number) => void;
}

export const AdminEsuratManager: React.FC<Props> = ({ currentUser, onPendingCountChange }) => {
  const [bundle, setBundle] = useState<EsuratBundle>(() => {
    const cached = getCachedEsuratBundle();
    return { ...cached, distribusi: cached.distribusi.filter((d) => !isAutoDistribusiId(d.id)) };
  });
  const [activeTab, setActiveTab] = useState<AdminEsuratSubTab>('pengajuan');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [cfgForm, setCfgForm] = useState(() => getCachedEsuratBundle().konfigurasi);
  const [savingCfg, setSavingCfg] = useState(false);
  const [preselectDistKeluarId, setPreselectDistKeluarId] = useState<string | null>(null);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => setToast({ type, message }), []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const fresh = await fetchEsuratBundle();
      setBundle(fresh);
      onPendingCountChange?.(countAdminPendingPengajuan(fresh.pengajuan));
    } catch {
      notify('error', 'Gagal menyinkronkan data E-Surat.');
    } finally {
      setLoading(false);
    }
  }, [notify, onPendingCountChange]);

  useEffect(() => {
    refresh();
    const onSync = () => {
      const cached = getCachedEsuratBundle();
      setBundle({ ...cached, distribusi: cached.distribusi.filter((d) => !isAutoDistribusiId(d.id)) });
      onPendingCountChange?.(countAdminPendingPengajuan(cached.pengajuan));
    };
    window.addEventListener(ESURAT_SYNC_CHANNEL, onSync);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 20000);
    return () => {
      window.removeEventListener(ESURAT_SYNC_CHANNEL, onSync);
      window.clearInterval(interval);
    };
  }, [refresh, onPendingCountChange]);

  const kpis = useMemo(() => {
    const waiting = bundle.pengajuan.filter((p) => p.status === 'Menunggu Verifikasi' || p.status === 'Sedang Diproses').length;
    const approved = bundle.pengajuan.filter((p) => p.status === 'Disetujui' || p.status === 'Surat Terbit' || p.status === 'Selesai').length;
    const rejected = bundle.pengajuan.filter((p) => p.status === 'Ditolak').length;
    return { masuk: bundle.masuk.length, keluar: bundle.keluar.length, pengajuan: bundle.pengajuan.length, waiting, approved, rejected, distribusi: bundle.distribusi.length };
  }, [bundle]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfgForm.kode_wilayah.trim()) return notify('error', 'Kode wilayah wajib diisi.');
    setSavingCfg(true);
    try {
      const updated = await saveEsuratKonfigurasi(
        {
          ...cfgForm,
          format_nomor: cfgForm.format_nomor?.trim() || 'MANUAL',
        },
        currentUser,
      );
      setBundle((prev) => ({ ...prev, konfigurasi: updated }));
      setShowConfig(false);
      notify('success', 'Konfigurasi E-Surat & Google Drive berhasil disimpan.');
    } catch (err: any) {
      notify('error', err?.message || 'Gagal menyimpan konfigurasi.');
    } finally {
      setSavingCfg(false);
    }
  };

  const tabs: Array<{ id: AdminEsuratSubTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'masuk', label: 'Surat Masuk', icon: FileInput },
    { id: 'keluar', label: 'Surat Keluar', icon: FileOutput },
    { id: 'pengajuan', label: 'Pengajuan Surat', icon: Inbox, badge: countAdminPendingPengajuan(bundle.pengajuan) },
    { id: 'distribusi', label: 'Distribusi Surat', icon: Send },
    { id: 'arsip', label: 'Arsip Digital', icon: Archive },
    { id: 'laporan', label: 'Laporan Persuratan', icon: BarChart3 },
  ];

  return (
    <div className="w-full space-y-4 sm:space-y-5 pb-20 xl:pb-0">
      <div className="rounded-2xl border border-emerald-900/15 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 p-4 sm:p-5 text-white shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/15 text-amber-300"><Mail className="h-5 w-5 sm:h-6 sm:w-6" /></div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">Sistem Administrasi Persuratan Terintegrasi</p>
              <h2 className="text-lg sm:text-2xl font-bold leading-tight">E-Surat Kwarwil HW Jawa Tengah</h2>
              <p className="mt-1 text-xs sm:text-sm text-emerald-100/90 leading-relaxed">Kode wilayah: <strong className="text-white">{bundle.konfigurasi.kode_wilayah}</strong> • Tahun aktif: <strong className="text-white">{bundle.konfigurasi.tahun_aktif}</strong> • Penomoran: <strong className="text-amber-300">Manual</strong> • Tersinkron realtime</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button type="button" onClick={() => { setCfgForm({ ...bundle.konfigurasi }); setShowConfig(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"><Settings className="h-4 w-4" />Konfigurasi</button>
            <button type="button" onClick={() => setShowLogs(true)} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"><History className="h-4 w-4" />Log Audit</button>
            <button type="button" onClick={refresh} disabled={loading} className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-emerald-950 hover:bg-amber-300 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Sinkronkan</button>
          </div>
        </div>
      </div>

      <EsuratToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <KpiCard label="Total Surat Masuk" value={kpis.masuk} icon={FileInput} tone="emerald" />
        <KpiCard label="Total Surat Keluar" value={kpis.keluar} icon={FileOutput} tone="teal" />
        <KpiCard label="Total Pengajuan" value={kpis.pengajuan} icon={FileText} tone="sky" />
        <KpiCard label="Menunggu Persetujuan" value={kpis.waiting} icon={Clock} tone="amber" />
        <KpiCard label="Surat Disetujui" value={kpis.approved} icon={CheckCircle2} tone="emerald" />
        <KpiCard label="Surat Ditolak" value={kpis.rejected} icon={XCircle} tone="rose" />
        <KpiCard label="Total Terdistribusi" value={kpis.distribusi} icon={Send} tone="sky" />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`relative shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold transition ${active ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'}`}>
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && <span className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold ${active ? 'bg-amber-400 text-emerald-950' : 'bg-rose-600 text-white'}`}>{tab.badge}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 sm:p-5">
        {activeTab === 'masuk' && <EsuratMasukTab items={bundle.masuk} currentUser={currentUser} defaultDriveFolderUrl={bundle.konfigurasi.folder_drive_masuk_url || bundle.konfigurasi.folder_drive_utama_url} onRefresh={refresh} onNotify={notify} />}
        {activeTab === 'keluar' && (
          <EsuratKeluarTab
            items={bundle.keluar}
            distribusiItems={bundle.distribusi}
            konfigurasi={bundle.konfigurasi}
            currentUser={currentUser}
            onRefresh={refresh}
            onNotify={notify}
            onDistribute={(surat) => {
              setPreselectDistKeluarId(surat.id);
              setActiveTab('distribusi');
            }}
          />
        )}
        {activeTab === 'pengajuan' && <EsuratPengajuanTab items={bundle.pengajuan} keluarItems={bundle.keluar} konfigurasi={bundle.konfigurasi} currentUser={currentUser} onRefresh={refresh} onNotify={notify} />}
        {activeTab === 'distribusi' && (
          <EsuratDistribusiTab
            items={bundle.distribusi}
            penerima={bundle.penerima}
            keluarItems={bundle.keluar}
            defaultDriveFolderUrl={bundle.konfigurasi.folder_drive_keluar_url || bundle.konfigurasi.folder_drive_utama_url}
            currentUser={currentUser}
            onRefresh={refresh}
            onNotify={notify}
            initialKeluarId={preselectDistKeluarId}
            onConsumeInitialKeluar={() => setPreselectDistKeluarId(null)}
          />
        )}
        {activeTab === 'arsip' && <EsuratArsipTab masuk={bundle.masuk} keluar={bundle.keluar} currentUser={currentUser} onRefresh={refresh} onNotify={notify} />}
        {activeTab === 'laporan' && <EsuratLaporanTab masuk={bundle.masuk} keluar={bundle.keluar} pengajuan={bundle.pengajuan} distribusi={bundle.distribusi} penerima={bundle.penerima} currentUser={currentUser} onRefresh={refresh} onNotify={notify} />}
      </div>

      {showConfig && (
        <EsuratModalShell title="Konfigurasi E-Surat & Google Drive" subtitle="Khusus Super Admin Kwarwil" onClose={() => setShowConfig(false)} maxWidthClass="max-w-2xl">
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">Mode Penomoran Manual Aktif</p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                Sistem tidak lagi membuat nomor surat secara otomatis. Nomor surat resmi diketik secara <strong>manual</strong> oleh Admin saat membuat atau menerbitkan Surat Keluar maupun saat memproses Pengajuan Surat.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="mb-1 block text-xs font-semibold text-slate-700">Kode Wilayah Resmi *</label><input required type="text" value={cfgForm.kode_wilayah} onChange={(e) => setCfgForm({ ...cfgForm, kode_wilayah: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
              <div><label className="mb-1 block text-xs font-semibold text-slate-700">Tahun Aktif</label><input type="number" value={cfgForm.tahun_aktif} onChange={(e) => setCfgForm({ ...cfgForm, tahun_aktif: Number(e.target.value) || new Date().getFullYear() })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
              <div className="sm:col-span-2"><label className="mb-1 block text-xs font-semibold text-slate-700">Nama Instansi</label><input type="text" value={cfgForm.nama_instansi} onChange={(e) => setCfgForm({ ...cfgForm, nama_instansi: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            </div>
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2 text-xs font-bold text-slate-700">Tautan Folder Google Drive E-Surat (Opsional)</div>
              <input type="url" value={cfgForm.folder_drive_utama_url} onChange={(e) => setCfgForm({ ...cfgForm, folder_drive_utama_url: e.target.value })} placeholder="Folder Utama Google Drive" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              <input type="url" value={cfgForm.folder_drive_masuk_url} onChange={(e) => setCfgForm({ ...cfgForm, folder_drive_masuk_url: e.target.value })} placeholder="Folder Surat Masuk" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              <input type="url" value={cfgForm.folder_drive_keluar_url} onChange={(e) => setCfgForm({ ...cfgForm, folder_drive_keluar_url: e.target.value })} placeholder="Folder Surat Keluar" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              <input type="url" value={cfgForm.folder_drive_pengajuan_url} onChange={(e) => setCfgForm({ ...cfgForm, folder_drive_pengajuan_url: e.target.value })} placeholder="Folder Pengajuan Surat" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button type="button" onClick={() => setShowConfig(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Batal</button>
              <button type="submit" disabled={savingCfg} className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{savingCfg ? 'Menyimpan...' : 'Simpan Konfigurasi'}</button>
            </div>
          </form>
        </EsuratModalShell>
      )}

      {showLogs && (
        <EsuratModalShell title="Log Audit Aktivitas E-Surat" subtitle="Rekam jejak perubahan & penerbitan nomor surat" onClose={() => setShowLogs(false)} maxWidthClass="max-w-3xl">
          <div className="max-h-[60vh] space-y-2 overflow-y-auto">
            {bundle.logs.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Belum ada log aktivitas tercatat.</p> : bundle.logs.map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold text-slate-900">[{log.entity_type.toUpperCase()}] {log.action}</span><span className="text-slate-500">{formatEsuratDate(log.created_at, true)}</span></div>
                <p className="mt-1 font-medium text-slate-700">{log.summary}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">Oleh: {log.actor_name} {log.nomor_referensi ? `• Ref: ${log.nomor_referensi}` : ''}</p>
              </div>
            ))}
          </div>
        </EsuratModalShell>
      )}
    </div>
  );
};

const KpiCard: React.FC<{ label: string; value: number; icon: React.ComponentType<{ className?: string }>; tone: 'emerald' | 'teal' | 'sky' | 'amber' | 'rose' }> = ({ label, value, icon: Icon, tone }) => {
  const toneCls = { emerald: 'border-emerald-200 bg-white text-emerald-700', teal: 'border-teal-200 bg-white text-teal-700', sky: 'border-sky-200 bg-white text-sky-700', amber: 'border-amber-200 bg-white text-amber-700', rose: 'border-rose-200 bg-white text-rose-700' }[tone];
  return (
    <div className={`rounded-2xl border p-3.5 shadow-sm ${toneCls}`}>
      <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold leading-tight text-slate-600">{label}</span><Icon className="h-4 w-4 shrink-0 opacity-80" /></div>
      <div className="mt-2 text-2xl font-extrabold text-slate-900">{value}</div>
    </div>
  );
};
