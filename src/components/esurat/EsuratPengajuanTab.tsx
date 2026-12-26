import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, FileCheck2, Search, Send, Trash2, X, XCircle } from 'lucide-react';
import { User } from '../../types';
import {
  ESURAT_KODE_KHUSUS_LIST,
  ESURAT_PENGAJUAN_STATUS_LIST,
  EsuratKlasifikasiCode,
  EsuratKodeKhusus,
  EsuratKonfigurasi,
  EsuratPengajuan,
  EsuratPengajuanStatus,
  formatEsuratDate,
  getTodayIsoDate,
  mapJenisPengajuanToKodeKhusus,
} from '../../types/esurat';
import { deleteEsuratPengajuan, saveEsuratKeluar, updatePengajuanByAdmin } from '../../services/esuratService';
import { markNotificationAsRead } from '../../utils/notificationUtils';
import {
  EsuratConfirmModal,
  EsuratCopyButton,
  EsuratDriveLinks,
  EsuratHistoryTimeline,
  EsuratModalShell,
  EsuratPengajuanBadge,
} from './EsuratShared';
import { EsuratPdfDriveField } from './EsuratPdfDriveField';

interface Props {
  items: EsuratPengajuan[];
  keluarItems: Array<{ tahun: number; nomor_urut: number }>;
  konfigurasi: EsuratKonfigurasi;
  currentUser?: User | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const EsuratPengajuanTab: React.FC<Props> = ({
  items,
  keluarItems,
  konfigurasi,
  currentUser,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<EsuratPengajuan | null>(null);
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [alasanPenolakan, setAlasanPenolakan] = useState('');
  const [fileHasilUrl, setFileHasilUrl] = useState('');
  const [issueKode, setIssueKode] = useState<EsuratKodeKhusus>('SK');
  const [issueKlas, setIssueKlas] = useState<EsuratKlasifikasiCode>('A');
  const [issueDate, setIssueDate] = useState(getTodayIsoDate());
  const [manualNomorSurat, setManualNomorSurat] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<EsuratPengajuan | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.nomor_pengajuan.toLowerCase().includes(q) ||
        item.org_name.toLowerCase().includes(q) ||
        item.pemohon_nama.toLowerCase().includes(q) ||
        item.perihal.toLowerCase().includes(q) ||
        item.nomor_surat_terbit.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const openDetail = (p: EsuratPengajuan) => {
    const mapped = mapJenisPengajuanToKodeKhusus(p.jenis_surat);
    setSelected(p);
    setCatatanAdmin(p.catatan_admin || '');
    setAlasanPenolakan(p.alasan_penolakan || '');
    setFileHasilUrl(p.file_hasil_drive_url || '');
    setIssueKode(mapped.kode);
    setIssueKlas(p.klasifikasi || mapped.klasifikasi);
    setIssueDate(getTodayIsoDate());
    setManualNomorSurat(p.nomor_surat_terbit || '');
    const userKey = currentUser?.email || currentUser?.id || '';
    markNotificationAsRead(`admin-esurat-pengajuan-${p.id}`, userKey);
  };

  const handleStatusChange = async (nextStatus: EsuratPengajuanStatus) => {
    if (!selected) return;
    if (nextStatus === 'Ditolak' && !alasanPenolakan.trim()) {
      onNotify('error', 'Harap isi alasan penolakan terlebih dahulu.');
      return;
    }
    if (nextStatus === 'Perlu Perbaikan' && !catatanAdmin.trim()) {
      onNotify('error', 'Harap isi catatan perbaikan untuk pemohon.');
      return;
    }
    setBusy(true);
    try {
      const updated = await updatePengajuanByAdmin(
        selected,
        {
          status: nextStatus,
          catatan_admin: catatanAdmin.trim(),
          alasan_penolakan: nextStatus === 'Ditolak' ? alasanPenolakan.trim() : selected.alasan_penolakan,
          file_hasil_drive_url: fileHasilUrl.trim() || selected.file_hasil_drive_url,
        },
        currentUser,
      );
      setSelected(updated);
      await onRefresh();
      onNotify('success', `Status pengajuan ${updated.nomor_pengajuan} diperbarui ke "${nextStatus}".`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memperbarui status pengajuan.');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueOfficialLetter = async () => {
    if (!selected) return;
    const cleanNomor = manualNomorSurat.trim();
    if (!cleanNomor) {
      onNotify('error', 'Harap ketik Nomor Surat Resmi secara manual terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const keluar = await saveEsuratKeluar(
        {
          nomor_surat: cleanNomor,
          kode_surat: issueKode,
          klasifikasi: issueKlas,
          tanggal_surat: issueDate,
          tujuan: `${selected.org_type} ${selected.org_name}`,
          org_code_terkait: selected.org_code,
          org_name_terkait: selected.org_name,
          perihal: selected.perihal,
          jenis_surat: selected.jenis_surat,
          ringkasan: selected.alasan,
          catatan: catatanAdmin.trim() || `Diterbitkan dari pengajuan ${selected.nomor_pengajuan}`,
          drive_url: fileHasilUrl.trim(),
          pengajuan_id: selected.id,
          publish: true,
          manual_nomor: true,
          status: 'terbit',
        },
        currentUser,
      );
      const updated = await updatePengajuanByAdmin(
        selected,
        {
          status: 'Surat Terbit',
          catatan_admin: catatanAdmin.trim(),
          nomor_surat_terbit: keluar.nomor_surat,
          tanggal_surat_terbit: keluar.tanggal_surat,
          surat_keluar_id: keluar.id,
          file_hasil_drive_url: fileHasilUrl.trim() || keluar.drive_url,
          action: 'ISSUE_NUMBER',
          note: `Surat resmi diterbitkan dengan nomor ${keluar.nomor_surat} dan tercatat di Surat Keluar.`,
        },
        currentUser,
      );
      setSelected(updated);
      await onRefresh();
      onNotify('success', `Surat resmi terbit: ${keluar.nomor_surat}`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menerbitkan surat resmi dari pengajuan.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteEsuratPengajuan(confirmDelete, currentUser);
      if (selected?.id === confirmDelete.id) setSelected(null);
      setConfirmDelete(null);
      await onRefresh();
      onNotify('success', `Pengajuan ${confirmDelete.nomor_pengajuan} berhasil dihapus.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus pengajuan surat.');
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters = Boolean(search.trim()) || statusFilter !== 'all';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor pengajuan, Kwarda/PTMA, pemohon, perihal..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-9 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-700">
          <option value="all">Semua Status</option>
          {ESURAT_PENGAJUAN_STATUS_LIST.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Mobile & iPad Card View (< xl) */}
        <div className="block xl:hidden">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-3.5 sm:px-4 py-2.5 text-[11px] font-semibold text-slate-500">
            <span>Menampilkan {filtered.length} pengajuan surat</span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
                className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-800"
              >
                <X className="h-3 w-3" /> Reset Filter
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              Belum ada pengajuan surat yang sesuai filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
              {filtered.map((item) => (
                <div
                  key={`pengajuan-card-${item.id}`}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-2xs transition hover:border-emerald-200"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-bold text-slate-800 break-all">
                          {item.nomor_pengajuan}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatEsuratDate(item.created_at, true)}
                        </p>
                        {item.tanggal_kebutuhan && (
                          <p className="mt-0.5 text-[11px] font-medium text-amber-700">
                            Butuh: {formatEsuratDate(item.tanggal_kebutuhan)}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <EsuratPengajuanBadge status={item.status} />
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5">
                      <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                        {item.perihal}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.jenis_surat} • Klas. {item.klasifikasi}
                      </p>
                      {item.nomor_surat_terbit && (
                        <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 break-all">
                          No. Terbit: {item.nomor_surat_terbit}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-2.5 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Organisasi &amp; Pemohon
                      </p>
                      <p className="mt-0.5 font-semibold text-slate-900 break-words">
                        {item.org_name} <span className="font-medium text-emerald-700">({item.org_type})</span>
                      </p>
                      <p className="text-xs text-slate-500 break-words">{item.pemohon_nama}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => openDetail(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Eye className="h-3.5 w-3.5" /> Periksa Pengajuan
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item)}
                      className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                      title="Hapus Pengajuan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Desktop Table View (xl+) */}
        <div className="hidden xl:block overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Pengajuan</th>
                <th className="px-4 py-3">Organisasi & Pemohon</th>
                <th className="px-4 py-3">Perihal & Jenis</th>
                <th className="px-4 py-3">Status & Nomor Terbit</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">Belum ada pengajuan surat yang sesuai filter.</td></tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="transition hover:bg-emerald-50/40">
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono text-xs font-bold text-slate-800">{item.nomor_pengajuan}</div>
                      <div className="text-xs text-slate-500">{formatEsuratDate(item.created_at, true)}</div>
                      {item.tanggal_kebutuhan && <div className="text-[11px] text-amber-700">Butuh: {formatEsuratDate(item.tanggal_kebutuhan)}</div>}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-slate-900">{item.org_name}</div>
                      <div className="text-xs text-emerald-700">{item.org_type}</div>
                      <div className="text-xs text-slate-500">{item.pemohon_nama}</div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-900">{item.perihal}</div>
                      <div className="mt-0.5 text-xs text-slate-500">{item.jenis_surat} • Klas. {item.klasifikasi}</div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <EsuratPengajuanBadge status={item.status} />
                      {item.nomor_surat_terbit && <div className="mt-1 font-mono text-[11px] font-semibold text-emerald-800">{item.nomor_surat_terbit}</div>}
                    </td>
                    <td className="px-4 py-3 text-right align-top">
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => openDetail(item)} className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"><Eye className="h-3.5 w-3.5" />Periksa</button>
                        <button type="button" onClick={() => setConfirmDelete(item)} className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50" title="Hapus Pengajuan"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <EsuratModalShell title={selected.perihal} subtitle={`Pengajuan ${selected.nomor_pengajuan} • ${selected.org_name}`} onClose={() => setSelected(null)} maxWidthClass="max-w-3xl">
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div><p className="text-xs text-slate-500">Status Saat Ini</p><div className="mt-1"><EsuratPengajuanBadge status={selected.status} /></div></div>
              {selected.nomor_surat_terbit && (
                <div className="text-right">
                  <p className="text-xs text-emerald-700">Nomor Surat Resmi Terbit</p>
                  <div className="mt-0.5 flex items-center gap-1.5"><span className="font-mono text-sm font-bold text-emerald-950">{selected.nomor_surat_terbit}</span><EsuratCopyButton text={selected.nomor_surat_terbit} /></div>
                </div>
              )}
            </div>
            <div className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
              <div><p className="text-xs text-slate-500">Organisasi</p><p className="font-semibold text-slate-900">{selected.org_name} ({selected.org_type})</p></div>
              <div><p className="text-xs text-slate-500">Pemohon</p><p className="font-semibold text-slate-900">{selected.pemohon_nama}</p><p className="text-xs text-slate-500">{selected.pemohon_jabatan || '-'} • {selected.pemohon_whatsapp || '-'}</p></div>
              <div><p className="text-xs text-slate-500">Jenis & Klasifikasi</p><p className="font-semibold text-slate-800">{selected.jenis_surat} • Klas. {selected.klasifikasi}</p></div>
              <div><p className="text-xs text-slate-500">Tujuan / Kebutuhan</p><p className="font-semibold text-slate-800">{selected.tujuan || '-'}</p></div>
              <div className="sm:col-span-2"><p className="text-xs text-slate-500">Alasan / Keperluan</p><p className="mt-0.5 whitespace-pre-line text-slate-700">{selected.alasan || '-'}</p></div>
              <div className="sm:col-span-2"><p className="mb-1 text-xs text-slate-500">Dokumen Pendukung Pemohon</p><EsuratDriveLinks url={selected.dokumen_pendukung_url} />{selected.dokumen_pendukung_catatan && <p className="mt-1 text-xs text-slate-500">{selected.dokumen_pendukung_catatan}</p>}</div>
            </div>
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Tindak Lanjut Admin Kwarwil</p>
              <div><label className="mb-1 block text-xs font-semibold text-slate-700">Catatan Admin / Arahan Revisi</label><textarea rows={2} value={catatanAdmin} onChange={(e) => setCatatanAdmin(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" /></div>
              <div><label className="mb-1 block text-xs font-semibold text-slate-700">Alasan Penolakan (wajib jika ditolak)</label><textarea rows={2} value={alasanPenolakan} onChange={(e) => setAlasanPenolakan(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" /></div>
              <EsuratPdfDriveField
                label="Dokumen Surat Hasil Final (Upload PDF ke Drive / Tautan Google Drive)"
                value={fileHasilUrl}
                onChangeUrl={setFileHasilUrl}
                category="hasil"
                folderUrl={konfigurasi.folder_drive_keluar_url || konfigurasi.folder_drive_pengajuan_url || konfigurasi.folder_drive_utama_url}
                folderLinkLabel="Buka Folder Drive"
                prefixHint={selected.nomor_surat_terbit || selected.nomor_pengajuan}
                placeholder="https://drive.google.com/file/d/..."
                onNotify={onNotify}
                disabled={busy}
              />
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" disabled={busy} onClick={() => handleStatusChange('Sedang Diproses')} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100">Sedang Diproses</button>
                <button type="button" disabled={busy} onClick={() => handleStatusChange('Perlu Perbaikan')} className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100">Minta Perbaikan</button>
                <button type="button" disabled={busy} onClick={() => handleStatusChange('Disetujui')} className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-200"><CheckCircle2 className="h-3.5 w-3.5" /> Setujui</button>
                <button type="button" disabled={busy} onClick={() => handleStatusChange('Ditolak')} className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"><XCircle className="h-3.5 w-3.5" /> Tolak</button>
                <button type="button" disabled={busy} onClick={() => handleStatusChange('Selesai')} className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900"><FileCheck2 className="h-3.5 w-3.5" /> Tandai Selesai</button>
              </div>
            </div>
            {!selected.nomor_surat_terbit && (
              <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-teal-900">Terbitkan Surat Resmi ke Surat Keluar (Nomor Manual)</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Kode Khusus</label>
                    <select value={issueKode} onChange={(e) => { const code = e.target.value as EsuratKodeKhusus; const meta = ESURAT_KODE_KHUSUS_LIST.find((k) => k.code === code); setIssueKode(code); if (meta) setIssueKlas(meta.defaultKlasifikasi); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                      {ESURAT_KODE_KHUSUS_LIST.map((k) => <option key={k.code} value={k.code}>{k.code}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Klasifikasi</label>
                    <select value={issueKlas} onChange={(e) => setIssueKlas(e.target.value as EsuratKlasifikasiCode)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                      {['A','B','C','D','E','F','G','H','I','K'].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Surat</label>
                    <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor Surat Resmi (Input Manual) *</label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={manualNomorSurat}
                      onChange={(e) => setManualNomorSurat(e.target.value)}
                      placeholder={`Contoh: 001/${issueKode}.Kwarwil-${konfigurasi.kode_wilayah || 'JTG'}/${issueKlas}/XII/${new Date().getFullYear()}`}
                      className="flex-1 rounded-xl border border-teal-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                    />
                    <button type="button" disabled={busy || !manualNomorSurat.trim()} onClick={handleIssueOfficialLetter} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Send className="h-3.5 w-3.5" />{busy ? 'Memproses...' : 'Terbitkan Nomor Resmi'}</button>
                  </div>
                </div>
              </div>
            )}
            <div><p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Timeline Pengajuan</p><EsuratHistoryTimeline entries={selected.history} /></div>
            <div className="flex justify-end border-t border-slate-200 pt-3">
              <button type="button" onClick={() => setConfirmDelete(selected)} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"><Trash2 className="h-3.5 w-3.5" />Hapus Pengajuan</button>
            </div>
          </div>
        </EsuratModalShell>
      )}

      {confirmDelete && (
        <EsuratConfirmModal
          title="Hapus Pengajuan Surat?"
          message={`Pengajuan "${confirmDelete.nomor_pengajuan} — ${confirmDelete.perihal}" dari ${confirmDelete.org_name} akan dihapus permanen dari sistem dan Spreadsheet.`}
          confirmLabel="Hapus Permanen"
          danger
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
};
