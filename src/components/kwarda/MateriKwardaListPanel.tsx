import React, { useState, useEffect, useMemo } from 'react';
import { 
  Plus, 
  FolderOpen, 
  Edit2, 
  Trash2, 
  ExternalLink, 
  FileText, 
  Save, 
  X, 
  AlertCircle, 
  Link as LinkIcon,
  CheckCircle2,
  Search,
  Copy,
  Check,
  BookOpen,
  Sparkles,
  Globe2,
  Building2,
  Filter,
  Clock,
  XCircle
} from 'lucide-react';
import { MateriOrgItem, KwardaPtmaEntity } from '../../types';
import { kwardaPtmaService } from '../../services/kwardaPtmaService';
import { 
  SUGGESTED_KATEGORI_MATERI, 
  isValidProposalUrl, 
  getKwardaPtmaByCode, 
  getKwardaPtmaMasterList 
} from '../../utils/kwardaPtmaUtils';
import { formatDate } from '../../lib/utils';

interface MateriKwardaListPanelProps {
  org: KwardaPtmaEntity;
  canManage: boolean;
}

export const MateriKwardaListPanel: React.FC<MateriKwardaListPanelProps> = ({ org, canManage }) => {
  const [allItems, setAllItems] = useState<MateriOrgItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MateriOrgItem | null>(null);

  // Scope filter: 'all' (semua kwarda se-jateng) vs 'org' (kwarda ini saja)
  const [scopeFilter, setScopeFilter] = useState<'all' | 'org'>('all');
  const [selectedOrgFilter, setSelectedOrgFilter] = useState<string>('ALL');

  // Search & Category Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKategoriFilter, setSelectedKategoriFilter] = useState('Semua');

  // Form fields
  const [namaMateri, setNamaMateri] = useState('');
  const [selectedKategori, setSelectedKategori] = useState('');
  const [customKategori, setCustomKategori] = useState('');
  const [linkDrive, setLinkDrive] = useState('');
  const [pemateri, setPemateri] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Delete confirmation
  const [itemToDelete, setItemToDelete] = useState<MateriOrgItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [submitNotice, setSubmitNotice] = useState('');

  // Copy feedback state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const masterList = useMemo(() => getKwardaPtmaMasterList(), []);

  const loadData = async (forceRefresh = false, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await kwardaPtmaService.getAllMateri(forceRefresh);
      setAllItems(data);
    } catch (err) {
      console.error('Failed to load materi kwarda:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false, false);
    return kwardaPtmaService.subscribeToKwardaPtma((info) => {
      if (!info?.type || info.type === 'materi') {
        loadData(Boolean(info?.forceRefresh), true);
      }
    });
  }, [org.code]);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setNamaMateri('');
    setSelectedKategori(SUGGESTED_KATEGORI_MATERI[0] || 'Kepanduan HW');
    setCustomKategori('');
    setLinkDrive('');
    setPemateri('');
    setKeterangan('');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: MateriOrgItem) => {
    setEditingItem(item);
    setNamaMateri(item.namaMateri);
    if (item.kategoriMateri && SUGGESTED_KATEGORI_MATERI.includes(item.kategoriMateri)) {
      setSelectedKategori(item.kategoriMateri);
      setCustomKategori('');
    } else if (item.kategoriMateri) {
      setSelectedKategori('__custom__');
      setCustomKategori(item.kategoriMateri);
    } else {
      setSelectedKategori(SUGGESTED_KATEGORI_MATERI[0] || 'Kepanduan HW');
      setCustomKategori('');
    }
    setLinkDrive(item.linkDrive || '');
    setPemateri(item.pemateri || '');
    setKeterangan(item.keterangan || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaMateri.trim()) {
      setFormError('Nama Materi wajib diisi');
      return;
    }

    if (!linkDrive.trim()) {
      setFormError('Link Google Drive wajib diisi');
      return;
    }

    if (!isValidProposalUrl(linkDrive)) {
      setFormError('Link Google Drive harus diawali dengan http:// atau https:// yang valid');
      return;
    }

    const finalKategori = selectedKategori === '__custom__' 
      ? (customKategori.trim() || 'Lainnya') 
      : (selectedKategori.trim() || 'Kepanduan HW');

    setIsSaving(true);
    setFormError('');

    try {
      const payload: MateriOrgItem = {
        id: editingItem ? editingItem.id : '',
        orgCode: editingItem ? editingItem.orgCode : org.code,
        namaMateri: namaMateri.trim(),
        kategoriMateri: finalKategori,
        linkDrive: linkDrive.trim(),
        pemateri: pemateri.trim() || undefined,
        keterangan: keterangan.trim() || undefined,
        approvalStatus: 'pending',
        approvedAt: '',
        approvedBy: '',
        rejectionNote: '',
        createdAt: editingItem?.createdAt
      };

      await kwardaPtmaService.addOrUpdateMateri(payload);
      setActionError('');
      setSubmitNotice(
        editingItem
          ? 'Perubahan materi tersimpan di Spreadsheet dan masuk antrean verifikasi Admin sebelum ditayangkan kembali.'
          : 'Materi berhasil dikirim ke Spreadsheet dan berstatus Menunggu Approval Admin. Materi akan otomatis tayang setelah disetujui melalui Dasbor Admin.'
      );
      setIsModalOpen(false);
      await loadData(false, true);
    } catch (err: any) {
      console.error('Failed to save materi:', err);
      setFormError(err?.message || 'Gagal menyimpan materi ke Spreadsheet. Silakan coba lagi.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete || isDeleting) return;
    setIsDeleting(true);
    setActionError('');
    try {
      await kwardaPtmaService.deleteMateri(itemToDelete.id, itemToDelete.orgCode || org.code);
      setItemToDelete(null);
      await loadData(false, true);
    } catch (err: any) {
      console.error('Failed to delete materi:', err);
      setActionError(err?.message || 'Gagal menghapus materi dari Spreadsheet.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyLink = (id: string, url: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  // Only show approved materials globally; owning Kwarda/PTMA can also see its own pending/rejected submissions
  const visibleItems = useMemo(() => {
    const normOrgCode = (org.code || '').padStart(2, '0');
    return allItems.filter((item) => {
      const status = item.approvalStatus || 'approved';
      if (status === 'approved') return true;
      const itemOrgNorm = (item.orgCode || '').padStart(2, '0');
      return canManage && itemOrgNorm === normOrgCode;
    });
  }, [allItems, canManage, org.code]);

  // Filtered items based on scope, org dropdown, category, and search query
  const filteredItems = useMemo(() => {
    const normOrgCode = (org.code || '').padStart(2, '0');

    return visibleItems.filter(item => {
      const itemOrgNorm = (item.orgCode || '').padStart(2, '0');

      // 1. Scope filter
      if (scopeFilter === 'org') {
        if (itemOrgNorm !== normOrgCode) return false;
      } else if (selectedOrgFilter !== 'ALL') {
        if (itemOrgNorm !== selectedOrgFilter) return false;
      }

      // 2. Kategori filter
      if (selectedKategoriFilter !== 'Semua') {
        if (item.kategoriMateri !== selectedKategoriFilter) return false;
      }

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const originEnt = getKwardaPtmaByCode(item.orgCode);
        const originName = (originEnt?.name || '').toLowerCase();
        const matchName = item.namaMateri.toLowerCase().includes(q);
        const matchKategori = (item.kategoriMateri || '').toLowerCase().includes(q);
        const matchPemateri = (item.pemateri || '').toLowerCase().includes(q);
        const matchKet = (item.keterangan || '').toLowerCase().includes(q);
        const matchOrigin = originName.includes(q) || (item.orgCode || '').includes(q);
        return matchName || matchKategori || matchPemateri || matchKet || matchOrigin;
      }

      return true;
    });
  }, [visibleItems, scopeFilter, selectedOrgFilter, selectedKategoriFilter, searchQuery, org.code]);

  // Unique categories for filter pills
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    visibleItems.forEach(i => {
      if (i.kategoriMateri) set.add(i.kategoriMateri);
    });
    return Array.from<string>(set);
  }, [visibleItems]);

  // Counts
  const ownOrgCount = useMemo(() => {
    const normCode = (org.code || '').padStart(2, '0');
    return visibleItems.filter(i => (i.orgCode || '').padStart(2, '0') === normCode).length;
  }, [visibleItems, org.code]);

  const ownPendingCount = useMemo(() => {
    if (!canManage) return 0;
    const normCode = (org.code || '').padStart(2, '0');
    return visibleItems.filter(
      (i) => (i.orgCode || '').padStart(2, '0') === normCode && i.approvalStatus === 'pending'
    ).length;
  }, [visibleItems, canManage, org.code]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Action */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <BookOpen size={20} />
            </span>
            <h3 className="text-base font-bold text-gray-900">
              Bank Materi & Arsip Google Drive (Role Kwarda)
            </h3>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Repositori materi resmi, modul kepanduan, dan arsip berkas Google Drive yang dapat diakses oleh seluruh pemegang akun Role Kwarda / Qabilah PTMA se-Jawa Tengah.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-2xl shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Plus size={16} />
            <span>Tambah Materi Baru</span>
          </button>
        )}
      </div>

      {submitNotice && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Clock size={16} className="shrink-0 mt-0.5 text-amber-600" />
            <span className="leading-relaxed">{submitNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitNotice('')}
            className="p-1 hover:bg-amber-100 rounded-lg cursor-pointer shrink-0"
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
          <button type="button" onClick={() => setActionError('')} className="p-1 hover:bg-rose-100 rounded-lg cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Scope Selector Bar (Semua Kwarda vs Kwarda Ini) */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-gray-100/80 rounded-2xl border border-gray-200/80 w-fit">
        <button
          type="button"
          onClick={() => {
            setScopeFilter('all');
            setSelectedOrgFilter('ALL');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            scopeFilter === 'all'
              ? 'bg-white text-gray-900 shadow-xs'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Globe2 size={15} className={scopeFilter === 'all' ? 'text-emerald-600' : 'text-gray-400'} />
          <span>Semua Materi Kwarda se-Jateng</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
            scopeFilter === 'all' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
          }`}>
            {visibleItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setScopeFilter('org');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            scopeFilter === 'org'
              ? 'bg-white text-gray-900 shadow-xs'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Building2 size={15} className={scopeFilter === 'org' ? 'text-emerald-600' : 'text-gray-400'} />
          <span>Materi Khusus {org.name}</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
            scopeFilter === 'org' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
          }`}>
            {ownOrgCount}
          </span>
          {ownPendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200">
              {ownPendingCount} Pending
            </span>
          )}
        </button>
      </div>

      {/* Search & Category Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-3">
          {/* Search box */}
          <div className="relative flex-1 w-full">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Cari materi, kategori, pemateri, atau asal kwarda..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-gray-50/80 border border-gray-200 rounded-xl text-xs text-gray-900 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Org selector dropdown when in 'all' scope */}
          {scopeFilter === 'all' && (
            <div className="w-full md:w-64 shrink-0">
              <select
                value={selectedOrgFilter}
                onChange={(e) => setSelectedOrgFilter(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
              >
                <option value="ALL">Semua Kwarda & Qabilah PTMA</option>
                {masterList.map(item => (
                  <option key={item.code} value={item.code}>
                    {item.code}. {item.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="text-xs font-bold text-gray-500 whitespace-nowrap self-end md:self-auto">
            Menampilkan: <span className="text-emerald-700 font-black">{filteredItems.length}</span> materi
          </div>
        </div>

        {/* Category Pills */}
        {availableCategories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 no-scrollbar text-xs">
            <button
              type="button"
              onClick={() => setSelectedKategoriFilter('Semua')}
              className={`px-3 py-1 rounded-lg font-bold transition-all shrink-0 cursor-pointer ${
                selectedKategoriFilter === 'Semua'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Semua Kategori
            </button>
            {availableCategories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedKategoriFilter(cat)}
                className={`px-3 py-1 rounded-lg font-bold transition-all shrink-0 cursor-pointer ${
                  selectedKategoriFilter === cat
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="bg-white p-12 rounded-3xl border border-gray-100 shadow-xs text-center">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-gray-500">Memuat berkas materi...</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-gray-100 shadow-xs text-center space-y-3">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <FolderOpen size={28} />
          </div>
          <div className="max-w-md mx-auto">
            <h4 className="text-sm font-bold text-gray-900">
              {searchQuery || selectedKategoriFilter !== 'Semua' || selectedOrgFilter !== 'ALL'
                ? 'Tidak Ada Materi Yang Cocok' 
                : 'Belum Ada Berkas Materi'}
            </h4>
            <p className="text-xs text-gray-500 mt-1">
              {searchQuery || selectedKategoriFilter !== 'Semua' || selectedOrgFilter !== 'ALL'
                ? 'Coba gunakan kata kunci pencarian lain atau sesuaikan filter asal Kwarda / kategori.'
                : `Belum ada materi atau arsip Google Drive yang diunggah.`}
            </p>
          </div>
          {canManage && !searchQuery && selectedKategoriFilter === 'Semua' && (
            <div className="pt-2">
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>Tambah Materi Pertama</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-12 text-center">No</th>
                  <th className="py-3.5 px-4">Nama Materi & Keterangan</th>
                  <th className="py-3.5 px-4 w-44">Kwarda / Qabilah Asal</th>
                  <th className="py-3.5 px-4 w-36">Kategori</th>
                  <th className="py-3.5 px-4 w-52">Link Google Drive</th>
                  <th className="py-3.5 px-4 w-28">Tanggal</th>
                  <th className="py-3.5 px-4 w-24 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {filteredItems.map((item, index) => {
                  const originEntity = getKwardaPtmaByCode(item.orgCode);
                  const originName = originEntity ? originEntity.name : `Kwarda/PTMA (${item.orgCode})`;
                  const isOwnOrg = (item.orgCode || '').padStart(2, '0') === (org.code || '').padStart(2, '0');
                  const canEditThisItem = canManage && isOwnOrg;

                  return (
                    <tr key={item.id} className="hover:bg-emerald-50/30 transition-colors group">
                      <td className="py-4 px-4 text-center font-bold text-gray-400">
                        {index + 1}
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-bold text-gray-900 group-hover:text-emerald-950 flex items-start gap-2">
                          <FileText size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{item.namaMateri}</span>
                              {item.approvalStatus === 'pending' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                  <Clock size={11} /> Menunggu Approval Admin
                                </span>
                              )}
                              {item.approvalStatus === 'rejected' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                  <XCircle size={11} /> Ditolak Admin
                                </span>
                              )}
                              {isOwnOrg && canManage && (item.approvalStatus || 'approved') === 'approved' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                  <CheckCircle2 size={11} /> Tayang
                                </span>
                              )}
                            </div>
                            {item.pemateri && (
                              <p className="text-[11px] text-gray-500 font-normal">
                                Narasumber: <span className="font-semibold text-gray-700">{item.pemateri}</span>
                              </p>
                            )}
                            {item.keterangan && (
                              <p className="text-[11px] text-gray-400 font-normal line-clamp-2">
                                {item.keterangan}
                              </p>
                            )}
                            {item.approvalStatus === 'rejected' && item.rejectionNote && (
                              <p className="text-[11px] text-rose-600 bg-rose-50/80 border border-rose-100 rounded-lg px-2 py-1 font-medium">
                                Catatan Admin: {item.rejectionNote}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          isOwnOrg
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-violet-50 text-violet-800 border-violet-200'
                        }`}>
                          {originName}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center px-2.5 py-1 bg-gray-100 text-gray-700 text-[11px] font-bold rounded-lg border border-gray-200/80">
                          {item.kategoriMateri || 'Kepanduan HW'}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <a
                            href={item.linkDrive}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-800 text-[11px] font-bold rounded-xl border border-blue-200 transition-colors shrink-0 shadow-2xs group/link"
                            title="Buka Berkas di Google Drive"
                          >
                            <FolderOpen size={13} className="text-blue-600 group-hover/link:scale-110 transition-transform" />
                            <span>Buka Drive</span>
                            <ExternalLink size={11} />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(item.id, item.linkDrive)}
                            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                            title="Salin Link Google Drive"
                          >
                            {copiedId === item.id ? (
                              <Check size={14} className="text-emerald-600" />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-gray-500 font-medium whitespace-nowrap text-[11px]">
                        {item.createdAt ? formatDate(item.createdAt) : '-'}
                      </td>
                      <td className="py-4 px-4 text-center">
                        {canEditThisItem ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                              title="Edit Materi"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemToDelete(item)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Hapus Materi"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-gray-400 font-medium italic">
                            Akses Baca
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View */}
          <div className="block md:hidden space-y-3">
            {filteredItems.map((item, index) => {
              const originEntity = getKwardaPtmaByCode(item.orgCode);
              const originName = originEntity ? originEntity.name : `Kwarda/PTMA (${item.orgCode})`;
              const isOwnOrg = (item.orgCode || '').padStart(2, '0') === (org.code || '').padStart(2, '0');
              const canEditThisItem = canManage && isOwnOrg;

              return (
                <div
                  key={item.id}
                  className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <span className="w-6 h-6 bg-emerald-50 text-emerald-700 text-xs font-black rounded-lg flex items-center justify-center shrink-0 mt-0.5">
                        {index + 1}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${
                            isOwnOrg
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-violet-50 text-violet-800 border-violet-200'
                          }`}>
                            {originName}
                          </span>
                          <span className="px-2 py-0.5 bg-gray-100 text-gray-700 text-[10px] font-bold rounded-md">
                            {item.kategoriMateri || 'Kepanduan HW'}
                          </span>
                          {item.approvalStatus === 'pending' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold rounded-md">
                              <Clock size={10} /> Menunggu Approval
                            </span>
                          )}
                          {item.approvalStatus === 'rejected' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold rounded-md">
                              <XCircle size={10} /> Ditolak
                            </span>
                          )}
                          {isOwnOrg && canManage && (item.approvalStatus || 'approved') === 'approved' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold rounded-md">
                              <CheckCircle2 size={10} /> Tayang
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-bold text-gray-900 leading-snug">
                          {item.namaMateri}
                        </h4>
                        {item.approvalStatus === 'rejected' && item.rejectionNote && (
                          <p className="text-[10px] text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-2 py-1 mt-1">
                            Catatan Admin: {item.rejectionNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {canEditThisItem && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemToDelete(item)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  {item.pemateri && (
                    <p className="text-[11px] text-gray-600 bg-gray-50 px-2.5 py-1 rounded-lg">
                      Narasumber: <span className="font-semibold text-gray-800">{item.pemateri}</span>
                    </p>
                  )}

                  {item.keterangan && (
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      {item.keterangan}
                    </p>
                  )}

                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-gray-400">
                      {item.createdAt ? formatDate(item.createdAt) : ''}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(item.id, item.linkDrive)}
                        className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg text-xs"
                        title="Salin Link"
                      >
                        {copiedId === item.id ? (
                          <Check size={14} className="text-emerald-600" />
                        ) : (
                          <Copy size={14} />
                        )}
                      </button>

                      <a
                        href={item.linkDrive}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-[11px] font-bold rounded-xl shadow-xs"
                      >
                        <FolderOpen size={13} />
                        <span>Buka Drive</span>
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Add / Edit Materi */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-white/10 rounded-xl backdrop-blur-md">
                  <BookOpen size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    {editingItem ? 'Edit Materi Kwarda / PTMA' : 'Tambah Materi Baru'}
                  </h3>
                  <p className="text-[11px] text-emerald-200">
                    {org.name} ({org.kodeWilayah})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSave} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="p-3 bg-amber-50 text-amber-900 border border-amber-200 rounded-2xl text-[11px] leading-relaxed">
                ℹ️ Materi yang dikirim <strong>tidak langsung tayang</strong>. Materi akan masuk ke antrean verifikasi <strong>Bank Materi &amp; Arsip Kwarda/ PTMA</strong> di Dasbor Admin dan akan ditayangkan ke seluruh akun Kwarda / Qabilah PTMA setelah disetujui (Approve) oleh Admin.
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 text-rose-700 border border-rose-200 rounded-2xl flex items-center gap-2 text-xs">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Nama Materi */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Nama Materi / Judul Berkas <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Modul Pelatihan Jaya Melati 1 - Sejarah HW"
                  value={namaMateri}
                  onChange={(e) => setNamaMateri(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  required
                />
              </div>

              {/* Kolom Link Google Drive */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Link Google Drive <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <LinkIcon size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="url"
                    placeholder="https://drive.google.com/drive/folders/... atau https://drive.google.com/file/d/..."
                    value={linkDrive}
                    onChange={(e) => setLinkDrive(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono"
                    required
                  />
                </div>
                <p className="text-[10px] text-gray-400 mt-1">
                  Pastikan izin akses berbagi file/folder di Google Drive telah diset ke <strong>&quot;Siapa saja yang memiliki link (Anyone with the link)&quot;</strong>.
                </p>
              </div>

              {/* Kategori Materi */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Kategori Materi
                </label>
                <select
                  value={selectedKategori}
                  onChange={(e) => setSelectedKategori(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                >
                  {SUGGESTED_KATEGORI_MATERI.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="__custom__">+ Kategori Kustom Lainnya...</option>
                </select>

                {selectedKategori === '__custom__' && (
                  <input
                    type="text"
                    placeholder="Ketik nama kategori kustom..."
                    value={customKategori}
                    onChange={(e) => setCustomKategori(e.target.value)}
                    className="w-full mt-2 px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    autoFocus
                  />
                )}
              </div>

              {/* Pemateri / Sumber */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Pemateri / Narasumber / Sumber (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Ramanda Dr. Ihsan Maulana / Bidang Diklat"
                  value={pemateri}
                  onChange={(e) => setPemateri(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              {/* Keterangan / Deskripsi */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Keterangan / Deskripsi Singkat (Opsional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Deskripsi singkat isi materi, peruntukan peserta, atau instruksi..."
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-none"
                />
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  <Save size={15} />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Materi'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-gray-100 p-6 text-center space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <Trash2 size={24} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">Hapus Materi Ini?</h3>
              <p className="text-xs text-gray-500 mt-1">
                Materi <strong>&quot;{itemToDelete.namaMateri}&quot;</strong> akan dihapus dari daftar materi.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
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
