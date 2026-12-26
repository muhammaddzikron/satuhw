import React, { useMemo, useState } from 'react';
import { Archive, CheckSquare, Eye, Globe, Lock, Pencil, Plus, Search, Send, Trash2, Users, X } from 'lucide-react';
import { User } from '../../types';
import {
  ESURAT_KLASIFIKASI_LIST,
  ESURAT_KODE_KHUSUS_LIST,
  ESURAT_TARGET_SCOPE_LABELS,
  EsuratDistribusi,
  EsuratKeluar,
  EsuratKlasifikasiCode,
  EsuratKodeKhusus,
  EsuratKonfigurasi,
  EsuratTargetScope,
  formatEsuratDate,
  formatEsuratOrgCodes,
  getTodayIsoDate,
  normalizeEsuratOrgCode,
  parseEsuratOrgCodes,
} from '../../types/esurat';
import {
  appendEsuratLog,
  deleteEsuratKeluar,
  distributeEsurat,
  isAutoDistribusiId,
  saveEsuratKeluar,
} from '../../services/esuratService';
import { getKwardaPtmaMasterList } from '../../utils/kwardaPtmaUtils';
import {
  buildKeluarExportRows,
  exportEsuratExcel,
  exportEsuratPdf,
  mapRowsToKeluarImports,
} from '../../utils/esuratExportImport';
import { EsuratDataToolbar } from './EsuratDataToolbar';
import {
  EsuratConfirmModal,
  EsuratCopyButton,
  EsuratDriveLinks,
  EsuratHistoryTimeline,
  EsuratKeluarBadge,
  EsuratModalShell,
} from './EsuratShared';
import { EsuratPdfDriveField } from './EsuratPdfDriveField';

interface Props {
  items: EsuratKeluar[];
  distribusiItems?: EsuratDistribusi[];
  konfigurasi: EsuratKonfigurasi;
  currentUser?: User | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onDistribute?: (surat: EsuratKeluar) => void;
}

const emptyForm = () => ({
  id: '',
  nomor_surat: '',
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

type PublishDistOption = EsuratTargetScope | 'none';

export const EsuratKeluarTab: React.FC<Props> = ({ items, distribusiItems = [], konfigurasi, currentUser, onRefresh, onNotify, onDistribute }) => {
  const masterOrgs = useMemo(() => getKwardaPtmaMasterList(), []);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [orgScopeMode, setOrgScopeMode] = useState<'umum' | 'khusus'>('umum');
  const [selectedOrgCodes, setSelectedOrgCodes] = useState<string[]>([]);
  const [orgChecklistSearch, setOrgChecklistSearch] = useState('');
  const [orgChecklistType, setOrgChecklistType] = useState<'all' | 'Kwarda' | 'Qabilah PTMA'>('all');
  const [formDistOption, setFormDistOption] = useState<PublishDistOption>('all');
  const [editingLocked, setEditingLocked] = useState<EsuratKeluar | null>(null);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<EsuratKeluar | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<EsuratKeluar | null>(null);
  const [confirmPublish, setConfirmPublish] = useState<EsuratKeluar | null>(null);
  const [publishManualNomor, setPublishManualNomor] = useState('');
  const [publishDistOption, setPublishDistOption] = useState<PublishDistOption>('all');
  const [confirmArchive, setConfirmArchive] = useState<EsuratKeluar | null>(null);
  const [busy, setBusy] = useState(false);

  const masterOrgByCode = useMemo(() => {
    const map = new Map<string, (typeof masterOrgs)[number]>();
    masterOrgs.forEach((o) => map.set(normalizeEsuratOrgCode(o.code), o));
    return map;
  }, [masterOrgs]);

  const filteredChecklistOrgs = useMemo(() => {
    const q = orgChecklistSearch.trim().toLowerCase();
    return masterOrgs.filter((o) => {
      if (orgChecklistType !== 'all' && o.type !== orgChecklistType) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.code.toLowerCase().includes(q) ||
        o.type.toLowerCase().includes(q)
      );
    });
  }, [masterOrgs, orgChecklistSearch, orgChecklistType]);

  const resolveOrgDisplayNames = (codes: string[], fallbackName?: string): string[] =>
    codes.map((code) => {
      const norm = normalizeEsuratOrgCode(code);
      const matched = masterOrgByCode.get(norm);
      if (matched) return matched.name;
      if (codes.length === 1 && fallbackName) return fallbackName;
      return `Organisasi [${norm}]`;
    });

  const syncSelectedOrgsToForm = (nextCodes: string[]) => {
    const normalized = parseEsuratOrgCodes(nextCodes);
    const names = resolveOrgDisplayNames(normalized);
    setSelectedOrgCodes(normalized);
    setForm((prev) => ({
      ...prev,
      org_code_terkait: formatEsuratOrgCodes(normalized),
      org_name_terkait: names.join(', '),
    }));
    setFormDistOption(normalized.length > 0 ? 'selected' : 'all');
  };

  const toggleOrgCode = (code: string) => {
    const norm = normalizeEsuratOrgCode(code);
    const next = selectedOrgCodes.includes(norm)
      ? selectedOrgCodes.filter((c) => c !== norm)
      : [...selectedOrgCodes, norm];
    syncSelectedOrgsToForm(next);
  };

  const switchOrgScopeMode = (mode: 'umum' | 'khusus') => {
    setOrgScopeMode(mode);
    if (mode === 'umum') {
      syncSelectedOrgsToForm([]);
    }
  };

  const realDistributedKeluarIds = useMemo(() => {
    const set = new Set<string>();
    distribusiItems.forEach((d) => {
      if (!isAutoDistribusiId(d.id) && d.surat_keluar_id) set.add(d.surat_keluar_id);
    });
    return set;
  }, [distribusiItems]);

  const undistributedPublished = useMemo(
    () => items.filter((k) => k.status === 'terbit' && !realDistributedKeluarIds.has(k.id)),
    [items, realDistributedKeluarIds],
  );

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
        item.kode_surat.toLowerCase().includes(q) ||
        (item.org_name_terkait || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, yearFilter, statusFilter]);

  const openCreate = () => {
    setEditingLocked(null);
    setForm(emptyForm());
    setOrgScopeMode('umum');
    setSelectedOrgCodes([]);
    setOrgChecklistSearch('');
    setOrgChecklistType('all');
    setFormDistOption('all');
    setShowForm(true);
  };

  const openEdit = (item: EsuratKeluar) => {
    const existingCodes = parseEsuratOrgCodes(item.org_code_terkait);
    setEditingLocked(item.nomor_terkunci ? item : null);
    setForm({
      id: item.id,
      nomor_surat: item.nomor_surat || '',
      kode_surat: item.kode_surat,
      klasifikasi: item.klasifikasi,
      tanggal_surat: item.tanggal_surat,
      tujuan: item.tujuan,
      org_code_terkait: formatEsuratOrgCodes(existingCodes),
      org_name_terkait:
        existingCodes.length > 0
          ? resolveOrgDisplayNames(existingCodes, item.org_name_terkait).join(', ')
          : '',
      perihal: item.perihal,
      jenis_surat: item.jenis_surat,
      ringkasan: item.ringkasan,
      catatan: item.catatan,
      drive_url: item.drive_url,
      drive_file_name: item.drive_file_name,
    });
    setOrgScopeMode(existingCodes.length > 0 ? 'khusus' : 'umum');
    setSelectedOrgCodes(existingCodes);
    setOrgChecklistSearch('');
    setOrgChecklistType('all');
    setFormDistOption(existingCodes.length > 0 ? 'selected' : 'all');
    setShowForm(true);
  };

  const openPublishModal = (item: EsuratKeluar) => {
    const existingCodes = parseEsuratOrgCodes(item.org_code_terkait);
    setPublishManualNomor(item.nomor_surat || '');
    setPublishDistOption(existingCodes.length > 0 ? 'selected' : 'all');
    setConfirmPublish(item);
  };

  const maybeAutoDistribute = async (
    surat: EsuratKeluar,
    option: PublishDistOption,
  ): Promise<number | null> => {
    if (option === 'none') return null;
    const linkedCodes = parseEsuratOrgCodes(surat.org_code_terkait);
    if (option === 'selected' && linkedCodes.length === 0) return null;
    const res = await distributeEsurat({
      surat,
      target_scope: option,
      selected_org_codes: option === 'selected' && linkedCodes.length > 0 ? linkedCodes : undefined,
      catatan: surat.ringkasan || surat.catatan || '',
      drive_url: surat.drive_url || '',
      user: currentUser,
    });
    return res.recipients.length;
  };

  const handleSave = async (publish: boolean) => {
    if (!form.perihal.trim() || !form.tujuan.trim()) {
      onNotify('error', 'Perihal dan tujuan surat keluar wajib diisi.');
      return;
    }
    if (orgScopeMode === 'khusus' && selectedOrgCodes.length === 0) {
      onNotify('error', 'Pilih minimal satu Kwarda / PTMA pada daftar ceklist, atau pilih mode Umum / Lintas Organisasi.');
      return;
    }
    if (publish && !editingLocked && !form.nomor_surat.trim()) {
      onNotify('error', 'Nomor surat resmi wajib diisi secara manual sebelum menerbitkan surat.');
      return;
    }
    setSaving(true);
    try {
      const effectiveCodes = orgScopeMode === 'khusus' ? parseEsuratOrgCodes(selectedOrgCodes) : [];
      const effectiveOrgCode = formatEsuratOrgCodes(effectiveCodes);
      const effectiveOrgName =
        effectiveCodes.length > 0
          ? resolveOrgDisplayNames(effectiveCodes, form.org_name_terkait).join(', ')
          : '';
      const saved = await saveEsuratKeluar(
        {
          ...form,
          nomor_surat: form.nomor_surat.trim(),
          org_code_terkait: effectiveOrgCode,
          org_name_terkait: effectiveOrgName,
          publish: editingLocked ? false : publish,
          manual_nomor: true,
          status: editingLocked ? editingLocked.status : publish ? 'terbit' : 'draft',
        },
        currentUser,
      );
      let distributedCount: number | null = null;
      const hasLinkedOrgs = parseEsuratOrgCodes(saved.org_code_terkait).length > 0;
      const effectiveDistOption: PublishDistOption =
        hasLinkedOrgs && formDistOption !== 'none' ? 'selected' : formDistOption;
      if (publish && !editingLocked && effectiveDistOption !== 'none') {
        try {
          distributedCount = await maybeAutoDistribute(saved, effectiveDistOption);
        } catch {
          // letter is still published and auto-readable; warn subtly
        }
      }
      setShowForm(false);
      await onRefresh();
      onNotify(
        'success',
        publish && !editingLocked
          ? distributedCount
            ? `Surat resmi diterbitkan (${saved.nomor_surat}) dan didistribusikan ke ${distributedCount} organisasi.`
            : `Surat resmi diterbitkan dengan nomor ${saved.nomor_surat}.`
          : editingLocked
          ? 'Perubahan metadata surat keluar berhasil disimpan (nomor resmi tetap terkunci).'
          : 'Draft surat keluar berhasil disimpan.',
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan surat keluar.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishDraft = async () => {
    if (!confirmPublish) return;
    const cleanNomor = publishManualNomor.trim();
    if (!cleanNomor) {
      onNotify('error', 'Nomor surat resmi wajib diisi secara manual sebelum menerbitkan draft.');
      return;
    }
    setBusy(true);
    try {
      const saved = await saveEsuratKeluar(
        {
          id: confirmPublish.id,
          nomor_surat: cleanNomor,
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
          manual_nomor: true,
          status: 'terbit',
        },
        currentUser,
      );
      let distributedCount: number | null = null;
      const hasLinkedOrgs = parseEsuratOrgCodes(saved.org_code_terkait).length > 0;
      const effectivePublishDistOption: PublishDistOption =
        hasLinkedOrgs && publishDistOption !== 'none' ? 'selected' : publishDistOption;
      if (effectivePublishDistOption !== 'none') {
        try {
          distributedCount = await maybeAutoDistribute(saved, effectivePublishDistOption);
        } catch {
          // non-fatal
        }
      }
      setConfirmPublish(null);
      setPublishManualNomor('');
      await onRefresh();
      onNotify(
        'success',
        distributedCount
          ? `Draft diterbitkan (${saved.nomor_surat}) dan didistribusikan ke ${distributedCount} organisasi.`
          : `Draft berhasil diterbitkan dengan nomor resmi ${saved.nomor_surat}.`,
      );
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
      if (detail?.id === confirmDelete.id) setDetail(null);
      setConfirmDelete(null);
      await onRefresh();
      onNotify(
        'success',
        confirmDelete.status === 'draft'
          ? 'Draft surat keluar berhasil dihapus.'
          : `Surat keluar ${confirmDelete.nomor_surat || confirmDelete.perihal} berhasil dihapus.`,
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus surat keluar.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data surat keluar untuk diekspor.');
      return;
    }
    const filename = `ESurat_Keluar_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.xlsx`;
    exportEsuratExcel({
      sheetName: 'Surat_Keluar',
      filename,
      rows: buildKeluarExportRows(filtered),
    });
    await appendEsuratLog({
      entity_type: 'keluar',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor Excel Surat Keluar (${filtered.length} baris)`,
      user: currentUser,
    });
    onNotify('success', `Berhasil mengekspor ${filename}.`);
  };

  const handleExportPdf = async () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data surat keluar untuk diekspor.');
      return;
    }
    const filename = `ESurat_Keluar_${yearFilter === 'all' ? 'semua_tahun' : yearFilter}.pdf`;
    exportEsuratPdf({
      title: 'Daftar Surat Keluar — E-Surat Kwarwil HW Jawa Tengah',
      subtitle: `Filter Tahun: ${yearFilter === 'all' ? 'Semua Tahun' : yearFilter} | Status: ${statusFilter === 'all' ? 'Semua' : statusFilter} | Total: ${filtered.length} surat`,
      filename,
      headers: ['No', 'Nomor Resmi', 'Tanggal', 'Kode', 'Klas.', 'Tujuan', 'Perihal', 'Status'],
      bodyRows: filtered.map((k, idx) => [
        idx + 1,
        k.nomor_surat || '(Draft)',
        formatEsuratDate(k.tanggal_surat),
        k.kode_surat,
        k.klasifikasi,
        k.tujuan,
        k.perihal,
        k.status === 'terbit' ? 'Terbit' : k.status === 'arsip' ? 'Arsip' : 'Draft',
      ]),
    });
    await appendEsuratLog({
      entity_type: 'keluar',
      entity_id: filename,
      action: 'EXPORT',
      summary: `Ekspor PDF Surat Keluar (${filtered.length} baris)`,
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
        await saveEsuratKeluar(payload, currentUser);
        imported += 1;
      } catch (err: any) {
        failed += 1;
        errors.push(err?.message || 'Gagal menyimpan baris.');
      }
    }
    if (imported > 0) await onRefresh();
    return { imported, failed, errors };
  };

  const hasActiveFilters = Boolean(search.trim()) || yearFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-1 sm:flex-wrap sm:items-center">
          <div className="relative col-span-2 sm:min-w-[220px] sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor surat, perihal, tujuan..."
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
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-700">
            <option value="all">Semua Tahun</option>
            {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-700">
            <option value="all">Semua Status</option>
            <option value="draft">Draft</option>
            <option value="terbit">Terbit</option>
            <option value="arsip">Arsip</option>
          </select>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <EsuratDataToolbar
            moduleLabel="Surat Keluar"
            templateType="keluar"
            importHint="Isi Kode Organisasi Terkait agar surat hanya dapat dilihat oleh organisasi tersebut."
            onExportExcel={handleExportExcel}
            onExportPdf={handleExportPdf}
            onParseImportRows={mapRowsToKeluarImports}
            onExecuteImport={handleExecuteImport}
            onNotify={onNotify}
            compact
          />
          <button type="button" onClick={openCreate} className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">
            <Plus className="h-4 w-4" />
            Buat Surat Keluar
          </button>
        </div>
      </div>

      {undistributedPublished.length > 0 && onDistribute && (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 sm:px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="leading-relaxed">
            <strong>{undistributedPublished.length} surat keluar terbit</strong> belum tercatat di rekap <strong>Distribusi Surat</strong> resmi. Surat yang ditujukan ke Kwarda/PTMA sudah dapat dibaca otomatis di dasbor terkait; klik tombol di samping untuk mencatat distribusi &amp; rekap pembacaan penuh.
          </div>
          <button
            type="button"
            onClick={() => onDistribute(undistributedPublished[0])}
            className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            <Send className="h-3.5 w-3.5" />
            Catat Distribusi
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Mobile & iPad Card View (< xl) */}
        <div className="block xl:hidden">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-3.5 sm:px-4 py-2.5 text-[11px] font-semibold text-slate-500">
            <span>Menampilkan {filtered.length} surat keluar</span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setYearFilter('all');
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
              Belum ada surat keluar yang sesuai filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
              {filtered.map((item) => {
                const codes = parseEsuratOrgCodes(item.org_code_terkait);
                const orgNames = codes.length > 0 ? resolveOrgDisplayNames(codes, item.org_name_terkait) : [];
                return (
                  <div
                    key={`keluar-card-${item.id}`}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-2xs transition hover:border-emerald-200"
                  >
                    {/* Header: Nomor Surat, Tanggal, Status Badge */}
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {item.nomor_surat ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-emerald-900 break-all">
                                {item.nomor_surat}
                              </span>
                              <EsuratCopyButton text={item.nomor_surat} />
                            </div>
                          ) : (
                            <span className="text-xs italic font-medium text-amber-600">
                              Belum bernomor (Draft)
                            </span>
                          )}
                          <p className="mt-1 text-[11px] font-medium text-slate-500">
                            {formatEsuratDate(item.tanggal_surat)}
                          </p>
                        </div>
                        <div className="shrink-0">
                          <EsuratKeluarBadge status={item.status} locked={item.nomor_terkunci} />
                        </div>
                      </div>

                      {/* Perihal & Kode */}
                      <div className="border-t border-slate-100 pt-2.5">
                        <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                          {item.perihal}
                        </h4>
                        <div className="mt-1.5 flex flex-wrap gap-1 text-[11px]">
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                            {item.kode_surat}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                            Klas. {item.klasifikasi}
                          </span>
                        </div>
                      </div>

                      {/* Tujuan & Organisasi Terkait */}
                      <div className="border-t border-slate-100 pt-2.5 text-xs">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Tujuan
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-800 break-words">
                          {item.tujuan}
                        </p>
                        {codes.length === 1 && (
                          <p className="mt-0.5 text-xs font-medium text-emerald-700 break-words">
                            {item.org_name_terkait || orgNames[0]}
                          </p>
                        )}
                        {codes.length > 1 && (
                          <div className="mt-1.5 space-y-1" title={orgNames.join(', ')}>
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              <Users className="h-3 w-3 shrink-0" />
                              Khusus {codes.length} Kwarda/PTMA
                            </span>
                            <p className="line-clamp-2 text-[11px] text-emerald-700">
                              {orgNames.join(', ')}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Dokumen */}
                      <div className="border-t border-slate-100 pt-2.5">
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Dokumen
                        </p>
                        <EsuratDriveLinks url={item.drive_url} fileName={item.drive_file_name} compact />
                      </div>
                    </div>

                    {/* Footer Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetail(item)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                          title="Detail & Riwayat"
                        >
                          <Eye className="h-3.5 w-3.5" /> Detail
                        </button>
                        {item.status === 'draft' && !item.nomor_terkunci && (
                          <button
                            type="button"
                            onClick={() => openPublishModal(item)}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            title="Terbitkan dengan Nomor Manual"
                          >
                            <Send className="h-3.5 w-3.5" /> Terbitkan
                          </button>
                        )}
                        {item.status === 'terbit' && onDistribute && (
                          <button
                            type="button"
                            onClick={() => onDistribute(item)}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            title="Distribusikan ke Kwarda / PTMA"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>{realDistributedKeluarIds.has(item.id) ? 'Kirim Lagi' : 'Kirim'}</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                          title={item.nomor_terkunci ? 'Edit Metadata' : 'Edit Draft'}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {item.status === 'terbit' && (
                          <button
                            type="button"
                            onClick={() => setConfirmArchive(item)}
                            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                            title="Arsipkan"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(item)}
                          className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                          title={item.status === 'draft' ? 'Hapus Draft' : 'Hapus Surat Keluar'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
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
                      {(() => {
                        const codes = parseEsuratOrgCodes(item.org_code_terkait);
                        if (codes.length === 0) return null;
                        if (codes.length === 1) {
                          return (
                            <div className="mt-0.5 text-xs font-medium text-emerald-700">
                              {item.org_name_terkait || resolveOrgDisplayNames(codes)[0]}
                            </div>
                          );
                        }
                        const names = resolveOrgDisplayNames(codes, item.org_name_terkait);
                        return (
                          <div className="mt-1 space-y-0.5" title={names.join(', ')}>
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              <Users className="h-3 w-3" />
                              Khusus {codes.length} Kwarda/PTMA
                            </span>
                            <div className="max-w-[240px] truncate text-[11px] text-emerald-700">
                              {names.join(', ')}
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 align-top"><EsuratDriveLinks url={item.drive_url} fileName={item.drive_file_name} compact /></td>
                    <td className="px-4 py-3 align-top"><EsuratKeluarBadge status={item.status} locked={item.nomor_terkunci} /></td>
                    <td className="px-4 py-3 text-right align-top">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setDetail(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700" title="Detail & Riwayat"><Eye className="h-4 w-4" /></button>
                        {item.status === 'draft' && !item.nomor_terkunci && (
                          <button type="button" onClick={() => openPublishModal(item)} className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100" title="Terbitkan dengan Nomor Manual"><Send className="h-4 w-4" /></button>
                        )}
                        {item.status === 'terbit' && onDistribute && (
                          <button type="button" onClick={() => onDistribute(item)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100" title="Distribusikan ke Kwarda / PTMA"><Send className="h-3.5 w-3.5" /><span>{realDistributedKeluarIds.has(item.id) ? 'Kirim Lagi' : 'Kirim'}</span></button>
                        )}
                        <button type="button" onClick={() => openEdit(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700" title={item.nomor_terkunci ? 'Edit Metadata' : 'Edit Draft'}><Pencil className="h-4 w-4" /></button>
                        {item.status === 'terbit' && (
                          <button type="button" onClick={() => setConfirmArchive(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="Arsipkan"><Archive className="h-4 w-4" /></button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                          title={item.status === 'draft' ? 'Hapus Draft' : 'Hapus Surat Keluar'}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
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
        <EsuratModalShell title={editingLocked ? 'Edit Metadata Surat Terbit' : form.id ? 'Edit Draft Surat Keluar' : 'Buat Surat Keluar'} subtitle="Penomoran Manual Resmi Kwarwil" onClose={() => setShowForm(false)} maxWidthClass="max-w-3xl">
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  {editingLocked ? 'Nomor Resmi Terkunci (Permanen)' : 'Nomor Surat Resmi (Input Manual)'}
                </label>
                {editingLocked && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white"><Lock className="h-3 w-3" /> Terkunci</span>}
              </div>
              {editingLocked ? (
                <p className="mt-1 font-mono text-sm font-bold text-emerald-950">{editingLocked.nomor_surat}</p>
              ) : (
                <>
                  <input
                    type="text"
                    value={form.nomor_surat}
                    onChange={(e) => setForm({ ...form, nomor_surat: e.target.value })}
                    placeholder={`Contoh: 001/${form.kode_surat}.Kwarwil-${konfigurasi.kode_wilayah || 'JTG'}/${form.klasifikasi}/XII/${new Date().getFullYear()}`}
                    className="mt-2 w-full rounded-xl border border-emerald-300 bg-white px-3 py-2.5 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200"
                  />
                  <p className="mt-1.5 text-[11px] text-emerald-800">
                    Ketik nomor surat secara manual sesuai buku agenda resmi. Boleh dikosongkan jika disimpan sebagai <strong>Draft</strong>; <strong>wajib diisi</strong> saat menekan <strong>Terbitkan Resmi</strong>.
                  </p>
                </>
              )}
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
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Organisasi Terkait (Opsional — Pembaca Khusus)
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => switchOrgScopeMode('umum')}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      orgScopeMode === 'umum'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Globe className={`mt-0.5 h-4 w-4 shrink-0 ${orgScopeMode === 'umum' ? 'text-emerald-700' : 'text-slate-400'}`} />
                    <div>
                      <div className="text-xs font-bold">Umum / Lintas Organisasi</div>
                      <div className="text-[11px] text-slate-500">Tidak dikunci ke organisasi tertentu</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchOrgScopeMode('khusus')}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      orgScopeMode === 'khusus'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <CheckSquare className={`mt-0.5 h-4 w-4 shrink-0 ${orgScopeMode === 'khusus' ? 'text-emerald-700' : 'text-slate-400'}`} />
                    <div>
                      <div className="text-xs font-bold">
                        Khusus Kwarda / PTMA Terpilih (Ceklist)
                        {selectedOrgCodes.length > 0 && (
                          <span className="ml-1.5 rounded-full bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {selectedOrgCodes.length}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">Pilih 1 atau lebih pembaca khusus bersama</div>
                    </div>
                  </button>
                </div>

                {orgScopeMode === 'khusus' && (
                  <div className="mt-2.5 rounded-xl border border-emerald-200 bg-slate-50/90 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Ceklist Kwarda / PTMA Pembaca Khusus ({selectedOrgCodes.length} dipilih)
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const merged = Array.from(new Set([...selectedOrgCodes, ...filteredChecklistOrgs.map((o) => normalizeEsuratOrgCode(o.code))]));
                            syncSelectedOrgsToForm(merged);
                          }}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Pilih Semua{orgChecklistSearch || orgChecklistType !== 'all' ? ' (Hasil Filter)' : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const kwardaCodes = masterOrgs.filter((o) => o.type === 'Kwarda').map((o) => normalizeEsuratOrgCode(o.code));
                            syncSelectedOrgsToForm(Array.from(new Set([...selectedOrgCodes, ...kwardaCodes])));
                          }}
                          className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                        >
                          + Semua Kwarda
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ptmaCodes = masterOrgs.filter((o) => o.type === 'Qabilah PTMA').map((o) => normalizeEsuratOrgCode(o.code));
                            syncSelectedOrgsToForm(Array.from(new Set([...selectedOrgCodes, ...ptmaCodes])));
                          }}
                          className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                        >
                          + Semua PTMA
                        </button>
                        {selectedOrgCodes.length > 0 && (
                          <button
                            type="button"
                            onClick={() => syncSelectedOrgsToForm([])}
                            className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={orgChecklistSearch}
                          onChange={(e) => setOrgChecklistSearch(e.target.value)}
                          placeholder="Cari nama atau kode Kwarda / PTMA..."
                          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                        {(['all', 'Kwarda', 'Qabilah PTMA'] as const).map((tp) => (
                          <button
                            key={tp}
                            type="button"
                            onClick={() => setOrgChecklistType(tp)}
                            className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                              orgChecklistType === tp
                                ? 'bg-emerald-700 text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {tp === 'all' ? 'Semua' : tp === 'Kwarda' ? 'Kwarda' : 'PTMA'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedOrgCodes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 rounded-lg border border-emerald-200/80 bg-white p-2 max-h-24 overflow-y-auto">
                        {selectedOrgCodes.map((code) => {
                          const org = masterOrgByCode.get(code);
                          return (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900"
                            >
                              <span className="max-w-[200px] truncate">[{code}] {org?.name || `Organisasi [${code}]`}</span>
                              <button
                                type="button"
                                onClick={() => toggleOrgCode(code)}
                                className="rounded p-0.5 text-emerald-700 hover:bg-emerald-200/70 cursor-pointer"
                                title="Hapus dari pilihan"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid max-h-48 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                      {filteredChecklistOrgs.length === 0 ? (
                        <div className="col-span-full py-4 text-center text-xs text-slate-500">
                          Tidak ada Kwarda / PTMA yang sesuai pencarian.
                        </div>
                      ) : (
                        filteredChecklistOrgs.map((org) => {
                          const normCode = normalizeEsuratOrgCode(org.code);
                          const checked = selectedOrgCodes.includes(normCode);
                          return (
                            <label
                              key={org.code}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                                checked
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleOrgCode(normCode)}
                                  className="h-3.5 w-3.5 shrink-0 accent-emerald-700"
                                />
                                <span className="truncate">[{org.code}] {org.name}</span>
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  org.type === 'Qabilah PTMA'
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {org.type === 'Qabilah PTMA' ? 'PTMA' : 'Kwarda'}
                              </span>
                            </label>
                          );
                        })
                      )}
                    </div>

                    {selectedOrgCodes.length > 0 ? (
                      <p className="text-[11px] font-medium text-emerald-800">
                        {selectedOrgCodes.length === 1 ? (
                          <>
                            Hanya <strong>{resolveOrgDisplayNames(selectedOrgCodes)[0]}</strong> yang dapat melihat surat ini. Kwarda / PTMA lain tidak dapat melihatnya.
                          </>
                        ) : (
                          <>
                            Hanya <strong>{selectedOrgCodes.length} Kwarda / PTMA terpilih</strong> di atas yang dapat membaca surat ini secara khusus bersama-sama. Kwarda / PTMA lain tidak dapat melihatnya.
                          </>
                        )}
                      </p>
                    ) : (
                      <p className="text-[11px] text-amber-700">
                        Centang minimal 1 Kwarda / PTMA di atas agar surat hanya tampil untuk organisasi terpilih.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Tujuan Surat *</label><input type="text" value={form.tujuan} onChange={(e) => setForm({ ...form, tujuan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Perihal *</label><input type="text" value={form.perihal} onChange={(e) => setForm({ ...form, perihal: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div className="space-y-3">
              <EsuratPdfDriveField
                label="Dokumen Surat Keluar Final (Upload PDF ke Drive / Tautan Google Drive)"
                value={form.drive_url}
                fileName={form.drive_file_name}
                onChangeUrl={(url) => setForm((prev) => ({ ...prev, drive_url: url }))}
                onChangeFileName={(name) => setForm((prev) => ({ ...prev, drive_file_name: name }))}
                category="keluar"
                folderUrl={konfigurasi.folder_drive_keluar_url || konfigurasi.folder_drive_utama_url}
                folderLinkLabel="Buka Folder Keluar"
                prefixHint={form.nomor_surat || form.kode_surat}
                placeholder="https://drive.google.com/file/d/..."
                onNotify={onNotify}
                disabled={saving}
              />
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Nama File PDF</label>
                <input
                  type="text"
                  value={form.drive_file_name}
                  onChange={(e) => setForm({ ...form, drive_file_name: e.target.value })}
                  placeholder="Terisi otomatis setelah unggah PDF"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Ringkasan / Isi Pokok</label><textarea rows={2} value={form.ringkasan} onChange={(e) => setForm({ ...form, ringkasan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            <div><label className="mb-1 block text-xs font-semibold text-slate-700">Catatan Internal</label><textarea rows={2} value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
            {!editingLocked && (
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5">
                <label className="mb-1 block text-xs font-bold text-sky-900">Distribusi Otomatis Saat Diterbitkan</label>
                <select value={formDistOption} onChange={(e) => setFormDistOption(e.target.value as PublishDistOption)} className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm text-slate-800">
                  {orgScopeMode === 'khusus' && selectedOrgCodes.length > 0 ? (
                    <>
                      <option value="selected">
                        {selectedOrgCodes.length === 1
                          ? `Hanya ${resolveOrgDisplayNames(selectedOrgCodes)[0]}`
                          : `Hanya ${selectedOrgCodes.length} Kwarda / PTMA Terpilih`}
                      </option>
                      <option value="none">Jangan distribusikan dulu (Internal)</option>
                    </>
                  ) : (
                    <>
                      <option value="all">{ESURAT_TARGET_SCOPE_LABELS.all}</option>
                      <option value="kwarda">{ESURAT_TARGET_SCOPE_LABELS.kwarda}</option>
                      <option value="ptma">{ESURAT_TARGET_SCOPE_LABELS.ptma}</option>
                      <option value="none">Jangan distribusikan dulu (Internal)</option>
                    </>
                  )}
                </select>
                <p className="mt-1 text-[11px] text-sky-800">
                  {orgScopeMode === 'khusus' && selectedOrgCodes.length > 0
                    ? selectedOrgCodes.length === 1
                      ? 'Karena Organisasi Terkait dipilih, distribusi dikunci khusus untuk organisasi tersebut.'
                      : `Karena ${selectedOrgCodes.length} Organisasi Terkait dicentang, distribusi dikunci khusus agar hanya dapat dibaca bersama-sama oleh ${selectedOrgCodes.length} Kwarda / PTMA terpilih.`
                    : <>Saat Anda menekan <strong>Terbitkan Resmi</strong>, surat akan langsung dikirim ke dasbor tujuan lengkap dengan notifikasi belum dibaca.</>}
                </p>
              </div>
            )}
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
              <div className="sm:col-span-2">
                <p className="text-xs text-slate-500">Organisasi Terkait (Pembaca Khusus)</p>
                {(() => {
                  const codes = parseEsuratOrgCodes(detail.org_code_terkait);
                  if (codes.length === 0) {
                    return <p className="font-semibold text-slate-800">Umum / Lintas Organisasi</p>;
                  }
                  const names = resolveOrgDisplayNames(codes, detail.org_name_terkait);
                  if (codes.length === 1) {
                    return <p className="font-semibold text-emerald-800">[{codes[0]}] {names[0]}</p>;
                  }
                  return (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {codes.map((code, idx) => (
                        <span
                          key={code}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-900"
                        >
                          [{code}] {names[idx]}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
            {detail.ringkasan && <div><p className="text-xs font-semibold text-slate-500">Ringkasan</p><p className="mt-1 whitespace-pre-line text-slate-700">{detail.ringkasan}</p></div>}
            <div><p className="mb-1.5 text-xs font-semibold text-slate-500">Dokumen Surat</p><EsuratDriveLinks url={detail.drive_url} fileName={detail.drive_file_name} /></div>
            <div><p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Riwayat Surat</p><EsuratHistoryTimeline entries={detail.history} /></div>
          </div>
        </EsuratModalShell>
      )}

      {confirmPublish && (
        <EsuratModalShell title="Terbitkan Surat Resmi (Nomor Manual)" subtitle={confirmPublish.perihal} onClose={() => setConfirmPublish(null)} maxWidthClass="max-w-md">
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-600">
              Masukkan <strong>Nomor Surat Resmi</strong> secara manual sebelum menerbitkan draft ini. Setelah terbit, nomor resmi akan terkunci agar konsisten di seluruh dokumen distribusi.
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Nomor Surat Resmi *</label>
              <input
                type="text"
                autoFocus
                value={publishManualNomor}
                onChange={(e) => setPublishManualNomor(e.target.value)}
                placeholder={`Contoh: 002/${confirmPublish.kode_surat}.Kwarwil-${konfigurasi.kode_wilayah || 'JTG'}/${confirmPublish.klasifikasi}/XII/${confirmPublish.tahun}`}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Distribusi ke Dasbor Kwarda / PTMA</label>
              <select value={publishDistOption} onChange={(e) => setPublishDistOption(e.target.value as PublishDistOption)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800">
                {(() => {
                  const lockedCodes = parseEsuratOrgCodes(confirmPublish.org_code_terkait);
                  if (lockedCodes.length > 0) {
                    const lockedNames = resolveOrgDisplayNames(lockedCodes, confirmPublish.org_name_terkait);
                    return (
                      <>
                        <option value="selected">
                          {lockedCodes.length === 1
                            ? `Hanya ${lockedNames[0]}`
                            : `Hanya ${lockedCodes.length} Kwarda / PTMA Terpilih`}
                        </option>
                        <option value="none">Jangan distribusikan dulu (Internal)</option>
                      </>
                    );
                  }
                  return (
                    <>
                      <option value="all">{ESURAT_TARGET_SCOPE_LABELS.all}</option>
                      <option value="kwarda">{ESURAT_TARGET_SCOPE_LABELS.kwarda}</option>
                      <option value="ptma">{ESURAT_TARGET_SCOPE_LABELS.ptma}</option>
                      <option value="none">Jangan distribusikan dulu (Internal)</option>
                    </>
                  );
                })()}
              </select>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" disabled={busy} onClick={() => setConfirmPublish(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Batal</button>
              <button type="button" disabled={busy || !publishManualNomor.trim()} onClick={handlePublishDraft} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Send className="h-4 w-4" />{busy ? 'Menerbitkan...' : 'Terbitkan Resmi'}</button>
            </div>
          </div>
        </EsuratModalShell>
      )}
      {confirmArchive && <EsuratConfirmModal title="Arsipkan Surat Keluar?" message={`Surat resmi ${confirmArchive.nomor_surat} akan dipindahkan ke status Arsip dengan tetap mempertahankan nomor resminya.`} confirmLabel="Arsipkan" loading={busy} onConfirm={handleArchive} onCancel={() => setConfirmArchive(null)} />}
      {confirmDelete && (
        <EsuratConfirmModal
          title={confirmDelete.status === 'draft' ? 'Hapus Draft Surat?' : 'Hapus Surat Keluar?'}
          message={
            confirmDelete.status === 'draft'
              ? `Draft "${confirmDelete.perihal}" akan dihapus permanen dari sistem dan Spreadsheet.`
              : `Surat keluar resmi "${confirmDelete.nomor_surat || confirmDelete.perihal} — ${confirmDelete.perihal}" beserta riwayat distribusi terkait (jika ada) akan dihapus permanen.`
          }
          confirmLabel="Hapus Permanen"
          danger
          loading={busy}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
};
