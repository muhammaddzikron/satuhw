import React, { useState, useMemo, useRef } from 'react';
import {
  Settings, Clock, Calendar, CheckCircle2, XCircle, Trash2, Plus, RotateCcw,
  Save, BookOpen, AlertCircle, FileText, FileSpreadsheet, ChevronDown, ChevronUp, Search, Sparkles,
  Award, Eye, Upload, Download, AlertTriangle, X, RefreshCw
} from 'lucide-react';
import {
  TestQuestion,
  TestScheduleSettings,
  DEFAULT_PRE_TEST_SETTINGS,
  DEFAULT_POST_TEST_SETTINGS,
  DEFAULT_50_QUESTIONS,
  getTestConfigForTarget,
  getQuestionsForTarget,
  isTestCurrentlyOpen
} from '../../data/trainingQuestions';
import { DEFAULT_JENJANG_CONFIGS } from '../../data/trainingData';
import {
  downloadQuestionTemplateExcel,
  parseAndValidateQuestionExcel,
  ParsedQuestionExcelResult
} from '../../utils/trainingExcelUtils';
import { QuestionType, TestLifecycleStatus, User } from '../../types';
import {
  getAppPreTestScore,
  getAppPostTestScore,
  EVALUATION_WEIGHTS,
  doesTrainingAppMatchActivity,
  isLegacySoloOrPlainJayaMelati1Activity,
  getUnifiedParticipantIdentity
} from '../../utils/trainingUtils';
import {
  exportPw1ExamRecapExcel,
  exportPw1ExamRecapPdf,
  exportPw1QuestionBankExcel,
  exportPw1QuestionBankPdf
} from '../../utils/trainingReportExport';
import { sheetsService } from '../../services/sheetsService';
import { TrainingAssignmentBackupRestoreModal } from './TrainingAssignmentBackupRestoreModal';
import type { AssignmentRestoreResult } from '../../services/trainingAssignmentBackupService';

interface TestManagementPanelProps {
  settings: any;
  onSaveSettings: (updatedSettings: any) => Promise<void>;
  applications?: any[];
  memberLookupMap?: Map<string, any>;
  onViewTestApp?: (app: any) => void;
  onGenerateSamplePreTest?: () => void;
  onSyncSubmissions?: () => void;
  onRefreshLive?: () => Promise<void>;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
  isPelatihScoped?: boolean;
  actor?: User | null;
  onRestoreCompleted?: (result: AssignmentRestoreResult) => Promise<void> | void;
}

export const TestManagementPanel: React.FC<TestManagementPanelProps> = ({
  settings,
  onSaveSettings,
  applications = [],
  memberLookupMap,
  onViewTestApp,
  onRefreshLive,
  showToast,
  isPelatihScoped = false,
  actor = null,
  onRestoreCompleted
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string>(() => {
    if (isPelatihScoped && Array.isArray(settings?.trainingActivities) && settings.trainingActivities[0]?.id) {
      return String(settings.trainingActivities[0].id);
    }
    return 'global';
  });
  const [activeTestTab, setActiveTestTab] = useState<'rekap' | 'pre_test' | 'post_test'>('rekap');
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [quickSavingType, setQuickSavingType] = useState<'pre_test' | 'post_test' | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [rekapSearchQuery, setRekapSearchQuery] = useState('');
  const [rekapFilter, setRekapFilter] = useState<'all' | 'done_pre' | 'done_post' | 'passed'>('all');
  const [expandedQuestionId, setExpandedQuestionId] = useState<number | null>(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  // Confirm dialogs (no window.confirm)
  const [confirmAction, setConfirmAction] = useState<null | {
    title: string;
    message: string;
    confirmLabel: string;
    variant?: 'danger' | 'primary';
    onConfirm: () => Promise<void> | void;
  }>(null);

  // Excel import preview modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [excelPreview, setExcelPreview] = useState<ParsedQuestionExcelResult | null>(null);
  const [isImportingExcel, setIsImportingExcel] = useState(false);

  const notify = (type: 'success' | 'error' | 'info', message: string) => {
    setStatusBanner({ type, message });
    if (showToast) showToast(type, message);
  };

  // Available target scopes
  const targetOptions = useMemo(() => {
    const opts: { key: string; label: string }[] = isPelatihScoped
      ? []
      : [{ key: 'global', label: 'Global (Default Semua Pelatihan)' }];
    const acts = Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [];
    acts.forEach((a: any) => {
      if (a?.id && a?.namaKegiatan && !isLegacySoloOrPlainJayaMelati1Activity(a)) {
        opts.push({ key: a.id, label: `Kegiatan: ${a.namaKegiatan}` });
      }
    });
    if (!isPelatihScoped) {
      const jenjangs = Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0
        ? settings.trainingJenjangs
        : DEFAULT_JENJANG_CONFIGS;
      jenjangs.forEach((j: any) => {
        if (j?.id && !opts.some((o) => o.key === j.id)) {
          opts.push({ key: j.id, label: `Jenjang: ${j.name} (${j.code})` });
        }
      });
    }
    return opts;
  }, [settings?.trainingActivities, settings?.trainingJenjangs, isPelatihScoped]);

  React.useEffect(() => {
    if (targetOptions.length > 0 && !targetOptions.some((o) => o.key === selectedTarget)) {
      setSelectedTarget(targetOptions[0].key);
    }
  }, [targetOptions, selectedTarget]);

  // Derived initial values whenever selectedTarget or settings changes
  const [localPreSettings, setLocalPreSettings] = useState<TestScheduleSettings>(() =>
    getTestConfigForTarget(settings, selectedTarget, 'pre_test')
  );
  const [localPostSettings, setLocalPostSettings] = useState<TestScheduleSettings>(() =>
    getTestConfigForTarget(settings, selectedTarget, 'post_test')
  );
  const [localPreQuestions, setLocalPreQuestions] = useState<TestQuestion[]>(() =>
    getQuestionsForTarget(settings, selectedTarget, 'pre_test')
  );
  const [localPostQuestions, setLocalPostQuestions] = useState<TestQuestion[]>(() =>
    getQuestionsForTarget(settings, selectedTarget, 'post_test')
  );

  React.useEffect(() => {
    setLocalPreSettings(getTestConfigForTarget(settings, selectedTarget, 'pre_test'));
    setLocalPostSettings(getTestConfigForTarget(settings, selectedTarget, 'post_test'));
    setLocalPreQuestions(getQuestionsForTarget(settings, selectedTarget, 'pre_test'));
    setLocalPostQuestions(getQuestionsForTarget(settings, selectedTarget, 'post_test'));
    setExpandedQuestionId(null);
  }, [settings, selectedTarget]);

  const activeLocalSettings = activeTestTab === 'post_test' ? localPostSettings : localPreSettings;
  const activeQuestions = activeTestTab === 'post_test' ? localPostQuestions : localPreQuestions;

  const setActiveQuestions = (updater: (prev: TestQuestion[]) => TestQuestion[]) => {
    if (activeTestTab === 'post_test') {
      setLocalPostQuestions(updater);
    } else {
      setLocalPreQuestions(updater);
    }
  };

  const handleUpdateActiveSettings = (field: keyof TestScheduleSettings, value: any) => {
    if (activeTestTab === 'post_test') {
      setLocalPostSettings((prev) => ({ ...prev, [field]: value }));
    } else {
      setLocalPreSettings((prev) => ({ ...prev, [field]: value }));
    }
  };

  const buildSettingsPayload = (
    preCfg: TestScheduleSettings,
    postCfg: TestScheduleSettings,
    preQs: TestQuestion[],
    postQs: TestQuestion[]
  ) => {
    const nowIso = new Date().toISOString();
    const stampedPre: TestScheduleSettings = { ...preCfg, updatedAt: nowIso };
    const stampedPost: TestScheduleSettings = { ...postCfg, updatedAt: nowIso };

    const existingTargetMap =
      settings?.testConfigsByTarget && typeof settings.testConfigsByTarget === 'object'
        ? { ...settings.testConfigsByTarget }
        : {};

    existingTargetMap[selectedTarget] = {
      targetKey: selectedTarget,
      preTest: stampedPre,
      postTest: stampedPost,
      preTestQuestions: preQs,
      postTestQuestions: postQs
    };

    const existingAccessMap =
      settings?.testAccessByTarget && typeof settings.testAccessByTarget === 'object'
        ? { ...settings.testAccessByTarget }
        : {};
    existingAccessMap[selectedTarget] = {
      preTest: stampedPre,
      postTest: stampedPost
    };

    if (selectedTarget === 'global') {
      return {
        ...settings,
        preTestSettings: stampedPre,
        postTestSettings: stampedPost,
        preTestQuestions: preQs,
        postTestQuestions: postQs,
        trainingQuestions: preQs,
        testConfigsByTarget: existingTargetMap,
        testAccessByTarget: existingAccessMap,
        testSettingsUpdatedAt: nowIso
      };
    }

    return {
      ...settings,
      testConfigsByTarget: existingTargetMap,
      testAccessByTarget: existingAccessMap,
      testSettingsUpdatedAt: nowIso
    };
  };

  const handleQuickToggleAccess = async (testType: 'pre_test' | 'post_test', newIsOpen: boolean) => {
    setQuickSavingType(testType);
    try {
      const nowIso = new Date().toISOString();
      const nextStatus: TestLifecycleStatus = newIsOpen ? 'Open' : 'Closed';
      const nextPre =
        testType === 'pre_test'
          ? { ...localPreSettings, isOpen: newIsOpen, mode: 'manual' as const, lifecycleStatus: nextStatus, updatedAt: nowIso }
          : localPreSettings;
      const nextPost =
        testType === 'post_test'
          ? { ...localPostSettings, isOpen: newIsOpen, mode: 'manual' as const, lifecycleStatus: nextStatus, updatedAt: nowIso }
          : localPostSettings;

      if (testType === 'pre_test') setLocalPreSettings(nextPre);
      else setLocalPostSettings(nextPost);

      const payload = buildSettingsPayload(nextPre, nextPost, localPreQuestions, localPostQuestions);
      await onSaveSettings(payload);
      notify(
        'success',
        `${testType === 'pre_test' ? 'Pre Test' : 'Post Test'} berhasil ${newIsOpen ? 'dibuka' : 'ditutup'} & tersimpan realtime.`
      );
    } catch (err: any) {
      notify('error', 'Gagal mengubah status akses: ' + (err?.message || err));
    } finally {
      setQuickSavingType(null);
    }
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const payload = buildSettingsPayload(
        localPreSettings,
        localPostSettings,
        localPreQuestions,
        localPostQuestions
      );
      await onSaveSettings(payload);
      notify('success', 'Konfigurasi jadwal, aturan ujian, dan bank soal berhasil disimpan realtime.');
    } catch (err: any) {
      notify('error', 'Gagal menyimpan pengaturan ujian: ' + (err?.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateQuestion = (qId: number, field: string, value: any) => {
    setActiveQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        if (field === 'question') return { ...q, question: value };
        if (field === 'correctAnswer') return { ...q, correctAnswer: value };
        if (field === 'weight') return { ...q, weight: Math.max(1, Number(value) || 1) };
        if (field === 'explanation') return { ...q, explanation: value };
        if (field === 'type') {
          const nextType = value as QuestionType;
          if (nextType === 'true_false') {
            return {
              ...q,
              type: 'true_false',
              options: { a: 'Benar', b: 'Salah', c: '', d: '' },
              correctAnswer: q.correctAnswer === 'b' ? 'b' : 'a'
            };
          }
          return {
            ...q,
            type: 'multiple_choice',
            options: {
              a: q.options?.a || 'Pilihan A',
              b: q.options?.b || 'Pilihan B',
              c: q.options?.c || 'Pilihan C',
              d: q.options?.d || 'Pilihan D'
            }
          };
        }
        if (field.startsWith('opt_')) {
          const optKey = field.replace('opt_', '') as 'a' | 'b' | 'c' | 'd';
          return {
            ...q,
            options: {
              ...q.options,
              [optKey]: value
            }
          };
        }
        return q;
      })
    );
  };

  const handleAddNewQuestion = (qType: QuestionType = 'multiple_choice') => {
    const nextId = activeQuestions.length > 0 ? Math.max(...activeQuestions.map((q) => Number(q.id) || 0)) + 1 : 1;
    const newQ: TestQuestion =
      qType === 'true_false'
        ? {
            id: nextId,
            type: 'true_false',
            question: `Pernyataan Benar/Salah baru #${nextId}...`,
            options: { a: 'Benar', b: 'Salah', c: '', d: '' },
            correctAnswer: 'a',
            weight: 1,
            explanation: ''
          }
        : {
            id: nextId,
            type: 'multiple_choice',
            question: `Pertanyaan baru #${nextId}...`,
            options: { a: 'Pilihan A', b: 'Pilihan B', c: 'Pilihan C', d: 'Pilihan D' },
            correctAnswer: 'a',
            weight: 1,
            explanation: ''
          };
    setActiveQuestions((prev) => [...prev, newQ]);
    setExpandedQuestionId(nextId);
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const result = await parseAndValidateQuestionExcel(file, activeQuestions);
      setExcelPreview(result);
    } catch (err: any) {
      notify('error', 'Gagal membaca file Excel: ' + (err?.message || 'Format file tidak valid'));
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!excelPreview || excelPreview.validQuestions.length === 0) return;
    setIsImportingExcel(true);
    try {
      const merged = [...activeQuestions, ...excelPreview.validQuestions];
      const nextPreQs = activeTestTab === 'pre_test' ? merged : localPreQuestions;
      const nextPostQs = activeTestTab === 'post_test' ? merged : localPostQuestions;
      setActiveQuestions(() => merged);
      const payload = buildSettingsPayload(localPreSettings, localPostSettings, nextPreQs, nextPostQs);
      await onSaveSettings(payload);
      notify(
        'success',
        `${excelPreview.validQuestions.length} soal valid berhasil diimpor ke bank soal ${activeTestTab === 'post_test' ? 'Post Test' : 'Pre Test'}.`
      );
      setExcelPreview(null);
    } catch (err: any) {
      notify('error', 'Gagal menyimpan hasil import Excel: ' + (err?.message || err));
    } finally {
      setIsImportingExcel(false);
    }
  };

  const filteredQuestions = activeQuestions.filter((q) => {
    const text = (q.question || '').toLowerCase();
    const query = searchQuery.toLowerCase().trim();
    return text.includes(query) || String(q.id).includes(query);
  });

  const preLiveStatus = isTestCurrentlyOpen(localPreSettings, DEFAULT_PRE_TEST_SETTINGS);
  const postLiveStatus = isTestCurrentlyOpen(localPostSettings, DEFAULT_POST_TEST_SETTINGS);

  return (
    <div className="space-y-4 text-left">
      {/* Header + Target Scope Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <BookOpen size={20} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Penugasan Wajib 1 · Pengaturan &amp; Rekap Pre Test &amp; Post Test</h3>
              <p className="text-xs text-slate-500">
                Kelola status ujian realtime, jadwal otomatis, KKM, acak soal, bank soal Excel, dan rekap hasil peserta (Bobot Piagam: Pre {EVALUATION_WEIGHTS.preTest}% + Post {EVALUATION_WEIGHTS.postTest}% = {EVALUATION_WEIGHTS.pw1Total}%)
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
            <select
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              className="w-full sm:w-auto sm:max-w-[260px] px-3 py-2 min-h-[38px] text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800"
            >
              {targetOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>{opt.label}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload size={14} />
              Upload &amp; Restore Data
            </button>

            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Save size={14} />
              {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </div>

        {statusBanner && (
          <div className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusBanner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}>
            <span>{statusBanner.message}</span>
            <button type="button" onClick={() => setStatusBanner(null)} className="p-0.5 hover:opacity-70 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Quick Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900">1. Pre Test</span>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                  preLiveStatus.isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                }`}>
                  {preLiveStatus.lifecycleStatus}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 break-words">{preLiveStatus.statusMessage}</p>
            </div>
            <button
              type="button"
              disabled={quickSavingType === 'pre_test'}
              onClick={() => handleQuickToggleAccess('pre_test', !preLiveStatus.isOpen)}
              className={`w-full sm:w-auto min-h-[38px] px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                preLiveStatus.isOpen
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-emerald-700 hover:bg-emerald-800 text-white'
              }`}
            >
              {quickSavingType === 'pre_test' ? 'Memproses...' : preLiveStatus.isOpen ? 'Tutup Akses' : 'Buka Akses'}
            </button>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900">2. Post Test</span>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                  postLiveStatus.isOpen ? 'bg-teal-100 text-teal-800' : 'bg-slate-200 text-slate-700'
                }`}>
                  {postLiveStatus.lifecycleStatus}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 break-words">{postLiveStatus.statusMessage}</p>
            </div>
            <button
              type="button"
              disabled={quickSavingType === 'post_test'}
              onClick={() => handleQuickToggleAccess('post_test', !postLiveStatus.isOpen)}
              className={`w-full sm:w-auto min-h-[38px] px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                postLiveStatus.isOpen
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-teal-700 hover:bg-teal-800 text-white'
              }`}
            >
              {quickSavingType === 'post_test' ? 'Memproses...' : postLiveStatus.isOpen ? 'Tutup Akses' : 'Buka Akses'}
            </button>
          </div>
        </div>

        {/* Sub-Tabs — Rekap Pengerjaan Ujian diposisikan paling depan */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-3 pb-1">
          <button
            type="button"
            onClick={() => setActiveTestTab('rekap')}
            className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTestTab === 'rekap' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Award size={14} /> Rekap Pengerjaan Ujian
          </button>
          <button
            type="button"
            onClick={() => setActiveTestTab('pre_test')}
            className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTestTab === 'pre_test' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Sparkles size={14} /> Bank Soal Pre Test ({localPreQuestions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTestTab('post_test')}
            className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTestTab === 'post_test' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <CheckCircle2 size={14} /> Bank Soal Post Test ({localPostQuestions.length})
          </button>
        </div>
      </div>

      {/* REKAP UJIAN TAB */}
      {activeTestTab === 'rekap' && (() => {
        const allActs = Array.isArray(settings?.trainingActivities) ? settings.trainingActivities : [];
        const selectedActObj = selectedTarget && selectedTarget !== 'global'
          ? allActs.find((a: any) => String(a?.id || '') === String(selectedTarget))
          : null;
        const validApps = applications.filter((a) => {
          if (!a || a.status === 'deleted' || a.status === 'rejected') return false;
          if (selectedActObj) {
            return doesTrainingAppMatchActivity(a, selectedActObj, allActs);
          }
          return true;
        });
        const resolveAppScore = (app: any, type: 'pre_test' | 'post_test') => {
          const targetKey = app?.activityId || app?.pelatihanAkanDiikuti || selectedTarget || 'global';
          const qs = getQuestionsForTarget(settings, targetKey, type);
          return type === 'pre_test' ? getAppPreTestScore(app, qs) : getAppPostTestScore(app, qs);
        };
        const preScores = validApps.map((a) => resolveAppScore(a, 'pre_test')).filter((s): s is number => s !== null);
        const postScores = validApps.map((a) => resolveAppScore(a, 'post_test')).filter((s): s is number => s !== null);
        const filtered = validApps.filter((app) => {
          const pre = resolveAppScore(app, 'pre_test');
          const post = resolveAppScore(app, 'post_test');
          if (rekapFilter === 'done_pre' && pre === null) return false;
          if (rekapFilter === 'done_post' && post === null) return false;
          if (rekapFilter === 'passed' && (post === null || post < (localPostSettings.passingScore || 70))) return false;
          if (rekapSearchQuery.trim()) {
            const q = rekapSearchQuery.toLowerCase().trim();
            const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
            const matchAny =
              idn.nama.toLowerCase().includes(q) ||
              idn.noKta.toLowerCase().includes(q) ||
              idn.noWa.toLowerCase().includes(q) ||
              idn.email.toLowerCase().includes(q) ||
              idn.asalDaerah.toLowerCase().includes(q) ||
              idn.qabilah.toLowerCase().includes(q) ||
              idn.programPelatihan.toLowerCase().includes(q);
            if (!matchAny) return false;
          }
          return true;
        });

        const activeTargetLabel =
          targetOptions.find((o) => o.key === selectedTarget)?.label || 'Semua Pelatihan';
        const postKkmVal = localPostSettings.passingScore || 70;

        return (
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-0">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={rekapSearchQuery}
                  onChange={(e) => setRekapSearchQuery(e.target.value)}
                  placeholder="Cari nama peserta, Nomor KTA HW Jateng, Kwarda..."
                  className="w-full pl-8 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {rekapSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setRekapSearchQuery('')}
                    aria-label="Hapus pencarian"
                    title="Hapus pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {onRefreshLive && (
                  <button
                    type="button"
                    disabled={isRefreshingLive}
                    onClick={async () => {
                      setIsRefreshingLive(true);
                      try {
                        await onRefreshLive();
                      } finally {
                        setIsRefreshingLive(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw size={13} className={isRefreshingLive ? 'animate-spin' : ''} />
                    {isRefreshingLive ? 'Sync...' : 'Refresh Live'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    exportPw1ExamRecapExcel(filtered, postKkmVal, activeTargetLabel, memberLookupMap);
                    notify('success', 'Rekap Pengerjaan Ujian berhasil diekspor ke Excel.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet size={13} className="text-emerald-700" /> Export Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportPw1ExamRecapPdf(filtered, postKkmVal, activeTargetLabel, memberLookupMap);
                    notify('success', 'Rekap Pengerjaan Ujian berhasil diekspor ke PDF.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileText size={13} className="text-rose-600" /> Export PDF
                </button>
                {[
                  { id: 'all', label: `Semua (${validApps.length})` },
                  { id: 'done_pre', label: `Pre Test (${preScores.length})` },
                  { id: 'done_post', label: `Post Test (${postScores.length})` },
                  { id: 'passed', label: 'Lulus KKM Post Test' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRekapFilter(f.id as any)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      rekapFilter === f.id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              {/* Mobile Card View */}
              <div className="lg:hidden divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <div className="py-8 px-4 text-center text-xs text-slate-500">
                    Tidak ada data ujian peserta.
                  </div>
                ) : (
                  filtered.map((app, idx) => {
                    const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                    const pre = resolveAppScore(app, 'pre_test');
                    const post = resolveAppScore(app, 'post_test');
                    const pw1Score = Math.round(
                      ((pre ?? 0) * EVALUATION_WEIGHTS.preTest + (post ?? 0) * EVALUATION_WEIGHTS.postTest) /
                        EVALUATION_WEIGHTS.pw1Total
                    );
                    const postKkm = localPostSettings.passingScore || 70;
                    return (
                      <div key={app.id} className="p-4 space-y-3 hover:bg-slate-50/50 transition-colors">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-bold tabular-nums">
                            Skor PW1: {pw1Score}%
                          </span>
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                            {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : idn.nama.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold text-slate-900 break-words leading-snug">
                              {idn.nama}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-words">
                              KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                            </div>
                          </div>
                        </div>

                        <div className="rounded-lg bg-slate-50/80 border border-slate-100 px-3 py-2 text-xs space-y-0.5">
                          <div className="font-semibold text-slate-800 break-words leading-snug">
                            {idn.programPelatihan}
                          </div>
                          <div className="text-[11px] text-slate-500 break-words">
                            {idn.asalDaerah}{idn.qabilah !== '-' ? ` · ${idn.qabilah}` : ''}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2">
                            <div className="text-[10px] font-medium text-slate-500">
                              Pre ({EVALUATION_WEIGHTS.preTest}%)
                            </div>
                            <div className="mt-1 font-mono tabular-nums text-xs font-bold">
                              {pre !== null ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 inline-block">
                                  {pre}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-sans font-semibold">Belum</span>
                              )}
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2">
                            <div className="text-[10px] font-medium text-slate-500">
                              Post ({EVALUATION_WEIGHTS.postTest}%)
                            </div>
                            <div className="mt-1 font-mono tabular-nums text-xs font-bold">
                              {post !== null ? (
                                <span className={`px-2 py-0.5 rounded border inline-block ${
                                  post >= postKkm
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {post}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-sans font-semibold">Belum</span>
                              )}
                            </div>
                          </div>
                          <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/50 p-2">
                            <div className="text-[10px] font-semibold text-emerald-800">
                              Skor PW1
                            </div>
                            <div className="mt-1 font-mono tabular-nums text-sm font-bold text-slate-900">
                              {pw1Score}%
                            </div>
                          </div>
                        </div>

                        {onViewTestApp && (
                          <button
                            type="button"
                            onClick={() => onViewTestApp(app)}
                            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                          >
                            <Eye size={14} /> Tinjau Jawaban
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Table View */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                      <th className="py-2.5 px-3 w-10 text-center">No</th>
                      <th className="py-2.5 px-3">Peserta</th>
                      <th className="py-2.5 px-3">Program Pelatihan &amp; Kwarda</th>
                      <th className="py-2.5 px-3 text-center">Pre Test ({EVALUATION_WEIGHTS.preTest}%)</th>
                      <th className="py-2.5 px-3 text-center">Post Test ({EVALUATION_WEIGHTS.postTest}%)</th>
                      <th className="py-2.5 px-3 text-center">Skor PW1</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          Tidak ada data ujian peserta.
                        </td>
                      </tr>
                    ) : (
                      filtered.map((app, idx) => {
                        const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
                        const pre = resolveAppScore(app, 'pre_test');
                        const post = resolveAppScore(app, 'post_test');
                        const pw1Score = Math.round(
                          ((pre ?? 0) * EVALUATION_WEIGHTS.preTest + (post ?? 0) * EVALUATION_WEIGHTS.postTest) /
                            EVALUATION_WEIGHTS.pw1Total
                        );
                        const postKkm = localPostSettings.passingScore || 70;
                        return (
                          <tr key={app.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 text-center font-semibold text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                                  {idn.photo ? <img src={idn.photo} alt="" className="w-full h-full object-cover" /> : idn.nama.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="font-semibold text-slate-900">{idn.nama}</div>
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    KTA HW Jateng: {idn.noKta} · {idn.genderShort}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              <div className="font-medium text-slate-800">{idn.programPelatihan}</div>
                              <div className="text-[11px] text-slate-500">
                                {idn.asalDaerah}{idn.qabilah !== '-' ? ` · ${idn.qabilah}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-semibold">
                              {pre !== null ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">{pre}</span>
                              ) : (
                                <span className="text-slate-400">Belum</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-semibold">
                              {post !== null ? (
                                <span className={`px-2 py-0.5 rounded border ${
                                  post >= postKkm
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {post}
                                </span>
                              ) : (
                                <span className="text-slate-400">Belum</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-slate-900">
                              {pw1Score}%
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {onViewTestApp && (
                                <button
                                  type="button"
                                  onClick={() => onViewTestApp(app)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                                >
                                  <Eye size={13} /> Tinjau
                                </button>
                              )}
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
        );
      })()}

      {/* PRE TEST / POST TEST SETTINGS + QUESTION BANK */}
      {activeTestTab !== 'rekap' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Settings size={16} className="text-emerald-700" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Pengaturan Akses &amp; Aturan {activeTestTab === 'pre_test' ? 'Pre Test' : 'Post Test'}
                </h4>
              </div>
              {activeTestTab === 'post_test' && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      title: 'Kosongkan Nilai Post Test?',
                      message: 'Seluruh nilai Post Test peserta pada database pelatihan akan dikosongkan.',
                      confirmLabel: 'Ya, Kosongkan',
                      variant: 'danger',
                      onConfirm: async () => {
                        await sheetsService.clearPostTestScoresForTraining('all');
                        notify('success', 'Nilai Post Test seluruh peserta berhasil dikosongkan.');
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 size={13} /> Kosongkan Nilai Post Test
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status Siklus Ujian</label>
                <select
                  value={activeLocalSettings.lifecycleStatus || 'Closed'}
                  onChange={(e) => {
                    const st = e.target.value as TestLifecycleStatus;
                    handleUpdateActiveSettings('lifecycleStatus', st);
                    handleUpdateActiveSettings('mode', st === 'Scheduled' ? 'scheduled' : 'manual');
                    handleUpdateActiveSettings('isOpen', st === 'Open');
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800"
                >
                  <option value="Draft">Draft (Belum Dirilis)</option>
                  <option value="Scheduled">Scheduled (Sesuai Jadwal)</option>
                  <option value="Open">Open (Terbuka Manual)</option>
                  <option value="Closed">Closed (Ditutup)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Durasi Ujian (Menit)</label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={activeLocalSettings.durationMinutes ?? 60}
                  onChange={(e) => handleUpdateActiveSettings('durationMinutes', Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nilai Kelulusan Minimal (KKM)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={activeLocalSettings.passingScore ?? 70}
                  onChange={(e) => handleUpdateActiveSettings('passingScore', Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Jumlah Soal Ditampilkan (0 = Semua)</label>
                <input
                  type="number"
                  min={0}
                  max={activeQuestions.length || 200}
                  value={activeLocalSettings.questionCount ?? 0}
                  onChange={(e) => handleUpdateActiveSettings('questionCount', Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Maksimal Percobaan</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={activeLocalSettings.maxAttempts ?? 1}
                  onChange={(e) => handleUpdateActiveSettings('maxAttempts', Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  <Calendar size={12} /> Tanggal &amp; Jam Buka
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={activeLocalSettings.startDate || ''}
                    onChange={(e) => handleUpdateActiveSettings('startDate', e.target.value)}
                    className="flex-1 min-w-0 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="time"
                    value={activeLocalSettings.startTime || '08:00'}
                    onChange={(e) => handleUpdateActiveSettings('startTime', e.target.value)}
                    className="w-24 shrink-0 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  <Clock size={12} /> Tanggal &amp; Jam Tutup
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={activeLocalSettings.endDate || ''}
                    onChange={(e) => handleUpdateActiveSettings('endDate', e.target.value)}
                    className="flex-1 min-w-0 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="time"
                    value={activeLocalSettings.endTime || '23:59'}
                    onChange={(e) => handleUpdateActiveSettings('endTime', e.target.value)}
                    className="w-24 shrink-0 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-end gap-1.5">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(activeLocalSettings.shuffleQuestions)}
                    onChange={(e) => handleUpdateActiveSettings('shuffleQuestions', e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  Acak Urutan Soal
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(activeLocalSettings.shuffleOptions)}
                    onChange={(e) => handleUpdateActiveSettings('shuffleOptions', e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  Acak Pilihan Jawaban
                </label>
              </div>
            </div>
          </div>

          {/* BANK SOAL & IMPORT EXCEL */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Bank Soal {activeTestTab === 'post_test' ? 'Post Test' : 'Pre Test'} ({activeQuestions.length} Butir)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mendukung soal Pilihan Ganda, Benar/Salah, bobot nilai, pembahasan, serta import langsung dari file Excel (.xlsx).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleExcelFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => {
                    const targetLbl = targetOptions.find((o) => o.key === selectedTarget)?.label || 'Global';
                    exportPw1QuestionBankExcel(
                      activeQuestions,
                      activeTestTab === 'post_test' ? 'post_test' : 'pre_test',
                      targetLbl
                    );
                    notify('success', `Bank Soal ${activeTestTab === 'post_test' ? 'Post Test' : 'Pre Test'} berhasil diekspor ke Excel.`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-700" /> Export Excel Soal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetLbl = targetOptions.find((o) => o.key === selectedTarget)?.label || 'Global';
                    exportPw1QuestionBankPdf(
                      activeQuestions,
                      activeTestTab === 'post_test' ? 'post_test' : 'pre_test',
                      targetLbl
                    );
                    notify('success', `Bank Soal ${activeTestTab === 'post_test' ? 'Post Test' : 'Pre Test'} berhasil diekspor ke PDF.`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText size={14} className="text-rose-600" /> Export PDF Soal
                </button>
                <button
                  type="button"
                  onClick={downloadQuestionTemplateExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download size={14} className="text-emerald-700" /> Download Template Excel
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload size={14} /> Upload Soal Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNewQuestion('multiple_choice')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus size={14} /> Tambah Pilihan Ganda
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNewQuestion('true_false')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus size={14} /> Tambah Benar/Salah
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      title: 'Reset ke 50 Soal Standar HW?',
                      message: 'Bank soal tab aktif akan dikembalikan ke 50 butir soal standar Hizbul Wathan.',
                      confirmLabel: 'Ya, Reset Bank Soal',
                      onConfirm: () => {
                        setActiveQuestions(() => [...DEFAULT_50_QUESTIONS]);
                        notify('info', 'Bank soal direset ke 50 soal standar. Klik Simpan Pengaturan untuk menerapkan.');
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw size={14} /> Reset 50 Soal
                </button>
              </div>
            </div>

            <div className="relative w-full">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor atau teks pertanyaan..."
                className="w-full pl-8 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  title="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {filteredQuestions.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                  Belum ada soal yang sesuai pencarian.
                </div>
              ) : (
                filteredQuestions.map((q) => {
                  const isExpanded = expandedQuestionId === q.id;
                  const qType: QuestionType = q.type === 'true_false' ? 'true_false' : 'multiple_choice';
                  const normalizedCorrectKey = String(q.correctAnswer || 'a').toLowerCase().trim();
                  const keyDisplay =
                    qType === 'true_false'
                      ? (normalizedCorrectKey === 'b' || normalizedCorrectKey === 'salah' || normalizedCorrectKey === 'false' ? 'SALAH' : 'BENAR')
                      : normalizedCorrectKey.toUpperCase();

                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border transition-colors ${
                        isExpanded ? 'border-emerald-400 bg-white' : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                      }`}
                    >
                      <div
                        onClick={() => setExpandedQuestionId(isExpanded ? null : q.id)}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 cursor-pointer"
                      >
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                            {q.id}
                          </span>
                          <span className="text-xs font-semibold text-slate-800 line-clamp-2 sm:truncate">{q.question}</span>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 text-[11px] pl-9 sm:pl-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 font-medium">
                              {qType === 'true_false' ? 'Benar/Salah' : 'PG'} · Bobot {q.weight || 1}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                              Kunci: {keyDisplay}
                            </span>
                          </div>
                          {isExpanded ? <ChevronUp size={15} className="text-slate-400 shrink-0" /> : <ChevronDown size={15} className="text-slate-400 shrink-0" />}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="p-4 border-t border-slate-100 space-y-3 bg-white rounded-b-xl text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tipe Soal</label>
                              <select
                                value={qType}
                                onChange={(e) => handleUpdateQuestion(q.id, 'type', e.target.value)}
                                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium"
                              >
                                <option value="multiple_choice">Pilihan Ganda (A-D)</option>
                                <option value="true_false">Benar / Salah</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Bobot Nilai</label>
                              <input
                                type="number"
                                min={1}
                                value={q.weight || 1}
                                onChange={(e) => handleUpdateQuestion(q.id, 'weight', e.target.value)}
                                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kunci Jawaban</label>
                              <select
                                value={
                                  qType === 'true_false'
                                    ? (normalizedCorrectKey === 'b' || normalizedCorrectKey === 'salah' || normalizedCorrectKey === 'false' ? 'b' : 'a')
                                    : (['a', 'b', 'c', 'd'].includes(normalizedCorrectKey) ? normalizedCorrectKey : 'a')
                                }
                                onChange={(e) => handleUpdateQuestion(q.id, 'correctAnswer', e.target.value)}
                                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                              >
                                {qType === 'true_false' ? (
                                  <>
                                    <option value="a">Benar</option>
                                    <option value="b">Salah</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="a">Pilihan A</option>
                                    <option value="b">Pilihan B</option>
                                    <option value="c">Pilihan C</option>
                                    <option value="d">Pilihan D</option>
                                  </>
                                )}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Teks Pertanyaan</label>
                            <textarea
                              rows={2}
                              value={q.question}
                              onChange={(e) => handleUpdateQuestion(q.id, 'question', e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(qType === 'true_false' ? (['a', 'b'] as const) : (['a', 'b', 'c', 'd'] as const)).map((opt) => (
                              <div key={opt}>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  Pilihan {opt.toUpperCase()}
                                </label>
                                <input
                                  type="text"
                                  value={q.options?.[opt] || ''}
                                  onChange={(e) => handleUpdateQuestion(q.id, `opt_${opt}`, e.target.value)}
                                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                                />
                              </div>
                            ))}
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pembahasan (Opsional)</label>
                            <input
                              type="text"
                              value={q.explanation || ''}
                              onChange={(e) => handleUpdateQuestion(q.id, 'explanation', e.target.value)}
                              placeholder="Penjelasan singkat jawaban benar..."
                              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                            />
                          </div>

                          <div className="flex justify-end pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  title: `Hapus Soal #${q.id}?`,
                                  message: 'Soal ini akan dihapus dari daftar bank soal aktif.',
                                  confirmLabel: 'Hapus Soal',
                                  variant: 'danger',
                                  onConfirm: () => {
                                    setActiveQuestions((prev) => prev.filter((item) => item.id !== q.id));
                                  }
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 size={13} /> Hapus Soal
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* EXCEL IMPORT PREVIEW MODAL */}
      {excelPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col border border-slate-200 shadow-xl overflow-hidden text-left">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Preview Import Soal Excel (.xlsx) — {activeTestTab === 'post_test' ? 'Post Test' : 'Pre Test'}
                </h4>
                <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                  Total baris dibaca: {excelPreview.totalRows} · Valid: {excelPreview.validQuestions.length} · Duplikat: {excelPreview.duplicates.length} · Error: {excelPreview.errors.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExcelPreview(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {excelPreview.errors.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
                  <div className="font-bold text-rose-800 flex items-center gap-1.5">
                    <AlertCircle size={14} /> Ditemukan {excelPreview.errors.length} Baris Error (Tidak Diimpor):
                  </div>
                  <ul className="list-disc pl-5 text-rose-700 space-y-0.5 max-h-32 overflow-y-auto">
                    {excelPreview.errors.map((err, i) => (
                      <li key={i}>Baris {err.rowNumber}: {err.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {excelPreview.duplicates.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                  <div className="font-bold text-amber-800 flex items-center gap-1.5">
                    <AlertTriangle size={14} /> Ditemukan {excelPreview.duplicates.length} Soal Duplikat (Dilewati):
                  </div>
                  <ul className="list-disc pl-5 text-amber-800 space-y-0.5 max-h-28 overflow-y-auto">
                    {excelPreview.duplicates.map((dup, i) => (
                      <li key={i}>Baris {dup.rowNumber}: {dup.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {excelPreview.validQuestions.length > 0 ? (
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                        <th className="py-2 px-3">ID</th>
                        <th className="py-2 px-3">Tipe</th>
                        <th className="py-2 px-3">Pertanyaan</th>
                        <th className="py-2 px-3 text-center">Kunci</th>
                        <th className="py-2 px-3 text-center">Bobot</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {excelPreview.validQuestions.map((vq) => (
                        <tr key={vq.id}>
                          <td className="py-2 px-3 font-mono tabular-nums">{vq.id}</td>
                          <td className="py-2 px-3">{vq.type === 'true_false' ? 'Benar/Salah' : 'Pilihan Ganda'}</td>
                          <td className="py-2 px-3 text-slate-800">{vq.question}</td>
                          <td className="py-2 px-3 text-center font-bold uppercase">
                            {vq.type === 'true_false' ? (vq.correctAnswer === 'b' ? 'Salah' : 'Benar') : vq.correctAnswer}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums">{vq.weight || 1}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Tidak ada soal valid yang siap diimpor. Perbaiki kolom atau format pada file Excel Anda.
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExcelPreview(null)}
                className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isImportingExcel || excelPreview.validQuestions.length === 0}
                onClick={handleConfirmExcelImport}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                {isImportingExcel ? 'Mengimpor...' : `Konfirmasi Import (${excelPreview.validQuestions.length} Soal)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl p-5 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                confirmAction.variant === 'danger' ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'
              }`}>
                <AlertTriangle size={18} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">{confirmAction.title}</h4>
                <p className="text-xs text-slate-600 mt-1">{confirmAction.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmAction.onConfirm();
                  setConfirmAction(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer ${
                  confirmAction.variant === 'danger' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      <TrainingAssignmentBackupRestoreModal
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        defaultTab="restore"
        contextLabel={targetOptions.find((o) => o.key === selectedTarget)?.label || 'Semua Program Pelatihan'}
        trainingApps={applications}
        settings={settings}
        memberLookupMap={memberLookupMap}
        actor={actor}
        isPelatihScoped={isPelatihScoped}
        onSaveSettings={onSaveSettings}
        onRestoreCompleted={onRestoreCompleted}
        showToast={showToast}
      />
    </div>
  );
};
