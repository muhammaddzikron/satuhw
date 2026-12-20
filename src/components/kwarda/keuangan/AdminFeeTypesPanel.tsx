import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit2,
  Power,
  Trash2,
  SlidersHorizontal,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  Calendar,
  Building2,
} from 'lucide-react';
import {
  FinanceBill,
  FinanceBundleData,
  FinanceEntityStatus,
  FinanceFeeType,
  FinanceTargetScope,
  User,
} from '../../../types';
import { getKwardaPtmaMasterList } from '../../../utils/kwardaPtmaUtils';
import {
  computeBillsWithPayments,
  formatDateIndo,
  formatNumberInput,
  formatRupiah,
  parseRupiahInput,
} from '../../../utils/keuanganUtils';
import { kwardaKeuanganService } from '../../../services/kwardaKeuanganService';

interface AdminFeeTypesPanelProps {
  bundle: FinanceBundleData;
  currentUser: User | null;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const FEE_PRESETS = [
  'Iuran Rutin Tahunan',
  'Iuran Kalender',
  'Iuran Kegiatan Daerah',
  'Iuran Pelatihan',
  'Iuran Administrasi',
];

export const AdminFeeTypesPanel: React.FC<AdminFeeTypesPanelProps> = ({
  bundle,
  currentUser,
  onChanged,
  onNotify,
}) => {
  const masterList = useMemo(() => getKwardaPtmaMasterList(), []);
  const kwardaList = useMemo(() => masterList.filter((m) => m.type === 'Kwarda'), [masterList]);
  const ptmaList = useMemo(() => masterList.filter((m) => m.type === 'Qabilah PTMA'), [masterList]);

  const currentYear = String(new Date().getFullYear());

  // Form modal/panel state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [namaIuran, setNamaIuran] = useState('');
  const [nominalText, setNominalText] = useState('');
  const [periode, setPeriode] = useState(currentYear);
  const [tanggalMulai, setTanggalMulai] = useState(`${currentYear}-01-01`);
  const [batasAkhir, setBatasAkhir] = useState(`${currentYear}-12-31`);
  const [keterangan, setKeterangan] = useState('');
  const [status, setStatus] = useState<FinanceEntityStatus>('aktif');
  const [targetScope, setTargetScope] = useState<FinanceTargetScope>('all');
  const [selectedOrgCodes, setSelectedOrgCodes] = useState<string[]>([]);
  const [orgSearch, setOrgSearch] = useState('');
  const [syncDefaultNominal, setSyncDefaultNominal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Per-entity custom nominal adjustment modal
  const [adjustFeeType, setAdjustFeeType] = useState<FinanceFeeType | null>(null);
  const [adjustSearch, setAdjustSearch] = useState('');
  const [adjustingBill, setAdjustingBill] = useState<FinanceBill | null>(null);
  const [customNominalText, setCustomNominalText] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  // Delete confirmation modal
  const [confirmDeleteFee, setConfirmDeleteFee] = useState<FinanceFeeType | null>(null);
  const [deleting, setDeleting] = useState(false);

  const computedBills = useMemo(
    () => computeBillsWithPayments(bundle.bills, bundle.payments, bundle.feeTypes),
    [bundle.bills, bundle.payments, bundle.feeTypes]
  );

  const feeStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { totalBills: number; lunas: number; totalTagihan: number; totalDibayar: number; txCount: number }
    >();
    computedBills.forEach((cb) => {
      const cur = map.get(cb.bill.feeTypeId) || {
        totalBills: 0,
        lunas: 0,
        totalTagihan: 0,
        totalDibayar: 0,
        txCount: 0,
      };
      cur.totalBills += 1;
      if (cb.status === 'lunas') cur.lunas += 1;
      cur.totalTagihan += cb.totalTagihan;
      cur.totalDibayar += cb.totalDibayar;
      cur.txCount += cb.payments.length;
      map.set(cb.bill.feeTypeId, cur);
    });
    return map;
  }, [computedBills]);

  const resetForm = () => {
    setEditingId(null);
    setNamaIuran('');
    setNominalText('');
    setPeriode(currentYear);
    setTanggalMulai(`${currentYear}-01-01`);
    setBatasAkhir(`${currentYear}-12-31`);
    setKeterangan('');
    setStatus('aktif');
    setTargetScope('all');
    setSelectedOrgCodes([]);
    setOrgSearch('');
    setSyncDefaultNominal(false);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (ft: FinanceFeeType) => {
    setEditingId(ft.id);
    setNamaIuran(ft.namaIuran);
    setNominalText(formatNumberInput(ft.nominalDefault));
    setPeriode(ft.periode);
    setTanggalMulai(ft.tanggalMulai || '');
    setBatasAkhir(ft.batasAkhir || '');
    setKeterangan(ft.keterangan || '');
    setStatus(ft.status);
    setTargetScope(ft.targetScope || 'all');
    setSelectedOrgCodes(ft.targetOrgCodes || []);
    setOrgSearch('');
    setSyncDefaultNominal(false);
    setShowForm(true);
  };

  const toggleOrgCode = (code: string) => {
    setSelectedOrgCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const filteredMasterForPicker = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return masterList;
    return masterList.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.code.includes(q) ||
        m.kodeWilayah.toLowerCase().includes(q) ||
        m.type.toLowerCase().includes(q)
    );
  }, [masterList, orgSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedNominal = parseRupiahInput(nominalText);
    if (!namaIuran.trim()) {
      onNotify('error', 'Nama jenis iuran wajib diisi.');
      return;
    }
    if (!periode.trim()) {
      onNotify('error', 'Tahun / periode wajib diisi.');
      return;
    }
    if (parsedNominal <= 0) {
      onNotify('error', 'Nominal iuran harus lebih dari Rp0.');
      return;
    }
    if (targetScope === 'selected' && selectedOrgCodes.length === 0) {
      onNotify('error', 'Pilih minimal satu Kwarda atau Qabilah PTMA tujuan.');
      return;
    }

    setSaving(true);
    try {
      const res = await kwardaKeuanganService.saveFeeType(
        {
          id: editingId || undefined,
          namaIuran: namaIuran.trim(),
          nominalDefault: parsedNominal,
          periode: periode.trim(),
          tanggalMulai,
          batasAkhir,
          keterangan: keterangan.trim(),
          status,
          targetScope,
          targetOrgCodes: selectedOrgCodes,
          syncDefaultNominalToBills: syncDefaultNominal,
        },
        currentUser
      );
      onNotify(
        'success',
        editingId
          ? `Jenis iuran "${res.feeType.namaIuran}" berhasil diperbarui (${res.createdBills} tagihan baru, ${res.updatedBills} diperbarui).`
          : `Jenis iuran "${res.feeType.namaIuran}" berhasil dibuat dan diterapkan ke ${res.createdBills} Kwarda / PTMA.`
      );
      setShowForm(false);
      resetForm();
      onChanged();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan jenis iuran.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ft: FinanceFeeType) => {
    try {
      const updated = await kwardaKeuanganService.toggleFeeTypeStatus(ft.id, currentUser);
      onNotify(
        'success',
        `Jenis iuran "${updated.namaIuran}" sekarang berstatus ${updated.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'}. Riwayat transaksi tetap terjaga.`
      );
      onChanged();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengubah status jenis iuran.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteFee) return;
    setDeleting(true);
    try {
      await kwardaKeuanganService.deleteFeeType(confirmDeleteFee.id, currentUser);
      onNotify('success', `Jenis iuran "${confirmDeleteFee.namaIuran}" berhasil dihapus.`);
      setConfirmDeleteFee(null);
      onChanged();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus jenis iuran.');
    } finally {
      setDeleting(false);
    }
  };

  const billsForAdjustModal = useMemo(() => {
    if (!adjustFeeType) return [];
    const q = adjustSearch.trim().toLowerCase();
    return bundle.bills
      .filter((b) => b.feeTypeId === adjustFeeType.id)
      .filter((b) => (!q ? true : b.orgName.toLowerCase().includes(q) || b.orgCode.includes(q)))
      .sort((a, b) => a.orgCode.localeCompare(b.orgCode));
  }, [adjustFeeType, bundle.bills, adjustSearch]);

  const handleSaveCustomNominal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingBill) return;
    if (!customNominalText.trim()) {
      onNotify('error', 'Nominal baru wajib diisi (dapat diisi 0).');
      return;
    }
    const val = parseRupiahInput(customNominalText);
    if (val < 0) {
      onNotify('error', 'Nominal baru tidak boleh kurang dari Rp0.');
      return;
    }
    if (!customReason.trim()) {
      onNotify('error', 'Alasan penyesuaian nominal wajib diisi.');
      return;
    }
    setSavingCustom(true);
    try {
      await kwardaKeuanganService.adjustBillNominal(adjustingBill.id, val, customReason.trim(), currentUser);
      onNotify('success', `Nominal tagihan untuk ${adjustingBill.orgName} berhasil disesuaikan.`);
      setAdjustingBill(null);
      setCustomNominalText('');
      setCustomReason('');
      onChanged();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyesuaikan nominal.');
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <h3 className="text-base sm:text-lg font-display font-black text-slate-900">
            Kelola Jenis Iuran &amp; Penetapan Tagihan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Buat jenis iuran dinamis, tentukan sasaran Kwarda / Qabilah PTMA, atur nominal per entitas, dan kelola periode tagihan.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="w-full sm:w-auto min-h-[46px] sm:min-h-0 px-4 py-2.5 rounded-2xl sm:rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 touch-manipulation active:scale-[0.98]"
        >
          <Plus size={16} />
          <span>Tambah Jenis Iuran</span>
        </button>
      </div>

      {/* Create / Edit Form Card */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white p-5 sm:p-6 rounded-3xl border border-emerald-200 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h4 className="text-sm sm:text-base font-display font-black text-slate-900">
                {editingId ? 'Edit Jenis Iuran' : 'Tambah Jenis Iuran Baru'}
              </h4>
              <p className="text-xs text-slate-500">
                Tagihan otomatis dibuat untuk setiap entitas sasaran tanpa duplikasi pada periode yang sama.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Preset quick fill */}
          {!editingId && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-500 block">Contoh cepat nama iuran:</span>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-1.5">
                {FEE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNamaIuran(preset)}
                    className={`min-h-[42px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-xl sm:rounded-lg text-[11px] font-semibold border text-left sm:text-center leading-snug transition-colors cursor-pointer touch-manipulation ${
                      namaIuran === preset
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Core Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="md:col-span-2 lg:col-span-1">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Nama Jenis Iuran <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={namaIuran}
                onChange={(e) => setNamaIuran(e.target.value)}
                placeholder="Contoh: Iuran Rutin Tahunan"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Nominal Iuran (Rp) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={nominalText}
                  onChange={(e) => setNominalText(formatNumberInput(e.target.value))}
                  placeholder="250.000"
                  className="w-full pl-9 pr-3.5 py-2.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Tahun / Periode <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={periode}
                onChange={(e) => setPeriode(e.target.value)}
                placeholder="Contoh: 2026 atau 2026/2027"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Tanggal Mulai Pembayaran
              </label>
              <input
                type="date"
                value={tanggalMulai}
                onChange={(e) => setTanggalMulai(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Batas Akhir Pembayaran
              </label>
              <input
                type="date"
                value={batasAkhir}
                onChange={(e) => setBatasAkhir(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Status Iuran</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FinanceEntityStatus)}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="aktif">Aktif</option>
                <option value="tidak_aktif">Tidak Aktif</option>
              </select>
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Keterangan / Deskripsi</label>
              <textarea
                rows={2}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Tambahkan informasi rekening tujuan, dasar keputusan rapat, atau catatan teknis iuran..."
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {editingId && (
            <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={syncDefaultNominal}
                onChange={(e) => setSyncDefaultNominal(e.target.checked)}
                className="mt-0.5 rounded border-amber-300"
              />
              <span>
                <strong>Terapkan perubahan nominal default</strong> ke tagihan yang belum disesuaikan secara khusus.
                (Riwayat pembayaran dan nominal khusus entitas tidak akan berubah.)
              </span>
            </label>
          )}

          {/* Penentuan Sasaran Tagihan */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
            <div>
              <h5 className="text-xs font-black text-slate-900">
                Penentuan Sasaran Tagihan (Master Database Kwarda / PTMA)
              </h5>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Sistem mengambil daftar Kwarda dan Qabilah PTMA dari master data yang sudah tersedia tanpa membuat duplikasi.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'all', title: 'Seluruh Kwarda / PTMA', desc: `${masterList.length} entitas` },
                  { id: 'kwarda', title: 'Seluruh Kwarda', desc: `${kwardaList.length} Kab/Kota` },
                  { id: 'ptma', title: 'Seluruh Qabilah PTMA', desc: `${ptmaList.length} Kampus` },
                  {
                    id: 'selected',
                    title: 'Pilih Manual',
                    desc: `${selectedOrgCodes.length} dipilih`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetScope(opt.id)}
                  className={`min-h-[70px] p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer touch-manipulation active:scale-[0.98] ${
                    targetScope === opt.id
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <div className="text-xs font-bold leading-snug">{opt.title}</div>
                  <div
                    className={`text-[11px] mt-1 font-medium tabular-nums ${
                      targetScope === opt.id ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>

            {targetScope === 'selected' && (
              <div className="space-y-2.5 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={orgSearch}
                      onChange={(e) => setOrgSearch(e.target.value)}
                      placeholder="Cari nama Kwarda atau Qabilah PTMA..."
                      className="w-full min-h-[42px] pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 text-[11px] w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setSelectedOrgCodes(kwardaList.map((k) => k.code))}
                      className="min-h-[40px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-slate-200 hover:border-emerald-400 font-semibold text-slate-700 cursor-pointer touch-manipulation"
                    >
                      Semua Kwarda
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedOrgCodes(ptmaList.map((k) => k.code))}
                      className="min-h-[40px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-slate-200 hover:border-indigo-400 font-semibold text-slate-700 cursor-pointer touch-manipulation"
                    >
                      Semua PTMA
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedOrgCodes([])}
                      className="min-h-[40px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white border border-slate-200 hover:border-rose-300 font-semibold text-rose-600 cursor-pointer touch-manipulation"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                  {filteredMasterForPicker.map((ent) => {
                    const checked = selectedOrgCodes.includes(ent.code);
                    return (
                      <label
                        key={ent.code}
                        className={`flex items-center gap-2 min-h-[40px] p-2 rounded-lg text-xs cursor-pointer transition-colors ${
                          checked ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOrgCode(ent.code)}
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        <span className="truncate flex-1">{ent.name}</span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">{ent.kodeWilayah}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer touch-manipulation"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm cursor-pointer touch-manipulation"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan & Terapkan'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Fee Types List */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h4 className="text-sm font-black text-slate-900">
            Daftar Jenis Iuran ({bundle.feeTypes.length})
          </h4>
        </div>

        {bundle.feeTypes.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <Building2 size={30} className="mx-auto text-slate-300" />
            <p className="text-sm font-bold text-slate-700">Belum ada jenis iuran yang dibuat</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Klik tombol <strong>Tambah Jenis Iuran</strong> untuk menetapkan tagihan iuran rutin, kalender, kegiatan, atau lainnya ke Kwarda / Qabilah PTMA.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} />
              <span>Buat Jenis Iuran Pertama</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {bundle.feeTypes.map((ft) => {
              const st = feeStatsMap.get(ft.id) || {
                totalBills: 0,
                lunas: 0,
                totalTagihan: 0,
                totalDibayar: 0,
                txCount: 0,
              };
              const isAktif = ft.status === 'aktif';
              return (
                <div
                  key={ft.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-2.5 sm:space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 text-xs">
                      <h5 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">{ft.namaIuran}</h5>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border shrink-0 ${
                          isAktif
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {isAktif ? 'Aktif' : 'Tidak Aktif'}
                      </span>
                    </div>

                    {/* Mobile Boxy Metric Summary */}
                    <div className="grid grid-cols-2 gap-2 sm:hidden">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                        <span className="block text-[10px] font-semibold text-slate-500">Nominal Default</span>
                        <span className="block font-mono tabular-nums text-xs font-black text-slate-900 mt-0.5">
                          {formatRupiah(ft.nominalDefault)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                        <span className="block text-[10px] font-semibold text-slate-500">Periode · Sasaran</span>
                        <span className="block text-xs font-bold text-slate-800 mt-0.5 tabular-nums">
                          {ft.periode} · {st.lunas}/{st.totalBills} lunas
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                        <span className="block text-[10px] font-semibold text-slate-500">Total Tagihan</span>
                        <span className="block font-mono tabular-nums text-xs font-bold text-slate-800 mt-0.5">
                          {formatRupiah(st.totalTagihan)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                        <span className="block text-[10px] font-semibold text-emerald-700">Terkumpul</span>
                        <span className="block font-mono tabular-nums text-xs font-bold text-emerald-800 mt-0.5">
                          {formatRupiah(st.totalDibayar)}
                        </span>
                      </div>
                    </div>

                    {(ft.tanggalMulai || ft.batasAkhir || ft.keterangan) && (
                      <div className="sm:hidden text-[11px] text-slate-500 space-y-1">
                        {(ft.tanggalMulai || ft.batasAkhir) && (
                          <div className="inline-flex items-center gap-1.5">
                            <Calendar size={12} className="text-slate-400 shrink-0" />
                            <span>
                              {formatDateIndo(ft.tanggalMulai)} – {formatDateIndo(ft.batasAkhir)}
                            </span>
                          </div>
                        )}
                        {ft.keterangan && <p className="text-slate-500 leading-relaxed">{ft.keterangan}</p>}
                      </div>
                    )}

                    {/* Desktop / Tablet Inline Summary */}
                    <div className="hidden sm:flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-bold text-slate-800">
                        {formatRupiah(ft.nominalDefault)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Periode {ft.periode}</span>
                      {(ft.tanggalMulai || ft.batasAkhir) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} className="text-slate-400" />
                            {formatDateIndo(ft.tanggalMulai)} – {formatDateIndo(ft.batasAkhir)}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {st.totalBills} entitas ({st.lunas} lunas)
                      </span>
                    </div>

                    <div className="hidden sm:flex text-[11px] text-slate-500 flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>
                        Total Tagihan:{' '}
                        <strong className="font-mono tabular-nums text-slate-700">
                          {formatRupiah(st.totalTagihan)}
                        </strong>
                      </span>
                      <span>
                        Terkumpul:{' '}
                        <strong className="font-mono tabular-nums text-emerald-700">
                          {formatRupiah(st.totalDibayar)}
                        </strong>
                      </span>
                      {ft.keterangan && <span className="truncate max-w-md">· {ft.keterangan}</span>}
                    </div>
                  </div>

                  {/* Boxy 2x2 Action Menu Grid on Mobile, Inline Row on Desktop */}
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 sm:gap-1.5 w-full lg:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustFeeType(ft);
                        setAdjustSearch('');
                        setAdjustingBill(null);
                      }}
                      className="min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 sm:border-transparent text-indigo-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation active:scale-[0.98]"
                      title="Atur nominal berbeda per Kwarda / PTMA"
                    >
                      <SlidersHorizontal size={14} className="shrink-0" />
                      <span>Nominal Khusus</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEdit(ft)}
                      className="min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200/80 sm:border-transparent text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation active:scale-[0.98]"
                    >
                      <Edit2 size={14} className="shrink-0" />
                      <span>Edit Iuran</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(ft)}
                      className={`min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl border sm:border-transparent text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation active:scale-[0.98] ${
                        isAktif
                          ? 'bg-amber-50 hover:bg-amber-100 border-amber-200/80 text-amber-800'
                          : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200/80 text-emerald-700'
                      }`}
                    >
                      <Power size={14} className="shrink-0" />
                      <span>{isAktif ? 'Nonaktifkan' : 'Aktifkan'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFee(ft)}
                      className="min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200/80 sm:border-transparent text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation active:scale-[0.98]"
                      title={
                        isAktif && st.txCount > 0
                          ? 'Nonaktifkan jenis iuran terlebih dahulu sebelum menghapus karena sudah ada riwayat transaksi'
                          : !isAktif && st.txCount > 0
                            ? 'Hapus jenis iuran non-aktif beserta data tagihan dan pembayarannya'
                            : 'Hapus jenis iuran'
                      }
                    >
                      <Trash2 size={14} className="shrink-0" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Per-Entity Custom Nominal Adjustment */}
      {adjustFeeType && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setAdjustFeeType(null)}
        >
          <div
            className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-display font-black">
                  Penyesuaian Nominal per Entitas — {adjustFeeType.namaIuran}
                </h4>
                <p className="text-xs text-slate-300">
                  Periode {adjustFeeType.periode} · Nominal default {formatRupiah(adjustFeeType.nominalDefault)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustFeeType(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {adjustingBill && (
                <form
                  onSubmit={handleSaveCustomNominal}
                  className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-black text-indigo-950">
                      Ubah Nominal: {adjustingBill.orgName}
                    </h5>
                    <button
                      type="button"
                      onClick={() => setAdjustingBill(null)}
                      className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Nominal Tagihan Baru (Rp)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customNominalText}
                        onChange={(e) => setCustomNominalText(formatNumberInput(e.target.value, true))}
                        placeholder="0"
                        className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-xl"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Alasan Penyesuaian (Wajib)
                      </label>
                      <input
                        type="text"
                        value={customReason}
                        onChange={(e) => setCustomReason(e.target.value)}
                        placeholder="Contoh: Penetapan khusus jumlah qabilah"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingCustom}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                    >
                      {savingCustom ? 'Menyimpan...' : 'Simpan Nominal Khusus'}
                    </button>
                  </div>
                </form>
              )}

              <div className="relative">
                <Search size={14} className="absolute left-3.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={adjustSearch}
                  onChange={(e) => setAdjustSearch(e.target.value)}
                  placeholder="Cari Kwarda / Qabilah PTMA..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {billsForAdjustModal.map((bill) => (
                  <div
                    key={bill.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{bill.orgName}</p>
                      <p className="text-[11px] text-slate-500">
                        Kode 11.{bill.orgCode} · {bill.orgType}
                        {bill.isCustomNominal && (
                          <span className="text-indigo-600 font-semibold"> · Nominal Khusus</span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-xs font-bold text-slate-900">
                        {formatRupiah(bill.nominalTagihan)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustingBill(bill);
                          setCustomNominalText(formatNumberInput(bill.nominalTagihan, true));
                          setCustomReason('');
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/70 text-indigo-700 text-[11px] font-bold cursor-pointer touch-manipulation"
                      >
                        Ubah
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteFee && (() => {
        const deleteStats = feeStatsMap.get(confirmDeleteFee.id);
        const txCount = deleteStats?.txCount || 0;
        const isInactive = confirmDeleteFee.status === 'tidak_aktif';
        const isDeleteBlocked = !isInactive && txCount > 0;

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setConfirmDeleteFee(null)}
          >
            <div
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-600 shrink-0">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h4 className="text-base font-display font-black text-slate-900">
                    Hapus Jenis Iuran?
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Anda akan menghapus jenis iuran <strong>{confirmDeleteFee.namaIuran}</strong> (Periode{' '}
                    {confirmDeleteFee.periode}) dengan status{' '}
                    <strong>{isInactive ? 'Tidak Aktif' : 'Aktif'}</strong>.
                  </p>
                </div>
              </div>

              {isDeleteBlocked && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium leading-relaxed">
                  Iuran ini berstatus <strong>Aktif</strong> dan sudah memiliki{' '}
                  <strong>{txCount} transaksi pembayaran</strong>. Klik tombol{' '}
                  <strong>Nonaktifkan</strong> terlebih dahulu apabila Anda tetap ingin menghapusnya.
                </div>
              )}

              {isInactive && txCount > 0 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 font-medium leading-relaxed">
                  Iuran ini berstatus <strong>Tidak Aktif</strong> dan memiliki{' '}
                  <strong>{txCount} transaksi pembayaran</strong> (terkumpul{' '}
                  <strong>{formatRupiah(deleteStats?.collected || 0)}</strong>). Penghapusan permanen akan
                  turut menghapus seluruh tagihan dan riwayat pembayaran terkait jenis iuran ini.
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFee(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting || isDeleteBlocked}
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {deleting ? 'Menghapus...' : 'Hapus Permanen'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
