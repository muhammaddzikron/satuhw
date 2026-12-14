import React, { useState, useMemo } from 'react';
import {
  Plus, Edit2, Trash2, FileSpreadsheet, FileText, Layers, BookOpen,
  Users, Wallet, ArrowUp, ArrowDown, Save, RotateCcw, Check, MapPin,
  Calendar, Search, AlertTriangle, X, ExternalLink, Award, UserCheck
} from 'lucide-react';
import {
  DEFAULT_JENJANG_CONFIGS,
  resolveProgramAndCurriculum,
  buildSyncedCurriculaMap,
  removeSyncedCurriculaTarget
} from '../../data/trainingData';
import {
  TrainingCurriculumItem,
  TrainingJenjangConfig
} from '../../types';
import { normalizeTrainingKey } from '../../utils/trainingUtils';

interface ManajemenPelatihanPanelProps {
  settings: any;
  allTrainingActivities: any[];
  trainingApps?: any[];
  detectedJari1Members: any[];
  detectedJati2Members: any[];
  onSaveSettings: (updatedSettings: any) => Promise<void>;
  onOpenNewActivityModal: () => void;
  onOpenEditActivityModal: (act: any) => void;
  onDeleteActivity: (act: any) => Promise<void>;
  onBulkAssignActivity?: (actName: string) => Promise<void>;
  onExportActivitiesExcel: () => void;
  onExportActivitiesPdf: () => void;
  canDeleteTraining?: boolean;
  showToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ManajemenPelatihanPanel: React.FC<ManajemenPelatihanPanelProps> = ({
  settings,
  allTrainingActivities,
  trainingApps = [],
  detectedJari1Members,
  detectedJati2Members,
  onSaveSettings,
  onOpenNewActivityModal,
  onOpenEditActivityModal,
  onDeleteActivity,
  onBulkAssignActivity,
  onExportActivitiesExcel,
  onExportActivitiesPdf,
  canDeleteTraining = true,
  showToast
}) => {
  const [subSection, setSubSection] = useState<
    'jenis' | 'jenjang' | 'kurikulum' | 'pelatih' | 'biaya'
  >('jenis');
  const [isSaving, setIsSaving] = useState(false);

  // 1. Jenis Pelatihan (Types)
  const [newTypeName, setNewTypeName] = useState('');
  const trainingTypes: string[] = Array.isArray(settings?.trainingTypes) && settings.trainingTypes.length > 0
    ? settings.trainingTypes
    : ['Jaya Melati 1', 'Jaya Melati 2', 'Jaya Pertiwi', 'Jaya Matahari 1', 'Jaya Matahari 2'];

  // Delete confirm modal
  const [confirmDialog, setConfirmDialog] = useState<null | {
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  }>(null);

  // 2. Jenjang Pelatihan State
  const [jenjangs, setJenjangs] = useState<TrainingJenjangConfig[]>(() =>
    Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0
      ? settings.trainingJenjangs
      : DEFAULT_JENJANG_CONFIGS
  );
  const [editingJenjangIdx, setEditingJenjangIdx] = useState<number | null>(null);
  const [newJenjang, setNewJenjang] = useState<TrainingJenjangConfig>({
    id: '',
    code: '',
    name: '',
    description: '',
    minAttendancePercent: 80,
    defaultKkm: 70,
    defaultFee: 'Rp 50.000'
  });

  // 3. Kurikulum Pelatihan State
  const [selectedCurriculumTarget, setSelectedCurriculumTarget] = useState<string>('jati1');
  const resolvedCurriculum = useMemo(() => {
    const mergedActivities =
      Array.isArray(settings?.trainingActivities) && settings.trainingActivities.length > 0
        ? settings.trainingActivities
        : allTrainingActivities;
    return resolveProgramAndCurriculum(
      { ...(settings || {}), trainingActivities: mergedActivities },
      selectedCurriculumTarget
    );
  }, [settings, allTrainingActivities, selectedCurriculumTarget]);
  const [localCurriculum, setLocalCurriculum] = useState<TrainingCurriculumItem[]>(resolvedCurriculum.sessions);
  const [editingSessionIdx, setEditingSessionIdx] = useState<number | null>(null);
  const [newSessionForm, setNewSessionForm] = useState<TrainingCurriculumItem>({
    id: '',
    code: '',
    title: '',
    description: '',
    materiUrl: '',
    durationMinutes: 60,
    required: true
  });

  // 4. Pelatih & Asisten State
  const [selectedTrainerActivityId, setSelectedTrainerActivityId] = useState<string>(
    allTrainingActivities[0]?.id || ''
  );
  const [trainerSearch, setTrainerSearch] = useState('');
  const [assistantSearch, setAssistantSearch] = useState('');

  // 5. Biaya & Pembayaran State
  const [selectedPaymentActivityId, setSelectedPaymentActivityId] = useState<string>(
    allTrainingActivities[0]?.id || 'global'
  );

  React.useEffect(() => {
    if (Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0) {
      setJenjangs(settings.trainingJenjangs);
    }
  }, [settings?.trainingJenjangs]);

  React.useEffect(() => {
    setLocalCurriculum(resolvedCurriculum.sessions);
    setEditingSessionIdx(null);
  }, [resolvedCurriculum.jenjangKey, resolvedCurriculum.sessions, selectedCurriculumTarget]);

  React.useEffect(() => {
    if (!selectedTrainerActivityId && allTrainingActivities.length > 0) {
      setSelectedTrainerActivityId(allTrainingActivities[0].id);
    }
    if ((!selectedPaymentActivityId || selectedPaymentActivityId === 'global') && allTrainingActivities.length > 0) {
      setSelectedPaymentActivityId(allTrainingActivities[0].id);
    }
  }, [allTrainingActivities]);

  // --- Handlers: Jenis Pelatihan ---
  const handleAddTrainingType = async () => {
    const clean = newTypeName.trim();
    if (!clean) return;
    if (trainingTypes.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      showToast('info', 'Jenis pelatihan tersebut sudah terdaftar.');
      return;
    }
    setIsSaving(true);
    try {
      const updatedTypes = [...trainingTypes, clean];
      await onSaveSettings({ ...settings, trainingTypes: updatedTypes });
      setNewTypeName('');
      showToast('success', `Jenis pelatihan "${clean}" berhasil ditambahkan.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveTrainingType = async (typeName: string) => {
    setIsSaving(true);
    try {
      const updatedTypes = trainingTypes.filter((t) => t !== typeName);
      await onSaveSettings({ ...settings, trainingTypes: updatedTypes });
      showToast('success', `Jenis pelatihan "${typeName}" dihapus.`);
    } finally {
      setIsSaving(false);
    }
  };

  // --- Handlers: Jenjang Pelatihan ---
  const handleSaveJenjangs = async (nextList: TrainingJenjangConfig[]) => {
    setIsSaving(true);
    try {
      await onSaveSettings({ ...settings, trainingJenjangs: nextList });
      setJenjangs(nextList);
      showToast('success', 'Konfigurasi jenjang pelatihan berhasil disimpan.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddOrUpdateJenjang = async () => {
    if (!newJenjang.code.trim() || !newJenjang.name.trim()) {
      showToast('error', 'Kode dan nama jenjang wajib diisi.');
      return;
    }
    const normId = normalizeTrainingKey(newJenjang.id || newJenjang.code) || newJenjang.code.toLowerCase().replace(/[^a-z0-9]/g, '');
    const entry: TrainingJenjangConfig = {
      ...newJenjang,
      id: normId,
      code: newJenjang.code.trim(),
      name: newJenjang.name.trim(),
      minAttendancePercent: Number(newJenjang.minAttendancePercent) || 80,
      defaultKkm: Number(newJenjang.defaultKkm) || 70
    };
    const next =
      editingJenjangIdx !== null
        ? jenjangs.map((item, idx) => (idx === editingJenjangIdx ? entry : item))
        : [...jenjangs.filter((j) => j.id !== entry.id), entry];
    await handleSaveJenjangs(next);
    setEditingJenjangIdx(null);
    setNewJenjang({ id: '', code: '', name: '', description: '', minAttendancePercent: 80, defaultKkm: 70, defaultFee: 'Rp 50.000' });
  };

  // --- Handlers: Kurikulum Pelatihan ---
  const handlePersistCurriculum = async (nextItems: TrainingCurriculumItem[]) => {
    setIsSaving(true);
    try {
      const syncedMap = buildSyncedCurriculaMap(
        settings?.trainingCurricula,
        allTrainingActivities,
        selectedCurriculumTarget,
        nextItems
      );
      await onSaveSettings({ ...settings, trainingCurricula: syncedMap });
      setLocalCurriculum(nextItems);
      showToast('success', `Kurikulum (${nextItems.length} sesi materi) tersimpan & otomatis sinkron dengan Daftar Nama Materi Presensi.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddSession = async () => {
    if (!newSessionForm.title.trim()) {
      showToast('error', 'Judul materi sesi wajib diisi.');
      return;
    }
    const nextNum = localCurriculum.length + 1;
    const item: TrainingCurriculumItem = {
      id: newSessionForm.id.trim() || `Sesi ${nextNum}`,
      code: newSessionForm.code?.trim() || `S${nextNum}`,
      title: newSessionForm.title.trim(),
      description: newSessionForm.description.trim(),
      materiUrl: newSessionForm.materiUrl?.trim() || '',
      durationMinutes: Number(newSessionForm.durationMinutes) || 60,
      required: newSessionForm.required !== false
    };
    const updated =
      editingSessionIdx !== null
        ? localCurriculum.map((s, idx) => (idx === editingSessionIdx ? item : s))
        : [...localCurriculum, item];
    await handlePersistCurriculum(updated);
    setEditingSessionIdx(null);
    setNewSessionForm({ id: '', code: '', title: '', description: '', materiUrl: '', durationMinutes: 60, required: true });
  };

  const handleMoveSession = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= localCurriculum.length) return;
    const copy = [...localCurriculum];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    await handlePersistCurriculum(copy);
  };

  // --- Handlers: Pelatih & Asisten ---
  const selectedTrainerActivity = useMemo(
    () => allTrainingActivities.find((a) => a.id === selectedTrainerActivityId) || allTrainingActivities[0] || null,
    [allTrainingActivities, selectedTrainerActivityId]
  );

  const normalizeNameArray = (val: any): string[] => {
    if (!val) return [];
    const raw = Array.isArray(val)
      ? val.map((v) => String(v || '').trim()).filter(Boolean)
      : String(val)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const seen = new Set<string>();
    return raw.filter((item) => {
      const key = item.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const validTrainingApps = useMemo(() => {
    const sysEmails = new Set(['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org']);
    return (Array.isArray(trainingApps) ? trainingApps : []).filter((app) => {
      const name = String(app?.nama || app?.namaLengkap || '').trim();
      const email = String(app?.email || '').toLowerCase().trim();
      const status = String(app?.status || '').toLowerCase().trim();
      if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@') || sysEmails.has(email) || status === 'deleted') {
        return false;
      }
      return true;
    });
  }, [trainingApps]);

  const getActivityParticipantCount = (act: any): number => {
    if (!act || validTrainingApps.length === 0) return 0;
    const actId = String(act.id || '').toLowerCase().trim();
    const actTitle = String(act.namaKegiatan || act.namaPelatihan || act.title || '').toLowerCase().trim();
    const actLoc = String(act.lokasiPelatihan || '').toLowerCase().trim();
    const actDate = String(act.tanggalPelatihan || '').toLowerCase().trim();
    const actLevelKey = normalizeTrainingKey(act.jenisPelatihan || act.namaKegiatan || '');

    const sameLevelCount = allTrainingActivities.filter(
      (item) => normalizeTrainingKey(item?.jenisPelatihan || item?.namaKegiatan || '') === actLevelKey
    ).length;

    return validTrainingApps.filter((app) => {
      const appActId = String(app?.activityId || app?.activity_id || app?.kegiatanId || '').toLowerCase().trim();
      if (actId && appActId && appActId === actId) return true;

      const appProg = String(app?.pelatihanAkanDiikuti || app?.namaKegiatan || app?.jenisPelatihan || '').toLowerCase().trim();
      if (actTitle && appProg && (appProg === actTitle || appProg.includes(actTitle))) return true;

      const appLoc = String(app?.lokasiPelatihan || app?.lokasi || '').toLowerCase().trim();
      const appDate = String(app?.tanggalPelatihan || app?.tanggal || '').toLowerCase().trim();
      if (actLoc && appLoc && appLoc.includes(actLoc) && (!actDate || !appDate || appDate.includes(actDate))) return true;
      if (actDate && appDate && appDate.includes(actDate)) return true;

      if (actLevelKey && sameLevelCount <= 1) {
        const appLevelKey = normalizeTrainingKey(app?.pelatihanAkanDiikuti || app?.jenisPelatihan || app?.tingkatan || '');
        if (appLevelKey && appLevelKey === actLevelKey) return true;
      }
      return false;
    }).length;
  };

  const getActivityTrainers = (act: any) => {
    const cfg = settings?.trainingTrainerConfigs?.[act?.id];
    const cfgPelatih = normalizeNameArray(cfg?.pelatih);
    const actPelatih = normalizeNameArray(act?.pelatih || act?.namaPelatih || act?.pelatihNasional);
    const cfgAsisten = normalizeNameArray(cfg?.asistenPelatih);
    const actAsisten = normalizeNameArray(act?.asistenPelatih);
    return {
      pelatih: cfgPelatih.length > 0 ? cfgPelatih : actPelatih,
      asisten: cfgAsisten.length > 0 ? cfgAsisten : actAsisten
    };
  };

  const getActivityCardTheme = (act: any, idx: number) => {
    const isClosed = String(act?.status || '').toLowerCase() === 'tutup';
    if (isClosed) {
      return {
        cardBg: 'bg-slate-50/90 border-slate-200',
        headerBg: 'bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700',
        statusDot: 'bg-rose-300',
        iconColor: 'text-slate-500',
        accentText: 'text-slate-700 hover:text-slate-900',
        statBg: 'bg-slate-100/80 text-slate-800',
        footerBg: 'bg-slate-100/60 border-slate-200/80'
      };
    }

    const levelKey = normalizeTrainingKey(act?.jenisPelatihan || act?.namaKegiatan || '');
    const themes = {
      emerald: {
        cardBg: 'bg-emerald-50/40 border-emerald-200/90',
        headerBg: 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600',
        statusDot: 'bg-emerald-300',
        iconColor: 'text-emerald-600',
        accentText: 'text-emerald-700 hover:text-emerald-900',
        statBg: 'bg-emerald-50 text-emerald-800',
        footerBg: 'bg-emerald-50/60 border-emerald-200/70'
      },
      teal: {
        cardBg: 'bg-sky-50/40 border-sky-200/90',
        headerBg: 'bg-gradient-to-r from-teal-700 via-cyan-700 to-sky-600',
        statusDot: 'bg-cyan-300',
        iconColor: 'text-teal-600',
        accentText: 'text-teal-700 hover:text-teal-900',
        statBg: 'bg-sky-50 text-sky-800',
        footerBg: 'bg-sky-50/60 border-sky-200/70'
      },
      amber: {
        cardBg: 'bg-amber-50/40 border-amber-200/90',
        headerBg: 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-500',
        statusDot: 'bg-amber-200',
        iconColor: 'text-amber-600',
        accentText: 'text-amber-800 hover:text-amber-950',
        statBg: 'bg-amber-50 text-amber-900',
        footerBg: 'bg-amber-50/60 border-amber-200/70'
      },
      indigo: {
        cardBg: 'bg-indigo-50/40 border-indigo-200/90',
        headerBg: 'bg-gradient-to-r from-indigo-700 via-indigo-600 to-violet-600',
        statusDot: 'bg-indigo-200',
        iconColor: 'text-indigo-600',
        accentText: 'text-indigo-700 hover:text-indigo-900',
        statBg: 'bg-indigo-50 text-indigo-800',
        footerBg: 'bg-indigo-50/60 border-indigo-200/70'
      }
    };

    if (levelKey === 'jati1') return themes.emerald;
    if (levelKey === 'jati2') return themes.teal;
    if (levelKey === 'jari1' || levelKey === 'jari2') return themes.amber;
    if (levelKey === 'pertiwi') return themes.indigo;

    const paletteList = [themes.emerald, themes.teal, themes.amber, themes.indigo];
    return paletteList[idx % paletteList.length];
  };

  const activePelatihList = useMemo(
    () => getActivityTrainers(selectedTrainerActivity).pelatih,
    [selectedTrainerActivity, settings?.trainingTrainerConfigs]
  );
  const activeAsistenList = useMemo(
    () => getActivityTrainers(selectedTrainerActivity).asisten,
    [selectedTrainerActivity, settings?.trainingTrainerConfigs]
  );

  const handleToggleTrainerMember = async (roleType: 'pelatih' | 'asisten', memberName: string) => {
    if (!selectedTrainerActivity) return;
    setIsSaving(true);
    try {
      const current = roleType === 'pelatih' ? activePelatihList : activeAsistenList;
      const exists = current.includes(memberName);
      const nextArr = exists ? current.filter((n) => n !== memberName) : [...current, memberName];

      const updatedActivities = (Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : allTrainingActivities).map((a: any) => {
        if (a.id !== selectedTrainerActivity.id) return a;
        return roleType === 'pelatih'
          ? { ...a, pelatih: nextArr, namaPelatih: nextArr.join(', ') }
          : { ...a, asistenPelatih: nextArr };
      });

      const trainerMap = settings?.trainingTrainerConfigs && typeof settings.trainingTrainerConfigs === 'object'
        ? { ...settings.trainingTrainerConfigs }
        : {};
      trainerMap[selectedTrainerActivity.id] = {
        targetKey: selectedTrainerActivity.id,
        pelatih: roleType === 'pelatih' ? nextArr : activePelatihList,
        asistenPelatih: roleType === 'asisten' ? nextArr : activeAsistenList
      };

      await onSaveSettings({
        ...settings,
        trainingActivities: updatedActivities,
        trainingTrainerConfigs: trainerMap
      });
      showToast('success', `Tim ${roleType === 'pelatih' ? 'Pelatih Utama' : 'Asisten Pelatih'} diperbarui.`);
    } finally {
      setIsSaving(false);
    }
  };

  // --- Handlers: Biaya & Pembayaran ---
  const selectedPaymentActivity = useMemo(
    () => allTrainingActivities.find((a) => a.id === selectedPaymentActivityId) || allTrainingActivities[0] || null,
    [allTrainingActivities, selectedPaymentActivityId]
  );
  const [feeForm, setFeeForm] = useState({
    biayaPelatihan: '',
    rekeningPembayaran: '',
    noWhatsappPanitia: '',
    catatanPembayaran: ''
  });

  React.useEffect(() => {
    if (selectedPaymentActivity) {
      const storedPayCfg = settings?.trainingPaymentConfigs?.[selectedPaymentActivity.id];
      setFeeForm({
        biayaPelatihan: storedPayCfg?.biayaPelatihan || selectedPaymentActivity.biayaPelatihan || selectedPaymentActivity.biaya || 'Rp 50.000',
        rekeningPembayaran:
          storedPayCfg?.rekeningPembayaran ||
          selectedPaymentActivity.rekeningPembiayaan ||
          selectedPaymentActivity.rekeningPembayaran ||
          'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        noWhatsappPanitia:
          storedPayCfg?.noWhatsappPanitia ||
          selectedPaymentActivity.noWhatsappPanitia ||
          '089688754000',
        catatanPembayaran:
          storedPayCfg?.catatanPembayaran ||
          'Setelah transfer, konfirmasikan bukti pembayaran via WhatsApp Panitia untuk verifikasi akses.'
      });
    }
  }, [selectedPaymentActivity?.id, settings?.trainingPaymentConfigs]);

  const handleSavePaymentConfig = async () => {
    if (!selectedPaymentActivity) return;
    setIsSaving(true);
    try {
      const updatedActivities = (Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : allTrainingActivities).map((a: any) => {
        if (a.id !== selectedPaymentActivity.id) return a;
        return {
          ...a,
          biayaPelatihan: feeForm.biayaPelatihan,
          biaya: feeForm.biayaPelatihan,
          rekeningPembiayaan: feeForm.rekeningPembayaran,
          rekeningPembayaran: feeForm.rekeningPembayaran,
          noWhatsappPanitia: feeForm.noWhatsappPanitia
        };
      });

      const payMap = settings?.trainingPaymentConfigs && typeof settings.trainingPaymentConfigs === 'object'
        ? { ...settings.trainingPaymentConfigs }
        : {};
      payMap[selectedPaymentActivity.id] = {
        targetKey: selectedPaymentActivity.id,
        ...feeForm
      };

      await onSaveSettings({
        ...settings,
        trainingActivities: updatedActivities,
        trainingPaymentConfigs: payMap
      });
      showToast('success', 'Pengaturan biaya & rekening pembayaran berhasil disimpan.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-left">
      {/* Sub-navigation for Tab 2 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="font-semibold text-slate-600">
            Menu Pengaturan Manajemen Pelatihan
          </span>
          <span className="text-slate-500 tabular-nums">
            5 Menu Konfigurasi
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            {
              id: 'jenis',
              title: '1. Jenis & Program',
              sub: `${allTrainingActivities.length} Program · ${trainingTypes.length} Jenis`,
              icon: Layers,
              iconBg: 'bg-emerald-600',
              hoverClass: 'hover:border-emerald-300 hover:bg-emerald-50/40'
            },
            {
              id: 'jenjang',
              title: '2. Jenjang Pelatihan',
              sub: `${jenjangs.length} Jenjang & KKM`,
              icon: BookOpen,
              iconBg: 'bg-teal-600',
              hoverClass: 'hover:border-teal-300 hover:bg-teal-50/40'
            },
            {
              id: 'kurikulum',
              title: '3. Kurikulum Materi',
              sub: `${localCurriculum.length} Sesi Materi`,
              icon: FileText,
              iconBg: 'bg-blue-600',
              hoverClass: 'hover:border-blue-300 hover:bg-blue-50/40'
            },
            {
              id: 'pelatih',
              title: '4. Pelatih & Asisten',
              sub: `${detectedJari1Members.length} Pelatih · ${detectedJati2Members.length} Asisten`,
              icon: Users,
              iconBg: 'bg-indigo-600',
              hoverClass: 'hover:border-indigo-300 hover:bg-indigo-50/40'
            },
            {
              id: 'biaya',
              title: '5. Biaya & Pembayaran',
              sub: 'Tarif & Rekening Panitia',
              icon: Wallet,
              iconBg: 'bg-amber-600',
              hoverClass: 'hover:border-amber-300 hover:bg-amber-50/40'
            }
          ].map((item) => {
            const Icon = item.icon;
            const active = subSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubSection(item.id as any)}
                className={`p-4 rounded-2xl border text-left transition-all duration-150 cursor-pointer flex flex-col justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  active
                    ? 'bg-gradient-to-br from-teal-800 via-cyan-700 to-sky-700 text-white border-teal-500 ring-2 ring-teal-400/40 shadow-md'
                    : `bg-white text-slate-800 border-slate-200 shadow-2xs hover:-translate-y-0.5 hover:shadow-sm ${item.hoverClass}`
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                      active ? 'bg-white text-teal-900 shadow-xs' : `${item.iconBg} text-white shadow-xs`
                    }`}
                  >
                    <Icon size={17} />
                  </div>
                  {active && (
                    <span className="text-[10px] font-bold bg-white/20 text-white px-2 py-0.5 rounded-md">
                      Aktif
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-xs sm:text-[13px] font-bold leading-snug truncate ${
                      active ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {item.title}
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-0.5 truncate tabular-nums ${
                      active ? 'text-sky-100' : 'text-slate-500'
                    }`}
                  >
                    {item.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: KELOLA JENIS & KEGIATAN PELATIHAN */}
      {subSection === 'jenis' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Jenis / Kategori Pelatihan</h3>
                <p className="text-xs text-slate-500">Daftar kategori pelatihan yang tersedia pada formulir pendaftaran</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="Tambah jenis pelatihan baru..."
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  disabled={isSaving || !newTypeName.trim()}
                  onClick={handleAddTrainingType}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                >
                  <Plus size={14} className="inline mr-1" /> Tambah
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              {trainingTypes.map((typeName) => (
                <div
                  key={typeName}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800"
                >
                  <span>{typeName}</span>
                  {canDeleteTraining && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDialog({
                          title: `Hapus Jenis "${typeName}"?`,
                          message: 'Kategori ini akan dihapus dari daftar pilihan pelatihan baru.',
                          onConfirm: () => handleRemoveTrainingType(typeName)
                        })
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Daftar Kegiatan Pelatihan Aktif */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Agenda &amp; Program Pelatihan ({allTrainingActivities.length})</h3>
                <p className="text-xs text-slate-500">Kelola kegiatan pelatihan yang ditampilkan kepada peserta &amp; pendaftaran publik</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenNewActivityModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus size={14} /> Buat Program Pelatihan
                </button>
                <button
                  type="button"
                  onClick={onExportActivitiesExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel
                </button>
                <button
                  type="button"
                  onClick={onExportActivitiesPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText size={14} className="text-rose-600" /> Export PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allTrainingActivities.map((act, idx) => {
                const theme = getActivityCardTheme(act, idx);
                const participantCount = getActivityParticipantCount(act);
                const { pelatih, asisten } = getActivityTrainers(act);
                const kuotaLabel = act?.kuota ? String(act.kuota).trim() : '';

                return (
                  <div
                    key={act.id}
                    className={`rounded-2xl border overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between ${theme.cardBg}`}
                  >
                    {/* Colored Header Band */}
                    <div className={`px-4 py-3.5 text-white ${theme.headerBg}`}>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-white/90">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${theme.statusDot}`} />
                            <span className="truncate">
                              {act.jenisPelatihan || 'Pelatihan'} · {act.status === 'Tutup' ? 'Tutup' : 'Buka'}
                            </span>
                          </div>
                          <h4 className="text-[15px] font-bold text-white leading-snug mt-1">
                            {act.namaKegiatan || act.namaPelatihan}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenEditActivityModal(act)}
                            className="p-1.5 rounded-lg text-white/90 bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
                            title="Edit Program"
                          >
                            <Edit2 size={14} />
                          </button>
                          {canDeleteTraining && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDialog({
                                  title: `Hapus "${act.namaKegiatan || act.namaPelatihan}"?`,
                                  message: 'Program pelatihan ini akan dihapus dari daftar jadwal aktif.',
                                  onConfirm: () => onDeleteActivity(act)
                                })
                              }
                              className="p-1.5 rounded-lg text-white/90 bg-white/15 hover:bg-rose-500 transition-colors cursor-pointer"
                              title="Hapus Program"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 space-y-3 flex-1">
                      <div className="text-xs text-slate-700 space-y-1.5">
                        <div className="flex items-start gap-2">
                          <MapPin size={14} className={`${theme.iconColor} shrink-0 mt-0.5`} />
                          <span className="font-medium text-slate-800">{act.lokasiPelatihan || '-'}</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Calendar size={14} className={`${theme.iconColor} shrink-0 mt-0.5`} />
                          <span>{act.tanggalPelatihan || '-'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Wallet size={14} className={`${theme.iconColor} shrink-0`} />
                          <span className="text-slate-600">
                            Biaya:{' '}
                            <span className="font-bold text-slate-900 tabular-nums">
                              {act.biayaPelatihan || act.biaya || 'Rp 50.000'}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award size={14} className={`${theme.iconColor} shrink-0 mt-0.5`} />
                          <span className="text-slate-600 break-all">
                            No. Surat Piagam:{' '}
                            {act.nomorSuratPiagam || act.noSuratPiagam || act.nomorPiagam ? (
                              <span className="font-bold text-slate-900">
                                {act.nomorSuratPiagam || act.noSuratPiagam || act.nomorPiagam}
                              </span>
                            ) : (
                              <span className="text-amber-700 italic font-medium">Belum diisi (klik Edit)</span>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Ringkasan Peserta & Tim Pelatih */}
                      <div className="rounded-xl bg-white/95 border border-slate-200/80 divide-y divide-slate-100 text-xs">
                        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                            <Users size={13} className={`${theme.iconColor} shrink-0`} />
                            Jumlah Peserta:
                          </span>
                          <span className={`font-bold tabular-nums px-2 py-0.5 rounded-md ${theme.statBg}`}>
                            {participantCount} Peserta{kuotaLabel ? ` · Kuota ${kuotaLabel}` : ''}
                          </span>
                        </div>

                        <div className="px-3 py-2.5 flex items-start gap-2">
                          <Award size={13} className={`${theme.iconColor} shrink-0 mt-0.5`} />
                          <div className="min-w-0 flex-1 leading-relaxed">
                            <span className="font-semibold text-slate-600">Pelatih Nasional: </span>
                            {pelatih.length > 0 ? (
                              <span className="font-medium text-slate-900">{pelatih.join(', ')}</span>
                            ) : (
                              <span className="text-slate-400 italic">Belum ditentukan</span>
                            )}
                          </div>
                        </div>

                        <div className="px-3 py-2.5 flex items-start gap-2">
                          <UserCheck size={13} className={`${theme.iconColor} shrink-0 mt-0.5`} />
                          <div className="min-w-0 flex-1 leading-relaxed">
                            <span className="font-semibold text-slate-600">Asisten Pelatih: </span>
                            {asisten.length > 0 ? (
                              <span className="font-medium text-slate-900">{asisten.join(', ')}</span>
                            ) : (
                              <span className="text-slate-400 italic">Belum ditentukan</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 ${theme.footerBg}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTrainerActivityId(act.id);
                          setSubSection('pelatih');
                        }}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                      >
                        Atur Tim Pelatih
                      </button>
                      {onBulkAssignActivity && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDialog({
                              title: `Terapkan "${act.namaKegiatan || act.namaPelatihan}" ke Peserta?`,
                              message: 'Seluruh peserta aktif akan disinkronkan ke jadwal dan lokasi kegiatan ini.',
                              onConfirm: () => onBulkAssignActivity(act.namaKegiatan || act.namaPelatihan)
                            })
                          }
                          className={`text-[11px] font-semibold hover:underline cursor-pointer ${theme.accentText}`}
                        >
                          Sinkronkan ke Semua Peserta Aktif
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: KELOLA JENJANG PELATIHAN */}
      {subSection === 'jenjang' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Kelola Jenjang Pelatihan</h3>
            <p className="text-xs text-slate-500">Atur parameter kode jenjang, batas minimal presensi (%), dan KKM default per jenjang</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <input
              type="text"
              placeholder="Kode (mis. Jati 1)"
              value={newJenjang.code}
              onChange={(e) => setNewJenjang((p) => ({ ...p, code: e.target.value }))}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              placeholder="Nama Jenjang (mis. Jaya Melati 1)"
              value={newJenjang.name}
              onChange={(e) => setNewJenjang((p) => ({ ...p, name: e.target.value }))}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg lg:col-span-2"
            />
            <input
              type="number"
              min={0}
              max={100}
              placeholder="Min Hadir %"
              value={newJenjang.minAttendancePercent}
              onChange={(e) => setNewJenjang((p) => ({ ...p, minAttendancePercent: Number(e.target.value) || 80 }))}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
            />
            <input
              type="number"
              min={0}
              max={100}
              placeholder="KKM Default"
              value={newJenjang.defaultKkm}
              onChange={(e) => setNewJenjang((p) => ({ ...p, defaultKkm: Number(e.target.value) || 70 }))}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
            />
            <button
              type="button"
              disabled={isSaving}
              onClick={handleAddOrUpdateJenjang}
              className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              {editingJenjangIdx !== null ? 'Simpan Perubahan' : '+ Tambah Jenjang'}
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <th className="py-2.5 px-3">Kode</th>
                  <th className="py-2.5 px-3">Nama Jenjang</th>
                  <th className="py-2.5 px-3 text-center">Min. Presensi</th>
                  <th className="py-2.5 px-3 text-center">KKM Default</th>
                  <th className="py-2.5 px-3">Biaya Standar</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jenjangs.map((j, idx) => (
                  <tr key={j.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{j.code}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">{j.name}</td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">{j.minAttendancePercent || 80}%</td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">{j.defaultKkm || 70}</td>
                    <td className="py-2.5 px-3 text-slate-600">{j.defaultFee || 'Rp 50.000'}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingJenjangIdx(idx);
                          setNewJenjang({ ...j });
                        }}
                        className="p-1.5 text-slate-600 hover:text-emerald-700 cursor-pointer"
                      >
                        <Edit2 size={13} />
                      </button>
                      {canDeleteTraining && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDialog({
                              title: `Hapus Jenjang "${j.name}"?`,
                              message: 'Jenjang akan dihapus dari daftar pilihan konfigurasi.',
                              onConfirm: () => handleSaveJenjangs(jenjangs.filter((_, i) => i !== idx))
                            })
                          }
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: KELOLA KURIKULUM PELATIHAN */}
      {subSection === 'kurikulum' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Kurikulum &amp; Sesi Materi ({resolvedCurriculum.subtitle})
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                  Sinkron Otomatis dengan Presensi
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Total {localCurriculum.length} sesi materi · Tersinkron 2 arah antara Kurikulum Manajemen Pelatihan, Daftar Nama Materi Presensi, dan portal peserta
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCurriculumTarget}
                onChange={(e) => setSelectedCurriculumTarget(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800"
              >
                {jenjangs.map((j) => (
                  <option key={j.id} value={j.id}>Jenjang: {j.name} ({j.code})</option>
                ))}
                {allTrainingActivities.map((a) => (
                  <option key={a.id} value={a.id}>Kegiatan: {a.namaKegiatan}</option>
                ))}
              </select>
              {canDeleteTraining && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDialog({
                      title: 'Reset Kurikulum ke Default?',
                      message: 'Sesi kustom untuk target ini akan dihapus dan dikembalikan ke silabus bawaan sistem (sinkron dengan presensi).',
                      onConfirm: async () => {
                        const syncedMap = removeSyncedCurriculaTarget(
                          settings?.trainingCurricula,
                          allTrainingActivities,
                          selectedCurriculumTarget
                        );
                        await onSaveSettings({ ...settings, trainingCurricula: syncedMap });
                        showToast('success', 'Kurikulum & daftar materi presensi dikembalikan ke standar default.');
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <RotateCcw size={13} /> Reset Default
                </button>
              )}
            </div>
          </div>

          {/* Add / Edit Session Form */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                placeholder="ID Sesi (mis. Sesi 1)"
                value={newSessionForm.id}
                onChange={(e) => setNewSessionForm((p) => ({ ...p, id: e.target.value }))}
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                placeholder="Judul Materi Sesi *"
                value={newSessionForm.title}
                onChange={(e) => setNewSessionForm((p) => ({ ...p, title: e.target.value }))}
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg sm:col-span-2"
              />
              <input
                type="number"
                min={10}
                placeholder="Durasi (Menit)"
                value={newSessionForm.durationMinutes}
                onChange={(e) => setNewSessionForm((p) => ({ ...p, durationMinutes: Number(e.target.value) || 60 }))}
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                placeholder="Deskripsi singkat materi..."
                value={newSessionForm.description}
                onChange={(e) => setNewSessionForm((p) => ({ ...p, description: e.target.value }))}
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg sm:col-span-2"
              />
              <input
                type="url"
                placeholder="Link Materi / Drive (Opsional)"
                value={newSessionForm.materiUrl || ''}
                onChange={(e) => setNewSessionForm((p) => ({ ...p, materiUrl: e.target.value }))}
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                disabled={isSaving}
                onClick={handleAddSession}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                {editingSessionIdx !== null ? 'Simpan Sesi' : '+ Tambah Sesi Materi'}
              </button>
            </div>
          </div>

          {/* Sessions List */}
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
            {localCurriculum.map((ses, idx) => (
              <div key={`${ses.id}-${idx}`} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 tabular-nums">
                      {ses.id}
                    </span>
                    <span className="font-semibold text-slate-900 truncate">{ses.title}</span>
                    {ses.durationMinutes && (
                      <span className="text-[11px] text-slate-400 tabular-nums">{ses.durationMinutes} mnt</span>
                    )}
                  </div>
                  {ses.description && <p className="text-[11px] text-slate-500 mt-0.5 truncate">{ses.description}</p>}
                  {ses.materiUrl && (
                    <a
                      href={ses.materiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline mt-0.5"
                    >
                      <ExternalLink size={11} /> Materi Tautan
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveSession(idx, -1)}
                    className="p-1.5 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    title="Naikkan"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === localCurriculum.length - 1}
                    onClick={() => handleMoveSession(idx, 1)}
                    className="p-1.5 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    title="Turunkan"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSessionIdx(idx);
                      setNewSessionForm({ ...ses });
                    }}
                    className="p-1.5 rounded text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                    title="Edit Sesi"
                  >
                    <Edit2 size={13} />
                  </button>
                  {canDeleteTraining && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDialog({
                          title: `Hapus "${ses.title}"?`,
                          message: 'Sesi ini akan dihapus dari kurikulum target aktif.',
                          onConfirm: () => handlePersistCurriculum(localCurriculum.filter((_, i) => i !== idx))
                        })
                      }
                      className="p-1.5 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Hapus Sesi"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: PENGATURAN PELATIH & ASISTEN PELATIH */}
      {subSection === 'pelatih' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pengaturan Pelatih &amp; Asisten Pelatih</h3>
              <p className="text-xs text-slate-500">
                Terhubung langsung ke master Anggota: Pelatih Utama (khusus role Jaya Matahari 1) dan Asisten Pelatih (role Jaya Melati 2, tanpa Jaya Matahari 1)
              </p>
            </div>
            <select
              value={selectedTrainerActivityId}
              onChange={(e) => setSelectedTrainerActivityId(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 max-w-xs"
            >
              {allTrainingActivities.map((a) => (
                <option key={a.id} value={a.id}>{a.namaKegiatan}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Pelatih Utama (Jari 1) */}
            <div className="border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-900">Tim Pelatih Utama (Jaya Matahari 1)</div>
                <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">{activePelatihList.length} Dipilih</span>
              </div>
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={trainerSearch}
                  onChange={(e) => setTrainerSearch(e.target.value)}
                  placeholder="Cari anggota ber-role Jari 1..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
                {detectedJari1Members
                  .filter((m) => {
                    const name = String(m.namaLengkap || m.nama || '').toLowerCase();
                    return !trainerSearch.trim() || name.includes(trainerSearch.toLowerCase().trim());
                  })
                  .map((m) => {
                    const name = (m.namaLengkap || m.nama || '').trim();
                    const checked = activePelatihList.includes(name);
                    return (
                      <button
                        key={m.id || name}
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleToggleTrainerMember('pelatih', name)}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between cursor-pointer ${
                          checked ? 'bg-emerald-50 font-semibold text-emerald-900' : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span>{name} · <span className="text-slate-400 font-normal">{m.asalKwarda || '-'}</span></span>
                        {checked && <Check size={14} className="text-emerald-700 shrink-0" />}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Asisten Pelatih (Jati 2) */}
            <div className="border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-900">Asisten Pelatih (Jaya Melati 2)</div>
                <span className="text-[11px] font-semibold text-teal-700 tabular-nums">{activeAsistenList.length} Dipilih</span>
              </div>
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={assistantSearch}
                  onChange={(e) => setAssistantSearch(e.target.value)}
                  placeholder="Cari anggota ber-role Jati 2..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
                {detectedJati2Members
                  .filter((m) => {
                    const name = String(m.namaLengkap || m.nama || '').toLowerCase();
                    return !assistantSearch.trim() || name.includes(assistantSearch.toLowerCase().trim());
                  })
                  .map((m) => {
                    const name = (m.namaLengkap || m.nama || '').trim();
                    const checked = activeAsistenList.includes(name);
                    return (
                      <button
                        key={m.id || name}
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleToggleTrainerMember('asisten', name)}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between cursor-pointer ${
                          checked ? 'bg-teal-50 font-semibold text-teal-900' : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span>{name} · <span className="text-slate-400 font-normal">{m.asalKwarda || '-'}</span></span>
                        {checked && <Check size={14} className="text-teal-700 shrink-0" />}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: PENGATURAN BIAYA & INFORMASI PEMBAYARAN */}
      {subSection === 'biaya' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pengaturan Biaya &amp; Informasi Pembayaran</h3>
              <p className="text-xs text-slate-500">
                Otomatis ditampilkan pada formulir pendaftaran dan tagihan WhatsApp peserta
              </p>
            </div>
            <select
              value={selectedPaymentActivityId}
              onChange={(e) => setSelectedPaymentActivityId(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 max-w-xs"
            >
              {allTrainingActivities.map((a) => (
                <option key={a.id} value={a.id}>{a.namaKegiatan}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Biaya Pendaftaran / Kontribusi</label>
              <input
                type="text"
                value={feeForm.biayaPelatihan}
                onChange={(e) => setFeeForm((p) => ({ ...p, biayaPelatihan: e.target.value }))}
                placeholder="Rp 50.000"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nomor WhatsApp Konfirmasi Panitia</label>
              <input
                type="text"
                value={feeForm.noWhatsappPanitia}
                onChange={(e) => setFeeForm((p) => ({ ...p, noWhatsappPanitia: e.target.value }))}
                placeholder="089688754000"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nomor Rekening &amp; Atas Nama Bank</label>
              <input
                type="text"
                value={feeForm.rekeningPembayaran}
                onChange={(e) => setFeeForm((p) => ({ ...p, rekeningPembayaran: e.target.value }))}
                placeholder="Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Catatan / Instruksi Pembayaran</label>
              <textarea
                rows={2}
                value={feeForm.catatanPembayaran}
                onChange={(e) => setFeeForm((p) => ({ ...p, catatanPembayaran: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={isSaving || !selectedPaymentActivity}
              onClick={handleSavePaymentConfig}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              <Save size={14} /> {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Biaya'}
            </button>
          </div>
        </div>
      )}

      {/* CONFIRM DIALOG */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">{confirmDialog.title}</h4>
                <p className="text-xs text-slate-600 mt-1">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }}
                className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
