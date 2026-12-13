import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  LockOpen,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import {
  SktBundleData,
  SktExamSession,
  SktJenjangId,
  SktPelatihAssignment,
  SktQuestion,
  SktTingkatId,
  User,
} from '../../types';
import { sktService } from '../../services/sktService';
import { sheetsService } from '../../services/sheetsService';
import { kwardaPtmaService } from '../../services/kwardaPtmaService';
import { getKwardaPtmaMasterList } from '../../utils/kwardaPtmaUtils';
import {
  buildPelatihWhatsappUrl,
  canDownloadStl,
  extractMemberKtaNumber,
  formatIndonesianDateLong,
  formatIndonesianDateTime,
  getSktFullLabel,
  getSktStatusMeta,
  getTingkatListForJenjang,
  normalizeQabilahCompare,
  parseJenjangTingkatFromText,
  SKT_ALL_TINGKAT,
  SKT_JENJANG_CATALOG,
  STARTER_SKT_TEMPLATES,
} from '../../utils/sktUtils';
import { downloadStlPdf, downloadStlPng } from '../../utils/sktStlGenerator';
import { SktExamModal } from './SktExamModal';
import { SktStlModal } from './SktStlModal';

type AdminSktSubTab =
  | 'dashboard'
  | 'pelatih'
  | 'bank_soal'
  | 'monitoring_ujian'
  | 'hasil_ujian'
  | 'stl'
  | 'riwayat';

export const AdminSktWorkspace: React.FC = () => {
  const { user } = useAuthStore();
  const [subTab, setSubTab] = useState<AdminSktSubTab>('dashboard');
  const [bundle, setBundle] = useState<SktBundleData>(() => sktService.getLocalSnapshot());
  const [members, setMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Dashboard Monitoring Filters
  const [dashOrgType, setDashOrgType] = useState<'all' | 'Kwarda' | 'Qabilah PTMA'>('all');
  const [dashOrgCode, setDashOrgCode] = useState<string>('all');
  const [dashJenjang, setDashJenjang] = useState<string>('all');
  const [dashTingkat, setDashTingkat] = useState<string>('all');
  const [dashPeriode, setDashPeriode] = useState<string>('all');

  // Pelatih Qabilah Tab State
  const [pelatihSearch, setPelatihSearch] = useState('');
  const [pelatihOrgFilter, setPelatihOrgFilter] = useState('all');
  const [pelatihQabilahFilter, setPelatihQabilahFilter] = useState('');
  const [showAddPelatihModal, setShowAddPelatihModal] = useState(false);
  const [pelatihMemberSearch, setPelatihMemberSearch] = useState('');
  const [selectedMemberForPelatih, setSelectedMemberForPelatih] = useState<User | null>(null);
  const [assignOrgCode, setAssignOrgCode] = useState('01');
  const [assignQabilahName, setAssignQabilahName] = useState('');
  const [assignQabilahId, setAssignQabilahId] = useState('');
  const [assignWhatsapp, setAssignWhatsapp] = useState('');
  const [orgQabilahList, setOrgQabilahList] = useState<Array<{ id: string; namaQabilah: string }>>([]);
  const [savingPelatih, setSavingPelatih] = useState(false);
  const [detailPelatih, setDetailPelatih] = useState<SktPelatihAssignment | null>(null);

  // Bank Soal Tab State
  const [bankJenjang, setBankJenjang] = useState<SktJenjangId>('athfal');
  const [bankTingkat, setBankTingkat] = useState<SktTingkatId>('melati_1');
  const [questionText, setQuestionText] = useState('');
  const [editingQuestion, setEditingQuestion] = useState<SktQuestion | null>(null);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  // Monitoring & Hasil Ujian Filters
  const [resultSearch, setResultSearch] = useState('');
  const [resultOrgFilter, setResultOrgFilter] = useState('all');
  const [resultQabilahFilter, setResultQabilahFilter] = useState('');
  const [resultJenjangFilter, setResultJenjangFilter] = useState('all');
  const [resultTingkatFilter, setResultTingkatFilter] = useState('all');
  const [resultStatusFilter, setResultStatusFilter] = useState('all');

  // Selection & Delete Participants (Single + Bulk)
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<SktExamSession[] | null>(null);
  const [deletingParticipants, setDeletingParticipants] = useState(false);

  // Admin Register Participant UKT Modal
  const [showAddPesertaModal, setShowAddPesertaModal] = useState(false);
  const [regOrgCode, setRegOrgCode] = useState('01');
  const [regQabilahName, setRegQabilahName] = useState('');
  const [regOrgQabilahList, setRegOrgQabilahList] = useState<Array<{ id: string; namaQabilah: string }>>([]);
  const [regJenjang, setRegJenjang] = useState<SktJenjangId>('athfal');
  const [regTingkat, setRegTingkat] = useState<SktTingkatId>('melati_1');
  const [regMemberSearch, setRegMemberSearch] = useState('');
  const [regSelectedMemberIds, setRegSelectedMemberIds] = useState<string[]>([]);
  const [savingRegPeserta, setSavingRegPeserta] = useState(false);

  // STL & Log Search
  const [stlSearch, setStlSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');

  // Modals
  const [viewExamModal, setViewExamModal] = useState<SktExamSession | null>(null);
  const [stlModalExam, setStlModalExam] = useState<SktExamSession | null>(null);
  const [unlockModalExam, setUnlockModalExam] = useState<SktExamSession | null>(null);
  const [unlockReason, setUnlockReason] = useState('');

  const masterOrgs = useMemo(() => getKwardaPtmaMasterList(), []);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const loadAll = async (force = false) => {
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
    loadAll(true);
    return sktService.subscribe((info) => {
      setBundle(sktService.getLocalSnapshot());
      if (info?.forceRefresh) {
        sktService.getBundle({ forceRefresh: true, actor: user }).then(setBundle).catch(() => {});
      }
    });
  }, [user?.id]);

  // Keep Bank Soal tingkat synced to jenjang
  const bankTingkatOptions = useMemo(() => getTingkatListForJenjang(bankJenjang), [bankJenjang]);
  useEffect(() => {
    if (!bankTingkatOptions.some((t) => t.id === bankTingkat) && bankTingkatOptions[0]) {
      setBankTingkat(bankTingkatOptions[0].id);
    }
  }, [bankTingkatOptions, bankTingkat]);

  // Load Qabilah list when Admin selects Kwarda in Add Pelatih Modal
  useEffect(() => {
    if (!showAddPelatihModal || !assignOrgCode) return;
    const org = masterOrgs.find((o) => o.code === assignOrgCode);
    if (!org) return;
    let cancelled = false;
    kwardaPtmaService
      .getOrgWorkspaceData(assignOrgCode, org.type === 'Kwarda', false)
      .then((ws) => {
        if (!cancelled) {
          setOrgQabilahList(ws.qabilah.map((q) => ({ id: q.id, namaQabilah: q.namaQabilah })));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showAddPelatihModal, assignOrgCode, masterOrgs]);

  // Keep Admin Register Participant Tingkat synced + load Qabilah/Sekolah options
  const regTingkatOptions = useMemo(() => getTingkatListForJenjang(regJenjang), [regJenjang]);
  useEffect(() => {
    if (!regTingkatOptions.some((t) => t.id === regTingkat) && regTingkatOptions[0]) {
      setRegTingkat(regTingkatOptions[0].id);
    }
  }, [regTingkatOptions, regTingkat]);

  useEffect(() => {
    if (!showAddPesertaModal || !regOrgCode) return;
    const org = masterOrgs.find((o) => o.code === regOrgCode);
    if (!org) return;
    let cancelled = false;
    kwardaPtmaService
      .getOrgWorkspaceData(regOrgCode, org.type === 'Kwarda', false)
      .then((ws) => {
        if (!cancelled) {
          setRegOrgQabilahList(ws.qabilah.map((q) => ({ id: q.id, namaQabilah: q.namaQabilah })));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showAddPesertaModal, regOrgCode, masterOrgs]);

  // -------------------------------------------------------------------------
  // 1. DASHBOARD MONITORING COMPUTATIONS (100% REAL DATA)
  // -------------------------------------------------------------------------
  const availablePeriods = useMemo(() => {
    const years = new Set<string>();
    bundle.ujian.forEach((u) => {
      const yr = String(u.createdAt || u.updatedAt || '').slice(0, 4);
      if (/^\d{4}$/.test(yr)) years.add(yr);
    });
    return Array.from(years).sort().reverse();
  }, [bundle.ujian]);

  const filteredDashboardExams = useMemo(() => {
    return bundle.ujian.filter((u) => {
      if (dashOrgType !== 'all' && u.orgType !== dashOrgType) return false;
      if (dashOrgCode !== 'all' && u.orgCode !== dashOrgCode) return false;
      if (dashJenjang !== 'all' && u.jenjang !== dashJenjang) return false;
      if (dashTingkat !== 'all' && u.tingkat !== dashTingkat) return false;
      if (dashPeriode !== 'all') {
        const yr = String(u.createdAt || u.updatedAt || '').slice(0, 4);
        if (yr !== dashPeriode) return false;
      }
      return true;
    });
  }, [bundle.ujian, dashOrgType, dashOrgCode, dashJenjang, dashTingkat, dashPeriode]);

  const nationalStats = useMemo(() => {
    const activePelatih = bundle.pelatihList.filter((p) => p.status === 'aktif');
    const orgSet = new Set(filteredDashboardExams.map((e) => e.orgCode));
    const examIds = new Set(filteredDashboardExams.map((e) => e.id));
    const stlCount = bundle.stlList.filter((s) => examIds.has(s.examId)).length;
    return {
      totalPelatih: activePelatih.length,
      totalOrgActive: orgSet.size,
      totalPeserta: filteredDashboardExams.length,
      totalLulus: filteredDashboardExams.filter((e) => e.status === 'lulus').length,
      totalBelumTuntas: filteredDashboardExams.filter((e) => e.status !== 'lulus').length,
      totalStl: stlCount,
    };
  }, [bundle.pelatihList, bundle.stlList, filteredDashboardExams]);

  const orgChartData = useMemo(() => {
    const map = new Map<string, { orgCode: string; orgName: string; total: number; lulus: number; belumTuntas: number }>();
    filteredDashboardExams.forEach((e) => {
      const curr = map.get(e.orgCode) || {
        orgCode: e.orgCode,
        orgName: e.orgName,
        total: 0,
        lulus: 0,
        belumTuntas: 0,
      };
      curr.total += 1;
      if (e.status === 'lulus') curr.lulus += 1;
      else curr.belumTuntas += 1;
      map.set(e.orgCode, curr);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total).slice(0, 12);
  }, [filteredDashboardExams]);

  const levelChartData = useMemo(() => {
    return SKT_ALL_TINGKAT.map((t) => {
      const list = filteredDashboardExams.filter((e) => e.tingkat === t.id);
      return {
        meta: t,
        total: list.length,
        lulus: list.filter((e) => e.status === 'lulus').length,
        belumTuntas: list.filter((e) => e.status !== 'lulus').length,
      };
    });
  }, [filteredDashboardExams]);

  // -------------------------------------------------------------------------
  // 2. PELATIH QABILAH HANDLERS
  // -------------------------------------------------------------------------
  const filteredPelatih = useMemo(() => {
    return bundle.pelatihList.filter((p) => {
      if (pelatihOrgFilter !== 'all' && p.orgCode !== pelatihOrgFilter) return false;
      if (pelatihQabilahFilter.trim() && !p.qabilahName.toLowerCase().includes(pelatihQabilahFilter.trim().toLowerCase())) {
        return false;
      }
      if (pelatihSearch.trim()) {
        const q = pelatihSearch.trim().toLowerCase();
        return (
          p.namaLengkap.toLowerCase().includes(q) ||
          p.orgName.toLowerCase().includes(q) ||
          p.qabilahName.toLowerCase().includes(q) ||
          p.noWhatsapp.includes(q)
        );
      }
      return true;
    });
  }, [bundle.pelatihList, pelatihOrgFilter, pelatihQabilahFilter, pelatihSearch]);

  const pelatihCandidateMembers = useMemo(() => {
    const q = pelatihMemberSearch.trim().toLowerCase();
    return members
      .filter((m) => {
        if (!m.id || !m.namaLengkap) return false;
        if (!q) return true;
        return (
          m.namaLengkap.toLowerCase().includes(q) ||
          String(m.email || '').toLowerCase().includes(q) ||
          String(m.qabilah || '').toLowerCase().includes(q) ||
          String(m.asalKwarda || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [members, pelatihMemberSearch]);

  const handleSaveNewPelatih = async () => {
    if (!selectedMemberForPelatih) {
      showToast('error', 'Pilih anggota terlebih dahulu dari database SATU HW.');
      return;
    }
    const orgObj = masterOrgs.find((o) => o.code === assignOrgCode);
    const finalQabilah =
      assignQabilahName.trim() ||
      (orgObj?.type === 'Qabilah PTMA' ? orgObj.name : selectedMemberForPelatih.qabilah || '');

    if (!finalQabilah) {
      showToast('error', 'Nama Qabilah wajib dipilih atau diisi.');
      return;
    }

    setSavingPelatih(true);
    try {
      const res = await sktService.savePelatih(
        {
          memberId: selectedMemberForPelatih.id,
          namaLengkap: selectedMemberForPelatih.namaLengkap,
          email: selectedMemberForPelatih.email,
          noWhatsapp: assignWhatsapp.trim() || selectedMemberForPelatih.noHp || '',
          noKta: extractMemberKtaNumber(selectedMemberForPelatih),
          orgCode: assignOrgCode,
          qabilahId: assignQabilahId,
          qabilahName: finalQabilah,
          status: 'aktif',
        },
        user
      );
      if (!res.ok) {
        showToast('error', res.error || 'Gagal menetapkan Pelatih Qabilah.');
        return;
      }
      setBundle(sktService.getLocalSnapshot());
      setShowAddPelatihModal(false);
      setSelectedMemberForPelatih(null);
      setAssignQabilahName('');
      setAssignQabilahId('');
      setAssignWhatsapp('');
      setPelatihMemberSearch('');
      showToast(
        'success',
        `${selectedMemberForPelatih.namaLengkap} ditetapkan sebagai Pelatih Qabilah ${finalQabilah}. Role Pelatih Qabilah otomatis aktif!`
      );
    } finally {
      setSavingPelatih(false);
    }
  };

  const handleTogglePelatihStatus = async (p: SktPelatihAssignment) => {
    const nextStatus = p.status === 'aktif' ? 'nonaktif' : 'aktif';
    const res = await sktService.savePelatih(
      {
        id: p.id,
        memberId: p.memberId,
        namaLengkap: p.namaLengkap,
        email: p.email,
        noWhatsapp: p.noWhatsapp,
        noKta: p.noKta,
        orgCode: p.orgCode,
        qabilahId: p.qabilahId,
        qabilahName: p.qabilahName,
        status: nextStatus,
      },
      user
    );
    if (!res.ok) {
      showToast('error', res.error || 'Gagal memperbarui status Pelatih.');
      return;
    }
    setBundle(sktService.getLocalSnapshot());
    showToast('success', `Status ${p.namaLengkap} diubah menjadi ${nextStatus.toUpperCase()}.`);
  };

  const handleDeletePelatih = async (p: SktPelatihAssignment) => {
    const res = await sktService.deletePelatih(p.id, user);
    if (!res.ok) {
      showToast('error', res.error || 'Gagal menghapus Pelatih.');
      return;
    }
    setBundle(sktService.getLocalSnapshot());
    showToast('success', `Penugasan Pelatih ${p.namaLengkap} dihapus.`);
  };

  // -------------------------------------------------------------------------
  // 3. BANK SOAL HANDLERS (ADD / EDIT / DELETE / REORDER / TOGGLE / EXCEL)
  // -------------------------------------------------------------------------
  const currentLevelQuestions = useMemo(() => {
    return bundle.bankSoal
      .filter((q) => q.jenjang === bankJenjang && q.tingkat === bankTingkat)
      .sort((a, b) => a.nomorUrut - b.nomorUrut);
  }, [bundle.bankSoal, bankJenjang, bankTingkat]);

  const handleSaveQuestion = async () => {
    if (!questionText.trim()) {
      showToast('error', 'Teks pertanyaan SKT tidak boleh kosong.');
      return;
    }
    setSavingQuestion(true);
    try {
      const res = await sktService.saveQuestion(
        {
          id: editingQuestion?.id,
          jenjang: bankJenjang,
          tingkat: bankTingkat,
          nomorUrut: editingQuestion?.nomorUrut,
          pertanyaan: questionText.trim(),
          statusAktif: editingQuestion ? editingQuestion.statusAktif : true,
        },
        user
      );
      if (!res.ok) {
        showToast('error', res.error || 'Gagal menyimpan soal.');
        return;
      }
      setBundle(sktService.getLocalSnapshot());
      setQuestionText('');
      setEditingQuestion(null);
      showToast('success', editingQuestion ? 'Soal SKT diperbarui.' : 'Soal SKT ditambahkan.');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleMoveQuestion = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= currentLevelQuestions.length) return;
    const copy = [...currentLevelQuestions];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    await sktService.reorderQuestions(
      bankJenjang,
      bankTingkat,
      copy.map((q) => q.id),
      user
    );
    setBundle(sktService.getLocalSnapshot());
  };

  const handleToggleQuestionActive = async (q: SktQuestion) => {
    await sktService.saveQuestion(
      {
        id: q.id,
        jenjang: q.jenjang,
        tingkat: q.tingkat,
        nomorUrut: q.nomorUrut,
        pertanyaan: q.pertanyaan,
        statusAktif: !q.statusAktif,
      },
      user
    );
    setBundle(sktService.getLocalSnapshot());
  };

  const handleDeleteQuestion = async (q: SktQuestion) => {
    const res = await sktService.deleteQuestion(q.id, user);
    if (!res.ok) {
      showToast('error', res.error || 'Gagal menghapus soal.');
      return;
    }
    setBundle(sktService.getLocalSnapshot());
    showToast('success', 'Soal SKT dihapus dari bank soal.');
  };

  const handleLoadStarterForLevel = async () => {
    const starterList = STARTER_SKT_TEMPLATES[bankTingkat] || [];
    if (starterList.length === 0) return;
    setSavingQuestion(true);
    try {
      const res = await sktService.saveQuestionsBatch(
        starterList.map((txt, i) => ({
          jenjang: bankJenjang,
          tingkat: bankTingkat,
          nomorUrut: currentLevelQuestions.length + i + 1,
          pertanyaan: txt,
          statusAktif: true,
        })),
        user
      );
      if (res.ok) {
        setBundle(sktService.getLocalSnapshot());
        showToast('success', `${res.count} soal dasar SKT berhasil dimuat untuk ${getSktFullLabel(bankJenjang, bankTingkat)}.`);
      }
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDownloadSoalTemplate = () => {
    const rows = [
      {
        Jenjang: 'Pandu Athfal',
        Tingkat: 'Melati 1',
        'Nomor Urut': 1,
        Pertanyaan: 'Mampu menghafal dan mengucapkan dua kalimat syahadat beserta artinya',
        Status: 'Aktif',
      },
      {
        Jenjang: 'Pandu Pengenal',
        Tingkat: 'Purwa',
        'Nomor Urut': 1,
        Pertanyaan: 'Mampu mempraktikkan PBB dasar dan simpul tali-temali dasar',
        Status: 'Aktif',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Soal_SKT');
    XLSX.writeFile(wb, 'Template_Bank_Soal_SKT_HW.xlsx');
  };

  const handleImportExcelQuestions = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet);

      const parsedItems: Array<{
        jenjang: SktJenjangId;
        tingkat: SktTingkatId;
        nomorUrut?: number;
        pertanyaan: string;
        statusAktif: boolean;
      }> = [];

      rows.forEach((row) => {
        const jRaw = row.Jenjang || row.jenjang || bankJenjang;
        const tRaw = row.Tingkat || row.tingkat || bankTingkat;
        const text = String(row.Pertanyaan || row.pertanyaan || row.Soal || row.soal || '').trim();
        if (!text) return;
        const resolved = parseJenjangTingkatFromText(String(jRaw), String(tRaw)) || {
          jenjang: bankJenjang,
          tingkat: bankTingkat,
        };
        const orderVal = Number(row['Nomor Urut'] || row.nomorUrut || row.No || 0) || undefined;
        const statusStr = String(row.Status || row.statusAktif || 'aktif').toLowerCase();
        parsedItems.push({
          jenjang: resolved.jenjang,
          tingkat: resolved.tingkat,
          nomorUrut: orderVal,
          pertanyaan: text,
          statusAktif: statusStr !== 'nonaktif' && statusStr !== 'false' && statusStr !== 'tidak',
        });
      });

      if (parsedItems.length === 0) {
        showToast('error', 'Tidak ditemukan kolom Pertanyaan yang valid pada file Excel.');
        return;
      }

      const res = await sktService.saveQuestionsBatch(parsedItems, user);
      if (!res.ok) {
        showToast('error', res.error || 'Gagal mengimpor soal.');
        return;
      }
      setBundle(sktService.getLocalSnapshot());
      showToast('success', `Berhasil mengimpor ${res.count} soal SKT dari Excel!`);
    } catch {
      showToast('error', 'Format file Excel tidak dapat dibaca.');
    } finally {
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  // -------------------------------------------------------------------------
  // 4. MONITORING & HASIL UJIAN + REGISTER / DELETE PARTICIPANTS + EXPORT EXCEL
  // -------------------------------------------------------------------------
  const filteredResults = useMemo(() => {
    return bundle.ujian.filter((e) => {
      if (resultOrgFilter !== 'all' && e.orgCode !== resultOrgFilter) return false;
      if (resultQabilahFilter.trim() && !e.qabilahName.toLowerCase().includes(resultQabilahFilter.trim().toLowerCase())) {
        return false;
      }
      if (resultJenjangFilter !== 'all' && e.jenjang !== resultJenjangFilter) return false;
      if (resultTingkatFilter !== 'all' && e.tingkat !== resultTingkatFilter) return false;
      if (resultStatusFilter !== 'all' && e.status !== resultStatusFilter) return false;
      if (resultSearch.trim()) {
        const q = resultSearch.trim().toLowerCase();
        return (
          e.namaLengkap.toLowerCase().includes(q) ||
          e.qabilahName.toLowerCase().includes(q) ||
          e.orgName.toLowerCase().includes(q) ||
          e.pelatihName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    bundle.ujian,
    resultOrgFilter,
    resultQabilahFilter,
    resultJenjangFilter,
    resultTingkatFilter,
    resultStatusFilter,
    resultSearch,
  ]);

  const regCandidateMembers = useMemo(() => {
    const q = regMemberSearch.trim().toLowerCase();
    return members
      .filter((m) => {
        if (!m.id || !m.namaLengkap) return false;
        if (!q) return true;
        return (
          m.namaLengkap.toLowerCase().includes(q) ||
          String(m.qabilah || m.asalQabilah || '').toLowerCase().includes(q) ||
          String(m.asalKwarda || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 35);
  }, [members, regMemberSearch]);

  const handleAdminSaveParticipants = async () => {
    const cleanQab = regQabilahName.trim();
    if (!regOrgCode || !cleanQab) {
      showToast('error', 'Asal Kwarda / PTMA dan Asal Qabilah wajib diisi.');
      return;
    }
    if (regSelectedMemberIds.length === 0) {
      showToast('error', 'Pilih minimal satu peserta dari daftar anggota.');
      return;
    }
    const pickedMembers = members.filter((m) => regSelectedMemberIds.includes(String(m.id)));
    if (pickedMembers.length === 0) return;

    setSavingRegPeserta(true);
    try {
      const matchedQab = regOrgQabilahList.find(
        (q) => normalizeQabilahCompare(q.namaQabilah) === normalizeQabilahCompare(cleanQab)
      );
      const res = await sktService.registerParticipants(
        {
          orgCode: regOrgCode,
          qabilahId: matchedQab?.id || '',
          qabilahName: cleanQab,
          jenjang: regJenjang,
          tingkat: regTingkat,
          members: pickedMembers.map((m) => ({
            memberId: String(m.id),
            namaLengkap: m.namaLengkap,
            email: m.email,
            noKta: extractMemberKtaNumber(m),
            qabilahName: cleanQab,
          })),
        },
        user
      );
      if (!res.ok) {
        showToast('error', res.error || 'Gagal mendaftarkan peserta UKT.');
        return;
      }
      setBundle(sktService.getLocalSnapshot());
      setShowAddPesertaModal(false);
      setRegSelectedMemberIds([]);
      setRegMemberSearch('');
      const skippedNote =
        res.skipped.length > 0 ? ` (${res.skipped.length} dilewati karena duplikat)` : '';
      showToast('success', `${res.added.length} peserta berhasil didaftarkan ke UKT${skippedNote}.`);
    } finally {
      setSavingRegPeserta(false);
    }
  };

  const handleToggleSelectExam = (examId: string) => {
    setSelectedExamIds((prev) =>
      prev.includes(examId) ? prev.filter((id) => id !== examId) : [...prev, examId]
    );
  };

  const handleToggleSelectAllExams = (list: SktExamSession[]) => {
    const visibleIds = list.map((e) => e.id);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedExamIds.includes(id));
    if (allSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedExamIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedExamIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleConfirmDeleteParticipants = async () => {
    if (!deleteTargets || deleteTargets.length === 0) return;
    setDeletingParticipants(true);
    try {
      const res = await sktService.removeParticipantsBatch(
        deleteTargets.map((ex) => ({ participantId: ex.participantId, examId: ex.id })),
        user
      );
      if (!res.ok) {
        showToast('error', res.error || 'Gagal menghapus peserta.');
        return;
      }
      const deletedIds = new Set(deleteTargets.map((t) => t.id));
      setSelectedExamIds((prev) => prev.filter((id) => !deletedIds.has(id)));
      setBundle(sktService.getLocalSnapshot());
      setDeleteTargets(null);
      showToast('success', `${res.deletedCount} peserta berhasil dihapus dari manajemen SKT.`);
    } finally {
      setDeletingParticipants(false);
    }
  };

  const handleExportResultsExcel = () => {
    const rows = filteredResults.map((e, idx) => ({
      No: idx + 1,
      'Nama Peserta': e.namaLengkap,
      'No. KTA HW Jateng': e.noKta || '-',
      'Asal Kwarda / PTMA': e.orgName,
      'Asal Qabilah': e.qabilahName,
      'Jenjang / Tingkat': getSktFullLabel(e.jenjang, e.tingkat),
      'Soal Tuntas': `${e.tuntasCount}/${e.totalQuestions}`,
      'Score (%)': e.scorePercent,
      'Progress (%)': e.progressPercent,
      Status: getSktStatusMeta(e.status).label,
      'Pelatih Penguji': e.pelatihName,
      'Nomor STL': e.stlNumber || '-',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Hasil_Ujian_SKT_HW');
    XLSX.writeFile(wb, `Hasil_Ujian_SKT_HW_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleConfirmAdminUnlock = async () => {
    if (!unlockModalExam || !unlockReason.trim()) {
      showToast('error', 'Alasan pembukaan kembali ujian wajib diisi.');
      return;
    }
    const res = await sktService.unlockGraduatedExamByAdmin(unlockModalExam.id, unlockReason.trim(), user);
    if (!res.ok) {
      showToast('error', res.error || 'Gagal membuka kembali ujian.');
      return;
    }
    setBundle(sktService.getLocalSnapshot());
    setUnlockModalExam(null);
    setUnlockReason('');
    showToast('success', 'Status ujian berhasil dibuka kembali oleh Admin untuk pengujian ulang.');
  };

  // Filtered STL & Logs
  const filteredStls = useMemo(() => {
    const q = stlSearch.trim().toLowerCase();
    if (!q) return bundle.stlList;
    return bundle.stlList.filter(
      (s) =>
        s.stlNumber.toLowerCase().includes(q) ||
        s.namaLengkap.toLowerCase().includes(q) ||
        s.qabilahName.toLowerCase().includes(q) ||
        s.orgName.toLowerCase().includes(q) ||
        s.tingkatStlLabel.toLowerCase().includes(q)
    );
  }, [bundle.stlList, stlSearch]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return bundle.logs;
    return bundle.logs.filter(
      (l) =>
        l.summary.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        String(l.qabilahName || '').toLowerCase().includes(q)
    );
  }, [bundle.logs, logSearch]);

  const maxOrgTotal = Math.max(1, ...orgChartData.map((d) => d.total));
  const maxOrgLulus = Math.max(1, ...orgChartData.map((d) => d.lulus));
  const maxOrgBelum = Math.max(1, ...orgChartData.map((d) => d.belumTuntas));
  const maxLevelTotal = Math.max(1, ...levelChartData.map((d) => d.total));

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Toast */}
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

      {/* Header Banner */}
      <div className="bg-gradient-to-br from-emerald-900 via-teal-900 to-slate-900 rounded-3xl p-5 sm:p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[11px] font-bold mb-2">
            <Award size={13} />
            <span>SKT HW — Sistem Ujian Kenaikan Tingkat Hizbul Wathan</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-display font-black tracking-tight">
            Manajemen &amp; Monitoring SKT HW Jateng
          </h2>
          <p className="text-xs text-emerald-100/85 mt-1 max-w-2xl">
            Kelola Pelatih Qabilah, Bank Soal Syarat Kenaikan Tingkat, monitoring pelaksanaan UKT seluruh Kwarda &amp; Qabilah PTMA, serta arsip Surat Tanda Lulus (STL) tersinkron Google Spreadsheet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadAll(true)}
          disabled={refreshing}
          className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          <span>Sinkron Realtime</span>
        </button>
      </div>

      {/* 7 Submenus Navigation */}
      <nav
        aria-label="Menu Manajemen dan Monitoring SKT HW Jateng"
        className="bg-slate-100/90 p-1.5 rounded-2xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5"
      >
        {[
          { id: 'dashboard', label: 'Dashboard Monitoring', icon: BarChart3, fullSpan: true },
          { id: 'pelatih', label: 'Pelatih Qabilah', count: bundle.pelatihList.length, icon: Shield },
          { id: 'bank_soal', label: 'Bank Soal SKT', count: bundle.bankSoal.length, icon: BookOpen },
          { id: 'monitoring_ujian', label: 'Monitoring Ujian', count: bundle.ujian.length, icon: Activity },
          { id: 'hasil_ujian', label: 'Hasil Ujian', count: bundle.ujian.length, icon: ClipboardCheck },
          { id: 'stl', label: 'Surat Tanda Lulus', count: bundle.stlList.length, icon: Award },
          { id: 'riwayat', label: 'Riwayat Aktivitas', icon: History },
        ].map((item) => {
          const isActive = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id as AdminSktSubTab)}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                item.fullSpan ? 'col-span-2 sm:col-span-3 lg:col-span-2' : ''
              } ${
                isActive
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <item.icon size={15} className="shrink-0" />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* =================================================================== */}
      {/* 1. DASHBOARD MONITORING SKT                                         */}
      {/* =================================================================== */}
      {subTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <select
              value={dashOrgType}
              onChange={(e) => setDashOrgType(e.target.value as any)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
            >
              <option value="all">Semua Entitas (Kwarda &amp; PTMA)</option>
              <option value="Kwarda">Hanya Kwarda</option>
              <option value="Qabilah PTMA">Hanya Qabilah PTMA</option>
            </select>

            <select
              value={dashOrgCode}
              onChange={(e) => setDashOrgCode(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
            >
              <option value="all">Semua Kwarda / PTMA</option>
              {masterOrgs.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.kodeWilayah} · {o.name}
                </option>
              ))}
            </select>

            <select
              value={dashJenjang}
              onChange={(e) => {
                setDashJenjang(e.target.value);
                setDashTingkat('all');
              }}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
            >
              <option value="all">Semua Jenjang Pandu</option>
              {SKT_JENJANG_CATALOG.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label}
                </option>
              ))}
            </select>

            <select
              value={dashTingkat}
              onChange={(e) => setDashTingkat(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
            >
              <option value="all">Semua Tingkat</option>
              {(dashJenjang === 'all'
                ? SKT_ALL_TINGKAT
                : getTingkatListForJenjang(dashJenjang as SktJenjangId)
              ).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullLabel}
                </option>
              ))}
            </select>

            <select
              value={dashPeriode}
              onChange={(e) => setDashPeriode(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
            >
              <option value="all">Semua Periode</option>
              {availablePeriods.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>

          {/* 6 National KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Pelatih Qabilah', val: nationalStats.totalPelatih, tone: 'bg-indigo-50 border-indigo-200 text-indigo-800', icon: Shield },
              { label: 'Kwarda / PTMA Aktif UKT', val: nationalStats.totalOrgActive, tone: 'bg-sky-50 border-sky-200 text-sky-800', icon: Building2 },
              { label: 'Total Peserta Ujian', val: nationalStats.totalPeserta, tone: 'bg-slate-50 border-slate-200 text-slate-900', icon: Users },
              { label: 'Peserta Lulus', val: nationalStats.totalLulus, tone: 'bg-emerald-50 border-emerald-200 text-emerald-800', icon: CheckCircle2 },
              { label: 'Belum Tuntas', val: nationalStats.totalBelumTuntas, tone: 'bg-orange-50 border-orange-200 text-orange-800', icon: AlertCircle },
              { label: 'STL Diterbitkan', val: nationalStats.totalStl, tone: 'bg-amber-50 border-amber-200 text-amber-800', icon: Award },
            ].map((card) => (
              <div key={card.label} className={`p-4 rounded-2xl border ${card.tone} space-y-1.5`}>
                <div className="flex items-center justify-between opacity-80">
                  <span className="text-[10px] font-bold uppercase tracking-wider leading-tight">{card.label}</span>
                  <card.icon size={15} className="shrink-0" />
                </div>
                <p className="text-2xl font-black">{card.val}</p>
              </div>
            ))}
          </div>

          {/* 4 Real-Data Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* A. Peserta Ujian per Kwarda / PTMA */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                A. Peserta Ujian per Kwarda / Qabilah PTMA
              </h3>
              {orgChartData.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">Belum ada data peserta ujian pada filter ini.</p>
              ) : (
                <div className="space-y-2.5">
                  {orgChartData.map((row) => (
                    <div key={row.orgCode} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700 truncate pr-2">{row.orgName}</span>
                        <span className="font-black text-slate-900">{row.total} peserta</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 rounded-full"
                          style={{ width: `${Math.max(4, Math.round((row.total / maxOrgTotal) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* B. Peserta Lulus per Kwarda / PTMA */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                B. Peserta Lulus per Kwarda / Qabilah PTMA
              </h3>
              {orgChartData.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">Belum ada data kelulusan pada filter ini.</p>
              ) : (
                <div className="space-y-2.5">
                  {orgChartData.map((row) => (
                    <div key={row.orgCode} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700 truncate pr-2">{row.orgName}</span>
                        <span className="font-black text-emerald-700">{row.lulus} lulus</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full"
                          style={{ width: `${row.lulus > 0 ? Math.max(4, Math.round((row.lulus / maxOrgLulus) * 100)) : 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* C. Peserta Belum Tuntas per Kwarda / PTMA */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                C. Peserta Belum Tuntas per Kwarda / Qabilah PTMA
              </h3>
              {orgChartData.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">Belum ada data peserta belum tuntas.</p>
              ) : (
                <div className="space-y-2.5">
                  {orgChartData.map((row) => (
                    <div key={row.orgCode} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700 truncate pr-2">{row.orgName}</span>
                        <span className="font-black text-orange-600">{row.belumTuntas} belum tuntas</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-orange-400 to-amber-500 rounded-full"
                          style={{
                            width: `${row.belumTuntas > 0 ? Math.max(4, Math.round((row.belumTuntas / maxOrgBelum) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* D. Pelaksanaan UKT Berdasarkan Jenjang & Tingkatan */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                D. Pelaksanaan UKT Berdasarkan Jenjang &amp; Tingkatan
              </h3>
              <div className="space-y-2.5">
                {levelChartData.map((row) => (
                  <div key={row.meta.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-700">{row.meta.fullLabel}</span>
                      <span className="text-[11px] font-bold text-slate-600">
                        Total {row.total} · <span className="text-emerald-700">{row.lulus} Lulus</span>
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${row.lulus > 0 ? Math.max(3, Math.round((row.lulus / maxLevelTotal) * 100)) : 0}%` }}
                      />
                      <div
                        className="h-full bg-amber-400"
                        style={{
                          width: `${row.belumTuntas > 0 ? Math.max(3, Math.round((row.belumTuntas / maxLevelTotal) * 100)) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. MONITORING & MANAJEMEN PELATIH QABILAH                           */}
      {/* =================================================================== */}
      {subTab === 'pelatih' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={pelatihSearch}
                  onChange={(e) => setPelatihSearch(e.target.value)}
                  placeholder="Cari nama Pelatih / WA..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <select
                value={pelatihOrgFilter}
                onChange={(e) => setPelatihOrgFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <option value="all">Semua Kwarda / PTMA</option>
                {masterOrgs.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.kodeWilayah} · {o.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={pelatihQabilahFilter}
                onChange={(e) => setPelatihQabilahFilter(e.target.value)}
                placeholder="Filter Asal Qabilah..."
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowAddPelatihModal(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer shrink-0"
            >
              <UserPlus size={15} />
              <span>Tetapkan Pelatih Qabilah</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Nama Pelatih</th>
                    <th className="py-3 px-4">Asal Kwarda / PTMA</th>
                    <th className="py-3 px-4">Asal Qabilah</th>
                    <th className="py-3 px-4">Nomor WhatsApp</th>
                    <th className="py-3 px-3 text-center">Total Peserta</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPelatih.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        Belum ada anggota yang ditetapkan sebagai Pelatih Qabilah. Klik <strong>Tetapkan Pelatih Qabilah</strong> di atas.
                      </td>
                    </tr>
                  ) : (
                    filteredPelatih.map((p, idx) => {
                      const pExams = bundle.ujian.filter(
                        (e) =>
                          e.orgCode === p.orgCode &&
                          e.qabilahName.toLowerCase() === p.qabilahName.toLowerCase()
                      );
                      const waUrl = buildPelatihWhatsappUrl(p.noWhatsapp, p.namaLengkap, p.qabilahName);
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 text-center font-bold text-slate-500">{idx + 1}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{p.namaLengkap}</p>
                            <p className="text-[10px] text-slate-400">{p.email}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium">{p.orgName}</td>
                          <td className="py-3 px-4 font-semibold text-emerald-800">{p.qabilahName}</td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-700">{p.noWhatsapp || '-'}</td>
                          <td className="py-3 px-3 text-center font-black text-slate-800">{pExams.length}</td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleTogglePelatihStatus(p)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                                p.status === 'aktif'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {p.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <MessageCircle size={13} />
                                  <span>HUBUNGI VIA WHATSAPP</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setDetailPelatih(p)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye size={13} /> Detail
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePelatih(p)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Hapus penugasan"
                              >
                                <Trash2 size={14} />
                              </button>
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
        </div>
      )}

      {/* =================================================================== */}
      {/* 3. MANAJEMEN SYARAT KENAIKAN TINGKAT (BANK SOAL)                    */}
      {/* =================================================================== */}
      {subTab === 'bank_soal' && (
        <div className="space-y-5">
          {/* Jenjang & Tingkat Selector with question count badges */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {SKT_JENJANG_CATALOG.map((j) => {
              const countJ = bundle.bankSoal.filter((q) => q.jenjang === j.id && q.statusAktif).length;
              const selected = bankJenjang === j.id;
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => setBankJenjang(j.id)}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-md'
                      : 'bg-white border-slate-200 hover:border-emerald-300 text-slate-800'
                  }`}
                >
                  <p className="text-xs font-black">{j.label}</p>
                  <p className={`text-[11px] mt-0.5 ${selected ? 'text-emerald-100' : 'text-slate-500'}`}>
                    {countJ} soal aktif · {j.tingkatList.length} tingkatan
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {bankTingkatOptions.map((t) => {
                const countT = bundle.bankSoal.filter((q) => q.tingkat === t.id && q.statusAktif).length;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setBankTingkat(t.id);
                      setEditingQuestion(null);
                      setQuestionText('');
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      bankTingkat === t.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {t.label} ({countT})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSoalTemplate}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet size={14} /> Template Excel
              </button>
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportExcelQuestions}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload size={14} /> Import Excel
              </button>
              <button
                type="button"
                onClick={handleLoadStarterForLevel}
                disabled={savingQuestion}
                className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles size={14} /> Muat Contoh Soal SKT
              </button>
            </div>
          </div>

          {/* Add / Edit Question Form */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-800">
                {editingQuestion
                  ? `Edit Soal #${editingQuestion.nomorUrut} — ${getSktFullLabel(bankJenjang, bankTingkat)}`
                  : `Tambah Pertanyaan SKT Baru — ${getSktFullLabel(bankJenjang, bankTingkat)}`}
              </p>
              {editingQuestion && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingQuestion(null);
                    setQuestionText('');
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                rows={2}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Tuliskan butir Syarat Kenaikan Tingkat (SKT) di sini..."
                className="flex-1 px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveQuestion}
                disabled={savingQuestion}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Plus size={15} />
                <span>{editingQuestion ? 'Simpan Perubahan' : 'Tambah Soal'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Perubahan Bank Soal tidak mengubah hasil ujian peserta yang sudah berjalan atau lulus (setiap sesi ujian menyimpan snapshot soalnya sendiri).
            </p>
          </div>

          {/* Question List Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 w-16 text-center">Urut</th>
                  <th className="py-3 px-4">Butir Pertanyaan SKT ({getSktFullLabel(bankJenjang, bankTingkat)})</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {currentLevelQuestions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-slate-400">
                      Belum ada soal SKT untuk tingkatan ini. Tambahkan secara manual, Import Excel, atau klik <strong>Muat Contoh Soal SKT</strong>.
                    </td>
                  </tr>
                ) : (
                  currentLevelQuestions.map((q, idx) => (
                    <tr key={q.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-center font-black text-slate-700">{q.nomorUrut}</td>
                      <td className="py-3 px-4 text-slate-800 leading-relaxed">{q.pertanyaan}</td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleQuestionActive(q)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                            q.statusAktif
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {q.statusAktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveQuestion(idx, -1)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Naikkan urutan"
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === currentLevelQuestions.length - 1}
                            onClick={() => handleMoveQuestion(idx, 1)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Turunkan urutan"
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuestion(q);
                              setQuestionText(q.pertanyaan);
                            }}
                            className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 cursor-pointer"
                            title="Edit soal"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(q)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Hapus soal"
                          >
                            <Trash2 size={14} />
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
      )}

      {/* =================================================================== */}
      {/* 4 & 5. MONITORING UJIAN & HASIL UJIAN                               */}
      {/* =================================================================== */}
      {(subTab === 'monitoring_ujian' || subTab === 'hasil_ujian') && (
        <div className="space-y-4">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="relative lg:col-span-2">
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={resultSearch}
                  onChange={(e) => setResultSearch(e.target.value)}
                  placeholder="Cari peserta, Asal Qabilah, Pelatih..."
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-xl"
                />
              </div>

              <select
                value={resultOrgFilter}
                onChange={(e) => setResultOrgFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold"
              >
                <option value="all">Semua Kwarda / PTMA</option>
                {masterOrgs.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.kodeWilayah} · {o.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={resultQabilahFilter}
                onChange={(e) => setResultQabilahFilter(e.target.value)}
                placeholder="Filter Asal Qabilah..."
                className="px-3 py-2 bg-white border border-slate-200 rounded-xl"
              />

              <select
                value={resultJenjangFilter}
                onChange={(e) => {
                  setResultJenjangFilter(e.target.value);
                  setResultTingkatFilter('all');
                }}
                className="px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold"
              >
                <option value="all">Semua Jenjang</option>
                {SKT_JENJANG_CATALOG.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.label}
                  </option>
                ))}
              </select>

              <select
                value={resultStatusFilter}
                onChange={(e) => setResultStatusFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold"
              >
                <option value="all">Semua Status</option>
                <option value="belum_dimulai">Belum Dimulai</option>
                <option value="sedang_diuji">Sedang Diuji</option>
                <option value="belum_tuntas">Belum Tuntas</option>
                <option value="lulus">Lulus</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {selectedExamIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTargets(bundle.ujian.filter((e) => selectedExamIds.includes(e.id)))
                    }
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Hapus Terpilih ({selectedExamIds.length})</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPesertaModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <UserPlus size={14} />
                  <span>Daftarkan Peserta UKT</span>
                </button>
                {subTab === 'hasil_ujian' && (
                  <button
                    type="button"
                    onClick={handleExportResultsExcel}
                    disabled={filteredResults.length === 0}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <FileSpreadsheet size={14} /> Export Hasil ke Excel (.xlsx)
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua peserta"
                        checked={
                          filteredResults.length > 0 &&
                          filteredResults.every((e) => selectedExamIds.includes(e.id))
                        }
                        onChange={() => handleToggleSelectAllExams(filteredResults)}
                        className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3 w-10 text-center">No</th>
                    <th className="py-3 px-4">Nama Peserta</th>
                    <th className="py-3 px-4">Asal Kwarda / PTMA</th>
                    <th className="py-3 px-4">Asal Qabilah</th>
                    <th className="py-3 px-4">Jenjang / Tingkat</th>
                    <th className="py-3 px-3 text-center">Score</th>
                    <th className="py-3 px-4 min-w-[130px]">Progress</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredResults.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        Tidak ada data ujian pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredResults.map((ex, idx) => {
                      const st = getSktStatusMeta(ex.status);
                      const stlReady = canDownloadStl(ex);
                      const isChecked = selectedExamIds.includes(ex.id);
                      return (
                        <tr
                          key={ex.id}
                          className={isChecked ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}
                        >
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${ex.namaLengkap}`}
                              checked={isChecked}
                              onChange={() => handleToggleSelectExam(ex.id)}
                              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-500">{idx + 1}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{ex.namaLengkap}</p>
                            <p className="text-[10px] text-slate-400">Pelatih: {ex.pelatihName}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-700">{ex.orgName}</td>
                          <td className="py-3 px-4 text-slate-700 font-medium">{ex.qabilahName}</td>
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {getSktFullLabel(ex.jenjang, ex.tingkat)}
                          </td>
                          <td className="py-3 px-3 text-center font-black text-teal-700">
                            {ex.scorePercent}%
                          </td>
                          <td className="py-3 px-4">
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-bold text-slate-600">
                                <span>{ex.tuntasCount}/{ex.totalQuestions}</span>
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
                          <td className="py-3 px-3 text-center">
                            <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${st.badgeClass}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setViewExamModal(ex)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye size={13} /> Detail
                              </button>
                              {stlReady && (
                                <button
                                  type="button"
                                  onClick={() => setStlModalExam(ex)}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Download size={13} /> STL
                                </button>
                              )}
                              {ex.status === 'lulus' && (
                                <button
                                  type="button"
                                  onClick={() => setUnlockModalExam(ex)}
                                  className="p-1.5 rounded-lg text-orange-600 hover:bg-orange-50 cursor-pointer"
                                  title="Tindakan khusus Admin: buka kembali ujian ulang"
                                >
                                  <LockOpen size={14} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDeleteTargets([ex])}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                title="Hapus peserta"
                              >
                                <Trash2 size={13} /> Hapus
                              </button>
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
        </div>
      )}

      {/* =================================================================== */}
      {/* 6. SURAT TANDA LULUS (STL) REGISTRY                                 */}
      {/* =================================================================== */}
      {subTab === 'stl' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search size={15} className="absolute left-3.5 top-2.5 text-slate-400" />
            <input
              type="text"
              value={stlSearch}
              onChange={(e) => setStlSearch(e.target.value)}
              placeholder="Cari nomor STL, nama peserta, Qabilah, tingkat..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Nomor STL</th>
                    <th className="py-3 px-4">Peserta &amp; No. KTA HW Jateng</th>
                    <th className="py-3 px-4">Qabilah / Kwarda</th>
                    <th className="py-3 px-4">Tingkat Kelulusan</th>
                    <th className="py-3 px-4">Pelantikan &amp; Terbit</th>
                    <th className="py-3 px-4 text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStls.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        Belum ada Surat Tanda Lulus (STL) yang diterbitkan.
                      </td>
                    </tr>
                  ) : (
                    filteredStls.map((stl) => (
                      <tr key={stl.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-[11px] font-bold text-emerald-800">
                          {stl.stlNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{stl.namaLengkap}</p>
                          <p className="text-[10px] text-slate-500">KTA: {stl.noKta || '-'}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{stl.qabilahName}</p>
                          <p className="text-[10px] text-slate-500">{stl.orgName}</p>
                        </td>
                        <td className="py-3 px-4 font-bold text-amber-800">{stl.tingkatStlLabel}</td>
                        <td className="py-3 px-4 text-slate-600">
                          <p>Lantik: {formatIndonesianDateLong(stl.tanggalPelantikan)}</p>
                          <p className="text-[10px] text-slate-400">
                            Terbit: {formatIndonesianDateLong(stl.tanggalPenerbitan)}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => downloadStlPdf(stl)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadStlPng(stl)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                            >
                              PNG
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
        </div>
      )}

      {/* =================================================================== */}
      {/* 7. RIWAYAT AKTIVITAS (SKT_LOG)                                      */}
      {/* =================================================================== */}
      {subTab === 'riwayat' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search size={15} className="absolute left-3.5 top-2.5 text-slate-400" />
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Cari aktivitas, aktor, Qabilah..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Aksi</th>
                    <th className="py-3 px-4">Ringkasan Aktivitas</th>
                    <th className="py-3 px-4">Pelaku</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400">
                        Belum ada riwayat aktivitas SKT HW tercatat.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {formatIndonesianDateTime(log.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-800">{log.summary}</td>
                        <td className="py-3 px-4 font-semibold text-slate-700">{log.actorName}</td>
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
      {/* MODAL: TETAPKAN PELATIH QABILAH                                     */}
      {/* =================================================================== */}
      {showAddPelatihModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-emerald-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-base">Tetapkan Pelatih Qabilah</h3>
                <p className="text-[11px] text-emerald-100">
                  Pilih anggota SATU HW dan hubungkan dengan Kwarda / Qabilah penugasannya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPelatihModal(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              {/* Step 1: Select Member */}
              <div className="space-y-2">
                <label className="block font-bold text-slate-700">1. Pilih Anggota SATU HW</label>
                {selectedMemberForPelatih ? (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-emerald-950">{selectedMemberForPelatih.namaLengkap}</p>
                      <p className="text-[11px] text-emerald-700">
                        {selectedMemberForPelatih.email} · {selectedMemberForPelatih.asalKwarda || '-'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedMemberForPelatih(null)}
                      className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Ganti
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      value={pelatihMemberSearch}
                      onChange={(e) => setPelatihMemberSearch(e.target.value)}
                      placeholder="Cari nama, email, Kwarda, atau Qabilah anggota..."
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {pelatihCandidateMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedMemberForPelatih(m);
                            setAssignWhatsapp(m.noHp || '');
                            setAssignQabilahName(m.qabilah || '');
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-emerald-50 flex items-center justify-between cursor-pointer"
                        >
                          <div>
                            <p className="font-bold text-slate-900">{m.namaLengkap}</p>
                            <p className="text-[10px] text-slate-500">
                              {m.qabilah || '-'} · {m.asalKwarda || '-'}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-emerald-700">Pilih</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Step 2: Select Kwarda / PTMA */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">2. Asal Kwarda / PTMA</label>
                  <select
                    value={assignOrgCode}
                    onChange={(e) => {
                      setAssignOrgCode(e.target.value);
                      setAssignQabilahId('');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {masterOrgs.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.kodeWilayah} · {o.name} ({o.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">3. Asal Qabilah</label>
                  {orgQabilahList.length > 0 && (
                    <select
                      value={assignQabilahId}
                      onChange={(e) => {
                        const found = orgQabilahList.find((q) => q.id === e.target.value);
                        setAssignQabilahId(e.target.value);
                        if (found) setAssignQabilahName(found.namaQabilah);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl mb-1.5"
                    >
                      <option value="">-- Pilih dari database Qabilah --</option>
                      {orgQabilahList.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.namaQabilah}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={assignQabilahName}
                    onChange={(e) => setAssignQabilahName(e.target.value)}
                    placeholder="Contoh: Qabilah SMA Muhammadiyah 1 / UMP"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">4. Nomor WhatsApp Pelatih</label>
                <input
                  type="text"
                  value={assignWhatsapp}
                  onChange={(e) => setAssignWhatsapp(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddPelatihModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveNewPelatih}
                disabled={savingPelatih}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingPelatih ? 'Menyimpan...' : 'Simpan & Aktifkan Role Pelatih Qabilah'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DETAIL AKTIVITAS PELATIH */}
      {detailPelatih && (() => {
        const pExams = bundle.ujian.filter(
          (e) =>
            e.orgCode === detailPelatih.orgCode &&
            e.qabilahName.toLowerCase() === detailPelatih.qabilahName.toLowerCase()
        );
        const lulusCnt = pExams.filter((e) => e.status === 'lulus').length;
        const belumCnt = pExams.length - lulusCnt;
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm">{detailPelatih.namaLengkap}</h3>
                  <p className="text-[11px] text-slate-300">
                    Qabilah {detailPelatih.qabilahName} · {detailPelatih.orgName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailPelatih(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <p className="text-[10px] font-bold text-slate-500">Total Ujian</p>
                    <p className="text-xl font-black text-slate-900">{pExams.length}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                    <p className="text-[10px] font-bold text-emerald-700">Lulus</p>
                    <p className="text-xl font-black text-emerald-800">{lulusCnt}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-center">
                    <p className="text-[10px] font-bold text-orange-700">Belum Tuntas</p>
                    <p className="text-xl font-black text-orange-800">{belumCnt}</p>
                  </div>
                </div>
                <div className="space-y-1 text-slate-600">
                  <p><strong>No. WhatsApp:</strong> {detailPelatih.noWhatsapp || '-'}</p>
                  <p><strong>No. KTA HW Jateng:</strong> {detailPelatih.noKta || '-'}</p>
                  <p><strong>Ditetapkan oleh:</strong> {detailPelatih.assignedBy || 'Admin'}</p>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: ADMIN UNLOCK GRADUATED EXAM */}
      {unlockModalExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-5 space-y-4 text-xs">
            <h3 className="font-display font-black text-base text-slate-900">
              Buka Kembali Ujian Peserta Lulus
            </h3>
            <p className="text-slate-600">
              Tindakan khusus Admin untuk membuka kembali ujian <strong>{unlockModalExam.namaLengkap}</strong> ({getSktFullLabel(unlockModalExam.jenjang, unlockModalExam.tingkat)}). Alasan akan dicatat permanen di log audit.
            </p>
            <textarea
              rows={3}
              value={unlockReason}
              onChange={(e) => setUnlockReason(e.target.value)}
              placeholder="Tuliskan alasan pembukaan kembali ujian..."
              className="w-full px-3 py-2 border border-slate-200 rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setUnlockModalExam(null);
                  setUnlockReason('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmAdminUnlock}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white font-bold cursor-pointer"
              >
                Buka Kembali Ujian
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EXAM DETAIL / ASSESSMENT */}
      {viewExamModal && (
        <SktExamModal
          exam={viewExamModal}
          bankSoal={bundle.bankSoal}
          existingScores={bundle.penilaian}
          actor={user}
          readOnly={true}
          onClose={() => setViewExamModal(null)}
        />
      )}

      {/* MODAL: STL DOWNLOAD */}
      {stlModalExam && (
        <SktStlModal
          exam={stlModalExam}
          existingStl={bundle.stlList.find((s) => s.examId === stlModalExam.id) || null}
          defaultQabilahName={
            bundle.peserta.find((p) => p.id === stlModalExam.participantId)?.qabilahName || ''
          }
          actor={user}
          onClose={() => setStlModalExam(null)}
          onIssued={() => setBundle(sktService.getLocalSnapshot())}
        />
      )}

      {/* MODAL: ADMIN DAFTARKAN PESERTA UKT */}
      {showAddPesertaModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-emerald-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-base">Daftarkan Peserta UKT SKT</h3>
                <p className="text-[11px] text-emerald-100">
                  Tentukan Asal Kwarda/PTMA serta Asal Qabilah pelaksanaan UKT dan pilih peserta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPesertaModal(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">1. Asal Kwarda / PTMA</label>
                  <select
                    value={regOrgCode}
                    onChange={(e) => {
                      setRegOrgCode(e.target.value);
                      setRegQabilahName('');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {masterOrgs.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.kodeWilayah} · {o.name} ({o.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    2. Asal Qabilah
                  </label>
                  {regOrgQabilahList.length > 0 && (
                    <select
                      value={
                        regOrgQabilahList.some(
                          (q) =>
                            normalizeQabilahCompare(q.namaQabilah) ===
                            normalizeQabilahCompare(regQabilahName)
                        )
                          ? regQabilahName
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) setRegQabilahName(e.target.value);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl mb-1.5"
                    >
                      <option value="">-- Pilih Asal Qabilah --</option>
                      {regOrgQabilahList.map((q) => (
                        <option key={q.id} value={q.namaQabilah}>
                          {q.namaQabilah}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={regQabilahName}
                    onChange={(e) => setRegQabilahName(e.target.value)}
                    placeholder="Contoh: Qabilah SMA Muhammadiyah 1 / UMP"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">3. Jenjang Pandu</label>
                  <select
                    value={regJenjang}
                    onChange={(e) => setRegJenjang(e.target.value as SktJenjangId)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {SKT_JENJANG_CATALOG.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">4. Tingkat Kenaikan</label>
                  <select
                    value={regTingkat}
                    onChange={(e) => setRegTingkat(e.target.value as SktTingkatId)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {regTingkatOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700">
                    5. Pilih Peserta ({regSelectedMemberIds.length} dipilih)
                  </label>
                </div>
                <input
                  type="text"
                  value={regMemberSearch}
                  onChange={(e) => setRegMemberSearch(e.target.value)}
                  placeholder="Cari nama anggota, Kwarda, atau Qabilah..."
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
                <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {regCandidateMembers.map((m) => {
                    const idStr = String(m.id);
                    const checked = regSelectedMemberIds.includes(idStr);
                    return (
                      <label
                        key={idStr}
                        className={`px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                          checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setRegSelectedMemberIds((prev) =>
                                prev.includes(idStr)
                                  ? prev.filter((x) => x !== idStr)
                                  : [...prev, idStr]
                              )
                            }
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">{m.namaLengkap}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {m.qabilah || m.asalQabilah || '-'} · {m.asalKwarda || '-'}
                            </p>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddPesertaModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleAdminSaveParticipants}
                disabled={savingRegPeserta || regSelectedMemberIds.length === 0}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingRegPeserta ? 'Menyimpan...' : `Simpan ${regSelectedMemberIds.length} Peserta`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: KONFIRMASI HAPUS PESERTA (SATUAN / MASSAL) */}
      {deleteTargets && deleteTargets.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 size={17} />
                <h3 className="font-display font-black text-sm">
                  Konfirmasi Hapus Peserta SKT ({deleteTargets.length})
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingParticipants}
                onClick={() => setDeleteTargets(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-slate-700 leading-relaxed">
                Anda akan menghapus <strong>{deleteTargets.length} peserta</strong> beserta data sesi ujian, penilaian, dan STL terkait dari manajemen SKT:
              </p>
              <div className="max-h-36 overflow-y-auto rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1">
                {deleteTargets.slice(0, 6).map((t) => (
                  <p key={t.id} className="font-semibold text-slate-800 truncate">
                    • {t.namaLengkap} <span className="text-slate-500 font-normal">({t.qabilahName})</span>
                  </p>
                ))}
                {deleteTargets.length > 6 && (
                  <p className="text-[11px] text-slate-500 italic">
                    ... dan {deleteTargets.length - 6} peserta lainnya.
                  </p>
                )}
              </div>
              <p className="text-[11px] text-rose-600 font-semibold">
                Tindakan ini akan menghapus semua data ujian peserta.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deletingParticipants}
                  onClick={() => setDeleteTargets(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingParticipants}
                  onClick={handleConfirmDeleteParticipants}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  <span>{deletingParticipants ? 'Menghapus...' : 'Ya, Hapus Peserta'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
