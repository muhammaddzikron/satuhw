import React, { useMemo, useState } from 'react';
import { Printer, Trash2 } from 'lucide-react';
import { User } from '../../types';
import {
  EsuratDistribusi,
  EsuratKeluar,
  EsuratMasuk,
  EsuratPenerima,
  EsuratPengajuan,
  formatEsuratDate,
} from '../../types/esurat';
import {
  appendEsuratLog,
  deleteEsuratDistribusi,
  deleteEsuratKeluar,
  deleteEsuratMasuk,
  deleteEsuratPengajuan,
  distributeEsurat,
  saveEsuratKeluar,
  saveEsuratMasuk,
  submitEsuratPengajuan,
} from '../../services/esuratService';
import {
  buildDistribusiExportRows,
  buildKeluarExportRows,
  buildMasukExportRows,
  buildPengajuanExportRows,
  exportEsuratExcel,
  exportEsuratPdf,
  mapRowsToDistribusiImports,
  mapRowsToKeluarImports,
  mapRowsToMasukImports,
  mapRowsToPengajuanImports,
} from '../../utils/esuratExportImport';
import { EsuratDataToolbar } from './EsuratDataToolbar';
import { EsuratConfirmModal } from './EsuratShared';

interface Props {
  masuk: EsuratMasuk[];
  keluar: EsuratKeluar[];
  pengajuan: EsuratPengajuan[];
  distribusi: EsuratDistribusi[];
  penerima?: EsuratPenerima[];
  currentUser?: User | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type ReportCategory = 'keluar' | 'masuk' | 'pengajuan' | 'distribusi';

type DeleteTarget =
  | { category: 'masuk'; label: string; record: EsuratMasuk }
  | { category: 'keluar'; label: string; record: EsuratKeluar }
  | { category: 'pengajuan'; label: string; record: EsuratPengajuan }
  | { category: 'distribusi'; label: string; record: EsuratDistribusi };

export const EsuratLaporanTab: React.FC<Props> = ({ masuk, keluar, pengajuan, distribusi, penerima = [], currentUser, onRefresh, onNotify }) => {
  const [category, setCategory] = useState<ReportCategory>('keluar');
  const [yearFilter, setYearFilter] = useState('all');
  const [confirmDelete, setConfirmDelete] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const years = useMemo(() => {
    const s = new Set<number>();
    masuk.forEach((m) => s.add(m.tahun));
    keluar.forEach((k) => s.add(k.tahun));
    pengajuan.forEach((p) => s.add(p.tahun));
    distribusi.forEach((d) => s.add(d.tahun));
    return Array.from(s).sort((a, b) => b - a);
  }, [masuk, keluar, pengajuan, distribusi]);

  const rowEntries = useMemo(() => {
    const matchYear = (y: number) => yearFilter === 'all' || String(y) === yearFilter;
    if (category === 'masuk') {
      return masuk
        .filter((m) => matchYear(m.tahun))
        .map((m, i) => ({
          key: m.id,
          data: { No: i + 1, 'Nomor Surat': m.nomor_surat, Tanggal: formatEsuratDate(m.tanggal_surat), Pengirim: m.pengirim, Perihal: m.perihal, Klasifikasi: m.klasifikasi, Status: m.status_arsip },
          target: { category: 'masuk' as const, label: `${m.nomor_surat} — ${m.perihal}`, record: m },
        }));
    }
    if (category === 'pengajuan') {
      return pengajuan
        .filter((p) => matchYear(p.tahun))
        .map((p, i) => ({
          key: p.id,
          data: { No: i + 1, 'No Pengajuan': p.nomor_pengajuan, Organisasi: `${p.org_type} ${p.org_name}`, Pemohon: p.pemohon_nama, Jenis: p.jenis_surat, Perihal: p.perihal, Status: p.status, 'Nomor Resmi Terbit': p.nomor_surat_terbit || '-' },
          target: { category: 'pengajuan' as const, label: `${p.nomor_pengajuan} — ${p.perihal}`, record: p },
        }));
    }
    if (category === 'distribusi') {
      return distribusi
        .filter((d) => matchYear(d.tahun))
        .map((d, i) => ({
          key: d.id,
          data: { No: i + 1, 'Nomor Surat': d.nomor_surat, Judul: d.judul_surat, Sasaran: d.target_scope, 'Total Penerima': d.total_penerima, Tanggal: formatEsuratDate(d.distributed_at) },
          target: { category: 'distribusi' as const, label: `${d.nomor_surat} — ${d.judul_surat}`, record: d },
        }));
    }
    return keluar
      .filter((k) => matchYear(k.tahun))
      .map((k, i) => ({
        key: k.id,
        data: { No: i + 1, 'Nomor Surat': k.nomor_surat || '(Draft)', Tanggal: formatEsuratDate(k.tanggal_surat), Kode: k.kode_surat, Klasifikasi: k.klasifikasi, Tujuan: k.tujuan, Perihal: k.perihal, Status: k.status },
        target: { category: 'keluar' as const, label: `${k.nomor_surat || '(Draft)'} — ${k.perihal}`, record: k },
      }));
  }, [category, yearFilter, masuk, keluar, pengajuan, distribusi]);

  const rows = useMemo(() => rowEntries.map((e) => e.data), [rowEntries]);
  const headers = useMemo(() => (rows.length > 0 ? Object.keys(rows[0]) : []), [rows]);
  const labelMap: Record<ReportCategory, string> = { keluar: 'Laporan Surat Keluar', masuk: 'Laporan Surat Masuk', pengajuan: 'Laporan Pengajuan Surat', distribusi: 'Laporan Distribusi Surat' };

  const handleExportExcel = async () => {
    const matchYear = (y: number) => yearFilter === 'all' || String(y) === yearFilter;
    let exportRows: Array<Record<string, unknown>> = [];
    if (category === 'masuk') {
      exportRows = buildMasukExportRows(masuk.filter((m) => matchYear(m.tahun)));
    } else if (category === 'pengajuan') {
      exportRows = buildPengajuanExportRows(pengajuan.filter((p) => matchYear(p.tahun)));
    } else if (category === 'distribusi') {
      exportRows = buildDistribusiExportRows(distribusi.filter((d) => matchYear(d.tahun)), penerima);
    } else {
      exportRows = buildKeluarExportRows(keluar.filter((k) => matchYear(k.tahun)));
    }
    if (exportRows.length === 0) {
      onNotify('info', 'Tidak ada data untuk diekspor.');
      return;
    }
    const filename = `ESurat_${category}_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.xlsx`;
    exportEsuratExcel({
      sheetName: labelMap[category],
      filename,
      rows: exportRows,
    });
    await appendEsuratLog({
      entity_type: 'laporan',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor Excel ${labelMap[category]} (${exportRows.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleExportPdf = async () => {
    if (rows.length === 0) {
      onNotify('info', 'Tidak ada data untuk diekspor.');
      return;
    }
    const filename = `ESurat_${category}_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.pdf`;
    exportEsuratPdf({
      title: `${labelMap[category]} — E-Surat Kwarwil HW Jawa Tengah`,
      subtitle: `Filter Tahun: ${yearFilter === 'all' ? 'Semua Tahun' : yearFilter} | Total Data: ${rows.length} baris`,
      filename,
      headers,
      bodyRows: rows.map((r) => headers.map((h) => String((r as Record<string, any>)[h] ?? '-'))),
    });
    await appendEsuratLog({
      entity_type: 'laporan',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor PDF ${labelMap[category]} (${rows.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleParseImportRows = (rawRows: Array<Record<string, string>>) => {
    if (category === 'masuk') return mapRowsToMasukImports(rawRows);
    if (category === 'pengajuan') return mapRowsToPengajuanImports(rawRows);
    if (category === 'distribusi') return mapRowsToDistribusiImports(rawRows, keluar);
    return mapRowsToKeluarImports(rawRows);
  };

  const handleExecuteImport = async (payloads: any[]) => {
    let imported = 0;
    let failed = 0;
    const errors: string[] = [];
    for (const payload of payloads) {
      try {
        if (category === 'masuk') {
          await saveEsuratMasuk(payload, currentUser);
        } else if (category === 'pengajuan') {
          await submitEsuratPengajuan(payload, currentUser);
        } else if (category === 'distribusi') {
          await distributeEsurat({ ...payload, user: currentUser });
        } else {
          await saveEsuratKeluar(payload, currentUser);
        }
        imported += 1;
      } catch (err: any) {
        failed += 1;
        errors.push(err?.message || 'Gagal menyimpan baris laporan.');
      }
    }
    if (imported > 0) await onRefresh();
    return { imported, failed, errors };
  };

  const importHintMap: Record<ReportCategory, string> = {
    keluar: 'Isi Kode Organisasi Terkait agar surat hanya dapat dilihat oleh organisasi tersebut.',
    masuk: 'Kolom wajib: Nomor Surat, Pengirim, dan Perihal. Format tanggal: YYYY-MM-DD.',
    pengajuan: 'Kode/Nama Organisasi harus sesuai daftar Kwarda/PTMA terdaftar.',
    distribusi: 'Pastikan Nomor Surat sesuai dengan Surat Keluar resmi berstatus Terbit.',
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.category === 'masuk') {
        await deleteEsuratMasuk(confirmDelete.record.id, currentUser);
      } else if (confirmDelete.category === 'keluar') {
        await deleteEsuratKeluar(confirmDelete.record, currentUser);
      } else if (confirmDelete.category === 'pengajuan') {
        await deleteEsuratPengajuan(confirmDelete.record, currentUser);
      } else {
        await deleteEsuratDistribusi(confirmDelete.record, currentUser);
      }
      setConfirmDelete(null);
      await onRefresh();
      onNotify('success', `Data "${confirmDelete.label}" berhasil dihapus dari laporan.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus data dari laporan.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select value={category} onChange={(e) => setCategory(e.target.value as ReportCategory)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
            <option value="keluar">Surat Keluar</option><option value="masuk">Surat Masuk</option><option value="pengajuan">Pengajuan Surat</option><option value="distribusi">Distribusi Surat</option>
          </select>
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><option value="all">Semua Tahun</option>{years.map((y) => <option key={y} value={String(y)}>{y}</option>)}</select>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <EsuratDataToolbar
            moduleLabel={labelMap[category]}
            templateType={category}
            importHint={importHintMap[category]}
            onExportExcel={handleExportExcel}
            onExportPdf={handleExportPdf}
            onParseImportRows={handleParseImportRows}
            onExecuteImport={handleExecuteImport}
            onNotify={onNotify}
            compact
          />
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-3.5 w-3.5" />Cetak</button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5"><p className="text-xs text-slate-500">Total Surat Masuk</p><p className="text-xl font-bold text-slate-900">{masuk.length}</p></div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5"><p className="text-xs text-emerald-700">Total Surat Keluar</p><p className="text-xl font-bold text-emerald-900">{keluar.length}</p></div>
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5"><p className="text-xs text-sky-700">Total Pengajuan</p><p className="text-xl font-bold text-sky-900">{pengajuan.length}</p></div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5"><p className="text-xs text-amber-700">Total Distribusi</p><p className="text-xl font-bold text-amber-900">{distribusi.length}</p></div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800">{labelMap[category]} ({rows.length} baris)</div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-600">
              <tr>
                {headers.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}
                {headers.length > 0 && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rowEntries.length === 0 ? (
                <tr><td colSpan={Math.max(1, headers.length + (headers.length > 0 ? 1 : 0))} className="px-4 py-10 text-center text-sm text-slate-500">Tidak ada data pada kategori dan tahun terpilih.</td></tr>
              ) : (
                rowEntries.map((entry) => (
                  <tr key={entry.key} className="hover:bg-slate-50">
                    {headers.map((h) => <td key={h} className="px-4 py-2.5 text-slate-700">{String((entry.data as Record<string, any>)[h] ?? '-')}</td>)}
                    <td className="px-4 py-2.5 text-right print:hidden">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(entry.target)}
                        className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                        title="Hapus Data"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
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
          title="Hapus Data Laporan?"
          message={
            confirmDelete.category === 'keluar'
              ? `Data surat keluar "${confirmDelete.label}" beserta riwayat distribusi terkait (jika ada) akan dihapus permanen dari sistem dan Spreadsheet.`
              : confirmDelete.category === 'distribusi'
              ? `Data distribusi "${confirmDelete.label}" beserta seluruh data penerima akan dihapus permanen dari dasbor Kwarda/PTMA dan Spreadsheet.`
              : `Data "${confirmDelete.label}" akan dihapus permanen dari sistem dan Spreadsheet.`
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
