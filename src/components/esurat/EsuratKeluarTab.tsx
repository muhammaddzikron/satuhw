import React, { useMemo, useState } from 'react';
import { Archive, Eye, Lock, Pencil, Plus, Search, Send, Trash2 } from 'lucide-react';
import { User } from '../../types';
import {
  ESURAT_KLASIFIKASI_LIST,
  ESURAT_KODE_KHUSUS_LIST,
  EsuratKeluar,
  EsuratKlasifikasiCode,
  EsuratKodeKhusus,
  EsuratKonfigurasi,
  formatEsuratDate,
  formatOfficialLetterNumber,
  getTodayIsoDate,
  parseDateParts,
} from '../../types/esurat';
import { deleteEsuratKeluar, saveEsuratKeluar } from '../../services/esuratService';
import { getKwardaPtmaMasterList } from '../../utils/kwardaPtmaUtils';
import {
  EsuratConfirmModal,
  EsuratCopyButton,
  EsuratDriveLinks,
  EsuratHistoryTimeline,
  EsuratKeluarBadge,
  EsuratModalShell,
} from './EsuratShared';

interface Props {
  items: EsuratKeluar[];
  konfigurasi: EsuratKonfigurasi;
  currentUser?: User | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const emptyForm = () => ({
  id: '',
  kode_surat: 'SK' as EsuratKodeKhusus,
  klasifikasi: 'A' as EsuratKlasifikasiCode,
  tanggal_surat: getTodayIsoDate(),
  tujuan: '',
  org_code_terkait: '',
  org_name_terkait: '',
  perihal: '',
  jenis_surat: 'Surat Keputusan',
  ringkasan: '',
  catatan: '',
  drive_url: '',
  drive_file_name: '',
});

export const EsuratKeluarTab: React.FC<Props> = ({ items, konfigurasi, currentUser, onRefresh, onNotify }) => {
  const masterOrgs = useMemo(() => getKwardaPtmaMasterList(), []);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingLocked, setEditingLocked] = useState<EsuratKeluar | null>(null);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<EsuratKeluar | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<EsuratKeluar | null>(null);
  const [confirmPublish, setConfirmPublish] = useState<EsuratKeluar | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<EsuratKeluar | null>(null);
  const [busy, setBusy] = useState(false);

  const years = useMemo(
    () => Array.from(new Set<number>(items.map((i) => i.tahun))).sort((a, b) => b - a),
    [items],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (yearFilter !== 'all' && String(item.tahun) !== yearFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.nomor_surat.toLowerCase().includes(q) ||
        item.perihal.toLowerCase().includes(q) ||
        item.tujuan.toLowerCase().includes(q) ||
        item.kode_surat.toLowerCase().includes(q)
      );
    });
  }, [items, search, yearFilter, statusFilter]);

  const previewNextNumber = useMemo(() => {
    const parts = parseDateParts(form.tanggal_surat);
    const maxFromExisting = items
      .filter((k) => k.tahun === parts.year && k.nomor_urut > 0)
      .reduce((acc, k) => Math.max(acc, k.nomor_urut), 0);
    const cfgLast = Math.max(
      0,
      Number(konfigurasi.nomor_urut_per_tahun?.[String(parts.year)]) ||
        (konfigurasi.tahun_aktif === parts.year ? konfigurasi.nomor_urut_terakhir : 0),
    );
    return formatOfficialLetterNumber({
      seq: Math.max(maxFromExisting, cfgLast) + 1,
      kodeSurat: form.kode_surat,
      kodeWilayah: konfigurasi.kode_wilayah,
      klasifikasi: form.klasifikasi,
      tanggalSurat: form.tanggal_surat,
      tahun: parts.year,
      formatTemplate: konfigurasi.format_nomor,
    });
  }, [form, items, konfigurasi]);

  const openCreate = () => {
    setEditingLocked(null);
    setForm(emptyForm());
    setShowForm(true);
  };

  const openEdit = (item: EsuratKeluar) => {
    setEditingLocked(item.nomor_terkunci ? item : null);
    setForm({
      id: item.id,
      kode_surat: item.kode_surat,
      klasifikasi: item.klasifikasi,
      tanggal_surat: item.tanggal_surat,
      tujuan: item.tujuan,
      org_code_terkait: item.org_code_terkait,
      org_name_terkait: item.org_name_terkait,
      perihal: item.perihal,
      jenis_surat: item.jenis_surat,
      ringkasan: item.ringkasan,
      catatan: item.catatan,
      drive_url: item.drive_url,
      drive_file_name: item.drive_file_name,
    });
    setShowForm(true);
  };

  const handleSave = async (publish: boolean) => {
    if (!form.perihal.trim() || !form.tujuan.trim()) {
      onNotify('error', 'Perihal dan tujuan surat keluar wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const selectedOrg = masterOrgs.find((o) => o.code === form.org_code_terkait);
      const saved = await saveEsuratKeluar(
        {
          ...form,
          org_name_terkait: selectedOrg ? selectedOrg.name : form.org_name_terkait,
          publish: editingLocked ? false : publish,
          status: editingLocked ? editingLocked.status : publish ? 'terbit' : 'draft',
        },
        currentUser,
      );
      setShowForm(false);
      await onRefresh();
      onNotify(
        'success',
        publish && !editingLocked
          ? `Surat resmi diterbitkan dengan nomor ${saved.nomor_surat}.`
          : editingLocked
          ? 'Perubahan metadata surat keluar berhasil disimpan (nomor resmi tetap terkunci).'
          : 'Draft surat keluar berhasil disimpan tanpa mengambil nomor urut resmi.',
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan surat keluar.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishDraft = async () => {
    if (!confirmPublish) return;
    setBusy(true);
    try {
      const saved = await saveEsuratKeluar(
        {
          id: confirmPublish.id,
          kode_surat: confirmPublish.kode_surat,
          klasifikasi: confirmPublish.klasifikasi,
          tanggal_surat: confirmPublish.tanggal_surat,
          tujuan: confirmPublish.tujuan,
          org_code_terkait: confirmPublish.org_code_terkait,
          org_name_terkait: confirmPublish.org_name_terkait,
          perihal: confirmPublish.perihal,
          jenis_surat: confirmPublish.jenis_surat,
          ringkasan: confirmPublish.ringkasan,
          catatan: confirmPublish.catatan,
          drive_url: confirmPublish.drive_url,
          drive_file_name: confirmPublish.drive_file_name,
          pengajuan_id: confirmPublish.pengajuan_id,
          publish: true,
          status: 'terbit',
        },
        currentUser,
      );
      setConfirmPublish(null);
      await onRefresh();
      onNotify('success', `Draft berhasil diterbitkan dengan nomor resmi ${saved.nomor_surat}.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menerbitkan surat keluar.');
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async () => {
    if (!confirmArchive) return;
    setBusy(true);
    try {
      await saveEsuratKeluar(
        {
          id: confirmArchive.id,
          kode_surat: confirmArchive.kode_surat,
          klasifikasi: confirmArchive.klasifikasi,
          tanggal_surat: confirmArchive.tanggal_surat,
          tujuan: confirmArchive.tujuan,
          org_code_terkait: confirmArchive.org_code_terkait,
          org_name_terkait: confirmArchive.org_name_terkait,
          perihal: confirmArchive.perihal,
          jenis_surat: confirmArchive.jenis_surat,
          ringkasan: confirmArchive.ringkasan,
          catatan: confirmArchive.catatan,
          drive_url: confirmArchive.drive_url,
          drive_file_name: confirmArchive.drive_file_name,
          pengajuan_id: confirmArchive.pengajuan_id,
          status: 'arsip',
        },
        currentUser,
      );
      setConfirmArchive(null);
      await onRefresh();
      onNotify('success', 'Surat keluar berhasil diarsipkan.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengarsipkan surat.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await deleteEsuratKeluar(confirmDelete, currentUser);
      setConfirmDelete(null);
      await onRefresh();
      onNotify('success', 'Draft surat keluar berhasil dihapus.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus draft surat keluar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor surat, perihal, tujuan..." className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100" />
          </div>
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            <option value="all">Semua Tahun</option>
            {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            <option value="all">Semua Status</option>
            <option value="draft">Draft</option>
            <option value="terbit">Terbit</option>
            <option value="arsip">Arsip</option>
          </select>
        </div>
        <button type="button" onClick={openCreate} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">
          <Plus className="h-4 w-4" />
          Buat Surat Keluar
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Nomor Resmi & Tanggal</th>
                <th className="px-4 py-3">Perihal & Kode</th>
                <th className="px-4 py-3">Tujuan</th>
                <th className="px-4 py-3">Dokumen</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">Belum ada surat keluar yang sesuai filter.</td></tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="transition hover:bg-emerald-50/40">
                    <td className="px-4 py-3 align-top">
                      {item.nomor_surat ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-emerald-900">{item.nomor_surat}</span>
                          <EsuratCopyButton text={item.nomor_surat} />
                        </div>
                      ) : (
                        <span className="text-xs italic text-amber-600">Belum bernomor (Draft)</span>
                      )}
                      <div className="mt-1 text-xs text-slate-500">{formatEsuratDate(item.tanggal_surat)}</div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-900">{item.perihal}</div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">{item.kode_surat}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">Klas. {item.klasifikasi}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-800">{item.tujuan}</div>
                      {item.org_name_terkait && <div className="text-xs text-emerald-700">{item.org_name_terkait}</div>}
                    </td>
                    <td className="px-4 py-3 align-top"><EsuratDriveLinks url={item.drive_url} fileName={item.drive_file_name} compact /></td>
                    <td className="px-4 py-3 align-top"><EsuratKeluarBadge status={item.status} locked={item.nomor_terkunci} /></td>
                    <td className="px-4 py-3 text-right align-top">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setDetail(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700" title="Detail & Riwayat"><Eye className="h-4 w-4" /></button>
                        {item.status === 'draft' && !item.nomor_terkunci && (
                          <button type="button" onClick={() => setConfirmPublish(item)} className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100" title="Terbitkan Nomor Resmi"><Send className="h-4 w-4" /></button>
                        )}
                        <button type="button" onClick={() => openEdit(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700" title={item.nomor_terkunci ? 'Edit Metadata' : 'Edit Draft'}><Pencil className="h-4 w-4" /></button>
                        {item.status === 'terbit' && (
                          <button type="button" onClick={() => setConfirmArchive(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="Arsipkan"><Archive className="h-4 w-4" /></button>
                        )}
                        {!item.nomor_terkunci && (
                          <button type="button" onClick={() => setConfirmDelete(item)} className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50" title="Hapus Draft"><Trash2 className="h-4 w-4" /></button>
                        )}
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
        <EsuratModalShell title={editingLocked ? 'Edit Metadata Surat Terbit' : form.id ? 'Edit Draft Surat Keluar' : 'Buat Surat Keluar'} subtitle="Penomoran Otomatis & Terkunci Kwarwil" onClose={() => setShowForm(false)} maxWidthClass="max-w-3xl">
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">{editingLocked ? 'Nomor Resmi Terkunci (Permanen)' : 'Pratinjau Nomor Resmi Berikutnya'}</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-emerald-950">{editingLocked ? editingLocked.nomor_surat : previewNextNumber}</p>
                </div>
                {editingLocked && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"><Lock className="h-3 w-3" /> Terkunci</span>}
              </div>
              {!editingLocked && <p className="mt-1.5 text-[11px] text-emerald-800">Menyimpan sebagai <strong>Draft</strong> tidak memotong nomor urut. Nomor dikunci permanen hanya saat Anda menekan <strong>Terbitkan Resmi</strong>.</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kode Khusus Surat</label>
                <select disabled={Boolean(editingLocked)} value={form.kode_surat} onChange={(e) => { const nextKode = e.target.value as EsuratKodeKhusus; const meta = ESURAT_KODE_KHUSUS_LIST.find((k) => k.code === nextKode); setForm({ ...form, kode_surat: nextKode, klasifikasi: meta ? meta.defaultKlasifikasi : form.klasifikasi, jenis_surat: meta ? meta.label.split('–')[1]?.trim() || nextKode : form.jenis_surat }); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-100">
                  {ESURAT_KODE_KHUSUS_LIST.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Klasifikasi Surat</label>
                <select disabled={Boolean(editingLocked)} value={form.klasifikasi} onChange={(e) => setForm({ ...form, klasifikasi: e.target.value as EsuratKlasifikasiCode })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-100">
                  {ESURAT_KLASIFIKASI_LIST.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Surat</label>
                <input disabled={Boolean(editingLocked)} type="date" value={form.tanggal_surat} onChange={(e) => setForm({ ...form, tanggal_surat: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Organisasi Terkait (Opsional)</label>
                <select value={form.org_code_terkait} onChange={(e) => { const org = masterOrgs.find((o) => o.code === e.target.value); setForm({ ...form, org_code_terkait: e.target.value, org_name_terkait: org?.name || '' }); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                  <option value="">-- Umum / Lintas Organisasi --</option>
                  {masterOrgs.map((org) => <option key={org.code} value={org.code}>[{org.code}] {org.name}</option>)}
                </select>
              </div>
            </div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Tujuan Surat *</label><input type="text" value={form.tujuan} onChange={(e) => setForm({ ...form, tujuan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Perihal *</label><input type="text" value={form.perihal} onChange={(e) => setForm({ ...form, perihal: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="mb-1 block text-xs font-semibold text-slate-700">Tautan Google Drive Final</label><input type="url" value={form.drive_url} onChange={(e) => setForm({ ...form, drive_url: e.target.value })} placeholder="https://drive.google.com/file/d/..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
              <div><label className="mb-1 block text-xs font-semibold text-slate-700">Nama File PDF</label><input type="text" value={form.drive_file_name} onChange={(e) => setForm({ ...form, drive_file_name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            </div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Ringkasan / Isi Pokok</label><textarea rows={2} value={form.ringkasan} onChange={(e) => setForm({ ...form, ringkasan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Catatan Internal</label><textarea rows={2} value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Batal</button>
              {editingLocked ? (
                <button type="button" disabled={saving} onClick={() => handleSave(false)} className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan Metadata'}</button>
              ) : (
                <>
                  <button type="button" disabled={saving} onClick={() => handleSave(false)} className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50">Simpan Draft</button>
                  <button type="button" disabled={saving} onClick={() => handleSave(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Send className="h-4 w-4" />{saving ? 'Menerbitkan...' : 'Terbitkan Resmi'}</button>
                </>
              )}
            </div>
          </div>
        </EsuratModalShell>
      )}

      {detail && (
        <EsuratModalShell title={detail.perihal} subtitle={detail.nomor_surat || 'Draft Surat Keluar'} onClose={() => setDetail(null)} maxWidthClass="max-w-3xl">
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div><p className="text-xs text-emerald-700">Nomor Surat Resmi</p><p className="font-mono text-base font-bold text-emerald-950">{detail.nomor_surat || 'Belum bernomor (Draft)'}</p></div>
              <div className="flex items-center gap-2">{detail.nomor_surat && <EsuratCopyButton text={detail.nomor_surat} label="Salin Nomor" />}<EsuratKeluarBadge status={detail.status} locked={detail.nomor_terkunci} /></div>
            </div>
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div><p className="text-xs text-slate-500">Tanggal Surat</p><p className="font-semibold text-slate-800">{formatEsuratDate(detail.tanggal_surat)}</p></div>
              <div><p className="text-xs text-slate-500">Kode & Klasifikasi</p><p className="font-semibold text-slate-800">{detail.kode_surat} • Klas. {detail.klasifikasi}</p></div>
              <div><p className="text-xs text-slate-500">Tujuan</p><p className="font-semibold text-slate-800">{detail.tujuan}</p></div>
              <div><p className="text-xs text-slate-500">Organisasi Terkait</p><p className="font-semibold text-slate-800">{detail.org_name_terkait || '-'}</p></div>
            </div>
            {detail.ringkasan && <div><p className="text-xs font-semibold text-slate-500">Ringkasan</p><p className="mt-1 whitespace-pre-line text-slate-700">{detail.ringkasan}</p></div>}
            <div><p className="mb-1.5 text-xs font-semibold text-slate-500">Dokumen Surat</p><EsuratDriveLinks url={detail.drive_url} fileName={detail.drive_file_name} /></div>
            <div><p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Riwayat Surat</p><EsuratHistoryTimeline entries={detail.history} /></div>
          </div>
        </EsuratModalShell>
      )}

      {confirmPublish && <EsuratConfirmModal title="Terbitkan Nomor Resmi?" message={`Draft "${confirmPublish.perihal}" akan diterbitkan dan diberi nomor urut resmi permanen yang tidak dapat diubah atau dihapus.`} confirmLabel="Terbitkan Sekarang" loading={busy} onConfirm={handlePublishDraft} onCancel={() => setConfirmPublish(null)} />}
      {confirmArchive && <EsuratConfirmModal title="Arsipkan Surat Keluar?" message={`Surat resmi ${confirmArchive.nomor_surat} akan dipindahkan ke status Arsip dengan tetap mempertahankan nomor resminya.`} confirmLabel="Arsipkan" loading={busy} onConfirm={handleArchive} onCancel={() => setConfirmArchive(null)} />}
      {confirmDelete && <EsuratConfirmModal title="Hapus Draft Surat?" message={`Draft "${confirmDelete.perihal}" akan dihapus permanen.`} confirmLabel="Hapus Draft" danger loading={busy} onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />}
    </div>
  );
};
