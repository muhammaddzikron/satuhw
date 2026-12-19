import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BookOpen, 
  Search, 
  Filter, 
  Lock, 
  ChevronRight, 
  Clock, 
  Tag, 
  FileText,
  AlertCircle,
  ArrowLeft,
  X,
  Award,
  Download,
  LogIn,
  ExternalLink,
  MessageCircle,
  ShieldAlert,
  UserCheck,
  CreditCard,
  LayoutGrid,
  ShieldCheck,
  GraduationCap,
  Compass,
  Users,
  Building2
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService } from '../services/sheetsService';
import { Materi } from '../types';
import LoadingPage from './LoadingPage';
import { safeJsonParse, getCorsSafeUrl } from '../lib/utils';
import { normalizeTrainingKey, resolveTrainingRoleFromApp, isActiveRegisteredTrainingApp, TRAINING_ROLE_KEYS } from '../utils/trainingUtils';

const ROLE_DISPLAY: Record<string, string> = {
  semua: 'Semua',
  umum: 'Umum',
  umum_pandu: 'Umum Pandu',
  jati1: 'Jaya Melati 1 (Jati 1)',
  jayamelati1: 'Jaya Melati 1 (Jati 1)',
  jati2: 'Jaya Melati 2 (Jati 2)',
  jayamelati2: 'Jaya Melati 2 (Jati 2)',
  jari1: 'Jaya Matahari 1 (Jari 1)',
  jayamatahari1: 'Jaya Matahari 1 (Jari 1)',
  jari2: 'Jaya Matahari 2 (Jari 2)',
  jayamatahari2: 'Jaya Matahari 2 (Jari 2)',
  jawi: 'Jaya Pertiwi (Jawi)',
  jayapertiwi: 'Jaya Pertiwi (Jawi)',
  sugli: 'Dewan Sugli',
  kwarda: 'Kwarda/ PTMA',
  ptma: 'Kwarda/ PTMA'
};

const MATERI_FILTER_TABS: { key: string; label: string }[] = [
  { key: 'semua', label: 'Semua' },
  { key: 'umum', label: 'Umum' },
  { key: 'umum_pandu', label: 'Umum Pandu' },
  { key: 'jati1', label: 'Jati 1' },
  { key: 'jati2', label: 'Jati 2' },
  { key: 'jari1', label: 'Jari 1' },
  { key: 'jawi', label: 'Jawi' },
  { key: 'sugli', label: 'Dewan Sugli' },
  { key: 'kwarda', label: 'Kwarda/ PTMA' }
];

const KATEGORI_COLORS: Record<string, string> = {
  umum: 'bg-blue-100 text-blue-600',
  umum_pandu: 'bg-teal-100 text-teal-600',
  kwarda: 'bg-purple-100 text-purple-600',
  ptma: 'bg-indigo-100 text-indigo-600',
  sugli: 'bg-orange-100 text-orange-600',
  jati1: 'bg-green-100 text-green-600',
  jayamelati1: 'bg-green-100 text-green-600',
  jati2: 'bg-emerald-100 text-emerald-600',
  jayamelati2: 'bg-emerald-100 text-emerald-600',
  jari1: 'bg-yellow-100 text-yellow-600',
  jayamatahari1: 'bg-yellow-100 text-yellow-600',
  jari2: 'bg-amber-100 text-amber-600',
  jayamatahari2: 'bg-amber-100 text-amber-600',
  jawi: 'bg-rose-100 text-rose-600',
  jayapertiwi: 'bg-rose-100 text-rose-600'
};

const UPGRADE_FEES_DEFAULT: Record<string, string> = {
  jati1: 'Rp 50.000',
  jati2: 'Rp 50.000',
  jari1: 'Rp 50.000',
  jari2: 'Rp 50.000',
  jawi: 'Rp 50.000',
  sugli: 'Rp 0',
  kwarda: 'Rp 0'
};

const hasValidKtaNumber = (u?: any): boolean => {
  if (!u) return false;
  const raw = String(u.noKta ?? u.nomorKta ?? u.nbm ?? '').trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  return raw !== '-' && lower !== 'null' && lower !== 'undefined';
};

const getUserRoleCategories = (user: any, apps: any[] = []): string[] => {
  if (!user) return ['umum'];

  const isPrivileged = user.role === 'admin' || user.role === 'admin_pandu' || user.role === 'superadmin' || user.role === 'admin_diklat' || user.role === 'diklat' || user.activeRole === 'admin' || user.activeRole === 'admin_pandu' || user.activeRole === 'superadmin' || (user as any).adminType === 'diklat';
  if (isPrivileged) {
    return ['umum', 'umum_pandu', 'jati1', 'jati2', 'jari1', 'jari2', 'jawi', 'sugli', 'kwarda', 'ptma'];
  }

  const categories = new Set<string>(['umum']);
  if (hasValidKtaNumber(user)) {
    categories.add('umum_pandu');
  }

  const addCategoryByText = (txt?: string) => {
    if (!txt) return;
    const norm = normalizeTrainingKey(txt);
    if (norm) {
      categories.add(norm);
    }
  };

  // 1. Check user.role & user.activeRole
  addCategoryByText(user.role);
  addCategoryByText(user.activeRole);
  if (user.role) categories.add(normalizeTrainingKey(user.role) || user.role);
  if (user.activeRole) categories.add(normalizeTrainingKey(user.activeRole) || user.activeRole);

  // 2. Check user.roles array
  if (user.roles && Array.isArray(user.roles)) {
    user.roles.forEach(r => {
      const norm = normalizeTrainingKey(r) || r;
      categories.add(norm);
      addCategoryByText(r);
    });
  }

  // 3. Check user.pelatihan
  if (user.pelatihan) {
    if (Array.isArray(user.pelatihan)) {
      user.pelatihan.forEach(p => addCategoryByText(p));
    } else if (typeof user.pelatihan === 'string') {
      addCategoryByText(user.pelatihan);
    }
  }

  // 4. Check user.golongan & pelatihGolongan
  addCategoryByText(user.golongan);
  addCategoryByText((user as any).pelatihGolongan);

  // 5. Check active registered training applications (match by userId, email, or Nomor KTA)
  if (apps && Array.isArray(apps)) {
    const deletedIdsSet = new Set<string>();
    try {
      const delRaw = JSON.parse(localStorage.getItem('hw_deleted_training_ids') || '[]');
      if (Array.isArray(delRaw)) delRaw.forEach((v: any) => deletedIdsSet.add(String(v || '').trim()));
    } catch {}
    const normKta = (v: unknown) => {
      const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      return s.length >= 3 && !/^0+$/.test(s) ? s : '';
    };
    const userKtaKey = normKta(user.noKta || (user as any).nomorKta || (user as any).nbm);
    apps.forEach(app => {
      if (!isActiveRegisteredTrainingApp(app, deletedIdsSet)) return;
      const appKtaKey = normKta(app.noKta || app.nomorKta || app.nbm);
      const isMatch =
        (app.email && user.email && app.email.toLowerCase().trim() === user.email.toLowerCase().trim()) ||
        (app.userId && user.id && String(app.userId) === String(user.id)) ||
        Boolean(userKtaKey && appKtaKey && userKtaKey === appKtaKey);
      if (isMatch) {
        const { roleKey } = resolveTrainingRoleFromApp(app);
        categories.add(roleKey);
        addCategoryByText(app.jenisPelatihan);
        addCategoryByText(app.pelatihanAkanDiikuti);
      }
    });
  }

  return Array.from(categories);
};

export default function MateriPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, activeRole, updateUser } = useAuthStore();
  const isSuperAdmin = activeRole === 'superadmin' || user?.role === 'superadmin';
  const isPrivileged = isSuperAdmin || activeRole === 'admin' || activeRole === 'admin_pandu' || user?.role === 'admin' || user?.role === 'admin_pandu' || user?.role === 'admin_diklat' || user?.role === 'diklat';
  const hasKtaNumber = useMemo(() => hasValidKtaNumber(user), [user]);

  const [materi, setMateri] = useState<Materi[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(() => 'semua');
  const [search, setSearch] = useState('');
  const [selectedMateri, setSelectedMateri] = useState<Materi | null>(null);
  const [modalImgError, setModalImgError] = useState(false);
  const [showLoginPromptModal, setShowLoginPromptModal] = useState<Materi | null>(null);
  const [upgradeFees, setUpgradeFees] = useState<Record<string, string>>(UPGRADE_FEES_DEFAULT);
  const [waNumber, setWaNumber] = useState('6281234567890');

  useEffect(() => {
    setModalImgError(false);
  }, [selectedMateri?.id]);

  const [trainingApps, setTrainingApps] = useState<any[]>([]);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const s = await sheetsService.getSettings();
        if (Array.isArray(s.upgradeFees)) {
          const map: Record<string, string> = { ...UPGRADE_FEES_DEFAULT };
          s.upgradeFees.forEach((fee: any) => {
            if (fee.id && fee.value) {
              map[fee.id] = fee.value;
            }
          });
          setUpgradeFees(map);
        }
        if (s.waConfirmation) {
          setWaNumber(s.waConfirmation);
        }
      } catch (e) {}
    };
    fetchSettings();
  }, []);

  // Silently sync latest member KTA number from Spreadsheet so newly updated KTA unlocks Umum Pandu immediately
  useEffect(() => {
    if (!isAuthenticated || !user || isPrivileged) return;
    let isMounted = true;
    const syncMemberKta = async () => {
      try {
        const members = await sheetsService.getMembers(false);
        if (!isMounted || !Array.isArray(members)) return;
        const fresh = members.find(
          (m) =>
            (m.id && user.id && String(m.id) === String(user.id)) ||
            (m.email && user.email && m.email.toLowerCase().trim() === user.email.toLowerCase().trim())
        );
        if (fresh) {
          const freshKta = String((fresh as any).noKta ?? (fresh as any).nomorKta ?? (fresh as any).nbm ?? '').trim();
          const currentKta = String((user as any).noKta ?? (user as any).nomorKta ?? (user as any).nbm ?? '').trim();
          if (freshKta !== currentKta) {
            updateUser({
              ...user,
              noKta: freshKta,
              nomorKta: freshKta,
              nbm: freshKta,
            } as any);
          }
        }
      } catch (e) {}
    };
    syncMemberKta();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, user?.id, user?.email, isPrivileged]);

  useEffect(() => {
    if (location.state?.searchQuery) {
      setSearch(location.state.searchQuery);
    }
    if (location.state?.filter) {
      setFilter(location.state.filter);
    }
  }, [location.state]);

  useEffect(() => {
    let isMounted = true;
    const fetchMateri = async () => {
      setLoading(true);
      try {
        try {
          const apps = await sheetsService.getTrainingApplications();
          if (isMounted) setTrainingApps(apps || []);
        } catch (e) {}

        const all = await sheetsService.getMateri('semua');
        if (isMounted && Array.isArray(all) && all.length > 0) {
          setMateri(all);
        }
      } catch (error) {
        console.error('Error fetching materi:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchMateri();

    // Real-time subscription to any updates / uploads in materi and training applications
    const unsub = sheetsService.subscribeToMateri((updatedList) => {
      if (isMounted && Array.isArray(updatedList) && updatedList.length > 0) {
        setMateri(updatedList);
      }
    });
    const unsubApps = sheetsService.subscribeToTrainingApplications((updatedApps) => {
      if (isMounted && Array.isArray(updatedApps)) {
        setTrainingApps(updatedApps);
      }
    });

    return () => {
      isMounted = false;
      unsub();
      unsubApps();
    };
  }, [activeRole, user, isAuthenticated]);

  const isActiveTrainingParticipant = Boolean(
    user && (
      TRAINING_ROLE_KEYS.has(normalizeTrainingKey(user.role || '')) ||
      TRAINING_ROLE_KEYS.has(normalizeTrainingKey(user.activeRole || '')) ||
      (Array.isArray(user.roles) && user.roles.some(r => TRAINING_ROLE_KEYS.has(normalizeTrainingKey(r || '')))) ||
      (Array.isArray(user.pelatihan) && user.pelatihan.some(p => TRAINING_ROLE_KEYS.has(normalizeTrainingKey(p || '')))) ||
      trainingApps.some(app => {
        if (!app) return false;
        const deletedIdsSet = new Set<string>();
        try {
          const deletedRaw = JSON.parse(localStorage.getItem('hw_deleted_training_ids') || '[]');
          if (Array.isArray(deletedRaw)) deletedRaw.forEach((v: any) => deletedIdsSet.add(String(v).trim()));
        } catch {}
        if (!isActiveRegisteredTrainingApp(app, deletedIdsSet)) return false;
        const normKta = (v: unknown) => {
          const s = String(v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          return s.length >= 3 && !/^0+$/.test(s) ? s : '';
        };
        const userKtaKey = normKta(user.noKta || (user as any).nomorKta || (user as any).nbm);
        const appKtaKey = normKta(app.noKta || app.nomorKta || app.nbm);
        return (
          (app.email && user.email && app.email.toLowerCase().trim() === user.email.toLowerCase().trim()) ||
          (app.userId && user.id && String(app.userId) === String(user.id)) ||
          Boolean(userKtaKey && appKtaKey && userKtaKey === appKtaKey)
        );
      })
    )
  );

  const isAccountActive = Boolean(
    user && (
      user.role === 'admin' || 
      user.role === 'admin_pandu' || 
      user.role === 'superadmin' || 
      user.role === 'admin_diklat' || 
      user.role === 'diklat' || 
      user.statusAktivasi === 'Aktif' || 
      user.statusPembayaran === 'Lunas' || 
      user.isVerified === true ||
      isActiveTrainingParticipant
    )
  );

  useEffect(() => {
    if (location.state?.selectedMateriId && materi.length > 0) {
      const found = materi.find(m => m && String(m.id) === String(location.state.selectedMateriId));
      if (found) {
        const normFoundCat = normalizeTrainingKey(found.kategori) || String(found.kategori || 'umum').toLowerCase().trim();
        if (normFoundCat !== 'umum' && !isAuthenticated) {
          if (normFoundCat === 'umum_pandu') {
            setFilter('umum_pandu');
            setSearch('');
          } else {
            setShowLoginPromptModal(found);
          }
        } else if (!hasAccess(found.kategori)) {
          setFilter(normFoundCat === 'ptma' ? 'kwarda' : normFoundCat);
          if (normFoundCat === 'umum_pandu') {
            setSearch('');
          }
        } else {
          setSelectedMateri(found);
        }
      }
    }
  }, [location.state?.selectedMateriId, materi, isAuthenticated, hasKtaNumber]);

  const hasAccess = (cat: string) => {
    if (!cat || cat === 'semua') return true;
    if (isSuperAdmin || isPrivileged) return true;
    const normCat = normalizeTrainingKey(cat) || cat.toLowerCase().trim();
    if (normCat === 'umum') return true;
    if (normCat === 'umum_pandu') return isAuthenticated && hasKtaNumber;
    if (!isAuthenticated) return false;

    const userCategories = getUserRoleCategories(user, trainingApps).map(c => normalizeTrainingKey(c) || c.toLowerCase().trim());
    if (normCat === 'kwarda' || normCat === 'ptma') {
      return userCategories.includes('kwarda') || userCategories.includes('ptma') || userCategories.includes('qabilahptma');
    }
    if (normCat === 'jari1') {
      return userCategories.includes('jari1') || userCategories.includes('jari2');
    }
    return userCategories.includes(normCat);
  };

  const canViewUmumPandu = isSuperAdmin || isPrivileged || (isAuthenticated && hasKtaNumber);

  const filteredMateri = useMemo(() => {
    return (materi || []).filter(m => {
      if (!m || !m.judul) return false;
      // Materi dari Kwarda/PTMA hanya tampil jika sudah di-approve oleh Admin
      if ((m.source === 'kwarda_ptma' || m.orgCode) && m.approvalStatus && m.approvalStatus !== 'approved') {
        return false;
      }
      const searchStr = String(search || '').toLowerCase().trim();
      const kat = normalizeTrainingKey(m.kategori) || String(m.kategori || 'umum').toLowerCase().trim();
      const currentFilter = normalizeTrainingKey(filter) || String(filter || 'semua').toLowerCase().trim();

      // Anggota yang belum melengkapi Nomor KTA HW Jateng tidak dapat melihat materi Umum Pandu
      if (kat === 'umum_pandu' && !canViewUmumPandu) {
        return false;
      }
      
      let matchFilter = true;
      if (currentFilter !== 'semua') {
        if (currentFilter === 'umum') {
          matchFilter = kat === 'umum';
        } else if (currentFilter === 'kwarda') {
          matchFilter = kat === 'kwarda' || kat === 'ptma';
        } else {
          matchFilter = kat === currentFilter;
        }
      }

      let matchSearch = true;
      if (searchStr) {
        const judul = String(m.judul || '').toLowerCase();
        const konten = String(m.konten || '').toLowerCase();
        const pemateri = String(m.pemateri || '').toLowerCase();
        const orgCode = String(m.orgCode || '').toLowerCase();
        const kategoriMateri = String(m.kategoriMateri || '').toLowerCase();
        const roleDisp = (ROLE_DISPLAY[kat] || '').toLowerCase();

        matchSearch = judul.includes(searchStr) || 
          konten.includes(searchStr) || 
          pemateri.includes(searchStr) ||
          orgCode.includes(searchStr) ||
          kategoriMateri.includes(searchStr) ||
          roleDisp.includes(searchStr);
      }

      return matchFilter && matchSearch;
    });
  }, [materi, filter, search, canViewUmumPandu]);

  const handleItemClick = (item: Materi) => {
    if (!item) return;

    if (!hasAccess(item.kategori)) {
      if (!isAuthenticated) {
        setShowLoginPromptModal(item);
        return;
      }

      const normCat = normalizeTrainingKey(item.kategori) || String(item.kategori || '').toLowerCase().trim();
      setFilter(normCat === 'ptma' ? 'kwarda' : normCat);
      return;
    }

    setSelectedMateri(item);
  };

  const userRequests: string[] = useMemo(() => {
    if (!user || !user.upgradeRequests) return [];
    if (Array.isArray(user.upgradeRequests)) return user.upgradeRequests;
    if (typeof user.upgradeRequests === 'string') {
      return safeJsonParse(user.upgradeRequests, []);
    }
    return [];
  }, [user]);

  const hasRequestedUpgrade = userRequests.includes(filter);
  const categoryFee = upgradeFees[filter] || 'Rp 50.000';

  const handleWhatsAppConfirm = (catKey: string, priceStr: string) => {
    const title = ROLE_DISPLAY[catKey] || catKey;
    let text = "";
    if (priceStr === 'Rp 0') {
      text = encodeURIComponent(`Assalamu'alaikum Admin, Saya telah mengajukan upgrade ke tingkat ${title}.\n\nNama: ${user?.namaLengkap || ''}\nEmail: ${user?.email || ''}\n\nMohon verifikasi pengajuan saya. Terima kasih.`);
    } else {
      text = encodeURIComponent(`Assalamu'alaikum Admin, Saya telah mengajukan upgrade ke tingkat ${title} dengan biaya ${priceStr}.\n\nNama: ${user?.namaLengkap || ''}\nEmail: ${user?.email || ''}\n\nMohon verifikasi pengajuan saya. Terima kasih.`);
    }
    window.open(`https://wa.me/${String(waNumber).replace(/[^0-9]/g, '')}?text=${text}`, '_blank');
  };

  const handleUpgradeRequest = async (cat: string) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      setLoading(true);
      const res = await sheetsService.requestUpgrade(user.id, cat, user);
      if (res.success || !res.error) {
        const currentRequests = Array.isArray(user.upgradeRequests)
          ? [...user.upgradeRequests]
          : typeof user.upgradeRequests === 'string'
            ? safeJsonParse(user.upgradeRequests, [])
            : [];
        if (!currentRequests.includes(cat)) {
          currentRequests.push(cat);
        }
        updateUser({ ...user, upgradeRequests: currentRequests });
        alert(`Pengajuan upgrade untuk ${ROLE_DISPLAY[cat] || cat} telah dikirim dengan biaya ${upgradeFees[cat] || 'Rp 50.000'}. Silakan tunggu proses verifikasi dari petugas.`);
      } else {
        alert(res.message || 'Gagal mengirim permohonan upgrade');
      }
    } catch (error) {
      alert('Gagal mengirim permohonan upgrade');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingPage />;

  const isUmumPanduLocked = filter === 'umum_pandu' && !canViewUmumPandu;
  const noAccess = isUmumPanduLocked || (filter !== 'semua' && !hasAccess(filter) && !search);

  return (
    <div className="space-y-6 pb-10">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button 
          onClick={() => navigate('/')} 
          className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-700 hover:text-teal-700 hover:border-teal-300 transition-colors shadow-2xs font-bold text-xs cursor-pointer"
        >
          <ArrowLeft size={16} />
          <span>Beranda</span>
        </button>
        {!isAuthenticated ? (
          <div className="flex items-center gap-1.5 bg-amber-50 text-amber-800 px-3 py-1.5 rounded-full text-xs font-bold border border-amber-200">
            <Lock size={13} /> Mode Terbatas
          </div>
        ) : isSuperAdmin ? (
          <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full text-xs font-bold border border-emerald-200">
            <Award size={13} /> Super Admin
          </div>
        ) : null}
      </div>

      {/* Horizontal Hero + Search Card */}
      <div className="bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-700 text-white rounded-3xl p-5 sm:p-7 shadow-lg border border-emerald-600/30">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              <BookOpen size={13} /> Pustaka &amp; Kurikulum HW
            </span>
            <h1 className="text-xl sm:text-2xl font-display font-black text-white leading-tight">
              Materi Kepanduan Hizbul Wathan
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed max-w-2xl">
              Modul resmi, pedoman pelatihan Jaya Melati &amp; Jaya Matahari, serta materi pembinaan anggota HW Jawa Tengah.
            </p>
          </div>
          <div className="lg:col-span-5">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder={isSuperAdmin ? "Cari semua materi tersimpan (judul, isi, pemateri)..." : "Cari judul atau isi materi..."} 
                value={search || ''}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white/95 border border-white/40 rounded-xl py-3.5 pl-11 pr-10 focus:bg-white focus:ring-2 focus:ring-sky-300/60 outline-none text-sm text-slate-900 placeholder:text-slate-400 shadow-sm"
              />
              {search && (
                <button 
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-teal-700 p-1 cursor-pointer"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Super Admin Scanner Status Banner */}
      {isSuperAdmin && (
        <div className="bg-emerald-950 text-emerald-100 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm border border-emerald-800/80 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <div>
              <span className="font-bold text-white">Super Admin Access Active:</span>
              <span className="ml-1 text-emerald-200">
                Mendeteksi seluruh <strong>{materi.length}</strong> materi tersimpan (Umum, Pandu, Diklat, Sugli, Kwarda, &amp; PTMA).
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFilter('semua')}
            className="px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-700 rounded-lg text-[11px] font-bold text-white transition-colors whitespace-nowrap cursor-pointer self-end sm:self-auto"
          >
            Semua Materi ({materi.length})
          </button>
        </div>
      )}

      {/* Responsive Boxy Category Menu Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Kategori Materi
          </span>
          {!noAccess && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700 shrink-0 tabular-nums">
              <BookOpen size={14} className="text-teal-600 shrink-0" />
              <span>{filteredMateri.length} materi ditampilkan</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 lg:grid-cols-9 gap-2 sm:gap-2.5">
          {MATERI_FILTER_TABS.map((tab) => {
            const active = filter === tab.key;
            const showLockBadge = tab.key === 'umum_pandu' && !canViewUmumPandu;
            const TabIcon =
              tab.key === 'semua'
                ? LayoutGrid
                : tab.key === 'umum'
                ? BookOpen
                : tab.key === 'umum_pandu'
                ? showLockBadge
                  ? Lock
                  : ShieldCheck
                : tab.key === 'jati1' || tab.key === 'jati2'
                ? Award
                : tab.key === 'jari1'
                ? GraduationCap
                : tab.key === 'jawi'
                ? Compass
                : tab.key === 'sugli'
                ? Users
                : Building2;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`relative min-h-[76px] sm:min-h-[78px] lg:min-h-[82px] flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 sm:px-2.5 sm:py-3 rounded-2xl border text-center transition-all cursor-pointer touch-manipulation active:scale-[0.98] ${
                  active
                    ? 'bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600 text-white border-transparent shadow-sm'
                    : 'bg-slate-50/90 hover:bg-emerald-50/60 text-slate-700 hover:text-emerald-900 border-slate-200/80 hover:border-teal-300'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    active
                      ? 'bg-white/20 text-white'
                      : showLockBadge
                      ? 'bg-amber-50 text-amber-600 border border-amber-200/80'
                      : 'bg-white text-teal-700 border border-slate-200/80 shadow-2xs'
                  }`}
                >
                  <TabIcon size={16} />
                </span>
                <span className="text-[11px] sm:text-xs font-bold leading-tight line-clamp-2">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline KTA Notification Banner on 'Semua' tab when logged-in member hasn't filled Nomor KTA HW Jateng */}
      {isAuthenticated && !canViewUmumPandu && filter === 'semua' && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert size={20} />
            </div>
            <div className="space-y-1">
              <h4 className="text-xs sm:text-sm font-display font-bold text-amber-950">
                Materi Umum Pandu Terkunci — Nomor KTA HW Jateng Belum Dilengkapi
              </h4>
              <p className="text-xs text-amber-900/85 leading-relaxed">
                Untuk dapat melihat <strong>Materi Umum Pandu</strong>, silakan masukkan <strong>Nomor KTA HW Jateng</strong> pada menu <strong>Profil Data Anggota</strong>. Jika belum mempunyai KTA HW Jateng, silakan mendaftar melalui{' '}
                <a
                  href="https://kta.hwjateng.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                >
                  https://kta.hwjateng.org
                </a>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/profile', { state: { openEdit: true, focusKta: true } })}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <UserCheck size={14} />
              Isi Nomor KTA
            </button>
            <a
              href="https://kta.hwjateng.org"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-white hover:bg-amber-100/70 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              Daftar KTA
              <ExternalLink size={13} />
            </a>
          </div>
        </div>
      )}

      {/* Active Search Summary Bar */}
      {search.trim().length > 0 && !noAccess && (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-slate-700 leading-relaxed">
            Menampilkan <strong className="text-emerald-800 tabular-nums">{filteredMateri.length}</strong> hasil pencarian untuk{' '}
            <strong className="text-slate-900">&ldquo;{search.trim()}&rdquo;</strong>
          </div>
          <button
            type="button"
            onClick={() => setSearch('')}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100/70 font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X size={13} />
            Reset Pencarian
          </button>
        </div>
      )}

      {/* Materi Responsive Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
        {noAccess ? (
          isUmumPanduLocked ? (
            <div className="col-span-full bg-white rounded-3xl p-7 sm:p-10 text-center space-y-6 shadow-sm border border-amber-200/80 max-w-2xl mx-auto w-full">
              <div className="w-20 h-20 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-200 shadow-xs">
                <CreditCard size={38} />
              </div>

              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  <Lock size={12} /> Materi Umum Pandu Terkunci
                </span>
                <h3 className="text-xl font-display font-black text-slate-900">
                  Lengkapi Nomor KTA HW Jateng
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                  {isAuthenticated ? (
                    <>
                      Materi kategori <span className="font-bold text-teal-700">Umum Pandu</span> hanya dapat dilihat oleh anggota yang telah melengkapi <span className="font-bold text-slate-900">Nomor KTA HW Jateng</span>.
                    </>
                  ) : (
                    <>
                      Materi kategori <span className="font-bold text-teal-700">Umum Pandu</span> khusus untuk anggota yang telah login dan melengkapi <span className="font-bold text-slate-900">Nomor KTA HW Jateng</span> di Profil Data Anggota.
                    </>
                  )}
                </p>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 sm:p-5 text-left space-y-2.5 max-w-lg mx-auto">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert size={18} className="text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    <p>
                      <strong className="text-slate-900">Sudah memiliki KTA HW Jateng?</strong> Silakan masukkan Nomor KTA HW Jateng Anda di menu <strong>Profil Data Anggota</strong> agar Materi Umum Pandu langsung terbuka.
                    </p>
                    <p>
                      <strong className="text-slate-900">Belum mempunyai KTA HW Jateng?</strong> Silakan mendaftar secara resmi melalui tautan:{' '}
                      <a
                        href="https://kta.hwjateng.org"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 break-all"
                      >
                        https://kta.hwjateng.org
                      </a>
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-lg mx-auto pt-1">
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => navigate('/profile', { state: { openEdit: true, focusKta: true } })}
                    className="w-full sm:flex-1 py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md shadow-emerald-700/15 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <UserCheck size={16} />
                    Masukkan Nomor KTA di Profil
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="w-full sm:flex-1 py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md shadow-emerald-700/15 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn size={16} />
                    Login Anggota Sekarang
                  </button>
                )}

                <a
                  href="https://kta.hwjateng.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 py-3.5 px-5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs transition-all flex items-center justify-center gap-2"
                >
                  <span>Daftar di kta.hwjateng.org</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>
          ) : (
            <div className="col-span-full bg-white rounded-3xl p-8 sm:p-10 text-center space-y-6 shadow-sm border border-gray-100 max-w-2xl mx-auto w-full">
              <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-2 border border-rose-100">
                <Lock size={40} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-display font-bold text-gray-800">Maaf Belum mempunyai Akses</h3>
                <p className="text-sm text-gray-500 max-w-xs mx-auto">
                  Materi kategori <span className="font-bold text-hw-green">{ROLE_DISPLAY[filter] || filter}</span> hanya tersedia untuk anggota dengan akses khusus.
                </p>
              </div>

              {hasRequestedUpgrade ? (
                <div className="space-y-4 max-w-sm mx-auto pt-2">
                  <div className="p-4 bg-amber-50 border border-amber-200/80 rounded-2xl text-left space-y-2 shadow-sm">
                    <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
                      <Clock size={18} className="text-amber-600 shrink-0" />
                      <span>Telah Mengajukan Upgrade</span>
                    </div>
                    <p className="text-xs text-amber-700 leading-relaxed">
                      Anda telah mengajukan upgrade untuk tingkat <span className="font-extrabold text-amber-900">{ROLE_DISPLAY[filter] || filter}</span> dengan biaya <span className="font-extrabold text-amber-900">{categoryFee}</span>. Silakan tunggu proses verifikasi dari petugas.
                    </p>
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    <button 
                      disabled
                      className="w-full py-3.5 rounded-2xl bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center gap-2 cursor-not-allowed border border-amber-200"
                    >
                      <Clock size={16} />
                      Menunggu Verifikasi Petugas
                    </button>
                    {waNumber && (
                      <button
                        type="button"
                        onClick={() => handleWhatsAppConfirm(filter, categoryFee)}
                        className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-emerald-600/10 cursor-pointer"
                      >
                        <MessageCircle size={16} />
                        Konfirmasi via WhatsApp Admin
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <button 
                  onClick={() => handleUpgradeRequest(filter)}
                  className="w-full max-w-xs mx-auto py-4 rounded-2xl bg-hw-green text-white font-bold shadow-lg shadow-hw-green/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Award size={20} />
                  UPGRADE SEKARANG
                </button>
              )}
            </div>
          )
        ) : filteredMateri.length > 0 ? (
          filteredMateri.map((item, index) => {
            const normCat = normalizeTrainingKey(item.kategori) || String(item.kategori || 'umum').toLowerCase().trim();
            const itemHasAccess = hasAccess(item.kategori);
            const descriptionText = String(item.konten || '').trim();
            const dateText = item.tanggal ? new Date(item.tanggal).toLocaleDateString('id-ID') : 'Materi HW';

            return (
              <motion.article
                key={`materi-${item.id}-${index}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.03, 0.24), duration: 0.18 }}
                onClick={() => handleItemClick(item)}
                className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200/80 hover:border-emerald-300 hover:shadow-md transition-all group flex flex-col justify-between gap-3.5 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl p-1.5 shrink-0 bg-slate-50 flex items-center justify-center border border-slate-200/70 overflow-hidden">
                      <img
                        src={getCorsSafeUrl(item.coverImage, item.updatedAt || item.id) || 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'}
                        alt={item.judul}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (!target.dataset.fallbackApplied) {
                            target.dataset.fallbackApplied = '1';
                            target.src = 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png';
                          }
                        }}
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-slate-500">
                        <span className="text-emerald-700 font-bold">
                          {ROLE_DISPLAY[item.kategori] || item.kategori}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{dateText}</span>
                        {item.orgCode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-indigo-700">{item.orgCode}</span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display font-bold text-slate-900 text-sm sm:text-[15px] leading-snug break-words group-hover:text-emerald-700 transition-colors">
                        {item.judul}
                      </h3>

                      {item.pemateri && (
                        <p className="text-[11px] text-slate-500 truncate">
                          Oleh: <span className="font-semibold text-slate-700">{item.pemateri}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {descriptionText && (
                    <p className="text-xs text-slate-600 leading-relaxed text-justify line-clamp-3 break-words">
                      {descriptionText}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0 text-[11px] font-medium">
                    {!itemHasAccess ? (
                      !isAuthenticated ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <Lock size={12} className="shrink-0" />
                          <span className="truncate">Perlu Login</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                          <Lock size={12} className="shrink-0" />
                          <span className="truncate">Khusus {ROLE_DISPLAY[normCat] || item.kategori}</span>
                        </span>
                      )
                    ) : (
                      <span className="text-slate-500">Klik untuk membaca detail</span>
                    )}
                  </div>

                  {!itemHasAccess ? (
                    !isAuthenticated ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowLoginPromptModal(item);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] bg-amber-50 text-amber-800 rounded-xl hover:bg-amber-100 transition-colors border border-amber-200 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                        title="Login untuk mengakses materi ini"
                      >
                        <Lock size={14} />
                        <span>Log In</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFilter(normCat === 'ptma' ? 'kwarda' : normCat);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] bg-amber-50 text-amber-800 rounded-xl hover:bg-amber-100 transition-colors border border-amber-200 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                        title={`Memerlukan role ${ROLE_DISPLAY[normCat] || item.kategori}`}
                      >
                        <Lock size={14} />
                        <span>Terkunci</span>
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleItemClick(item);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[36px] bg-emerald-50 text-emerald-800 rounded-xl group-hover:bg-emerald-700 group-hover:text-white transition-colors border border-emerald-200/80 group-hover:border-emerald-700 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      title="Buka / Baca Materi"
                    >
                      <BookOpen size={14} />
                      <span>Buka</span>
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })
        ) : (
          <div className="col-span-full text-center py-16 px-6 sm:px-10 space-y-4 bg-white rounded-3xl border border-slate-200/80">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-300">
              <FileText size={32} />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-slate-800">Materi Tidak Ditemukan</h4>
              <p className="text-xs text-slate-500">Coba gunakan kata kunci lain atau filter kategori yang berbeda.</p>
            </div>
          </div>
        )}
      </div>

      {!isAuthenticated && (
        <div className="bg-hw-blue/10 p-5 rounded-3xl border border-hw-blue/20 flex gap-4 items-start">
          <AlertCircle className="text-hw-blue shrink-0" size={24} />
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-hw-blue">Akses Premium</h4>
            <p className="text-xs text-gray-600 leading-relaxed">Anda saat ini berada dalam mode umum. Silakan login untuk mendapatkan akses ke materi Jati, Jari, dan lainnya.</p>
            <Link to="/login" className="inline-block pt-1 text-xs font-black text-hw-blue hover:underline">MASUK SEKARANG &rarr;</Link>
          </div>
        </div>
      )}

      {/* Lock Prompt Modal for 'umum_pandu' when guest */}
      <AnimatePresence>
        {showLoginPromptModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-5 border border-amber-100 relative text-center"
            >
              <button 
                onClick={() => setShowLoginPromptModal(null)}
                className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 bg-gray-50 rounded-full"
              >
                <X size={18} />
              </button>

              <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-100 shadow-sm mt-2">
                <Lock size={32} />
              </div>

              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-widest bg-teal-100 text-teal-700">
                  Kategori: {ROLE_DISPLAY[normalizeTrainingKey(showLoginPromptModal.kategori)] || showLoginPromptModal.kategori}
                </span>
                <h3 className="text-base font-display font-bold text-gray-900 leading-snug">
                  {showLoginPromptModal.judul}
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed pt-1">
                  Materi <span className="font-bold text-teal-700">{ROLE_DISPLAY[normalizeTrainingKey(showLoginPromptModal.kategori)] || 'Khusus Anggota'}</span> hanya dapat dibuka setelah Anda melakukan login sebagai anggota dengan hak akses yang sesuai.
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLoginPromptModal(null)}
                  className="flex-1 py-3 bg-gray-100 text-gray-600 text-xs font-bold rounded-2xl hover:bg-gray-200 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLoginPromptModal(null);
                    navigate('/login');
                  }}
                  className="flex-1 py-3 bg-amber-500 text-white text-xs font-bold rounded-2xl hover:bg-amber-600 transition-colors shadow-lg shadow-amber-500/20 flex items-center justify-center gap-1.5"
                >
                  <LogIn size={16} />
                  Login Sekarang
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Detail Materi Modal */}
      <AnimatePresence>
        {selectedMateri && (
          <div
            onClick={() => setSelectedMateri(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-slate-950/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[92dvh] sm:max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200/80"
            >
              {/* Modal Header */}
              <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-500">
                    <span className="text-emerald-700 font-bold">
                      {ROLE_DISPLAY[selectedMateri.kategori] || selectedMateri.kategori}
                    </span>
                    {selectedMateri.tanggal && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {new Date(selectedMateri.tanggal).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </span>
                      </>
                    )}
                    {selectedMateri.pemateri && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-600">Oleh: {selectedMateri.pemateri}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base sm:text-xl font-display font-bold text-slate-900 leading-snug break-words">
                    {selectedMateri.judul}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedMateri(null)}
                  aria-label="Tutup detail materi"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 transition-colors shrink-0 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
                {selectedMateri.coverImage && (
                  <div className="w-full rounded-2xl bg-slate-50 border border-slate-200/70 p-4 sm:p-5 flex items-center justify-center min-h-[148px] sm:min-h-[192px]">
                    {!modalImgError ? (
                      <img
                        src={getCorsSafeUrl(selectedMateri.coverImage, selectedMateri.updatedAt || selectedMateri.id)}
                        alt={selectedMateri.judul}
                        referrerPolicy="no-referrer"
                        onError={() => setModalImgError(true)}
                        className="max-h-36 sm:max-h-48 w-auto max-w-full object-contain mx-auto"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 text-slate-400 py-4">
                        <BookOpen size={36} className="text-emerald-600/60" />
                        <span className="text-xs font-medium text-slate-500">Materi Kepanduan Hizbul Wathan</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="bg-slate-50/80 border border-slate-200/70 rounded-2xl p-4 sm:p-5 space-y-3">
                  {(selectedMateri.konten || 'Tidak ada uraian ringkas untuk materi ini.')
                    .split(/\n\s*\n/)
                    .map((para) => para.trim())
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p
                        key={idx}
                        className="text-xs sm:text-sm text-slate-700 leading-relaxed sm:leading-7 whitespace-pre-line text-justify break-words"
                      >
                        {para}
                      </p>
                    ))}
                </div>
              </div>

              {/* Footer Action */}
              <div className="px-5 sm:px-6 py-4 border-t border-slate-100 bg-white flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                {selectedMateri.driveUrl ? (
                  <a
                    href={selectedMateri.driveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3.5 px-5 min-h-[44px] bg-hw-green text-white text-xs sm:text-sm font-bold rounded-2xl hover:bg-emerald-700 transition-colors shadow-sm flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Download size={18} className="shrink-0" />
                    <span>Buka File / Google Drive</span>
                    <ExternalLink size={14} className="opacity-80 shrink-0" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedMateri(null)}
                    className="w-full py-3 px-5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold rounded-2xl transition-colors cursor-pointer"
                  >
                    Tutup
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

