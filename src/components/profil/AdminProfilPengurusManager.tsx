import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Edit2,
  Eye,
  Filter,
  GripVertical,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ProfilPengurus, ProfilPengurusStatus, User } from '../../types';
import { profilPengurusService } from '../../services/profilPengurusService';
import {
  buildWhatsappUrl,
  DEFAULT_JENJANG_PELATIHAN_OPTIONS,
  formatJenjangDisplay,
  formatJenjangListDisplay,
  formatWhatsappDisplay,
  getJenjangColorStyle,
  getProfileInitials,
  mergeJenjangOptions,
  sanitizeSocialUrl,
  sortProfilPengurus,
  validateProfileImageFile,
  validateWhatsappNumber,
} from '../../utils/profilPengurusUtils';
import { SmartAvatarImg } from '../common/SmartAvatarImg';
import { PhotoCropModal } from './PhotoCropModal';
import { ProfilPengurusCard } from './ProfilPengurusCard';

interface AdminProfilPengurusManagerProps {
  actor: User | null;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface ProfileFormState {
  id?: string;
  nama: string;
  foto: string;
  jabatan: string;
  whatsapp: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  youtube: string;
  website: string;
  sosial_media_lain: string;
  jenjang_pelatihan: string[];
  status: ProfilPengurusStatus;
  urutan: number;
}

const EMPTY_FORM = (nextOrder: number): ProfileFormState => ({
  nama: '',
  foto: '',
  jabatan: '',
  whatsapp: '',
  instagram: '',
  facebook: '',
  tiktok: '',
  youtube: '',
  website: '',
  sosial_media_lain: '',
  jenjang_pelatihan: [],
  status: 'aktif',
  urutan: nextOrder,
});

const DEFAULT_JABATAN_OPTIONS: string[] = [
  'Ketua Kwarwil',
  'Wakil Ketua Kwarwil',
  'Sekretaris Kwarwil',
  'Bendahara Kwarwil',
  'Ketua Bidang',
  'Ketua Kwarda',
  'Sekretaris Kwarda',
  'Bendahara Kwarda',
  'Pelatih HW',
  'Dewan Sugli Wilayah',
];

const CUSTOM_JABATAN_VALUE = '__CUSTOM_JABATAN__';
const STORAGE_CUSTOM_JABATAN_KEY = 'hw_profil_pengurus_custom_jabatan_v1';

const loadSavedCustomJabatan = (): string[] => {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_JABATAN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || '').trim())
      .filter((item) => item.length > 0);
  } catch {
    return [];
  }
};

export const AdminProfilPengurusManager: React.FC<AdminProfilPengurusManagerProps> = ({
  actor,
  showToast,
}) => {
  const [profiles, setProfiles] = useState<ProfilPengurus[]>(() =>
    profilPengurusService.getLocalSnapshot()
  );
  const [jenjangOptions, setJenjangOptions] = useState<string[]>(() =>
    profilPengurusService.getLocalJenjangOptions()
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | ProfilPengurusStatus>('semua');
  const [jenjangFilter, setJenjangFilter] = useState<string>('semua');
  const [jabatanFilter, setJabatanFilter] = useState<string>('semua');

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [formState, setFormState] = useState<ProfileFormState>(() => EMPTY_FORM(1));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [customJabatanOptions, setCustomJabatanOptions] = useState<string[]>(() =>
    loadSavedCustomJabatan()
  );
  const [isCustomJabatan, setIsCustomJabatan] = useState(false);

  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [previewProfile, setPreviewProfile] = useState<ProfilPengurus | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProfilPengurus | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Extensible Jenjang management
  const [newJenjangText, setNewJenjangText] = useState('');
  const [showJenjangManager, setShowJenjangManager] = useState(false);

  // Drag & Drop ordering
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = async (forceRefresh = true) => {
    if (forceRefresh) setRefreshing(true);
    try {
      const res = await profilPengurusService.getAllProfiles(actor, forceRefresh);
      setProfiles(sortProfilPengurus(res.profiles));
      setJenjangOptions(mergeJenjangOptions(res.jenjangOptions, res.profiles));
    } catch {
      showToast('error', 'Gagal memuat data Direktori Pengurus & Pelatih.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(true);
    const unsub = profilPengurusService.subscribe(() => {
      const snap = profilPengurusService.getLocalSnapshot();
      setProfiles(sortProfilPengurus(snap));
      setJenjangOptions(profilPengurusService.getLocalJenjangOptions());
    });
    return () => unsub();
  }, [actor?.id]);

  const uniqueJabatanOptions = useMemo(() => {
    const set = new Set<string>();
    profiles.forEach((p) => {
      if (p.jabatan.trim()) set.add(p.jabatan.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [profiles]);

  const jabatanDropdownOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (val: string) => {
      const clean = val.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    DEFAULT_JABATAN_OPTIONS.forEach(pushUnique);
    customJabatanOptions.forEach(pushUnique);
    profiles.forEach((p) => pushUnique(p.jabatan || ''));
    return list;
  }, [customJabatanOptions, profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const jenjangFilterNorm = formatJenjangDisplay(jenjangFilter).toLowerCase();
    return profiles.filter((p) => {
      if (statusFilter !== 'semua' && p.status !== statusFilter) return false;
      if (
        jenjangFilter !== 'semua' &&
        !(p.jenjang_pelatihan || []).some(
          (j) => formatJenjangDisplay(j).toLowerCase() === jenjangFilterNorm
        )
      ) {
        return false;
      }
      if (jabatanFilter !== 'semua' && p.jabatan.trim() !== jabatanFilter) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q) ||
        (p.whatsapp || '').includes(q) ||
        (p.jenjang_pelatihan || []).some(
          (j) => j.toLowerCase().includes(q) || formatJenjangDisplay(j).toLowerCase().includes(q)
        )
      );
    });
  }, [profiles, searchQuery, statusFilter, jenjangFilter, jabatanFilter]);

  const isFiltering =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'semua' ||
    jenjangFilter !== 'semua' ||
    jabatanFilter !== 'semua';

  const activeCount = useMemo(
    () => profiles.filter((p) => p.status === 'aktif').length,
    [profiles]
  );

  const openCreateModal = () => {
    const maxOrder = profiles.reduce((acc, p) => Math.max(acc, Number(p.urutan) || 0), 0);
    setFormState(EMPTY_FORM(maxOrder + 1));
    setIsCustomJabatan(false);
    setFormError('');
    setShowFormModal(true);
  };

  const openEditModal = (p: ProfilPengurus) => {
    const trimmedJabatan = (p.jabatan || '').trim();
    const matchedPreset = jabatanDropdownOptions.find(
      (opt) => opt.toLowerCase() === trimmedJabatan.toLowerCase()
    );
    setFormState({
      id: p.id,
      nama: p.nama,
      foto: p.foto || '',
      jabatan: matchedPreset || trimmedJabatan,
      whatsapp: p.whatsapp || '',
      instagram: p.instagram || '',
      facebook: p.facebook || '',
      tiktok: p.tiktok || '',
      youtube: p.youtube || '',
      website: p.website || '',
      sosial_media_lain: p.sosial_media_lain || '',
      jenjang_pelatihan: formatJenjangListDisplay(p.jenjang_pelatihan),
      status: p.status,
      urutan: Number(p.urutan) || 1,
    });
    setIsCustomJabatan(Boolean(trimmedJabatan) && !matchedPreset);
    setFormError('');
    setShowFormModal(true);
  };

  const handleSelectPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const check = validateProfileImageFile(file, 10);
    if (!check.valid) {
      setFormError(check.error || 'Format file foto tidak didukung.');
      return;
    }

    setFormError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSourceUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setFormError('Gagal membaca file gambar dari perangkat.');
    };
    reader.readAsDataURL(file);
  };

  const toggleJenjangSelection = (option: string) => {
    setFormState((curr) => {
      const exists = curr.jenjang_pelatihan.includes(option);
      const next = exists
        ? curr.jenjang_pelatihan.filter((j) => j !== option)
        : [...curr.jenjang_pelatihan, option];
      return { ...curr, jenjang_pelatihan: next };
    });
  };

  const handleAddCustomJenjang = async (selectInForm = false) => {
    const clean = formatJenjangDisplay(newJenjangText);
    if (!clean) return;
    if (jenjangOptions.some((o) => o.toLowerCase() === clean.toLowerCase())) {
      showToast('info', `Jenjang "${clean}" sudah tersedia dalam daftar.`);
      setNewJenjangText('');
      return;
    }

    const res = await profilPengurusService.saveCustomJenjangOptions(
      [...jenjangOptions, clean],
      actor
    );
    if (!res.ok) {
      showToast('error', res.error || 'Gagal menambah daftar jenjang.');
      return;
    }
    setJenjangOptions(res.options);
    if (selectInForm) {
      setFormState((curr) => ({
        ...curr,
        jenjang_pelatihan: curr.jenjang_pelatihan.includes(clean)
          ? curr.jenjang_pelatihan
          : [...curr.jenjang_pelatihan, clean],
      }));
    }
    setNewJenjangText('');
    showToast('success', `Jenjang "${clean}" berhasil ditambahkan ke daftar.`);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formState.nama.trim()) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (!formState.jabatan.trim()) {
      setFormError('Jabatan organisasi wajib diisi.');
      return;
    }

    const waCheck = validateWhatsappNumber(formState.whatsapp);
    if (!waCheck.valid) {
      setFormError(waCheck.error || 'Nomor WhatsApp tidak valid.');
      return;
    }

    const socialFields: Array<{ key: keyof ProfileFormState; label: string; platform: any }> = [
      { key: 'instagram', label: 'Instagram', platform: 'instagram' },
      { key: 'facebook', label: 'Facebook', platform: 'facebook' },
      { key: 'tiktok', label: 'TikTok', platform: 'tiktok' },
      { key: 'youtube', label: 'YouTube', platform: 'youtube' },
      { key: 'website', label: 'Website', platform: 'website' },
      { key: 'sosial_media_lain', label: 'Media Sosial Lainnya', platform: 'sosial_media_lain' },
    ];

    for (const sf of socialFields) {
      const check = sanitizeSocialUrl(String(formState[sf.key] || ''), sf.platform);
      if (!check.valid) {
        setFormError(`${sf.label}: ${check.error}`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await profilPengurusService.saveProfile(formState, actor);
      if (!res.ok || !res.profile) {
        setFormError(res.error || 'Gagal menyimpan data profil.');
        return;
      }

      const savedJabatan = formState.jabatan.trim();
      if (
        savedJabatan &&
        !DEFAULT_JABATAN_OPTIONS.some((opt) => opt.toLowerCase() === savedJabatan.toLowerCase()) &&
        !customJabatanOptions.some((opt) => opt.toLowerCase() === savedJabatan.toLowerCase())
      ) {
        const nextCustom = [...customJabatanOptions, savedJabatan];
        setCustomJabatanOptions(nextCustom);
        try {
          localStorage.setItem(STORAGE_CUSTOM_JABATAN_KEY, JSON.stringify(nextCustom));
        } catch {
          // Ignore storage quota errors
        }
      }

      const fresh = profilPengurusService.getLocalSnapshot();
      setProfiles(sortProfilPengurus(fresh));
      setShowFormModal(false);
      showToast(
        'success',
        res.synced
          ? `Profil "${res.profile.nama}" berhasil disimpan dan disinkronkan.`
          : `Profil "${res.profile.nama}" tersimpan lokal. Deploy Code.gs terbaru untuk sinkronisasi Spreadsheet.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (p: ProfilPengurus) => {
    const nextStatus: ProfilPengurusStatus = p.status === 'aktif' ? 'nonaktif' : 'aktif';
    const res = await profilPengurusService.toggleStatus(p, nextStatus, actor);
    if (!res.ok) {
      showToast('error', res.error || 'Gagal memperbarui status profil.');
      return;
    }
    setProfiles(sortProfilPengurus(profilPengurusService.getLocalSnapshot()));
    showToast(
      'success',
      `Status profil "${p.nama}" diubah menjadi ${nextStatus === 'aktif' ? 'Aktif' : 'Nonaktif'}.`
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await profilPengurusService.deleteProfile(deleteTarget.id, actor);
      if (!res.ok) {
        showToast('error', res.error || 'Gagal menghapus profil.');
        return;
      }
      setProfiles(sortProfilPengurus(profilPengurusService.getLocalSnapshot()));
      showToast('success', `Profil "${deleteTarget.nama}" berhasil dihapus.`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const persistReorder = async (nextList: ProfilPengurus[]) => {
    setReordering(true);
    try {
      const res = await profilPengurusService.reorderProfiles(nextList, actor);
      if (!res.ok) {
        showToast('error', res.error || 'Gagal memperbarui urutan profil.');
        return;
      }
      setProfiles(sortProfilPengurus(res.profiles));
      showToast('success', 'Urutan tampilan profil berhasil diperbarui.');
    } finally {
      setReordering(false);
    }
  };

  const handleMoveItem = async (id: string, direction: -1 | 1) => {
    const sorted = sortProfilPengurus(profiles);
    const idx = sorted.findIndex((p) => p.id === id);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= sorted.length) return;
    const copy = [...sorted];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    await persistReorder(copy);
  };

  const handleDirectOrderChange = async (p: ProfilPengurus, rawVal: string) => {
    const parsed = parseInt(rawVal, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed === p.urutan) return;
    const res = await profilPengurusService.saveProfile({ ...p, urutan: parsed }, actor);
    if (res.ok) {
      setProfiles(sortProfilPengurus(profilPengurusService.getLocalSnapshot()));
      showToast('success', `Urutan "${p.nama}" diubah menjadi #${parsed}.`);
    }
  };

  const handleDropRow = async (targetId: string) => {
    setDragOverId(null);
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const sorted = sortProfilPengurus(profiles);
    const fromIdx = sorted.findIndex((p) => p.id === draggedId);
    const toIdx = sorted.findIndex((p) => p.id === targetId);
    setDraggedId(null);
    if (fromIdx === -1 || toIdx === -1) return;

    const copy = [...sorted];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    await persistReorder(copy);
  };

  const liveWaCheck = validateWhatsappNumber(formState.whatsapp);
  const liveWaPreviewUrl = liveWaCheck.valid ? buildWhatsappUrl(liveWaCheck.normalized) : '';

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-emerald-700 shrink-0" />
              <h4 className="text-sm sm:text-base font-display font-bold text-slate-900">
                B. Direktori Pengurus Kwarwil HW Jateng
              </h4>
            </div>
            <p className="text-xs text-slate-500">
              Total <span className="font-semibold text-slate-700 tabular-nums">{profiles.length}</span> profil
              {' · '}
              <span className="font-semibold text-emerald-700 tabular-nums">{activeCount}</span> Aktif
              {' · '}
              <span className="font-semibold text-slate-600 tabular-nums">{profiles.length - activeCount}</span> Nonaktif
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowJenjangManager((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Daftar Jenjang ({jenjangOptions.length})
            </button>
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors cursor-pointer"
              title="Sinkronkan dari Spreadsheet"
              aria-label="Sinkronkan ulang"
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-2xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus size={15} />
              <span>Tambah Profil</span>
            </button>
          </div>
        </div>

        {/* Collapsible Extensible Jenjang Manager */}
        {showJenjangManager && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                Pengembangan Daftar Jenjang Pelatihan
              </p>
              <button
                type="button"
                onClick={() => setShowJenjangManager(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup daftar jenjang"
              >
                <X size={15} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {jenjangOptions.map((opt) => (
                <span
                  key={opt}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                >
                  {opt}
                </span>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newJenjangText}
                onChange={(e) => setNewJenjangText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomJenjang(false);
                  }
                }}
                placeholder="Tambah jenjang baru (contoh: Jaya Melati 1 / Pelatih Nasional)"
                className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={() => handleAddCustomJenjang(false)}
                disabled={!newJenjangText.trim()}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Tambah Jenjang
              </button>
            </div>
          </div>
        )}

        {/* Search & Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama lengkap atau jabatan..."
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              aria-label="Filter status profil"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-emerald-600 cursor-pointer"
            >
              <option value="semua">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={jenjangFilter}
              onChange={(e) => setJenjangFilter(e.target.value)}
              aria-label="Filter jenjang pelatihan"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-emerald-600 cursor-pointer"
            >
              <option value="semua">Semua Jenjang Pelatihan</option>
              {jenjangOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={jabatanFilter}
              onChange={(e) => setJabatanFilter(e.target.value)}
              aria-label="Filter jabatan"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-emerald-600 cursor-pointer"
            >
              <option value="semua">Semua Jabatan</option>
              {uniqueJabatanOptions.map((jab) => (
                <option key={jab} value={jab}>
                  {jab}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isFiltering && (
          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Filter size={13} className="text-emerald-600" />
              Menampilkan <strong className="text-slate-800">{filteredProfiles.length}</strong> dari {profiles.length} profil
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('semua');
                setJenjangFilter('semua');
                setJabatanFilter('semua');
              }}
              className="text-emerald-700 hover:underline font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 size={16} className="animate-spin text-emerald-700" />
            <span>Memuat direktori pengurus...</span>
          </div>
        ) : profiles.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
              <Users size={22} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-display font-bold text-slate-800">
                Belum Ada Data Profil Pengurus &amp; Pelatih
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Tambahkan profil pengurus atau pelatih pertama agar langsung tampil di halaman Menu Profil HW.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus size={15} />
              <span>Tambah Profil Pertama</span>
            </button>
          </div>
        ) : filteredProfiles.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-slate-200 bg-slate-50/60 text-xs text-slate-500">
            Tidak ada data profil yang sesuai dengan pencarian atau filter.
          </div>
        ) : (
          <>
            {/* Desktop Data Table (with Drag & Drop Reordering) */}
            <div className="hidden lg:block overflow-x-auto rounded-xl border border-slate-200/90">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/90 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-3 w-28">Urutan</th>
                    <th className="py-3 px-3">Foto &amp; Nama</th>
                    <th className="py-3 px-3">Jabatan</th>
                    <th className="py-3 px-3">WhatsApp</th>
                    <th className="py-3 px-3">Jenjang Pelatihan</th>
                    <th className="py-3 px-3 w-28">Status</th>
                    <th className="py-3 px-3 text-right w-40">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredProfiles.map((p, idx) => {
                    const waUrl = buildWhatsappUrl(p.whatsapp);
                    const isDragged = draggedId === p.id;
                    const isDragOver = dragOverId === p.id && draggedId !== p.id;

                    return (
                      <tr
                        key={p.id}
                        draggable={!isFiltering && !reordering}
                        onDragStart={() => setDraggedId(p.id)}
                        onDragOver={(e) => {
                          if (!isFiltering) {
                            e.preventDefault();
                            setDragOverId(p.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverId === p.id) setDragOverId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropRow(p.id);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverId(null);
                        }}
                        className={`transition-colors ${
                          isDragged
                            ? 'opacity-45 bg-emerald-50/50'
                            : isDragOver
                            ? 'bg-emerald-50 ring-2 ring-inset ring-emerald-400'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            {!isFiltering && (
                              <span
                                title="Seret untuk mengubah urutan"
                                className="text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing"
                              >
                                <GripVertical size={15} />
                              </span>
                            )}
                            <input
                              type="number"
                              min={1}
                              defaultValue={p.urutan}
                              key={`${p.id}-${p.urutan}`}
                              onBlur={(e) => handleDirectOrderChange(p, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  (e.target as HTMLInputElement).blur();
                                }
                              }}
                              aria-label={`Urutan ${p.nama}`}
                              className="w-12 px-1.5 py-1 text-center font-mono tabular-nums text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                            />
                            {!isFiltering && (
                              <div className="flex flex-col">
                                <button
                                  type="button"
                                  disabled={idx === 0 || reordering}
                                  onClick={() => handleMoveItem(p.id, -1)}
                                  className="text-slate-400 hover:text-emerald-700 disabled:opacity-25 cursor-pointer"
                                  title="Naikkan urutan"
                                  aria-label={`Naikkan urutan ${p.nama}`}
                                >
                                  <ArrowUp size={12} />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === filteredProfiles.length - 1 || reordering}
                                  onClick={() => handleMoveItem(p.id, 1)}
                                  className="text-slate-400 hover:text-emerald-700 disabled:opacity-25 cursor-pointer"
                                  title="Turunkan urutan"
                                  aria-label={`Turunkan urutan ${p.nama}`}
                                >
                                  <ArrowDown size={12} />
                                </button>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-200 bg-emerald-700 text-white flex items-center justify-center font-bold text-xs shrink-0">
                              <SmartAvatarImg
                                src={p.foto}
                                alt={p.nama}
                                size={100}
                                fallback={<span>{getProfileInitials(p.nama)}</span>}
                              />
                            </div>
                            <span className="font-semibold text-slate-900 truncate max-w-[200px]">
                              {p.nama}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-slate-700 font-medium">
                          {p.jabatan}
                        </td>

                        <td className="py-3 px-3">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-mono tabular-nums hover:underline"
                            >
                              <MessageCircle size={13} />
                              <span>{formatWhatsappDisplay(p.whatsapp)}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          {p.jenjang_pelatihan.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[240px]">
                              {formatJenjangListDisplay(p.jenjang_pelatihan).map((j) => {
                                const levelStyle = getJenjangColorStyle(j);
                                return (
                                  <span
                                    key={j}
                                    className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${levelStyle.badge}`}
                                  >
                                    {j}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(p)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                              p.status === 'aktif'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                            }`}
                            title="Klik untuk mengubah status Aktif/Nonaktif"
                          >
                            {p.status === 'aktif' ? (
                              <ToggleRight size={15} className="text-emerald-600" />
                            ) : (
                              <ToggleLeft size={15} className="text-slate-400" />
                            )}
                            <span>{p.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</span>
                          </button>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewProfile(p)}
                              className="p-2 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer"
                              title="Preview Profil"
                              aria-label={`Preview profil ${p.nama}`}
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                              title="Edit Profil"
                              aria-label={`Edit profil ${p.nama}`}
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Hapus Profil"
                              aria-label={`Hapus profil ${p.nama}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Card List */}
            <div className="lg:hidden space-y-3">
              {filteredProfiles.map((p, idx) => {
                const waUrl = buildWhatsappUrl(p.whatsapp);
                return (
                  <div
                    key={p.id}
                    className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-full overflow-hidden border border-slate-200 bg-emerald-700 text-white flex items-center justify-center font-bold text-sm shrink-0">
                          <SmartAvatarImg
                            src={p.foto}
                            alt={p.nama}
                            size={120}
                            fallback={<span>{getProfileInitials(p.nama)}</span>}
                          />
                        </div>
                        <div className="min-w-0">
                          <h5 className="text-sm font-bold text-slate-900 truncate">{p.nama}</h5>
                          <p className="text-xs text-emerald-700 font-medium truncate">{p.jabatan}</p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            Urutan #{p.urutan}
                            {waUrl ? ` · ${formatWhatsappDisplay(p.whatsapp)}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(p)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                          p.status === 'aktif'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {p.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>

                    {p.jenjang_pelatihan.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {formatJenjangListDisplay(p.jenjang_pelatihan).map((j) => {
                          const levelStyle = getJenjangColorStyle(j);
                          return (
                            <span
                              key={j}
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${levelStyle.badge}`}
                            >
                              {j}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                      <div className="flex items-center gap-1">
                        {!isFiltering && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0 || reordering}
                              onClick={() => handleMoveItem(p.id, -1)}
                              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
                              aria-label="Naikkan urutan"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === filteredProfiles.length - 1 || reordering}
                              onClick={() => handleMoveItem(p.id, 1)}
                              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
                              aria-label="Turunkan urutan"
                            >
                              <ArrowDown size={14} />
                            </button>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewProfile(p)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={13} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="p-2 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 cursor-pointer"
                          aria-label="Hapus profil"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Hidden File Input for Photo Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={handleSelectPhotoFile}
        className="hidden"
      />

      {/* ADD / EDIT PROFILE MODAL */}
      {showFormModal && (
        <div
          className="fixed inset-0 z-[105] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={formState.id ? 'Edit Profil Pengurus' : 'Tambah Profil Pengurus'}
        >
          <form
            onSubmit={handleSaveForm}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl my-6 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900">
                  {formState.id ? 'Edit Profil Pengurus / Pelatih' : 'Tambah Profil Pengurus / Pelatih'}
                </h3>
                <p className="text-xs text-slate-500">
                  Profil berstatus Aktif akan langsung muncul di halaman Menu Profil HW.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup form"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {formError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              {/* 1. Foto Profil (1:1 Crop & Drive Upload) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-white border border-emerald-200 bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shrink-0 shadow-xs">
                  {formState.foto ? (
                    <SmartAvatarImg
                      src={formState.foto}
                      alt={formState.nama || 'Foto Profil'}
                      size={220}
                      fallback={
                        <span className="text-xl font-bold">
                          {getProfileInitials(formState.nama)}
                        </span>
                      }
                    />
                  ) : (
                    <Camera size={26} className="text-emerald-100" />
                  )}
                </div>
                <div className="flex-1 text-center sm:text-left space-y-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      Foto Profil (Rasio Persegi 1:1)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Format JPG, JPEG, PNG, atau WebP (maks. 10MB). Dilengkapi crop posisi wajah &amp; tersimpan otomatis di Google Drive.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Upload size={14} />
                      <span>{formState.foto ? 'Ganti Foto' : 'Unggah Foto'}</span>
                    </button>
                    {formState.foto && (
                      <button
                        type="button"
                        onClick={() => setFormState((curr) => ({ ...curr, foto: '' }))}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 size={13} />
                        <span>Hapus Foto</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 2 & 3. Nama Lengkap & Jabatan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Nama Lengkap <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.nama}
                    onChange={(e) => setFormState((c) => ({ ...c, nama: e.target.value }))}
                    placeholder="Contoh: Dr. Rizki Adha, M.Pd."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Jabatan Organisasi <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required={!isCustomJabatan}
                    value={
                      isCustomJabatan
                        ? CUSTOM_JABATAN_VALUE
                        : jabatanDropdownOptions.find(
                            (opt) => opt.toLowerCase() === formState.jabatan.trim().toLowerCase()
                          ) || ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === CUSTOM_JABATAN_VALUE) {
                        setIsCustomJabatan(true);
                        setFormState((c) => {
                          const isExisting = jabatanDropdownOptions.some(
                            (opt) => opt.toLowerCase() === c.jabatan.trim().toLowerCase()
                          );
                          return { ...c, jabatan: isExisting ? '' : c.jabatan };
                        });
                      } else {
                        setIsCustomJabatan(false);
                        setFormState((c) => ({ ...c, jabatan: val }));
                      }
                    }}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">-- Pilih Jabatan Organisasi --</option>
                    {jabatanDropdownOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value={CUSTOM_JABATAN_VALUE}>
                      + Custom Jabatan (Tulis Sendiri)
                    </option>
                  </select>
                  {isCustomJabatan && (
                    <div className="pt-1 space-y-1">
                      <input
                        type="text"
                        required
                        autoFocus
                        value={formState.jabatan}
                        onChange={(e) => setFormState((c) => ({ ...c, jabatan: e.target.value }))}
                        placeholder="Ketik jabatan custom (contoh: Wakil Sekretaris / Bidang Diklat)"
                        className="w-full px-3.5 py-2.5 bg-emerald-50/40 border border-emerald-300 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                      <p className="text-[11px] text-slate-500">
                        Jabatan custom akan otomatis tersimpan ke daftar pilihan setelah profil disimpan.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Nomor WhatsApp, Status & Urutan */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-6 space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Nomor WhatsApp (Format Internasional)
                  </label>
                  <input
                    type="tel"
                    value={formState.whatsapp}
                    onChange={(e) => setFormState((c) => ({ ...c, whatsapp: e.target.value }))}
                    placeholder="6281234567890 atau 081234567890"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                  {formState.whatsapp.trim() !== '' && (
                    <p
                      className={`text-[11px] ${
                        liveWaCheck.valid ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {liveWaCheck.valid
                        ? `Tautan otomatis: ${liveWaPreviewUrl}`
                        : liveWaCheck.error}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Status Profil
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((c) => ({
                        ...c,
                        status: e.target.value as ProfilPengurusStatus,
                      }))
                    }
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-600 cursor-pointer"
                  >
                    <option value="aktif">Aktif (Tampil)</option>
                    <option value="nonaktif">Nonaktif (Sembunyi)</option>
                  </select>
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Nomor Urutan
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formState.urutan}
                    onChange={(e) =>
                      setFormState((c) => ({
                        ...c,
                        urutan: Math.max(1, parseInt(e.target.value, 10) || 1),
                      }))
                    }
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              {/* 6. Jenjang Pelatihan (Multi-select + Extensible) */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-700">
                  Jenjang Pelatihan (Dapat memilih lebih dari satu)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {mergeJenjangOptions(jenjangOptions, [
                    { jenjang_pelatihan: DEFAULT_JENJANG_PELATIHAN_OPTIONS } as any,
                  ]).map((opt) => {
                    const checked = formState.jenjang_pelatihan.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleJenjangSelection(opt)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-emerald-700 border-emerald-700 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check size={11} strokeWidth={3} />}
                        </span>
                        <span className="leading-snug">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick inline add new jenjang */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newJenjangText}
                    onChange={(e) => setNewJenjangText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomJenjang(true);
                      }
                    }}
                    placeholder="Tambah opsi jenjang baru..."
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddCustomJenjang(true)}
                    disabled={!newJenjangText.trim()}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    + Tambah Jenjang
                  </button>
                </div>
              </div>

              {/* 5. Link Media Sosial (Opsional) */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div>
                  <p className="text-xs font-bold text-slate-700">
                    Link Media Sosial &amp; Website (Opsional)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Hanya platform yang diisi URL valid yang akan tampil sebagai ikon pada kartu profil.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">Instagram</label>
                    <input
                      type="text"
                      value={formState.instagram}
                      onChange={(e) => setFormState((c) => ({ ...c, instagram: e.target.value }))}
                      placeholder="https://instagram.com/username atau @username"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">Facebook</label>
                    <input
                      type="text"
                      value={formState.facebook}
                      onChange={(e) => setFormState((c) => ({ ...c, facebook: e.target.value }))}
                      placeholder="https://facebook.com/username"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">TikTok</label>
                    <input
                      type="text"
                      value={formState.tiktok}
                      onChange={(e) => setFormState((c) => ({ ...c, tiktok: e.target.value }))}
                      placeholder="https://tiktok.com/@username atau @username"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">YouTube</label>
                    <input
                      type="text"
                      value={formState.youtube}
                      onChange={(e) => setFormState((c) => ({ ...c, youtube: e.target.value }))}
                      placeholder="https://youtube.com/@channel"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">Website</label>
                    <input
                      type="text"
                      value={formState.website}
                      onChange={(e) => setFormState((c) => ({ ...c, website: e.target.value }))}
                      placeholder="https://domainanda.com"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">Media Sosial Lainnya</label>
                    <input
                      type="text"
                      value={formState.sosial_media_lain}
                      onChange={(e) =>
                        setFormState((c) => ({ ...c, sosial_media_lain: e.target.value }))
                      }
                      placeholder="https://linkedin.com/in/..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Check size={14} />
                    <span>{formState.id ? 'Simpan Perubahan' : 'Simpan Profil'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 1:1 PHOTO CROP MODAL */}
      {cropSourceUrl && (
        <PhotoCropModal
          imageSrc={cropSourceUrl}
          nameHint={formState.nama || 'Pengurus_HW'}
          onCancel={() => setCropSourceUrl(null)}
          onComplete={({ url, isDriveUrl, warning }) => {
            setFormState((curr) => ({ ...curr, foto: url }));
            setCropSourceUrl(null);
            if (isDriveUrl) {
              showToast('success', 'Foto 1:1 berhasil diunggah ke Google Drive.');
            } else {
              showToast('info', warning || 'Foto berhasil dipotong 1:1 (pratinjau lokal).');
            }
          }}
        />
      )}

      {/* PREVIEW PROFILE MODAL */}
      {previewProfile && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Preview Kartu Profil"
          onClick={() => setPreviewProfile(null)}
        >
          <div
            className="bg-slate-50 rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-display font-bold text-slate-900">
                Preview Tampilan Menu Profil
              </h4>
              <button
                type="button"
                onClick={() => setPreviewProfile(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
                aria-label="Tutup preview"
              >
                <X size={16} />
              </button>
            </div>
            <ProfilPengurusCard profile={previewProfile} showStatusBadge />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewProfile(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[115] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Profil"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="space-y-1.5">
              <h4 className="text-base font-display font-bold text-slate-900">
                Hapus Profil Pengurus?
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Anda yakin ingin menghapus profil <strong className="text-slate-900">{deleteTarget.nama}</strong> ({deleteTarget.jabatan}) dari direktori? Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                <span>Ya, Hapus Profil</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
