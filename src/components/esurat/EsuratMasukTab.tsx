import React, { useMemo, useState } from 'react';
import { Archive, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { User } from '../../types';
import {
  ESURAT_KLASIFIKASI_LIST,
  EsuratKlasifikasiCode,
  EsuratMasuk,
  formatEsuratDate,
  getTodayIsoDate,
} from '../../types/esurat';
import { appendEsuratLog, deleteEsuratMasuk, saveEsuratMasuk } from '../../services/esuratService';
import { getKwardaPtmaMasterList } from '../../utils/kwardaPtmaUtils';
import {
  buildMasukExportRows,
  exportEsuratExcel,
  exportEsuratPdf,
  mapRowsToMasukImports,
} from '../../utils/esuratExportImport';
import { EsuratDataToolbar } from './EsuratDataToolbar';
import { EsuratConfirmModal, EsuratDriveLinks, EsuratModalShell } from './EsuratShared';
import { EsuratPdfDriveField } from './EsuratPdfDriveField';

interface Props {
  items: EsuratMasuk[];
  currentUser?: User | null;
  defaultDriveFolderUrl?: string;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const emptyForm = () => ({
  id: '',
  nomor_surat: '',
  tanggal_surat: getTodayIsoDate(),
  tanggal_diterima: getTodayIsoDate(),
  pengirim: '',
  perihal: '',
  jenis_surat: 'Surat Umum',
  klasifikasi: 'K' as EsuratKlasifikasiCode,
  org_code_terkait: '',
  org_name_terkait: '',
  ringkasan: '',
  catatan: '',
  drive_url: '',
  drive_file_name: '',
  status_arsip: 'aktif' as 'aktif' | 'arsip',
});

export const EsuratMasukTab: React.FC<Props> = ({
  items,
  currentUser,
  defaultDriveFolderUrl,
  onRefresh,
  onNotify,
}) => {
  const masterOrgs = useMemo(() => getKwardaPtmaMasterList(), []);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [klasFilter, setKlasFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<EsuratMasuk | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<EsuratMasuk | null>(null);
  const [deleting, setDeleting] = useState(false);

  const years = useMemo(
    () => Array.from(new Set<number>(items.map((i) => i.tahun))).sort((a, b) => b - a),
    [items],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (yearFilter !== 'all' && String(item.tahun) !== yearFilter) return false;
      if (klasFilter !== 'all' && item.klasifikasi !== klasFilter) return false;
      if (statusFilter !== 'all' && item.status_arsip !== statusFilter) return false;
      if (!q) return true;
      return (
        item.nomor_surat.toLowerCase().includes(q) ||
        item.pengirim.toLowerCase().includes(q) ||
        item.perihal.toLowerCase().includes(q) ||
        item.org_name_terkait.toLowerCase().includes(q)
      );
    });
  }, [items, search, yearFilter, klasFilter, statusFilter]);

  const openCreate = () => {
    setForm(emptyForm());
    setShowForm(true);
  };

  const openEdit = (item: EsuratMasuk) => {
    setForm({
      id: item.id,
      nomor_surat: item.nomor_surat,
      tanggal_surat: item.tanggal_surat,
      tanggal_diterima: item.tanggal_diterima,
      pengirim: item.pengirim,
      perihal: item.perihal,
      jenis_surat: item.jenis_surat,
      klasifikasi: item.klasifikasi,
      org_code_terkait: item.org_code_terkait,
      org_name_terkait: item.org_name_terkait,
      ringkasan: item.ringkasan,
      catatan: item.catatan,
      drive_url: item.drive_url,
      drive_file_name: item.drive_file_name,
      status_arsip: item.status_arsip,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nomor_surat.trim() || !form.pengirim.trim() || !form.perihal.trim()) {
      onNotify('error', 'Nomor surat, pengirim, dan perihal wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const selectedOrg = masterOrgs.find((o) => o.code === form.org_code_terkait);
      await saveEsuratMasuk(
        { ...form, org_name_terkait: selectedOrg ? selectedOrg.name : form.org_name_terkait },
        currentUser,
      );
      setShowForm(false);
      await onRefresh();
      onNotify('success', form.id ? 'Data surat masuk berhasil diperbarui.' : 'Surat masuk berhasil dicatat.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan surat masuk.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteEsuratMasuk(confirmDelete.id, currentUser);
      if (detail?.id === confirmDelete.id) setDetail(null);
      setConfirmDelete(null);
      await onRefresh();
      onNotify('success', 'Surat masuk berhasil dihapus.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus surat masuk.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data surat masuk untuk diekspor.');
      return;
    }
    const filename = `ESurat_Masuk_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.xlsx`;
    exportEsuratExcel({
      sheetName: 'Surat_Masuk',
      filename,
      rows: buildMasukExportRows(filtered),
    });
    await appendEsuratLog({
      entity_type: 'masuk',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor Excel Surat Masuk (${filtered.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleExportPdf = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data surat masuk untuk diekspor.');
      return;
    }
    const filename = `ESurat_Masuk_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.pdf`;
    exportEsuratPdf({
      title: 'Daftar Surat Masuk — E-Surat Kwarwil HW Jawa Tengah',
      subtitle: `Filter Tahun: ${yearFilter === 'all' ? 'Semua Tahun' : yearFilter} | Klasifikasi: ${klasFilter === 'all' ? 'Semua' : klasFilter} | Status: ${statusFilter === 'all' ? 'Semua' : statusFilter} | Total: ${filtered.length} surat`,
      filename,
      headers: ['No', 'Nomor Surat', 'Tgl Surat', 'Tgl Diterima', 'Pengirim', 'Perihal', 'Klas.', 'Status'],
      bodyRows: filtered.map((m, idx) => [
        idx + 1,
        m.nomor_surat,
        formatEsuratDate(m.tanggal_surat),
        formatEsuratDate(m.tanggal_diterima),
        m.pengirim,
        m.perihal,
        m.klasifikasi,
        m.status_arsip === 'arsip' ? 'Arsip' : 'Aktif',
      ]),
    });
    await appendEsuratLog({
      entity_type: 'masuk',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor PDF Surat Masuk (${filtered.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleExecuteImport = async (payloads: any[]) => {
    let imported = 0;
    let failed = 0;
    const errors: string[] = [];
    for (const payload of payloads) {
      try {
        await saveEsuratMasuk(payload, currentUser);
        imported += 1;
      } catch (err: any) {
        failed += 1;
        errors.push(err?.message || 'Gagal menyimpan baris.');
      }
    }
    if (imported > 0) await onRefresh();
    return { imported, failed, errors };
  };

  const hasActiveFilters =
    Boolean(search.trim()) || yearFilter !== 'all' || klasFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-1 lg:flex-wrap lg:items-center gap-2">
            <div className="relative sm:col-span-3 lg:min-w-[220px] lg:flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nomor surat, pengirim, perihal..."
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
            <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="w-full lg:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-700">
              <option value="all">Semua Tahun</option>
              {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
            </select>
            <select value={klasFilter} onChange={(e) => setKlasFilter(e.target.value)} className="w-full lg:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-700">
              <option value="all">Semua Klasifikasi</option>
              {ESURAT_KLASIFIKASI_LIST.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full lg:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-700">
              <option value="all">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="arsip">Arsip</option>
            </select>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <EsuratDataToolbar
              moduleLabel="Surat Masuk"
              templateType="masuk"
              importHint="Kolom wajib: Nomor Surat, Pengirim, dan Perihal. Format tanggal: YYYY-MM-DD."
              onExportExcel={handleExportExcel}
              onExportPdf={handleExportPdf}
              onParseImportRows={mapRowsToMasukImports}
              onExecuteImport={handleExecuteImport}
              onNotify={onNotify}
              compact
            />
            <button type="button" onClick={openCreate} className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">
              <Plus className="h-4 w-4" />
              Catat Surat Masuk
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Mobile & iPad Card View (< xl) */}
        <div className="block xl:hidden">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-3.5 sm:px-4 py-2.5 text-[11px] font-semibold text-slate-500">
            <span>Menampilkan {filtered.length} surat masuk</span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setYearFilter('all');
                  setKlasFilter('all');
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
              Belum ada data surat masuk yang sesuai filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
              {filtered.map((item) => (
                <div
                  key={`masuk-card-${item.id}`}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-2xs transition hover:border-emerald-200"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-bold text-slate-900 break-all">
                          {item.nomor_surat}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Surat: {formatEsuratDate(item.tanggal_surat)} • Diterima: {formatEsuratDate(item.tanggal_diterima)}
                        </p>
                      </div>
                      <span className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${item.status_arsip === 'arsip' ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
                        {item.status_arsip === 'arsip' && <Archive className="h-3 w-3" />}
                        {item.status_arsip === 'arsip' ? 'Arsip' : 'Aktif'}
                      </span>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5">
                      <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                        {item.perihal}
                      </h4>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">Klas. {item.klasifikasi}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">{item.jenis_surat}</span>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pengirim</p>
                      <p className="mt-0.5 font-semibold text-slate-800 break-words">{item.pengirim}</p>
                      {item.org_name_terkait && (
                        <p className="mt-0.5 text-xs font-medium text-emerald-700 break-words">{item.org_name_terkait}</p>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-2.5">
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Dokumen</p>
                      <EsuratDriveLinks url={item.drive_url} fileName={item.drive_file_name} compact />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => setDetail(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                    >
                      <Eye className="h-3.5 w-3.5" /> Detail
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(item)}
                        className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                        title="Hapus"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
                <th className="px-4 py-3">Nomor & Tanggal</th>
                <th className="px-4 py-3">Pengirim</th>
                <th className="px-4 py-3">Perihal & Klasifikasi</th>
                <th className="px-4 py-3">Dokumen</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">Belum ada data surat masuk yang sesuai filter.</td></tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="transition hover:bg-emerald-50/40">
                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-slate-900">{item.nomor_surat}</div>
                      <div className="text-xs text-slate-500">Surat: {formatEsuratDate(item.tanggal_surat)}</div>
                      <div className="text-[11px] text-slate-400">Diterima: {formatEsuratDate(item.tanggal_diterima)}</div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-800">{item.pengirim}</div>
                      {item.org_name_terkait && <div className="text-xs text-emerald-700">{item.org_name_terkait}</div>}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-900">{item.perihal}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">Klas. {item.klasifikasi}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">{item.jenis_surat}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top"><EsuratDriveLinks url={item.drive_url} fileName={item.drive_file_name} compact /></td>
                    <td className="px-4 py-3 align-top">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.status_arsip === 'arsip' ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
                        {item.status_arsip === 'arsip' && <Archive className="h-3 w-3" />}
                        {item.status_arsip === 'arsip' ? 'Arsip' : 'Aktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right align-top">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setDetail(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700" title="Lihat Detail"><Eye className="h-4 w-4" /></button>
                        <button type="button" onClick={() => openEdit(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700" title="Edit"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setConfirmDelete(item)} className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50" title="Hapus"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <EsuratModalShell title={form.id ? 'Edit Surat Masuk' : 'Catat Surat Masuk Baru'} subtitle="Administrasi E-Surat Kwarwil" onClose={() => setShowForm(false)} maxWidthClass="max-w-3xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor Surat *</label>
                <input required type="text" value={form.nomor_surat} onChange={(e) => setForm({ ...form, nomor_surat: e.target.value })} placeholder="Contoh: 045/Kwarda-BMS/A/XII/2026" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Pengirim *</label>
                <input required type="text" value={form.pengirim} onChange={(e) => setForm({ ...form, pengirim: e.target.value })} placeholder="Nama instansi / organisasi pengirim" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Surat</label>
                <input type="date" value={form.tanggal_surat} onChange={(e) => setForm({ ...form, tanggal_surat: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Diterima</label>
                <input type="date" value={form.tanggal_diterima} onChange={(e) => setForm({ ...form, tanggal_diterima: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Klasifikasi</label>
                <select value={form.klasifikasi} onChange={(e) => setForm({ ...form, klasifikasi: e.target.value as EsuratKlasifikasiCode })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                  {ESURAT_KLASIFIKASI_LIST.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Jenis Surat</label>
                <input type="text" value={form.jenis_surat} onChange={(e) => setForm({ ...form, jenis_surat: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kwarda / PTMA Terkait (Opsional)</label>
                <select value={form.org_code_terkait} onChange={(e) => { const org = masterOrgs.find((o) => o.code === e.target.value); setForm({ ...form, org_code_terkait: e.target.value, org_name_terkait: org?.name || '' }); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                  <option value="">-- Tidak terikat organisasi tertentu --</option>
                  {masterOrgs.map((org) => <option key={org.code} value={org.code}>[{org.code}] {org.name} ({org.type})</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Status Arsip</label>
                <select value={form.status_arsip} onChange={(e) => setForm({ ...form, status_arsip: e.target.value as 'aktif' | 'arsip' })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                  <option value="aktif">Aktif</option>
                  <option value="arsip">Arsip</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Perihal *</label>
              <input required type="text" value={form.perihal} onChange={(e) => setForm({ ...form, perihal: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div className="space-y-3">
              <EsuratPdfDriveField
                label="Dokumen Surat Masuk (Upload PDF ke Drive / Tautan Google Drive)"
                value={form.drive_url}
                fileName={form.drive_file_name}
                onChangeUrl={(url) => setForm((prev) => ({ ...prev, drive_url: url }))}
                onChangeFileName={(name) => setForm((prev) => ({ ...prev, drive_file_name: name }))}
                category="masuk"
                folderUrl={defaultDriveFolderUrl}
                folderLinkLabel="Buka Folder Masuk"
                prefixHint={form.nomor_surat || 'SuratMasuk'}
                placeholder="https://drive.google.com/file/d/..."
                onNotify={onNotify}
                disabled={saving}
              />
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Nama File PDF (Opsional)</label>
                <input
                  type="text"
                  value={form.drive_file_name}
                  onChange={(e) => setForm({ ...form, drive_file_name: e.target.value })}
                  placeholder="Terisi otomatis setelah unggah PDF"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Ringkasan Isi</label>
              <textarea rows={2} value={form.ringkasan} onChange={(e) => setForm({ ...form, ringkasan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan / Disposisi</label>
              <textarea rows={2} value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Batal</button>
              <button type="submit" disabled={saving} className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{saving ? 'Menyimpan...' : form.id ? 'Simpan Perubahan' : 'Simpan Surat Masuk'}</button>
            </div>
          </form>
        </EsuratModalShell>
      )}

      {detail && (
        <EsuratModalShell title={detail.perihal} subtitle={`Surat Masuk • ${detail.nomor_surat}`} onClose={() => setDetail(null)}>
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div><p className="text-xs text-slate-500">Nomor Surat</p><p className="font-bold text-slate-900">{detail.nomor_surat}</p></div>
              <div><p className="text-xs text-slate-500">Pengirim</p><p className="font-bold text-slate-900">{detail.pengirim}</p></div>
              <div><p className="text-xs text-slate-500">Tanggal Surat</p><p className="font-semibold text-slate-800">{formatEsuratDate(detail.tanggal_surat)}</p></div>
              <div><p className="text-xs text-slate-500">Tanggal Diterima</p><p className="font-semibold text-slate-800">{formatEsuratDate(detail.tanggal_diterima)}</p></div>
              <div><p className="text-xs text-slate-500">Klasifikasi / Jenis</p><p className="font-semibold text-slate-800">{detail.klasifikasi} • {detail.jenis_surat}</p></div>
              <div><p className="text-xs text-slate-500">Organisasi Terkait</p><p className="font-semibold text-slate-800">{detail.org_name_terkait || '-'}</p></div>
            </div>
            {detail.ringkasan && <div><p className="text-xs font-semibold text-slate-500">Ringkasan</p><p className="mt-1 whitespace-pre-line text-slate-700">{detail.ringkasan}</p></div>}
            {detail.catatan && <div><p className="text-xs font-semibold text-slate-500">Catatan / Disposisi</p><p className="mt-1 whitespace-pre-line text-slate-700">{detail.catatan}</p></div>}
            <div><p className="mb-1.5 text-xs font-semibold text-slate-500">Dokumen Surat</p><EsuratDriveLinks url={detail.drive_url} fileName={detail.drive_file_name} /></div>
            <div className="flex justify-end border-t border-slate-200 pt-3">
              <button type="button" onClick={() => setConfirmDelete(detail)} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"><Trash2 className="h-3.5 w-3.5" />Hapus Surat Masuk</button>
            </div>
          </div>
        </EsuratModalShell>
      )}

      {confirmDelete && (
        <EsuratConfirmModal
          title="Hapus Surat Masuk?"
          message={`Surat masuk "${confirmDelete.nomor_surat} — ${confirmDelete.perihal}" akan dihapus dari daftar aktif dan Spreadsheet.`}
          confirmLabel="Hapus"
          danger
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
};
