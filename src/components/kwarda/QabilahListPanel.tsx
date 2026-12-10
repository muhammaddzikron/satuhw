import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Plus,
  School,
  Edit2,
  Trash2,
  Users,
  Save,
  X,
  AlertCircle,
  FileSpreadsheet,
  FileText,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Search,
  CheckSquare,
  Square,
  MinusSquare
} from 'lucide-react';
import { QabilahOrgItem, KwardaPtmaEntity } from '../../types';
import { kwardaPtmaService } from '../../services/kwardaPtmaService';
import {
  downloadQabilahTemplateExcel,
  exportQabilahToExcel,
  exportQabilahToPdf,
  parseAndValidateQabilahExcel,
  ParsedQabilahExcelResult
} from '../../utils/qabilahExcelUtils';

interface QabilahListPanelProps {
  org: KwardaPtmaEntity;
  canManage: boolean;
}

export const QabilahListPanel: React.FC<QabilahListPanelProps> = ({ org, canManage }) => {
  const [items, setItems] = useState<QabilahOrgItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<QabilahOrgItem | null>(null);

  // Search & Bulk Selection
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkDeleteProgress, setBulkDeleteProgress] = useState<{ done: number; total: number } | null>(null);

  // Form fields
  const [namaQabilah, setNamaQabilah] = useState('');
  const [jumlahAnggota, setJumlahAnggota] = useState<string>('0');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Single Delete modal
  const [itemToDelete, setItemToDelete] = useState<QabilahOrgItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Excel Import modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importResult, setImportResult] = useState<ParsedQabilahExcelResult | null>(null);
  const [importParseError, setImportParseError] = useState('');
  const [isParsingExcel, setIsParsingExcel] = useState(false);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [updateExistingOnImport, setUpdateExistingOnImport] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = async (forceRefresh = false, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await kwardaPtmaService.getQabilahByOrg(org.code, forceRefresh);
      setItems(data);
    } catch (err) {
      console.error('Failed to load qabilah list:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    setSearchQuery('');
    setSelectedIds(new Set());
    loadData(false, false);
    return kwardaPtmaService.subscribeToKwardaPtma((info) => {
      if (!info?.type || info.type === 'qabilah') {
        loadData(Boolean(info?.forceRefresh), true);
      }
    });
  }, [org.code]);

  // Keep selectedIds synced with existing items (prune deleted IDs automatically)
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validSet = new Set(items.map((item) => item.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validSet.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [items]);

  const totalAnggotaCount = items.reduce((sum, item) => sum + (Number(item.jumlahAnggota) || 0), 0);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => (item.namaQabilah || '').toLowerCase().includes(q));
  }, [items, searchQuery]);

  const filteredSelectedCount = useMemo(
    () => filteredItems.filter((item) => selectedIds.has(item.id)).length,
    [filteredItems, selectedIds]
  );

  const allFilteredSelected =
    filteredItems.length > 0 && filteredSelectedCount === filteredItems.length;
  const someFilteredSelected =
    filteredSelectedCount > 0 && filteredSelectedCount < filteredItems.length;
  const isAllItemsSelected = items.length > 0 && selectedIds.size === items.length;

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    if (filteredItems.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredItems.forEach((item) => next.delete(item.id));
      } else {
        filteredItems.forEach((item) => next.add(item.id));
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleConfirmBulkDelete = async () => {
    const idsToDelete: string[] = Array.from<string>(selectedIds);
    if (idsToDelete.length === 0 || isBulkDeleting) return;

    setIsBulkDeleting(true);
    setBulkDeleteProgress({ done: 0, total: idsToDelete.length });
    setActionError('');
    setActionSuccess('');

    try {
      const res = await kwardaPtmaService.deleteQabilahBatch(
        idsToDelete,
        org.code,
        (done, total) => setBulkDeleteProgress({ done, total })
      );
      setSelectedIds(new Set());
      setIsBulkDeleteModalOpen(false);
      setActionSuccess(
        `Berhasil menghapus ${res.deletedCount} data Qabilah dan tersinkron realtime ke Spreadsheet.`
      );
      await loadData(false, true);
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menghapus data Qabilah terpilih dari Spreadsheet.');
      await loadData(false, true);
    } finally {
      setIsBulkDeleting(false);
      setBulkDeleteProgress(null);
    }
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setNamaQabilah('');
    setJumlahAnggota('0');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: QabilahOrgItem) => {
    setEditingItem(item);
    setNamaQabilah(item.namaQabilah);
    setJumlahAnggota(String(item.jumlahAnggota ?? 0));
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenImportModal = () => {
    setImportFileName('');
    setImportResult(null);
    setImportParseError('');
    setUpdateExistingOnImport(false);
    setIsImportModalOpen(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCloseImportModal = () => {
    if (isImportingExcel) return;
    setIsImportModalOpen(false);
  };

  const handleDownloadTemplate = () => {
    downloadQabilahTemplateExcel(org.name);
  };

  const handleExportPdf = () => {
    if (items.length === 0) return;
    exportQabilahToPdf(items, org.name);
  };

  const handleExportExcel = () => {
    if (items.length === 0) return;
    exportQabilahToExcel(items, org.name);
  };

  const handleExcelFileSelected = async (file?: File | null) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls') && !lowerName.endsWith('.csv')) {
      setImportParseError('Format file harus berupa Excel (.xlsx, .xls) atau CSV (.csv).');
      setImportResult(null);
      setImportFileName(file.name);
      return;
    }

    setIsParsingExcel(true);
    setImportParseError('');
    setImportFileName(file.name);

    try {
      const parsed = await parseAndValidateQabilahExcel(file, items);
      setImportResult(parsed);
    } catch (err: any) {
      console.error('Excel parse error:', err);
      setImportParseError(
        err?.message || 'Gagal membaca file Excel. Pastikan file tidak rusak dan sesuai Master Template.'
      );
      setImportResult(null);
    } finally {
      setIsParsingExcel(false);
    }
  };

  const rowsReadyToImport = importResult
    ? importResult.validRows.filter((row) => (row.existingId ? updateExistingOnImport : true))
    : [];
  const newRowsCount = importResult
    ? importResult.validRows.filter((row) => !row.existingId).length
    : 0;
  const existingMatchCount = importResult
    ? importResult.validRows.filter((row) => Boolean(row.existingId)).length
    : 0;
  const importTotalAnggotaPreview = rowsReadyToImport.reduce(
    (sum, r) => sum + (Number(r.jumlahAnggota) || 0),
    0
  );

  const handleConfirmExcelImport = async () => {
    if (rowsReadyToImport.length === 0 || isImportingExcel) return;
    setIsImportingExcel(true);
    setImportParseError('');
    setActionError('');

    try {
      const nowTs = Date.now();
      const payload: QabilahOrgItem[] = rowsReadyToImport.map((row, idx) => ({
        id: row.existingId ? row.existingId : `qab-${org.code}-${nowTs}-${idx}`,
        orgCode: org.code,
        namaQabilah: row.namaQabilah,
        jumlahAnggota: row.jumlahAnggota
      }));

      await kwardaPtmaService.saveQabilahBatch(org.code, payload);
      await loadData(false, true);

      const createdCount = rowsReadyToImport.filter((r) => !r.existingId).length;
      const updatedCount = rowsReadyToImport.filter((r) => Boolean(r.existingId)).length;
      const parts: string[] = [];
      if (createdCount > 0) parts.push(`${createdCount} Qabilah baru ditambahkan`);
      if (updatedCount > 0) parts.push(`${updatedCount} Qabilah diperbarui`);

      setActionSuccess(
        `Import Excel berhasil: ${parts.join(' dan ')} (total ${importTotalAnggotaPreview.toLocaleString('id-ID')} anggota) dan tersinkron ke Spreadsheet.`
      );
      setIsImportModalOpen(false);
    } catch (err: any) {
      setImportParseError(
        err?.message || 'Gagal menyimpan data hasil import Excel ke Spreadsheet.'
      );
    } finally {
      setIsImportingExcel(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalNama = namaQabilah.trim();
    const parsedAnggota = parseInt(jumlahAnggota, 10);

    if (!finalNama) {
      setFormError('Nama Qabilah wajib diisi');
      return;
    }
    if (isNaN(parsedAnggota) || parsedAnggota < 0) {
      setFormError('Jumlah Anggota harus berupa angka valid (minimal 0)');
      return;
    }

    setIsSaving(true);
    setFormError('');

    try {
      const itemToSave: QabilahOrgItem = {
        id: editingItem ? editingItem.id : `qab-${org.code}-${Date.now()}`,
        orgCode: org.code,
        namaQabilah: finalNama,
        jumlahAnggota: parsedAnggota
      };

      await kwardaPtmaService.saveQabilah(itemToSave);
      setActionError('');
      setActionSuccess('');
      setIsModalOpen(false);
      await loadData(false, true);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan data Qabilah ke Spreadsheet');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete || isDeleting) return;
    setIsDeleting(true);
    setActionError('');
    try {
      await kwardaPtmaService.deleteQabilah(itemToDelete.id, org.code);
      setSelectedIds((prev) => {
        if (!prev.has(itemToDelete.id)) return prev;
        const next = new Set(prev);
        next.delete(itemToDelete.id);
        return next;
      });
      setItemToDelete(null);
      await loadData(false, true);
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menghapus data Qabilah dari Spreadsheet');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Banner Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-gradient-to-br from-emerald-500 to-teal-700 text-white p-4 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-100 uppercase tracking-wider">Total Qabilah</span>
            <School size={20} className="text-emerald-200" />
          </div>
          <p className="text-2xl font-black mt-2 tracking-tight">
            {items.length} <span className="text-xs font-normal text-emerald-100">Qabilah</span>
          </p>
        </div>

        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-4 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-100 uppercase tracking-wider">Total Anggota Terdaftar</span>
            <Users size={20} className="text-blue-200" />
          </div>
          <p className="text-2xl font-black mt-2 tracking-tight">
            {totalAnggotaCount.toLocaleString('id-ID')}{' '}
            <span className="text-xs font-normal text-blue-100">Anggota</span>
          </p>
        </div>
      </div>

      {/* Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div>
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <School className="text-emerald-600" size={20} />
            Daftar Qabilah di {org.name}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Pangkalan satuan qabilah (SD/MI, SMP/MTs, SMA/SMK/MA, Ponpes, Ranting) di bawah naungan Kwarda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={items.length === 0}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold active:scale-95 transition-all cursor-pointer touch-manipulation disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100"
            title={
              items.length === 0
                ? 'Belum ada data Qabilah untuk dieksport ke PDF'
                : 'Eksport daftar Qabilah ke format PDF'
            }
          >
            <FileText size={15} />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={items.length === 0}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs font-bold active:scale-95 transition-all cursor-pointer touch-manipulation disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100"
            title={
              items.length === 0
                ? 'Belum ada data Qabilah untuk dieksport ke Excel'
                : 'Eksport daftar Qabilah ke format Excel (.xlsx)'
            }
          >
            <FileSpreadsheet size={15} />
            <span>Export Excel</span>
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold active:scale-95 transition-all cursor-pointer touch-manipulation"
                title="Download Master Template Excel (.xlsx)"
              >
                <Download size={15} />
                <span>Template Excel</span>
              </button>
              <button
                type="button"
                onClick={handleOpenImportModal}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer touch-manipulation"
              >
                <FileSpreadsheet size={15} />
                <span>Import Excel</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer touch-manipulation"
              >
                <Plus size={16} />
                <span>Tambah Qabilah</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Bulk Select Toolbar */}
      {!loading && items.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-gray-100 shadow-2xs">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama qabilah atau sekolah..."
              className="w-full pl-10 pr-9 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none transition-all text-gray-800 placeholder:text-gray-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 cursor-pointer"
                title="Hapus pencarian"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Right Controls: Search count + Select All + Bulk Delete */}
          <div className="flex flex-wrap items-center justify-between md:justify-end gap-2">
            {searchQuery.trim() && (
              <span className="text-[11px] font-medium text-gray-500 px-1">
                Menampilkan <strong className="text-gray-800">{filteredItems.length}</strong> dari{' '}
                {items.length} Qabilah
              </span>
            )}

            {canManage && (
              <>
                <button
                  type="button"
                  onClick={handleToggleSelectAllVisible}
                  disabled={filteredItems.length === 0}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    allFilteredSelected
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : someFilteredSelected
                        ? 'bg-blue-50 border-blue-200 text-blue-800'
                        : 'bg-gray-50 hover:bg-gray-100 border-gray-200 text-gray-700'
                  }`}
                >
                  {allFilteredSelected ? (
                    <CheckSquare size={15} className="text-emerald-600" />
                  ) : someFilteredSelected ? (
                    <MinusSquare size={15} className="text-blue-600" />
                  ) : (
                    <Square size={15} className="text-gray-400" />
                  )}
                  <span>
                    {searchQuery.trim()
                      ? `Ceklist Semua Hasil (${filteredItems.length})`
                      : `Ceklist Semua (${items.length})`}
                  </span>
                </button>

                {selectedIds.size > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsBulkDeleteModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
                    >
                      <Trash2 size={14} />
                      <span>
                        {isAllItemsSelected
                          ? `Hapus Semua (${selectedIds.size})`
                          : `Hapus Terpilih (${selectedIds.size})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="px-2.5 py-2 text-xs font-bold text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
            <span className="font-medium">{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess('')}
            className="p-1 hover:bg-emerald-100 rounded-lg cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="p-1 hover:bg-rose-100 rounded-lg cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-2">
          <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium">Memuat data qabilah...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-200 p-8">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3">
            <School size={24} />
          </div>
          <h4 className="text-sm font-bold text-gray-800">Belum Ada Data Qabilah</h4>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Daftar qabilah untuk {org.name} belum tercatat. Anda dapat menambahkan satu per satu atau import sekaligus menggunakan file Excel.
          </p>
          {canManage && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Plus size={16} />
                Tambah Qabilah Pertama
              </button>
              <button
                type="button"
                onClick={handleOpenImportModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <FileSpreadsheet size={16} />
                Import Excel
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <Download size={15} />
                Download Template
              </button>
            </div>
          )}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-gray-200 p-6">
          <div className="w-11 h-11 bg-gray-50 text-gray-400 rounded-full flex items-center justify-center mx-auto mb-2.5">
            <Search size={20} />
          </div>
          <h4 className="text-sm font-bold text-gray-800">Qabilah Tidak Ditemukan</h4>
          <p className="text-xs text-gray-500 mt-1 mb-3">
            Tidak ada qabilah atau sekolah yang cocok dengan kata kunci <strong>"{searchQuery}"</strong>.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            <X size={14} />
            Reset Pencarian
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredItems.map((item) => {
            const originalIndex = items.findIndex((x) => x.id === item.id);
            const isSelected = selectedIds.has(item.id);

            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-2.5 p-3.5 rounded-2xl border shadow-2xs transition-all ${
                  isSelected
                    ? 'bg-rose-50/40 border-rose-300 ring-1 ring-rose-200'
                    : 'bg-white border-gray-100 hover:border-emerald-200 hover:shadow-xs'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => toggleSelectItem(item.id)}
                      className="p-0.5 text-gray-400 hover:text-emerald-600 transition-colors cursor-pointer shrink-0"
                      aria-label={`Pilih ${item.namaQabilah}`}
                      title={isSelected ? 'Batalkan pilihan' : 'Pilih untuk hapus massal'}
                    >
                      {isSelected ? (
                        <CheckSquare size={18} className="text-rose-600" />
                      ) : (
                        <Square size={18} className="text-gray-300 hover:text-emerald-500" />
                      )}
                    </button>
                  )}

                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-xs font-black shrink-0">
                    {originalIndex + 1}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4
                      className="text-xs sm:text-[13px] font-bold text-gray-900 truncate"
                      title={item.namaQabilah}
                    >
                      {item.namaQabilah}
                    </h4>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 text-[11px] font-bold rounded-lg border border-blue-100/60">
                        <Users size={11} />
                        {Number(item.jumlahAnggota || 0).toLocaleString('id-ID')} Anggota
                      </span>
                    </div>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(item)}
                      className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors cursor-pointer"
                      title="Edit Qabilah"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setItemToDelete(item)}
                      className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                      title="Hapus Qabilah"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {isBulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-100 space-y-4 text-center">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <Trash2 size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">
                {isAllItemsSelected
                  ? `Hapus Semua (${selectedIds.size}) Data Qabilah?`
                  : `Hapus ${selectedIds.size} Data Qabilah Terpilih?`}
              </h3>
              <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                Seluruh <strong>{selectedIds.size}</strong> data Qabilah yang dicentang pada{' '}
                <strong>{org.name}</strong> akan dihapus permanen dan langsung disinkronkan dengan Google Spreadsheet.
              </p>
            </div>

            {isBulkDeleting && bulkDeleteProgress && (
              <div className="space-y-1.5 text-left bg-rose-50/70 border border-rose-100 p-3 rounded-xl">
                <div className="flex items-center justify-between text-[11px] font-bold text-rose-800">
                  <span>Menghapus & menyinkronkan Spreadsheet...</span>
                  <span>
                    {bulkDeleteProgress.done} / {bulkDeleteProgress.total}
                  </span>
                </div>
                <div className="w-full h-2 bg-rose-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rose-600 rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.max(
                        8,
                        Math.round((bulkDeleteProgress.done / Math.max(1, bulkDeleteProgress.total)) * 100)
                      )}%`
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setIsBulkDeleteModalOpen(false)}
                className="px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={handleConfirmBulkDelete}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isBulkDeleting ? 'Menghapus...' : `Ya, Hapus ${selectedIds.size} Data`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Excel Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl shadow-2xl border border-gray-100 overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileSpreadsheet size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Import Excel Data Qabilah</h3>
                  <p className="text-[11px] text-gray-500">{org.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseImportModal}
                disabled={isImportingExcel}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 cursor-pointer disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {/* Step 1: Master Template Box */}
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-emerald-900">
                    1. Unduh Master Template Excel (.xlsx)
                  </p>
                  <p className="text-[11px] text-emerald-800/85 leading-relaxed">
                    Format kolom: <strong>No</strong>, <strong>Nama Qabilah / Sekolah</strong>, dan{' '}
                    <strong>Jumlah Anggota Pandu HW</strong>. Sudah dilengkapi contoh dan panduan pengisian.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  <Download size={14} />
                  Download Template
                </button>
              </div>

              {/* Step 2: File Upload Dropzone */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-2">
                  2. Pilih File Excel Data Qabilah (.xlsx / .xls / .csv)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => handleExcelFileSelected(e.target.files?.[0])}
                  className="hidden"
                />
                <div
                  onClick={() => !isParsingExcel && !isImportingExcel && fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isParsingExcel && !isImportingExcel) {
                      handleExcelFileSelected(e.dataTransfer.files?.[0]);
                    }
                  }}
                  className="border-2 border-dashed border-gray-200 hover:border-blue-400 hover:bg-blue-50/30 rounded-2xl p-6 text-center transition-all cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-2.5">
                    <Upload size={20} />
                  </div>
                  {isParsingExcel ? (
                    <p className="text-xs font-bold text-blue-700">Membaca dan memvalidasi file Excel...</p>
                  ) : importFileName ? (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-gray-900">{importFileName}</p>
                      <p className="text-[11px] text-blue-600 font-medium">
                        Klik atau seret file lain untuk mengganti
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-gray-800">
                        Klik untuk memilih file Excel atau seret file ke sini
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Mendukung format .xlsx, .xls, dan .csv
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {importParseError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{importParseError}</span>
                </div>
              )}

              {/* Step 3: Preview & Validation Summary */}
              {importResult && (
                <div className="space-y-3">
                  {/* Summary Pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                      <p className="text-[10px] font-bold text-emerald-700 uppercase">Data Baru</p>
                      <p className="text-base font-black text-emerald-900">{newRowsCount}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                      <p className="text-[10px] font-bold text-amber-700 uppercase">Sudah Ada</p>
                      <p className="text-base font-black text-amber-900">{existingMatchCount}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                      <p className="text-[10px] font-bold text-blue-700 uppercase">Siap Diimport</p>
                      <p className="text-base font-black text-blue-900">{rowsReadyToImport.length}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                      <p className="text-[10px] font-bold text-rose-700 uppercase">Error / Duplikat</p>
                      <p className="text-base font-black text-rose-900">
                        {importResult.errors.length + importResult.duplicatesInFile.length}
                      </p>
                    </div>
                  </div>

                  {/* Option for existing matches */}
                  {existingMatchCount > 0 && (
                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={updateExistingOnImport}
                        onChange={(e) => setUpdateExistingOnImport(e.target.checked)}
                        className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                      />
                      <span className="text-xs text-amber-900 leading-relaxed">
                        Ditemukan <strong>{existingMatchCount}</strong> Qabilah dengan nama yang sudah tercatat di{' '}
                        {org.name}. Centang untuk <strong>memperbarui jumlah anggotanya</strong>, atau biarkan tidak
                        dicentang untuk melewatinya.
                      </span>
                    </label>
                  )}

                  {/* Row Errors & File Duplicates */}
                  {(importResult.errors.length > 0 || importResult.duplicatesInFile.length > 0) && (
                    <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200 space-y-1.5 max-h-32 overflow-y-auto">
                      <p className="text-[11px] font-bold text-rose-800 flex items-center gap-1.5">
                        <AlertTriangle size={14} />
                        Catatan Validasi (baris bermasalah akan dilewati otomatis):
                      </p>
                      {importResult.errors.map((err, i) => (
                        <p key={`err-${i}`} className="text-[11px] text-rose-700">
                          • {err.rowNumber > 0 ? `Baris ${err.rowNumber}: ` : ''}
                          {err.message}
                        </p>
                      ))}
                      {importResult.duplicatesInFile.map((dup, i) => (
                        <p key={`dup-${i}`} className="text-[11px] text-amber-800">
                          • Baris {dup.rowNumber}: {dup.message}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Preview Table */}
                  {importResult.validRows.length > 0 && (
                    <div className="border border-gray-200 rounded-2xl overflow-hidden">
                      <div className="bg-gray-50 px-3.5 py-2 border-b border-gray-200 flex items-center justify-between text-[11px] font-bold text-gray-700">
                        <span>Preview Data ({importResult.validRows.length} baris valid)</span>
                        <span className="text-blue-700">
                          Total Anggota Diimport: {importTotalAnggotaPreview.toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="max-h-56 overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-gray-50/80 sticky top-0 text-[10px] uppercase tracking-wider text-gray-500 border-b border-gray-200">
                            <tr>
                              <th className="py-2 px-3 w-12">No</th>
                              <th className="py-2 px-3">Nama Qabilah / Sekolah</th>
                              <th className="py-2 px-3 text-right whitespace-nowrap">Anggota HW</th>
                              <th className="py-2 px-3 text-center whitespace-nowrap">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {importResult.validRows.map((row, idx) => {
                              const willSkip = Boolean(row.existingId) && !updateExistingOnImport;
                              return (
                                <tr
                                  key={`${row.rowNumber}-${idx}`}
                                  className={willSkip ? 'bg-gray-50/60 text-gray-400' : 'bg-white'}
                                >
                                  <td className="py-2 px-3 font-medium">{idx + 1}</td>
                                  <td className="py-2 px-3 font-semibold text-gray-900">
                                    <span className={willSkip ? 'line-through text-gray-400' : ''}>
                                      {row.namaQabilah}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-right font-bold tabular-nums">
                                    {row.jumlahAnggota.toLocaleString('id-ID')}
                                  </td>
                                  <td className="py-2 px-3 text-center">
                                    {!row.existingId ? (
                                      <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                        Baru
                                      </span>
                                    ) : updateExistingOnImport ? (
                                      <span className="inline-block px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold">
                                        Update ({row.existingAnggota ?? 0} → {row.jumlahAnggota})
                                      </span>
                                    ) : (
                                      <span className="inline-block px-2 py-0.5 rounded-md bg-gray-100 text-gray-500 text-[10px] font-bold">
                                        Dilewati
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-gray-100 bg-gray-50/60 shrink-0">
              <button
                type="button"
                onClick={handleCloseImportModal}
                disabled={isImportingExcel}
                className="px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-200/70 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmExcelImport}
                disabled={rowsReadyToImport.length === 0 || isImportingExcel || isParsingExcel}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Upload size={15} />
                <span>
                  {isImportingExcel
                    ? 'Menyimpan ke Spreadsheet...'
                    : `Import ${rowsReadyToImport.length} Data Qabilah`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <School className="text-emerald-600" size={20} />
                {editingItem ? 'Edit Data Qabilah' : 'Tambah Qabilah Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Nama Qabilah / Sekolah <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={namaQabilah}
                  onChange={(e) => setNamaQabilah(e.target.value)}
                  placeholder="Contoh: Qabilah SMA Muhammadiyah 1 Klaten"
                  className="w-full px-3.5 py-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none transition-all"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Jumlah Anggota Pandu HW <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    value={jumlahAnggota}
                    onChange={(e) => setJumlahAnggota(e.target.value)}
                    placeholder="0"
                    className="w-full pl-3.5 pr-14 py-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none transition-all font-bold text-gray-800"
                  />
                  <span className="absolute right-3.5 top-2.5 text-xs font-medium text-gray-400">
                    Orang
                  </span>
                </div>
                <p className="text-[10px] text-gray-500 mt-1">
                  Masukkan estimasi total anggota aktif di qabilah ini.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <Save size={16} />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Qabilah'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Delete Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-100 space-y-4 text-center">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <Trash2 size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">Hapus Qabilah?</h3>
              <p className="text-xs text-gray-500 mt-1">
                Apakah Anda yakin ingin menghapus <strong>{itemToDelete.namaQabilah}</strong>?
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
