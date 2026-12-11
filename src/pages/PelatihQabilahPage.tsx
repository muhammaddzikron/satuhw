import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import {
  SktBundleData,
  SktExamSession,
  SktJenjangId,
  SktTingkatId,
  User,
} from '../types';
import { sktService } from '../services/sktService';
import { sheetsService } from '../services/sheetsService';
import { kwardaPtmaService } from '../services/kwardaPtmaService';
import { canManageSktAdmin, isPelatihQabilahUser } from '../utils/authRoles';
import { getKwardaPtmaByCode, getKwardaPtmaMasterList } from '../utils/kwardaPtmaUtils';
import {
  canDownloadStl,
  extractMemberKtaNumber,
  formatIndonesianDateTime,
  getActiveQuestionsForLevel,
  getPelatihAssignmentsForUser,
  getSktFullLabel,
  getSktStatusMeta,
  getTingkatListForJenjang,
  normalizeQabilahCompare,
  SKT_ALL_TINGKAT,
  SKT_JENJANG_CATALOG,
} from '../utils/sktUtils';
import { SktExamModal } from '../components/skt/SktExamModal';
import { SktStlModal } from '../components/skt/SktStlModal';

interface StagedParticipant {
  memberId: string;
  namaLengkap: string;
  email?: string;
  noKta?: string;
  qabilahName: string;
}

export default function PelatihQabilahPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [bundle, setBundle] = useState<SktBundleData>(() => sktService.getLocalSnapshot());
  const [members, setMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState<'manajemen' | 'ujian' | 'riwayat'>('manajemen');

  // Tab 1: Manajemen SKT state
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');
  const [adminFallbackOrgCode, setAdminFallbackOrgCode] = useState<string>('01');
  const [adminFallbackQabilah, setAdminFallbackQabilah] = useState<string>('');
  const [orgQabilahOptions, setOrgQabilahOptions] = useState<Array<{ id: string; namaQabilah: string }>>([]);

  const [selectedJenjang, setSelectedJenjang] = useState<SktJenjangId>('athfal');
  const [selectedTingkat, setSelectedTingkat] = useState<SktTingkatId>('melati_1');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberQabilahFilter, setMemberQabilahFilter] = useState<'assigned' | 'all'>('assigned');
  const [stagedMembers, setStagedMembers] = useState<StagedParticipant[]>([]);
  const [savingParticipants, setSavingParticipants] = useState(false);

  // Tab 2: Ujian Kenaikan Tingkat filters
  const [examSearch, setExamSearch] = useState('');
  const [examStatusFilter, setExamStatusFilter] = useState<string>('all');
  const [examJenjangFilter, setExamJenjangFilter] = useState<string>('all');

  // Modals & Toast
  const [activeExamModal, setActiveExamModal] = useState<SktExamSession | null>(null);
  const [activeStlModal, setActiveStlModal] = useState<SktExamSession | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const loadData = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const [sktData, allMembers] = await Promise.all([
        sktService.getBundle({ forceRefresh: force, actor: user }),
        sheetsService.getMembers(false).catch(() => []),
      ]);
      setBundle(sktData);
      setMembers(Array.isArray(allMembers) ? allMembers : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(true);
    return sktService.subscribe((info) => {
      setBundle(sktService.getLocalSnapshot());
      if (info?.forceRefresh) {
        sktService.getBundle({ forceRefresh: true, actor: user }).then(setBundle).catch(() => {});
      }
    });
  }, [user?.id]);

  const isAdmin = useMemo(() => canManageSktAdmin(user), [user]);
  const myAssignments = useMemo(
    () => getPelatihAssignmentsForUser(user, bundle.pelatihList),
    [user, bundle.pelatihList]
  );
  const hasPelatihAccess = useMemo(
    () => isPelatihQabilahUser(user, bundle.pelatihList) || isAdmin,
    [user, bundle.pelatihList, isAdmin]
  );

  // Initialize selected assignment automatically
  useEffect(() => {
    if (myAssignments.length > 0) {
      if (!selectedAssignmentId || !myAssignments.some((a) => a.id === selectedAssignmentId)) {
        setSelectedAssignmentId(myAssignments[0].id);
      }
    }
  }, [myAssignments, selectedAssignmentId]);

  const activeAssignment = useMemo(() => {
    if (myAssignments.length > 0) {
      return myAssignments.find((a) => a.id === selectedAssignmentId) || myAssignments[0];
    }
    return null;
  }, [myAssignments, selectedAssignmentId]);

  // Pre-fill fallback org & qabilah from Pelatih's member profile when no explicit SKT_PELATIH assignment exists
  useEffect(() => {
    if (myAssignments.length > 0 || (!isAdmin && !hasPelatihAccess)) return;
    const rawKwarda = String(user?.asalKwarda || '').trim().toLowerCase();
    const rawQabilah = String(user?.qabilah || (user as any)?.asalQabilah || '').trim();
    if (rawKwarda) {
      const cleanKwarda = rawKwarda.replace(/^(kabupaten|kota|kwarda|kab\.?)\s+/i, '').trim();
      const matchedOrg = getKwardaPtmaMasterList().find((o) => {
        const oName = o.name.toLowerCase();
        const oClean = oName.replace(/^(kabupaten|kota|kwarda|kab\.?)\s+/i, '').trim();
        return (
          o.code === rawKwarda ||
          o.kodeWilayah.toLowerCase() === rawKwarda ||
          oName === rawKwarda ||
          (cleanKwarda && (oClean.includes(cleanKwarda) || cleanKwarda.includes(oClean)))
        );
      });
      if (matchedOrg) {
        setAdminFallbackOrgCode(matchedOrg.code);
      }
    }
    if (rawQabilah && !adminFallbackQabilah) {
      setAdminFallbackQabilah(rawQabilah);
    }
  }, [myAssignments.length, isAdmin, hasPelatihAccess, user?.asalKwarda, user?.qabilah]);

  // Resolve active org & qabilah scope (locked to explicit SKT_PELATIH assignment if present; role-based Pelatih Qabilah or Admin can pick org/Qabilah)
  const resolvedOrgCode = activeAssignment?.orgCode || (isAdmin || hasPelatihAccess ? adminFallbackOrgCode : '');
  const resolvedOrg = useMemo(() => getKwardaPtmaByCode(resolvedOrgCode), [resolvedOrgCode]);
  const resolvedQabilahName =
    activeAssignment?.qabilahName ||
    (isAdmin || hasPelatihAccess ? adminFallbackQabilah || user?.qabilah || resolvedOrg?.name || '' : user?.qabilah || '');

  // Load Qabilah dropdown options when Admin or role-based Pelatih Qabilah selects an Org without explicit SKT_PELATIH row
  useEffect(() => {
    if (!resolvedOrgCode) return;
    let cancelled = false;
    kwardaPtmaService
      .getOrgWorkspaceData(resolvedOrgCode, resolvedOrg?.type === 'Kwarda', false)
      .then((ws) => {
        if (!cancelled) {
          setOrgQabilahOptions(
            ws.qabilah.map((q) => ({ id: q.id, namaQabilah: q.namaQabilah }))
          );
          if ((isAdmin || hasPelatihAccess) && !adminFallbackQabilah && !user?.qabilah && ws.qabilah.length > 0) {
            setAdminFallbackQabilah(ws.qabilah[0].namaQabilah);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [resolvedOrgCode, resolvedOrg?.type, isAdmin, hasPelatihAccess]);

  // Keep Tingkat synced with Jenjang
  const tingkatOptions = useMemo(
    () => getTingkatListForJenjang(selectedJenjang),
    [selectedJenjang]
  );
  useEffect(() => {
    if (!tingkatOptions.some((t) => t.id === selectedTingkat) && tingkatOptions[0]) {
      setSelectedTingkat(tingkatOptions[0].id);
    }
  }, [tingkatOptions, selectedTingkat]);

  // Scope exams to this Pelatih's assigned Qabilah(s) (or selected Kwarda/Qabilah when holding pelatih_qabilah role directly)
  const scopedExams = useMemo(() => {
    if (isAdmin && myAssignments.length === 0) return bundle.ujian;
    if (myAssignments.length > 0) {
      return bundle.ujian.filter((u) =>
        myAssignments.some(
          (a) =>
            a.orgCode === u.orgCode &&
            normalizeQabilahCompare(a.qabilahName) === normalizeQabilahCompare(u.qabilahName)
        )
      );
    }
    // Fallback when user holds pelatih_qabilah role directly on Users sheet
    const myQ = normalizeQabilahCompare(user?.qabilah);
    const activeQ = normalizeQabilahCompare(resolvedQabilahName);
    return bundle.ujian.filter(
      (u) =>
        String(u.pelatihId) === String(user?.id) ||
        (myQ && normalizeQabilahCompare(u.qabilahName) === myQ) ||
        (resolvedOrgCode &&
          u.orgCode === resolvedOrgCode &&
          (!activeQ || normalizeQabilahCompare(u.qabilahName) === activeQ))
    );
  }, [bundle.ujian, myAssignments, isAdmin, user?.id, user?.qabilah, resolvedOrgCode, resolvedQabilahName]);

  const scopedStlList = useMemo(() => {
    const examIds = new Set(scopedExams.map((e) => e.id));
    return bundle.stlList.filter((s) => examIds.has(s.examId));
  }, [bundle.stlList, scopedExams]);

  // KPI Statistics
  const stats = useMemo(() => {
    const totalPeserta = scopedExams.length;
    const sedangUjian = scopedExams.filter((e) => e.status === 'sedang_diuji').length;
    const lulus = scopedExams.filter((e) => e.status === 'lulus').length;
    const belumTuntas = scopedExams.filter(
      (e) => e.status === 'belum_tuntas' || e.status === 'belum_dimulai'
    ).length;
    const totalStl = scopedStlList.length;
    return { totalPeserta, sedangUjian, lulus, belumTuntas, totalStl };
  }, [scopedExams, scopedStlList]);

  // Chart data: UKT progress by Tingkat in this Qabilah
  const chartRows = useMemo(() => {
    const rows = SKT_ALL_TINGKAT.map((t) => {
      const items = scopedExams.filter((e) => e.tingkat === t.id);
      return {
        tingkat: t,
        total: items.length,
        lulus: items.filter((e) => e.status === 'lulus').length,
        belumTuntas: items.filter((e) => e.status !== 'lulus').length,
      };
    });
    const nonEmpty = rows.filter((r) => r.total > 0);
    return nonEmpty.length > 0 ? nonEmpty : rows.slice(0, 6);
  }, [scopedExams]);

  const maxChartVal = useMemo(
    () => Math.max(1, ...chartRows.map((r) => r.total)),
    [chartRows]
  );

  // Member search suggestions (STRICTLY displays ONLY Nama Anggota and Asal Qabilah)
  const filteredMemberSuggestions = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const targetQNorm = normalizeQabilahCompare(resolvedQabilahName);
    const targetOrgName = String(resolvedOrg?.name || '').toLowerCase();
    const stagedSet = new Set(stagedMembers.map((s) => s.memberId));

    return members
      .filter((m) => {
        if (!m.id || !m.namaLengkap) return false;
        if (stagedSet.has(String(m.id))) return false;
        if (['superadmin', 'diklat'].includes(String(m.role || '').toLowerCase())) return false;

        // Scope filter by Qabilah / Kwarda
        if (memberQabilahFilter === 'assigned' && resolvedQabilahName) {
          const mQNorm = normalizeQabilahCompare(m.qabilah || m.asalQabilah);
          const mKwarda = String(m.asalKwarda || '').toLowerCase();
          const qMatch =
            Boolean(targetQNorm && mQNorm && (mQNorm.includes(targetQNorm) || targetQNorm.includes(mQNorm)));
          const orgMatch = Boolean(targetOrgName && mKwarda && (mKwarda.includes(targetOrgName) || targetOrgName.includes(mKwarda)));
          if (!qMatch && !orgMatch) return false;
        }

        if (q) {
          const nameHit = String(m.namaLengkap || '').toLowerCase().includes(q);
          const qabHit = String(m.qabilah || m.asalQabilah || '').toLowerCase().includes(q);
          return nameHit || qabHit;
        }
        return true;
      })
      .slice(0, 30);
  }, [members, memberSearch, memberQabilahFilter, resolvedQabilahName, resolvedOrg?.name, stagedMembers]);

  const activeBankCount = useMemo(
    () => getActiveQuestionsForLevel(bundle.bankSoal, selectedJenjang, selectedTingkat).length,
    [bundle.bankSoal, selectedJenjang, selectedTingkat]
  );

  const handleStageMember = (m: User) => {
    // Check duplicate active or already graduated exam
    const existing = bundle.ujian.find(
      (u) =>
        String(u.memberId) === String(m.id) &&
        u.jenjang === selectedJenjang &&
        u.tingkat === selectedTingkat
    );
    if (existing) {
      showToast(
        'error',
        `${m.namaLengkap} ${
          existing.status === 'lulus'
            ? 'sudah LULUS pada tingkatan ini'
            : 'sudah terdaftar pada ujian aktif tingkatan ini'
        }.`
      );
      return;
    }

    setStagedMembers((prev) => [
      ...prev,
      {
        memberId: String(m.id),
        namaLengkap: m.namaLengkap,
        email: m.email,
        noKta: extractMemberKtaNumber(m),
        qabilahName: m.qabilah || m.asalQabilah || resolvedQabilahName || '-',
      },
    ]);
  };

  const handleSaveParticipants = async () => {
    if (!resolvedOrgCode || !resolvedQabilahName) {
      showToast('error', 'Identitas Kwarda / Qabilah penugasan belum lengkap. Hubungi Admin.');
      return;
    }
    if (stagedMembers.length === 0) {
      showToast('error', 'Pilih minimal satu peserta ujian terlebih dahulu.');
      return;
    }

    setSavingParticipants(true);
    try {
      const res = await sktService.registerParticipants(
        {
          orgCode: resolvedOrgCode,
          qabilahId: activeAssignment?.qabilahId || '',
          qabilahName: resolvedQabilahName,
          jenjang: selectedJenjang,
          tingkat: selectedTingkat,
          members: stagedMembers,
        },
        user
      );
      if (!res.ok) {
        showToast('error', res.error || 'Gagal menyimpan daftar peserta.');
        return;
      }
      setStagedMembers([]);
      setBundle(sktService.getLocalSnapshot());
      const skippedNote =
        res.skipped.length > 0 ? ` (${res.skipped.length} dilewati karena duplikat)` : '';
      showToast(
        'success',
        `Berhasil menyimpan ${res.added.length} peserta ke Ujian Kenaikan Tingkat${skippedNote}.`
      );
      setActiveTab('ujian');
    } finally {
      setSavingParticipants(false);
    }
  };

  const handleDeleteUnstartedParticipant = async (exam: SktExamSession) => {
    const res = await sktService.removeParticipant(exam.participantId, user);
    if (!res.ok) {
      showToast('error', res.error || 'Gagal menghapus peserta.');
      return;
    }
    setBundle(sktService.getLocalSnapshot());
    showToast('success', `Peserta ${exam.namaLengkap} dihapus dari daftar ujian.`);
  };

  // Filtered exams for Tab 2
  const filteredExams = useMemo(() => {
    return scopedExams.filter((e) => {
      if (examStatusFilter !== 'all' && e.status !== examStatusFilter) return false;
      if (examJenjangFilter !== 'all' && e.jenjang !== examJenjangFilter) return false;
      if (examSearch.trim()) {
        const q = examSearch.trim().toLowerCase();
        return (
          e.namaLengkap.toLowerCase().includes(q) ||
          e.qabilahName.toLowerCase().includes(q) ||
          getSktFullLabel(e.jenjang, e.tingkat).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scopedExams, examStatusFilter, examJenjangFilter, examSearch]);

  // Chronological attempt history across scoped exams (Tab 3)
  const historyRows = useMemo(() => {
    const items: Array<{
      id: string;
      date: string;
      pesertaName: string;
      qabilahName: string;
      levelLabel: string;
      attemptNo: number;
      pelatihName: string;
      progressPercent: number;
      tuntasCount: number;
      totalQuestions: number;
      status: SktExamSession['status'];
      catatan?: string;
      exam: SktExamSession;
    }> = [];

    scopedExams.forEach((ex) => {
      (ex.attemptHistory || []).forEach((att) => {
        items.push({
          id: `${ex.id}-${att.attemptNo}`,
          date: att.date,
          pesertaName: ex.namaLengkap,
          qabilahName: ex.qabilahName,
          levelLabel: getSktFullLabel(ex.jenjang, ex.tingkat),
          attemptNo: att.attemptNo,
          pelatihName: att.pelatihName,
          progressPercent: att.progressPercent,
          tuntasCount: att.tuntasCount,
          totalQuestions: att.totalQuestions,
          status: att.status,
          catatan: att.catatan,
          exam: ex,
        });
      });
    });

    return items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [scopedExams]);

  // RBAC Guard: Regular members cannot access Pelatih Qabilah page
  if (!isAuthenticated || !user || (!loading && !hasPelatihAccess)) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock size={28} />
        </div>
        <h2 className="text-xl font-display font-black text-slate-900">
          Akses Khusus Pelatih Qabilah
        </h2>
        <p className="text-sm text-slate-600">
          Halaman <strong>Dasbor Pelatih Qabilah – SKT HW</strong> hanya dapat diakses oleh anggota yang telah ditetapkan sebagai <strong>Pelatih Qabilah</strong> oleh Admin SATU HW.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors"
        >
          <ArrowLeft size={15} />
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-14">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 right-4 z-50 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-2 max-w-md ${
            toast.type === 'success'
              ? 'bg-emerald-700 text-white border-emerald-600'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Hero Header */}
      <div className="bg-gradient-to-br from-emerald-900 via-teal-900 to-slate-900 rounded-[2rem] p-5 sm:p-7 text-white shadow-xl relative overflow-hidden">
        <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white transition-colors"
              >
                <ArrowLeft size={12} /> Beranda
              </Link>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[11px] font-bold">
                <Shield size={12} /> Pelatih Qabilah
              </span>
              {activeAssignment && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold">
                  Qabilah {activeAssignment.qabilahName} · {activeAssignment.orgName}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-black tracking-tight">
              Dasbor Pelatih Qabilah — SKT HW
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/85 max-w-2xl">
              Manajemen Ujian Kenaikan Tingkat (UKT), penilaian Syarat Kenaikan Tingkat secara digital, ujian ulang, dan penerbitan Surat Tanda Lulus (STL) resmi Hizbul Wathan.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              <span>Sinkron Spreadsheet</span>
            </button>
          </div>
        </div>

        {/* 5 KPI Summary Cards */}
        <div className="relative z-10 mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-emerald-300 text-[11px] font-bold uppercase tracking-wider">
              <span>Total Peserta</span>
              <Users size={15} />
            </div>
            <p className="text-2xl font-black text-white mt-1">{stats.totalPeserta}</p>
            <span className="text-[10px] text-emerald-100/75">Terdaftar UKT</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-sky-300 text-[11px] font-bold uppercase tracking-wider">
              <span>Sedang Ujian</span>
              <Clock size={15} />
            </div>
            <p className="text-2xl font-black text-white mt-1">{stats.sedangUjian}</p>
            <span className="text-[10px] text-emerald-100/75">Proses penilaian</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-lime-300 text-[11px] font-bold uppercase tracking-wider">
              <span>Peserta Lulus</span>
              <CheckCircle2 size={15} />
            </div>
            <p className="text-2xl font-black text-white mt-1">{stats.lulus}</p>
            <span className="text-[10px] text-emerald-100/75">Tuntas 100%</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-orange-300 text-[11px] font-bold uppercase tracking-wider">
              <span>Belum Tuntas</span>
              <AlertCircle size={15} />
            </div>
            <p className="text-2xl font-black text-white mt-1">{stats.belumTuntas}</p>
            <span className="text-[10px] text-emerald-100/75">Menunggu / Ujian ulang</span>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-3.5 col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between text-amber-300 text-[11px] font-bold uppercase tracking-wider">
              <span>STL Terbit</span>
              <Award size={15} />
            </div>
            <p className="text-2xl font-black text-white mt-1">{stats.totalStl}</p>
            <span className="text-[10px] text-emerald-100/75">Surat Tanda Lulus</span>
          </div>
        </div>
      </div>

      {/* Simple UKT Progress Chart */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-emerald-700" />
            <h2 className="font-display font-bold text-sm sm:text-base text-slate-900">
              Grafik Perkembangan Pelaksanaan UKT Qabilah
            </h2>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Lulus
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-orange-400" /> Belum Tuntas / Proses
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {chartRows.map((row) => {
            const lulusPct = Math.round((row.lulus / maxChartVal) * 100);
            const pendingPct = Math.round((row.belumTuntas / maxChartVal) * 100);
            return (
              <div key={row.tingkat.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <div className="flex items-end gap-1.5 h-20 pt-2">
                  <div className="flex-1 bg-slate-200/70 rounded-t-lg h-full flex items-end overflow-hidden">
                    <div
                      className="w-full bg-gradient-to-t from-emerald-600 to-teal-400 rounded-t-lg transition-all duration-300"
                      style={{ height: `${row.lulus > 0 ? Math.max(12, lulusPct) : 0}%` }}
                      title={`Lulus: ${row.lulus}`}
                    />
                  </div>
                  <div className="flex-1 bg-slate-200/70 rounded-t-lg h-full flex items-end overflow-hidden">
                    <div
                      className="w-full bg-gradient-to-t from-orange-500 to-amber-400 rounded-t-lg transition-all duration-300"
                      style={{ height: `${row.belumTuntas > 0 ? Math.max(12, pendingPct) : 0}%` }}
                      title={`Belum Tuntas: ${row.belumTuntas}`}
                    />
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 truncate">{row.tingkat.label}</p>
                  <p className="text-[10px] text-slate-500">
                    Total {row.total} · <span className="text-emerald-700 font-bold">{row.lulus} Lulus</span>
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Sub-Navigation Tabs */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('manajemen')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'manajemen'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <UserPlus size={15} />
          <span>1. Manajemen SKT</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ujian')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'ujian'
              ? 'bg-teal-700 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ClipboardCheck size={15} />
          <span>2. Ujian Kenaikan Tingkat ({scopedExams.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('riwayat')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'riwayat'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <History size={15} />
          <span>3. Riwayat Ujian ({historyRows.length})</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: MANAJEMEN SKT                                                */}
      {/* =================================================================== */}
      {activeTab === 'manajemen' && (
        <div className="space-y-5">
          {/* Step 1 & 2: Pilih Asal Kwarda/Qabilah & Jenis UKT */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 1. Asal Kwarda / Qabilah PTMA */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  1. Asal Kwarda / Qabilah PTMA &amp; Qabilah
                </label>
                {myAssignments.length > 0 ? (
                  <select
                    value={selectedAssignmentId}
                    onChange={(e) => setSelectedAssignmentId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold bg-emerald-50/70 border border-emerald-200 rounded-xl text-emerald-950 focus:outline-none focus:border-emerald-500"
                  >
                    {myAssignments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.qabilahName} — {a.orgName} ({a.orgType})
                      </option>
                    ))}
                  </select>
                ) : isAdmin || hasPelatihAccess ? (
                  <div className="space-y-2">
                    <select
                      value={adminFallbackOrgCode}
                      onChange={(e) => {
                        setAdminFallbackOrgCode(e.target.value);
                        setAdminFallbackQabilah('');
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      {getKwardaPtmaMasterList().map((o) => (
                        <option key={o.code} value={o.code}>
                          {o.kodeWilayah} · {o.name} ({o.type})
                        </option>
                      ))}
                    </select>
                    {orgQabilahOptions.length > 0 ? (
                      <select
                        value={adminFallbackQabilah}
                        onChange={(e) => setAdminFallbackQabilah(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                      >
                        <option value="">-- Pilih Qabilah --</option>
                        {orgQabilahOptions.map((q) => (
                          <option key={q.id} value={q.namaQabilah}>
                            {q.namaQabilah}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={adminFallbackQabilah}
                        onChange={(e) => setAdminFallbackQabilah(e.target.value)}
                        placeholder="Nama Qabilah..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Penugasan Qabilah Anda belum ditetapkan oleh Admin pada modul SKT HW.
                  </div>
                )}
                <p className="text-[11px] text-slate-500 mt-1">
                  {myAssignments.length > 0
                    ? 'Pelatih Qabilah hanya dapat mengelola Qabilah sesuai penugasannya.'
                    : 'Aktif sebagai Penguji UKT SKT. Pilih Kwarda / Qabilah peserta yang diuji.'}
                </p>
              </div>

              {/* 2A. Jenjang Pandu */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  2. Jenjang Pandu (UKT)
                </label>
                <select
                  value={selectedJenjang}
                  onChange={(e) => setSelectedJenjang(e.target.value as SktJenjangId)}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                >
                  {SKT_JENJANG_CATALOG.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2B. Tingkat UKT */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tingkat Kenaikan (Bank Soal: {activeBankCount} soal aktif)
                </label>
                <select
                  value={selectedTingkat}
                  onChange={(e) => setSelectedTingkat(e.target.value as SktTingkatId)}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                >
                  {tingkatOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {activeBankCount === 0 && (
                  <p className="text-[11px] text-amber-700 mt-1 font-medium">
                    Catatan: Bank soal tingkatan ini belum diisi oleh Admin.
                  </p>
                )}
              </div>
            </div>

            {/* 3. Pilih Peserta Ujian from SATU HW Member DB */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    3. Pilih Peserta Ujian dari Database Anggota SATU HW
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Cari anggota lalu klik <strong>Tambah</strong>. Daftar saran hanya menampilkan Nama Anggota dan Asal Qabilah.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setMemberQabilahFilter('assigned')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                      memberQabilahFilter === 'assigned'
                        ? 'bg-white text-emerald-700 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Sesuai Qabilah / Kwarda
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberQabilahFilter('all')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                      memberQabilahFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Semua Anggota
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Cari nama anggota atau nama Qabilah..."
                  className="w-full pl-9 pr-4 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Member Suggestion List: STRICTLY Nama Anggota + Asal Qabilah only */}
              <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/40">
                {filteredMemberSuggestions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Tidak ada anggota yang cocok dengan pencarian/filter saat ini.
                  </div>
                ) : (
                  filteredMemberSuggestions.map((m) => (
                    <div
                      key={m.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-white transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{m.namaLengkap}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {m.qabilah || m.asalQabilah || '-'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStageMember(m)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus size={13} /> Tambah
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Staged Participants Preview Table + SIMPAN DAFTAR PESERTA */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Daftar Peserta Siap Disimpan ({stagedMembers.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Tingkat Ujian: <strong>{getSktFullLabel(selectedJenjang, selectedTingkat)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveParticipants}
                disabled={stagedMembers.length === 0 || savingParticipants}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:opacity-95 text-white text-xs font-black uppercase tracking-wide inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-40"
              >
                <UserCheck size={15} />
                <span>{savingParticipants ? 'Menyimpan...' : 'SIMPAN DAFTAR PESERTA'}</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Nama Peserta</th>
                    <th className="py-3 px-4">Asal Qabilah</th>
                    <th className="py-3 px-4">Tingkat Ujian</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stagedMembers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Belum ada peserta ditambahkan. Pilih anggota dari daftar di atas.
                      </td>
                    </tr>
                  ) : (
                    stagedMembers.map((p, idx) => (
                      <tr key={p.memberId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-center font-bold text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">{p.namaLengkap}</td>
                        <td className="py-3 px-4 text-slate-600">{p.qabilahName}</td>
                        <td className="py-3 px-4 font-semibold text-emerald-700">
                          {getSktFullLabel(selectedJenjang, selectedTingkat)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
                            Siap Didaftarkan
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setStagedMembers((curr) => curr.filter((x) => x.memberId !== p.memberId))
                            }
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Hapus dari daftar"
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: UJIAN KENAIKAN TINGKAT                                       */}
      {/* =================================================================== */}
      {activeTab === 'ujian' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                value={examSearch}
                onChange={(e) => setExamSearch(e.target.value)}
                placeholder="Cari peserta, Qabilah, atau tingkat..."
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={examJenjangFilter}
                onChange={(e) => setExamJenjangFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="all">Semua Jenjang</option>
                {SKT_JENJANG_CATALOG.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.label}
                  </option>
                ))}
              </select>

              <select
                value={examStatusFilter}
                onChange={(e) => setExamStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="all">Semua Status</option>
                <option value="belum_dimulai">Belum Dimulai</option>
                <option value="sedang_diuji">Sedang Diuji</option>
                <option value="belum_tuntas">Belum Tuntas</option>
                <option value="lulus">Lulus</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-12 text-center">No</th>
                  <th className="py-3.5 px-4">Nama Peserta</th>
                  <th className="py-3.5 px-4">Asal Qabilah</th>
                  <th className="py-3.5 px-4">Jenjang / Tingkat</th>
                  <th className="py-3.5 px-3 text-center">Score</th>
                  <th className="py-3.5 px-4 min-w-[150px]">Progress</th>
                  <th className="py-3.5 px-3 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExams.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Belum ada peserta terdaftar pada daftar Ujian Kenaikan Tingkat.
                    </td>
                  </tr>
                ) : (
                  filteredExams.map((ex, idx) => {
                    const st = getSktStatusMeta(ex.status);
                    const stlReady = canDownloadStl(ex);
                    return (
                      <tr key={ex.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 text-center font-bold text-slate-500">{idx + 1}</td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900">{ex.namaLengkap}</p>
                          {ex.attemptCount > 0 && (
                            <p className="text-[10px] text-slate-400">
                              Percobaan: {ex.attemptCount}x
                              {ex.stlNumber ? ` · STL: ${ex.stlNumber}` : ''}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{ex.qabilahName}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">
                          {getSktFullLabel(ex.jenjang, ex.tingkat)}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <span className="font-black text-sm text-teal-700">{ex.scorePercent}%</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] font-bold text-slate-600">
                              <span>{ex.tuntasCount}/{ex.totalQuestions || 0} soal</span>
                              <span>{ex.progressPercent}%</span>
                            </div>
                            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  ex.status === 'lulus' ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                                style={{ width: `${ex.progressPercent}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${st.badgeClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setActiveExamModal(ex)}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                ex.status === 'lulus'
                                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                              }`}
                            >
                              <ClipboardCheck size={13} />
                              <span>
                                {ex.status === 'lulus'
                                  ? 'Detail'
                                  : ex.status === 'belum_tuntas'
                                  ? 'UJI ULANG'
                                  : 'UJI'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={!stlReady}
                              onClick={() => stlReady && setActiveStlModal(ex)}
                              title={
                                stlReady
                                  ? 'Terbitkan / Download Surat Tanda Lulus (PDF & PNG)'
                                  : 'STL aktif setelah seluruh soal bernilai 5 (100% LULUS)'
                              }
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 ${
                                stlReady
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-2xs cursor-pointer'
                                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              <Download size={13} />
                              <span>Download STL</span>
                            </button>

                            {ex.status === 'belum_dimulai' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUnstartedParticipant(ex)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                title="Hapus sebelum ujian dimulai"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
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
      )}

      {/* =================================================================== */}
      {/* TAB 3: RIWAYAT UJIAN                                                */}
      {/* =================================================================== */}
      {activeTab === 'riwayat' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Percobaan Ujian &amp; Penilaian
            </h3>
            <p className="text-[11px] text-slate-500">
              Setiap sesi ujian dan ujian ulang tercatat lengkap dengan tanggal, waktu, skor, dan Pelatih penguji.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Peserta</th>
                  <th className="py-3 px-4">Tingkat</th>
                  <th className="py-3 px-3 text-center">Percobaan</th>
                  <th className="py-3 px-4">Pelatih Penguji</th>
                  <th className="py-3 px-3 text-center">Hasil</th>
                  <th className="py-3 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Belum ada riwayat percobaan ujian yang tersimpan.
                    </td>
                  </tr>
                ) : (
                  historyRows.map((h) => {
                    const st = getSktStatusMeta(h.status);
                    return (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {formatIndonesianDateTime(h.date)}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">{h.pesertaName}</td>
                        <td className="py-3 px-4 text-slate-700">{h.levelLabel}</td>
                        <td className="py-3 px-3 text-center font-bold text-slate-700">#{h.attemptNo}</td>
                        <td className="py-3 px-4 text-slate-600">{h.pelatihName}</td>
                        <td className="py-3 px-3 text-center font-bold text-teal-700">
                          {h.tuntasCount}/{h.totalQuestions} ({h.progressPercent}%)
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Exam Assessment Modal */}
      {activeExamModal && (
        <SktExamModal
          exam={activeExamModal}
          bankSoal={bundle.bankSoal}
          existingScores={bundle.penilaian}
          actor={user}
          isAdminOverride={isAdmin}
          onClose={() => setActiveExamModal(null)}
          onSaved={(updated) => {
            setBundle(sktService.getLocalSnapshot());
            showToast(
              'success',
              updated.status === 'lulus'
                ? `${updated.namaLengkap} dinyatakan LULUS (100%)! Tombol Download STL kini aktif.`
                : `Hasil penilaian ${updated.namaLengkap} disimpan (${updated.progressPercent}%).`
            );
          }}
        />
      )}

      {/* STL Issuance & Download Modal */}
      {activeStlModal && (
        <SktStlModal
          exam={activeStlModal}
          existingStl={bundle.stlList.find((s) => s.examId === activeStlModal.id) || null}
          actor={user}
          onClose={() => setActiveStlModal(null)}
          onIssued={() => {
            setBundle(sktService.getLocalSnapshot());
            showToast('success', 'Surat Tanda Lulus (STL) berhasil diterbitkan dan disinkronkan.');
          }}
        />
      )}
    </div>
  );
}
