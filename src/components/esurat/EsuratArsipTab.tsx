import React, { useMemo, useState } from 'react';
import { Archive, Search, Trash2 } from 'lucide-react';
import { User } from '../../types';
import { ESURAT_KLASIFIKASI_LIST, EsuratKeluar, EsuratMasuk, formatEsuratDate } from '../../types/esurat';
import {
  appendEsuratLog,
  deleteEsuratKeluar,
  deleteEsuratMasuk,
  saveEsuratKeluar,
  saveEsuratMasuk,
} from '../../services/esuratService';
import {
  buildArsipExportRows,
  exportEsuratExcel,
  exportEsuratPdf,
  mapRowsToArsipImports,
} from '../../utils/esuratExportImport';
import { EsuratDataToolbar } from './EsuratDataToolbar';
import { EsuratConfirmModal, EsuratCopyButton, EsuratDriveLinks } from './EsuratShared';

interface Props {
  masuk: EsuratMasuk[];
  keluar: EsuratKeluar[];
  currentUser?: User | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type ArsipRow = {
  id: string;
  rawId: string;
  sumber: 'masuk' | 'keluar';
  nomor_surat: string;
  tanggal: string;
  tahun: number;
  klasifikasi: string;
  perihal: string;
  pihak: string;
  status: string;
  drive_url: string;
  drive_file_name: string;
  keluarRef?: EsuratKeluar;
};

export const EsuratArsipTab: React.FC<Props> = ({ masuk, keluar, currentUser, onRefresh, onNotify }) => {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'masuk' | 'keluar'>('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [klasFilter, setKlasFilter] = useState('all');
  const [confirmDelete, setConfirmDelete] = useState<ArsipRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const combined = useMemo(() => {
    const list: ArsipRow[] = [];
    masuk.forEach((m) => list.push({ id: `m-${m.id}`, rawId: m.id, sumber: 'masuk', nomor_surat: m.nomor_surat, tanggal: m.tanggal_surat, tahun: m.tahun, klasifikasi: m.klasifikasi, perihal: m.perihal, pihak: `Dari: ${m.pengirim}`, status: m.status_arsip === 'arsip' ? 'Arsip' : 'Aktif', drive_url: m.drive_url, drive_file_name: m.drive_file_name }));
    keluar.forEach((k) => { if (k.status !== 'draft') list.push({ id: `k-${k.id}`, rawId: k.id, sumber: 'keluar', nomor_surat: k.nomor_surat || '(Draft)', tanggal: k.tanggal_surat, tahun: k.tahun, klasifikasi: k.klasifikasi, perihal: k.perihal, pihak: `Kepada: ${k.tujuan}`, status: k.status === 'arsip' ? 'Arsip' : 'Terbit', drive_url: k.drive_url, drive_file_name: k.drive_file_name, keluarRef: k }); });
    return list.sort((a, b) => (Date.parse(b.tanggal) || 0) - (Date.parse(a.tanggal) || 0));
  }, [masuk, keluar]);

  const years = useMemo(() => Array.from(new Set<number>(combined.map((i) => i.tahun))).sort((a, b) => b - a), [combined]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combined.filter((row) => {
      if (sourceFilter !== 'all' && row.sumber !== sourceFilter) return false;
      if (yearFilter !== 'all' && String(row.tahun) !== yearFilter) return false;
      if (klasFilter !== 'all' && row.klasifikasi !== klasFilter) return false;
      return !q || row.nomor_surat.toLowerCase().includes(q) || row.perihal.toLowerCase().includes(q) || row.pihak.toLowerCase().includes(q);
    });
  }, [combined, search, sourceFilter, yearFilter, klasFilter]);

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.sumber === 'masuk') {
        await deleteEsuratMasuk(confirmDelete.rawId, currentUser);
      } else if (confirmDelete.keluarRef) {
        await deleteEsuratKeluar(confirmDelete.keluarRef, currentUser);
      }
      setConfirmDelete(null);
      await onRefresh();
      onNotify('success', `Dokumen arsip "${confirmDelete.nomor_surat}" berhasil dihapus.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus dokumen arsip.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data arsip digital untuk diekspor.');
      return;
    }
    const filename = `ESurat_Arsip_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.xlsx`;
    exportEsuratExcel({
      sheetName: 'Arsip_Digital',
      filename,
      rows: buildArsipExportRows(filtered),
    });
    await appendEsuratLog({
      entity_type: 'laporan',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor Excel Arsip Digital (${filtered.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleExportPdf = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data arsip digital untuk diekspor.');
      return;
    }
    const filename = `ESurat_Arsip_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.pdf`;
    exportEsuratPdf({
      title: 'Arsip Digital Persuratan — E-Surat Kwarwil HW Jawa Tengah',
      subtitle: `Sumber: ${sourceFilter === 'all' ? 'Semua' : sourceFilter === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'} | Tahun: ${yearFilter === 'all' ? 'Semua Tahun' : yearFilter} | Klasifikasi: ${klasFilter === 'all' ? 'Semua' : klasFilter} | Total: ${filtered.length} dokumen`,
      filename,
      headers: ['No', 'Sumber', 'Nomor Surat', 'Tanggal', 'Klas.', 'Perihal', 'Pihak', 'Status'],
      bodyRows: filtered.map((r, idx) => [
        idx + 1,
        r.sumber === 'masuk' ? 'Masuk' : 'Keluar',
        r.nomor_surat,
        formatEsuratDate(r.tanggal),
        r.klasifikasi,
        r.perihal,
        r.pihak,
        r.status,
      ]),
    });
    await appendEsuratLog({
      entity_type: 'laporan',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor PDF Arsip Digital (${filtered.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleExecuteImport = async (payloads: any[]) => {
    let imported = 0;
    let failed = 0;
    const errors: string[] = [];
    for (const item of payloads) {
      try {
        if (item.kind === 'masuk') {
          await saveEsuratMasuk(item.data, currentUser);
        } else {
          await saveEsuratKeluar(item.data, currentUser);
        }
        imported += 1;
      } catch (err: any) {
        failed += 1;
        errors.push(err?.message || 'Gagal menyimpan baris arsip.');
      }
    }
    if (imported > 0) await onRefresh();
    return { imported, failed, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari arsip lintas tahun..." className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
          </div>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value as 'all' | 'masuk' | 'keluar')} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><option value="all">Semua Sumber</option><option value="masuk">Surat Masuk</option><option value="keluar">Surat Keluar Resmi</option></select>
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><option value="all">Semua Tahun</option>{years.map((y) => <option key={y} value={String(y)}>{y}</option>)}</select>
          <select value={klasFilter} onChange={(e) => setKlasFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><option value="all">Semua Klasifikasi</option>{ESURAT_KLASIFIKASI_LIST.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}</select>
        </div>
        <EsuratDataToolbar
          moduleLabel="Arsip Digital"
          templateType="arsip"
          importHint="Isi kolom Sumber dengan 'masuk' atau 'keluar'. Jika Kode Organisasi Terkait diisi, surat keluar dikunci hanya untuk organisasi tersebut."
          onExportExcel={handleExportExcel}
          onExportPdf={handleExportPdf}
          onParseImportRows={mapRowsToArsipImports}
          onExecuteImport={handleExecuteImport}
          onNotify={onNotify}
          compact
        />
      </div>
      <div className="text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><Archive className="h-3.5 w-3.5 text-emerald-700" />Menampilkan <strong>{filtered.length}</strong> dokumen arsip digital</span></div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600"><tr><th className="px-4 py-3">Jenis & Tahun</th><th className="px-4 py-3">Nomor Surat</th><th className="px-4 py-3">Perihal & Pihak</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Dokumen Drive</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">Arsip digital belum memiliki dokumen yang cocok.</td></tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-emerald-50/40">
                    <td className="px-4 py-3 align-top"><span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${row.sumber === 'masuk' ? 'border-sky-200 bg-sky-50 text-sky-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>{row.sumber === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}</span><div className="mt-1 text-xs text-slate-500">{formatEsuratDate(row.tanggal)} ({row.tahun})</div></td>
                    <td className="px-4 py-3 align-top"><div className="flex flex-wrap items-center gap-1.5"><span className="font-mono text-xs font-bold text-slate-900">{row.nomor_surat}</span><EsuratCopyButton text={row.nomor_surat} /></div><span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">Klas. {row.klasifikasi}</span></td>
                    <td className="px-4 py-3 align-top"><div className="font-semibold text-slate-900">{row.perihal}</div><div className="text-xs text-slate-500">{row.pihak}</div></td>
                    <td className="px-4 py-3 align-top"><span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">{row.status}</span></td>
                    <td className="px-4 py-3 align-top"><EsuratDriveLinks url={row.drive_url} fileName={row.drive_file_name} compact /></td>
                    <td className="px-4 py-3 text-right align-top">
                      <button type="button" onClick={() => setConfirmDelete(row)} className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50" title="Hapus dari Arsip"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirmDelete && (
        <EsuratConfirmModal
          title="Hapus Dokumen Arsip?"
          message={
            confirmDelete.sumber === 'masuk'
              ? `Arsip surat masuk "${confirmDelete.nomor_surat} — ${confirmDelete.perihal}" akan dihapus permanen dari sistem dan Spreadsheet.`
              : `Arsip surat keluar "${confirmDelete.nomor_surat} — ${confirmDelete.perihal}" beserta riwayat distribusi terkait (jika ada) akan dihapus permanen.`
          }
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
