import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Eye, Plus, Search, Send, Trash2, Users, X } from 'lucide-react';
import { User } from '../../types';
import {
  ESURAT_TARGET_SCOPE_LABELS,
  EsuratDistribusi,
  EsuratKeluar,
  EsuratPenerima,
  EsuratTargetScope,
  formatEsuratDate,
  parseEsuratOrgCodes,
} from '../../types/esurat';
import { appendEsuratLog, deleteEsuratDistribusi, distributeEsurat } from '../../services/esuratService';
import { getKwardaPtmaMasterList } from '../../utils/kwardaPtmaUtils';
import {
  buildDistribusiExportRows,
  exportEsuratExcel,
  exportEsuratPdf,
  mapRowsToDistribusiImports,
} from '../../utils/esuratExportImport';
import { EsuratDataToolbar } from './EsuratDataToolbar';
import { EsuratConfirmModal, EsuratDriveLinks, EsuratModalShell } from './EsuratShared';
import { EsuratPdfDriveField } from './EsuratPdfDriveField';

interface Props {
  items: EsuratDistribusi[];
  penerima: EsuratPenerima[];
  keluarItems: EsuratKeluar[];
  defaultDriveFolderUrl?: string;
  currentUser?: User | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  initialKeluarId?: string | null;
  onConsumeInitialKeluar?: () => void;
}

export const EsuratDistribusiTab: React.FC<Props> = ({ items, penerima, keluarItems, defaultDriveFolderUrl, currentUser, onRefresh, onNotify, initialKeluarId, onConsumeInitialKeluar }) => {
  const masterOrgs = useMemo(() => getKwardaPtmaMasterList(), []);
  const publishableKeluar = useMemo(() => keluarItems.filter((k) => k.status === 'terbit' || k.status === 'arsip'), [keluarItems]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selectedKeluarId, setSelectedKeluarId] = useState('');
  const [targetScope, setTargetScope] = useState<EsuratTargetScope>('all');
  const [selectedOrgCodes, setSelectedOrgCodes] = useState<string[]>([]);
  const [orgSearch, setOrgSearch] = useState('');
  const [catatan, setCatatan] = useState('');
  const [driveUrlOverride, setDriveUrlOverride] = useState('');
  const [sending, setSending] = useState(false);
  const [recapItem, setRecapItem] = useState<EsuratDistribusi | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<EsuratDistribusi | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((d) => !q || d.nomor_surat.toLowerCase().includes(q) || d.judul_surat.toLowerCase().includes(q) || d.perihal.toLowerCase().includes(q) || d.kategori.toLowerCase().includes(q));
  }, [items, search]);

  const filteredMasterOrgs = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    return !q ? masterOrgs : masterOrgs.filter((o) => o.name.toLowerCase().includes(q) || o.code.toLowerCase().includes(q) || o.type.toLowerCase().includes(q));
  }, [masterOrgs, orgSearch]);

  const toggleOrg = (code: string) => setSelectedOrgCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  const getReadStats = (distId: string) => {
    const rows = penerima.filter((p) => p.distribusi_id === distId);
    return { total: rows.length, read: rows.filter((p) => p.is_read).length };
  };

  const selectedSurat = useMemo(
    () => publishableKeluar.find((k) => k.id === selectedKeluarId) || null,
    [publishableKeluar, selectedKeluarId],
  );
  const lockedOrgCodes = useMemo(
    () => parseEsuratOrgCodes(selectedSurat?.org_code_terkait),
    [selectedSurat?.org_code_terkait],
  );
  const lockedOrgNames = useMemo(
    () =>
      lockedOrgCodes.map((code) => {
        const matched = masterOrgs.find((o) => o.code === code);
        return matched ? `[${code}] ${matched.name}` : `[${code}]`;
      }),
    [lockedOrgCodes, masterOrgs],
  );

  const applySuratSelection = (keluarId: string) => {
    setSelectedKeluarId(keluarId);
    const matched = publishableKeluar.find((k) => k.id === keluarId);
    const linkedCodes = parseEsuratOrgCodes(matched?.org_code_terkait);
    if (linkedCodes.length > 0) {
      setTargetScope('selected');
      setSelectedOrgCodes(linkedCodes);
    } else {
      setTargetScope('all');
      setSelectedOrgCodes([]);
    }
  };

  const openCreate = (preselectId?: string) => {
    applySuratSelection(preselectId || publishableKeluar[0]?.id || '');
    setCatatan('');
    setDriveUrlOverride('');
    setShowForm(true);
  };

  useEffect(() => {
    if (initialKeluarId) {
      applySuratSelection(initialKeluarId);
      setCatatan('');
      setDriveUrlOverride('');
      setShowForm(true);
      onConsumeInitialKeluar?.();
    }
  }, [initialKeluarId, onConsumeInitialKeluar]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const surat = publishableKeluar.find((k) => k.id === selectedKeluarId);
    if (!surat) return onNotify('error', 'Pilih surat keluar resmi yang sudah diterbitkan.');
    if (targetScope === 'selected' && selectedOrgCodes.length === 0) return onNotify('error', 'Pilih minimal satu Kwarda atau Qabilah PTMA tujuan.');
    setSending(true);
    try {
      const result = await distributeEsurat({ surat, target_scope: targetScope, selected_org_codes: selectedOrgCodes, catatan: catatan.trim(), drive_url: driveUrlOverride.trim() || surat.drive_url, user: currentUser });
      setShowForm(false);
      await onRefresh();
      onNotify('success', `Surat ${surat.nomor_surat} berhasil didistribusikan ke ${result.recipients.length} organisasi.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mendistribusikan surat.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteEsuratDistribusi(confirmDelete, currentUser);
      if (recapItem?.id === confirmDelete.id) setRecapItem(null);
      setConfirmDelete(null);
      await onRefresh();
      onNotify('success', `Distribusi surat ${confirmDelete.nomor_surat} berhasil dihapus.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus distribusi surat.');
    } finally {
      setDeleting(false);
    }
  };

  const recapRows = useMemo(() => {
    if (!recapItem) return [];
    return penerima.filter((p) => p.distribusi_id === recapItem.id).sort((a, b) => Number(b.is_read) - Number(a.is_read) || a.org_code.localeCompare(b.org_code));
  }, [recapItem, penerima]);

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data distribusi surat untuk diekspor.');
      return;
    }
    const filename = 'ESurat_Distribusi.xlsx';
    exportEsuratExcel({
      sheetName: 'Distribusi_Surat',
      filename,
      rows: buildDistribusiExportRows(filtered, penerima),
    });
    await appendEsuratLog({
      entity_type: 'distribusi',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor Excel Distribusi Surat (${filtered.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleExportPdf = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data distribusi surat untuk diekspor.');
      return;
    }
    const filename = 'ESurat_Distribusi.pdf';
    exportEsuratPdf({
      title: 'Rekap Distribusi Surat — E-Surat Kwarwil HW Jawa Tengah',
      subtitle: `Total: ${filtered.length} distribusi`,
      filename,
      headers: ['No', 'Nomor Surat', 'Judul Surat', 'Tgl Distribusi', 'Sasaran', 'Penerima', 'Dibaca', 'Belum'],
      bodyRows: filtered.map((d, idx) => {
        const stats = getReadStats(d.id);
        const total = stats.total || d.total_penerima;
        return [
          idx + 1,
          d.nomor_surat,
          d.judul_surat,
          formatEsuratDate(d.distributed_at, true),
          ESURAT_TARGET_SCOPE_LABELS[d.target_scope],
          total,
          stats.read,
          Math.max(0, total - stats.read),
        ];
      }),
    });
    await appendEsuratLog({
      entity_type: 'distribusi',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor PDF Distribusi Surat (${filtered.length} baris)`,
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
        await distributeEsurat({ ...payload, user: currentUser });
        imported += 1;
      } catch (err: any) {
        failed += 1;
        errors.push(err?.message || 'Gagal mendistribusikan baris.');
      }
    }
    if (imported > 0) await onRefresh();
    return { imported, failed, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor surat, perihal, kategori distribusi..."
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
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <EsuratDataToolbar
            moduleLabel="Distribusi Surat"
            templateType="distribusi"
            importHint="Pastikan Nomor Surat sesuai dengan Surat Keluar resmi berstatus Terbit. Jika surat terikat Organisasi Terkait, penerima otomatis dikunci."
            onExportExcel={handleExportExcel}
            onExportPdf={handleExportPdf}
            onParseImportRows={(rows) => mapRowsToDistribusiImports(rows, keluarItems)}
            onExecuteImport={handleExecuteImport}
            onNotify={onNotify}
            compact
          />
          <button type="button" onClick={() => openCreate()} className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-emerald-800"><Plus className="h-4 w-4" />Distribusi Surat Baru</button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Mobile & iPad Card View (< xl) */}
        <div className="block xl:hidden">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-3.5 sm:px-4 py-2.5 text-[11px] font-semibold text-slate-500">
            <span>Menampilkan {filtered.length} riwayat distribusi</span>
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-800"
              >
                <X className="h-3 w-3" /> Reset
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              Belum ada riwayat distribusi surat ke Kwarda / PTMA.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
              {filtered.map((item) => {
                const stats = getReadStats(item.id);
                const totalRecipients = Math.max(stats.total, item.total_penerima);
                const denom = Math.max(totalRecipients, 1);
                const pct = Math.min(100, Math.round((stats.read / denom) * 100));
                return (
                  <div
                    key={`dist-card-${item.id}`}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-2xs transition hover:border-emerald-200"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-xs font-bold text-emerald-900 break-all">
                            {item.nomor_surat}
                          </p>
                          <h4 className="mt-1 text-sm font-bold text-slate-900 leading-snug break-words">
                            {item.judul_surat}
                          </h4>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Dikirim: {formatEsuratDate(item.distributed_at, true)}
                          </p>
                        </div>
                      </div>

                      <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <Users className="h-3 w-3 shrink-0" />
                          {ESURAT_TARGET_SCOPE_LABELS[item.target_scope]}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {item.total_penerima} organisasi
                        </span>
                      </div>

                      <div className="border-t border-slate-100 pt-2.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                          <span>Rekap Baca</span>
                          <span>{stats.read} / {totalRecipients} dibaca ({pct}%)</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <div className="border-t border-slate-100 pt-2.5">
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Dokumen
                        </p>
                        <EsuratDriveLinks url={item.drive_url} fileName={item.drive_file_name} compact />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => setRecapItem(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                      >
                        <Eye className="h-3.5 w-3.5" /> Lihat Rekap Baca
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(item)}
                        className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                        title="Hapus Distribusi"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Table View (xl+) */}
        <div className="hidden xl:block overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Surat & Tanggal</th>
                <th className="px-4 py-3">Sasaran Distribusi</th>
                <th className="px-4 py-3">Rekap Baca</th>
                <th className="px-4 py-3">Dokumen</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">Belum ada riwayat distribusi surat ke Kwarda / PTMA.</td></tr>
              ) : (
                filtered.map((item) => {
                  const stats = getReadStats(item.id);
                  const denom = Math.max(stats.total, item.total_penerima, 1);
                  const pct = Math.min(100, Math.round((stats.read / denom) * 100));
                  return (
                    <tr key={item.id} className="hover:bg-emerald-50/40">
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono text-xs font-bold text-emerald-900">{item.nomor_surat}</div>
                        <div className="font-semibold text-slate-900">{item.judul_surat}</div>
                        <div className="text-xs text-slate-500">Dikirim: {formatEsuratDate(item.distributed_at, true)}</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"><Users className="h-3 w-3" />{ESURAT_TARGET_SCOPE_LABELS[item.target_scope]}</span>
                        <div className="mt-1 text-xs text-slate-500">{item.total_penerima} organisasi penerima</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="text-xs font-semibold text-slate-800">{stats.read} / {Math.max(stats.total, item.total_penerima)} dibaca ({pct}%)</div>
                        <div className="mt-1.5 h-2 w-32 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} /></div>
                      </td>
                      <td className="px-4 py-3 align-top"><EsuratDriveLinks url={item.drive_url} fileName={item.drive_file_name} compact /></td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => setRecapItem(item)} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"><Eye className="h-3.5 w-3.5" />Rekap</button>
                          <button type="button" onClick={() => setConfirmDelete(item)} className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50" title="Hapus Distribusi"><Trash2 className="h-4 w-4" /></button>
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

      {showForm && (
        <EsuratModalShell title="Distribusikan Surat Resmi Kwarwil" subtitle="Kirim ke Dasbor Kwarda / Qabilah PTMA" onClose={() => setShowForm(false)} maxWidthClass="max-w-3xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            {publishableKeluar.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Belum ada surat keluar berstatus <strong>Terbit</strong>. Silakan terbitkan surat keluar terlebih dahulu sebelum mendistribusikannya.</div>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Pilih Surat Keluar Resmi *</label>
                  <select required value={selectedKeluarId} onChange={(e) => applySuratSelection(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                    {publishableKeluar.map((k) => <option key={k.id} value={k.id}>{k.nomor_surat} — {k.perihal}</option>)}
                  </select>
                </div>
                {lockedOrgCodes.length > 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <p className="font-bold">
                      Penerima Dikunci ke {lockedOrgCodes.length === 1 ? 'Organisasi Terkait' : `${lockedOrgCodes.length} Organisasi Terkait`}
                    </p>
                    <p className="mt-0.5">
                      Surat ini ditetapkan khusus untuk{' '}
                      <strong>
                        {lockedOrgCodes.length === 1
                          ? lockedOrgNames[0]
                          : `${lockedOrgCodes.length} Kwarda / PTMA terpilih`}
                      </strong>{' '}
                      sehingga hanya dapat dilihat secara khusus bersama-sama oleh organisasi tersebut.
                    </p>
                    {lockedOrgCodes.length > 1 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {lockedOrgNames.map((label) => (
                          <span key={label} className="rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                            {label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">Sasaran Penerima</label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(['all', 'kwarda', 'ptma', 'selected'] as EsuratTargetScope[]).map((scope) => (
                        <button key={scope} type="button" onClick={() => setTargetScope(scope)} className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${targetScope === scope ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-100' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{ESURAT_TARGET_SCOPE_LABELS[scope]}</button>
                      ))}
                    </div>
                  </div>
                )}
                {lockedOrgCodes.length === 0 && targetScope === 'selected' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">Pilih Organisasi ({selectedOrgCodes.length} dipilih)</span>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setSelectedOrgCodes(filteredMasterOrgs.map((o) => o.code))} className="text-[11px] font-semibold text-emerald-700 hover:underline">Pilih Semua</button>
                        <button type="button" onClick={() => setSelectedOrgCodes([])} className="text-[11px] font-semibold text-slate-500 hover:underline">Reset</button>
                      </div>
                    </div>
                    <input type="text" value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} placeholder="Cari Kwarda / PTMA..." className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs" />
                    <div className="grid max-h-48 gap-1.5 overflow-y-auto sm:grid-cols-2">
                      {filteredMasterOrgs.map((org) => {
                        const checked = selectedOrgCodes.includes(org.code);
                        return (
                          <label key={org.code} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${checked ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleOrg(org.code)} className="h-3.5 w-3.5 accent-emerald-700" />
                            <span className="truncate font-medium">[{org.code}] {org.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                <EsuratPdfDriveField
                  label="Lampiran PDF Tambahan / Pengganti (Upload PDF ke Drive / Tautan Google Drive, Opsional)"
                  value={driveUrlOverride}
                  onChangeUrl={setDriveUrlOverride}
                  category="distribusi"
                  folderUrl={defaultDriveFolderUrl}
                  folderLinkLabel="Buka Folder Drive"
                  prefixHint="Distribusi"
                  placeholder="https://drive.google.com/file/d/..."
                  helperText="Kosongkan jika menggunakan dokumen bawaan dari Surat Keluar, atau unggah PDF khusus distribusi."
                  onNotify={onNotify}
                  disabled={sending}
                />
                <div><label className="mb-1 block text-xs font-semibold text-slate-700">Catatan / Instruksi untuk Penerima</label><textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
                <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                  <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Batal</button>
                  <button type="submit" disabled={sending} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Send className="h-4 w-4" />{sending ? 'Mendistribusikan...' : 'Kirim Distribusi'}</button>
                </div>
              </>
            )}
          </form>
        </EsuratModalShell>
      )}

      {recapItem && (
        <EsuratModalShell title={recapItem.judul_surat} subtitle={`Rekap Pembacaan • ${recapItem.nomor_surat}`} onClose={() => setRecapItem(null)} maxWidthClass="max-w-3xl">
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3"><p className="text-[11px] sm:text-xs text-slate-500">Total Penerima</p><p className="text-lg sm:text-xl font-bold text-slate-900">{recapRows.length}</p></div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 sm:p-3"><p className="text-[11px] sm:text-xs text-emerald-700">Sudah Baca</p><p className="text-lg sm:text-xl font-bold text-emerald-900">{recapRows.filter((r) => r.is_read).length}</p></div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 sm:p-3"><p className="text-[11px] sm:text-xs text-amber-700">Belum Baca</p><p className="text-lg sm:text-xl font-bold text-amber-900">{recapRows.filter((r) => !r.is_read).length}</p></div>
            </div>
            <div className="max-h-96 overflow-y-auto rounded-xl border border-slate-200">
              {/* Mobile list */}
              <div className="divide-y divide-slate-100 sm:hidden">
                {recapRows.map((row) => (
                  <div key={`recap-m-${row.id}`} className="p-3 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 break-words">[{row.org_code}] {row.org_name}</p>
                        <p className="text-[11px] text-slate-500">{row.org_type}</p>
                      </div>
                      <div className="shrink-0">
                        {row.is_read ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Dibaca</span> : <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700"><Clock className="h-3 w-3" /> Belum</span>}
                      </div>
                    </div>
                    {row.is_read && (
                      <p className="text-[11px] text-slate-500">{formatEsuratDate(row.read_at, true)} ({row.read_by_name || '-'})</p>
                    )}
                  </div>
                ))}
              </div>
              {/* Tablet/Desktop table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 font-bold text-slate-600"><tr><th className="px-3 py-2.5">Organisasi</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Waktu & Pembaca</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {recapRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2"><div className="font-semibold text-slate-900">[{row.org_code}] {row.org_name}</div><div className="text-[11px] text-slate-500">{row.org_type}</div></td>
                        <td className="px-3 py-2">{row.is_read ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Sudah Dibaca</span> : <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700"><Clock className="h-3 w-3" /> Belum Dibaca</span>}</td>
                        <td className="px-3 py-2 text-slate-600">{row.is_read ? `${formatEsuratDate(row.read_at, true)} (${row.read_by_name || '-'})` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex justify-end border-t border-slate-200 pt-3">
              <button type="button" onClick={() => setConfirmDelete(recapItem)} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"><Trash2 className="h-3.5 w-3.5" />Hapus Distribusi</button>
            </div>
          </div>
        </EsuratModalShell>
      )}

      {confirmDelete && (
        <EsuratConfirmModal
          title="Hapus Distribusi Surat?"
          message={`Distribusi "${confirmDelete.nomor_surat} — ${confirmDelete.judul_surat}" beserta seluruh data penerima (${confirmDelete.total_penerima} organisasi) akan dihapus permanen dari dasbor Kwarda/PTMA dan Spreadsheet.`}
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
