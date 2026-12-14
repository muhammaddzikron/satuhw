import React, { useState, useEffect } from 'react';
import { 
  X, CheckCircle2, XCircle, Award, FileText, ExternalLink, Calendar, 
  Clock, User as UserIcon, BookOpen, Sparkles, Filter, Search, Check, AlertCircle,
  FileCheck, Download, MapPin, CheckSquare, Eye, RefreshCw
} from 'lucide-react';
import { 
  TestQuestion, 
  DEFAULT_50_QUESTIONS,
  getQuestionsForTarget,
  normalizeTestQuestions,
  normalizeAnswerKey,
  calculateTestResult
} from '../../data/trainingQuestions';
import { resolveProgramAndCurriculum } from '../../data/trainingData';
import { 
  getAppPreTestScore, 
  getAppPostTestScore, 
  getAppTasksList, 
  getAppAttendanceMap,
  extractAttendanceStatus,
  extractPenugasanWajib2,
  generateSampleDataForSingleParticipant
} from '../../utils/trainingUtils';
import { sheetsService } from '../../services/sheetsService';
import { SmartAvatarImg } from '../common/SmartAvatarImg';

interface TestSubmissionViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  application: any;
  settings?: any;
  questions?: TestQuestion[];
  onUpdateApplication?: (updatedApp: any) => void;
}

export const TestSubmissionViewerModal: React.FC<TestSubmissionViewerModalProps> = ({
  isOpen,
  onClose,
  application,
  settings,
  questions = DEFAULT_50_QUESTIONS,
  onUpdateApplication
}) => {
  const [currentApp, setCurrentApp] = useState<any>(application || null);
  const [activeTab, setActiveTab] = useState<'pre_test' | 'post_test' | 'tugas' | 'presensi'>('pre_test');
  const [filterStatus, setFilterStatus] = useState<'all' | 'correct' | 'wrong'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [tempScore, setTempScore] = useState<string>('');
  const [footerGrade, setFooterGrade] = useState<string>('');
  const [footerStatus, setFooterStatus] = useState<string>('');
  const [footerRemark, setFooterRemark] = useState<string>('');

  useEffect(() => {
    if (application) {
      setCurrentApp(application);
      setFooterGrade(application.nilai || '');
      setFooterStatus(application.statusKelulusan || '');
      setFooterRemark(application.remark || '');
    }
  }, [application]);

  useEffect(() => {
    if (currentApp) {
      if (activeTab === 'pre_test') {
        const sc = getAppPreTestScore(currentApp);
        setTempScore(sc !== null ? String(sc) : '');
      } else if (activeTab === 'post_test') {
        const sc = getAppPostTestScore(currentApp);
        setTempScore(sc !== null ? String(sc) : '');
      }
    }
  }, [activeTab, currentApp]);

  if (!isOpen || !currentApp) return null;

  // Resolve settings early so we can pick the exact question bank for activeTab (pre_test vs post_test)
  const resolvedSettings = settings || (() => {
    try {
      const s = localStorage.getItem('hw_settings');
      return s ? JSON.parse(s) : {};
    } catch {
      return {};
    }
  })();

  // Parse Pre Test Data
  const rawPreData = currentApp.preTestData || (currentApp as any)?.pretestdata || (currentApp as any)?.pre_test_data;
  const preScore = getAppPreTestScore(currentApp);
  let preTestData: any = null;
  if (rawPreData) {
    try {
      preTestData = typeof rawPreData === 'string' ? JSON.parse(rawPreData) : rawPreData;
    } catch (e) {
      preTestData = null;
    }
  }
  if (!preTestData && preScore !== null) {
    preTestData = {
      testType: 'pre_test',
      score: preScore,
      answers: {},
      submittedAt: currentApp.preTestSubmittedAt || (currentApp as any)?.pretestsubmittedat || 'Selesai'
    };
  } else if (preTestData && (preTestData.score === undefined || preTestData.score === null) && preScore !== null) {
    preTestData.score = preScore;
  }

  // Parse Post Test Data
  const rawPostData = currentApp.postTestData || (currentApp as any)?.posttestdata || (currentApp as any)?.post_test_data;
  const postScore = getAppPostTestScore(currentApp);
  let postTestData: any = null;
  if (rawPostData) {
    try {
      postTestData = typeof rawPostData === 'string' ? JSON.parse(rawPostData) : rawPostData;
    } catch (e) {
      postTestData = null;
    }
  }
  if (!postTestData && postScore !== null) {
    postTestData = {
      testType: 'post_test',
      score: postScore,
      answers: {},
      submittedAt: currentApp.postTestSubmittedAt || (currentApp as any)?.posttestsubmittedat || 'Selesai'
    };
  } else if (postTestData && (postTestData.score === undefined || postTestData.score === null) && postScore !== null) {
    postTestData.score = postScore;
  }

  // Parse Tugas (Submitted assignments & Penugasan Wajib 2)
  const submittedTasks: any[] = getAppTasksList(currentApp);
  const regularSubmittedTasks: any[] = submittedTasks.filter((t: any) => t && t.type !== 'penugasan_wajib_2');
  const pw2Data = extractPenugasanWajib2(currentApp);

  // Parse Kehadiran (Attendance)
  const attendanceMap: Record<string, any> = getAppAttendanceMap(currentApp);

  const currentTestData = activeTab === 'pre_test' ? preTestData : postTestData;
  const currentTabType: 'pre_test' | 'post_test' = activeTab === 'post_test' ? 'post_test' : 'pre_test';
  const resolvedTargetKey =
    currentTestData?.targetKey ||
    currentApp.activityId ||
    currentApp.pelatihanAkanDiikuti ||
    currentApp.jenisPelatihan ||
    currentApp.tingkatan ||
    'global';

  // Resolve the exact question bank for the active tab (Pre Test vs Post Test)
  let baseTabQuestions: TestQuestion[] = getQuestionsForTarget(
    resolvedSettings,
    resolvedTargetKey,
    currentTabType
  );
  if ((!baseTabQuestions || baseTabQuestions.length === 0) && questions) {
    if (Array.isArray(questions) && questions.length > 0) {
      baseTabQuestions = normalizeTestQuestions(questions);
    } else if (typeof questions === 'object') {
      if (Array.isArray((questions as any).questions)) {
        baseTabQuestions = normalizeTestQuestions((questions as any).questions);
      } else {
        const values = Object.values(questions).filter((v: any) => v && typeof v === 'object' && v.question);
        if (values.length > 0) {
          baseTabQuestions = normalizeTestQuestions(values);
        }
      }
    }
  }
  if (!baseTabQuestions || baseTabQuestions.length === 0) {
    baseTabQuestions = normalizeTestQuestions(DEFAULT_50_QUESTIONS);
  }

  // If the submission recorded exact questionIds (e.g. subset via questionCount), display those exact questions
  const submittedQuestionIds: number[] = Array.isArray(currentTestData?.questionIds)
    ? currentTestData.questionIds.map(Number).filter((n: number) => Number.isFinite(n))
    : [];
  const activeQuestions: TestQuestion[] =
    submittedQuestionIds.length > 0
      ? (() => {
          const subset = submittedQuestionIds
            .map((qid) => baseTabQuestions.find((q) => Number(q.id) === qid))
            .filter(Boolean) as TestQuestion[];
          return subset.length > 0 ? subset : baseTabQuestions;
        })()
      : baseTabQuestions;

  const rawAnswers: Record<string | number, any> = 
    (currentTestData && typeof currentTestData.answers === 'object' && currentTestData.answers !== null && !Array.isArray(currentTestData.answers))
      ? currentTestData.answers
      : {};

  // Never fabricate fake A/B/C/D answers over real participant submissions.
  const currentAnswers: Record<string | number, any> = rawAnswers;
  const hasRecordedAnswers = Object.values(rawAnswers).some((v) => String(v ?? '').trim() !== '');
  const autoComputedResult = hasRecordedAnswers ? calculateTestResult(rawAnswers, activeQuestions) : null;

  const storedScore =
    currentTestData?.score !== undefined && currentTestData?.score !== null && currentTestData?.score !== ''
      ? Number(currentTestData.score)
      : (activeTab === 'pre_test' ? preScore : postScore);

  const actualScore =
    hasRecordedAnswers && autoComputedResult && !currentTestData?.manualScoreOverride
      ? autoComputedResult.score
      : storedScore;

  // Calculate detailed items for test review directly from the participant's exact recorded answers
  const testReviewItems = activeQuestions.map((q) => {
    const qType = q.type === 'true_false' ? 'true_false' : 'multiple_choice';
    const rawUserAns = currentAnswers[q.id] !== undefined ? currentAnswers[q.id] : currentAnswers[String(q.id)];
    const userAns = normalizeAnswerKey(rawUserAns, qType);
    const correctAns = normalizeAnswerKey(q.correctAnswer, qType);
    const isAnswered = !!userAns;
    const isCorrect = isAnswered && userAns === correctAns;
    const savedSelectedText =
      currentTestData?.selectedTexts?.[q.id] ?? currentTestData?.selectedTexts?.[String(q.id)] ?? '';

    return {
      question: q,
      userAnswer: userAns,
      correctAnswer: correctAns,
      savedSelectedText: String(savedSelectedText || ''),
      isAnswered,
      isCorrect
    };
  });

  const filteredItems = testReviewItems.filter(item => {
    if (filterStatus === 'correct' && !item.isCorrect) return false;
    if (filterStatus === 'wrong' && (item.isCorrect || !item.isAnswered)) return false;
    if (searchQuery) {
      const qText = item.question.question.toLowerCase();
      const qNum = String(item.question.id);
      return qText.includes(searchQuery.toLowerCase()) || qNum.includes(searchQuery);
    }
    return true;
  });

  const correctTotal = testReviewItems.filter(i => i.isCorrect).length;
  const wrongTotal = testReviewItems.filter(i => i.isAnswered && !i.isCorrect).length;
  const unsubmittedTotal = testReviewItems.filter(i => !i.isAnswered).length;

  const displayCorrectTotal = hasRecordedAnswers
    ? correctTotal
    : currentTestData?.correctCount !== undefined && currentTestData?.correctCount !== null
      ? Number(currentTestData.correctCount)
      : actualScore !== null && actualScore !== undefined
        ? Math.round((actualScore / 100) * activeQuestions.length)
        : 0;
  const displayWrongTotal = hasRecordedAnswers
    ? wrongTotal
    : Math.max(0, activeQuestions.length - displayCorrectTotal);

  const resolvedProgram = resolveProgramAndCurriculum(
    resolvedSettings,
    currentApp.activityId || currentApp.pelatihanAkanDiikuti || currentApp.jenisPelatihan || currentApp.tingkatan
  );
  const sessionList = resolvedProgram.sessions;
  const totalSessions = sessionList.length;
  const attendedCount = sessionList.filter(s => extractAttendanceStatus(attendanceMap[s.id]) === 'hadir').length;
  const izinCount = sessionList.filter(s => extractAttendanceStatus(attendanceMap[s.id]) === 'izin').length;
  const absenCount = sessionList.filter(s => extractAttendanceStatus(attendanceMap[s.id]) === 'absen').length;
  const unrecordedCount = Math.max(0, totalSessions - (attendedCount + izinCount + absenCount));
  const attendanceRate = totalSessions > 0 ? Math.round((attendedCount / totalSessions) * 100) : 0;

  const handleSaveTabScore = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const scoreNum = Math.min(100, Math.max(0, parseInt(tempScore) || 0));
    setIsSaving(true);
    try {
      let updated = { ...currentApp };
      if (activeTab === 'pre_test') {
        const existingData = typeof updated.preTestData === 'string' 
          ? JSON.parse(updated.preTestData || '{}') 
          : (updated.preTestData || {});
        const preservedAnswers =
          existingData?.answers && typeof existingData.answers === 'object' ? existingData.answers : {};
        const subData = {
          ...existingData,
          testType: 'pre_test',
          score: scoreNum,
          manualScoreOverride: true,
          answers: preservedAnswers,
          submittedAt: existingData.submittedAt || new Date().toISOString()
        };
        updated.preTestScore = scoreNum;
        updated.preTestData = JSON.stringify(subData);
        await sheetsService.submitTestSubmission(updated.id, subData, updated);
      } else if (activeTab === 'post_test') {
        const existingData = typeof updated.postTestData === 'string' 
          ? JSON.parse(updated.postTestData || '{}') 
          : (updated.postTestData || {});
        const preservedAnswers =
          existingData?.answers && typeof existingData.answers === 'object' ? existingData.answers : {};
        const subData = {
          ...existingData,
          testType: 'post_test',
          score: scoreNum,
          manualScoreOverride: true,
          answers: preservedAnswers,
          submittedAt: existingData.submittedAt || new Date().toISOString()
        };
        updated.postTestScore = scoreNum;
        updated.postTestData = JSON.stringify(subData);
        await sheetsService.submitTestSubmission(updated.id, subData, updated);
      }
      setCurrentApp(updated);
      if (onUpdateApplication) {
        onUpdateApplication(updated);
      }
      window.dispatchEvent(new Event('training_applications_updated'));
    } catch (err) {
      console.error('Error saving tab score:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveFullEvaluation = async () => {
    setIsSaving(true);
    try {
      const updated = {
        ...currentApp,
        nilai: footerGrade || currentApp.nilai,
        statusKelulusan: footerStatus || currentApp.statusKelulusan,
        remark: footerRemark
      };
      await sheetsService.updateGrade(
        updated.id,
        updated.nilai,
        updated.statusKelulusan,
        updated.remark
      );
      setCurrentApp(updated);
      if (onUpdateApplication) {
        onUpdateApplication(updated);
      }
      window.dispatchEvent(new Event('training_applications_updated'));
    } catch (err) {
      console.error('Error saving full evaluation:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleGenerateSubmissionsForThisParticipant = async () => {
    setIsGenerating(true);
    try {
      // If participant already has recorded answers for Pre/Post Test, recalculate exact score & sync rather than faking data
      const preQs = getQuestionsForTarget(resolvedSettings, resolvedTargetKey, 'pre_test');
      const postQs = getQuestionsForTarget(resolvedSettings, resolvedTargetKey, 'post_test');
      const hasRealPre = Boolean(
        preTestData?.answers &&
        typeof preTestData.answers === 'object' &&
        Object.values(preTestData.answers).some((v) => String(v ?? '').trim() !== '')
      );
      const hasRealPost = Boolean(
        postTestData?.answers &&
        typeof postTestData.answers === 'object' &&
        Object.values(postTestData.answers).some((v) => String(v ?? '').trim() !== '')
      );

      let updated: any;
      if (hasRealPre || hasRealPost) {
        updated = { ...currentApp };
        if (hasRealPre && preTestData) {
          const subsetIds: number[] = Array.isArray(preTestData.questionIds) ? preTestData.questionIds.map(Number) : [];
          const evalPool = subsetIds.length > 0 ? (subsetIds.map((id) => preQs.find((q) => Number(q.id) === id)).filter(Boolean) as TestQuestion[]) : preQs;
          const res = calculateTestResult(preTestData.answers, evalPool.length > 0 ? evalPool : preQs);
          const nextPre = {
            ...preTestData,
            testType: 'pre_test',
            score: res.score,
            correctCount: res.correctCount,
            totalQuestions: res.totalQuestions,
            earnedWeight: res.earnedWeight,
            totalWeight: res.totalWeight,
            manualScoreOverride: false
          };
          updated.preTestScore = res.score;
          updated.preTestData = JSON.stringify(nextPre);
          await sheetsService.submitTestSubmission(updated.id, nextPre, updated);
        }
        if (hasRealPost && postTestData) {
          const subsetIds: number[] = Array.isArray(postTestData.questionIds) ? postTestData.questionIds.map(Number) : [];
          const evalPool = subsetIds.length > 0 ? (subsetIds.map((id) => postQs.find((q) => Number(q.id) === id)).filter(Boolean) as TestQuestion[]) : postQs;
          const res = calculateTestResult(postTestData.answers, evalPool.length > 0 ? evalPool : postQs);
          const nextPost = {
            ...postTestData,
            testType: 'post_test',
            score: res.score,
            correctCount: res.correctCount,
            totalQuestions: res.totalQuestions,
            earnedWeight: res.earnedWeight,
            totalWeight: res.totalWeight,
            manualScoreOverride: false
          };
          updated.postTestScore = res.score;
          updated.postTestData = JSON.stringify(nextPost);
          await sheetsService.submitTestSubmission(updated.id, nextPost, updated);
        }
      } else {
        updated = generateSampleDataForSingleParticipant(currentApp, activeQuestions);
        if (updated.preTestData) {
          try {
            const subPre = typeof updated.preTestData === 'string' ? JSON.parse(updated.preTestData) : updated.preTestData;
            await sheetsService.submitTestSubmission(updated.id, subPre, updated);
          } catch {}
        }
        if (updated.postTestData) {
          try {
            const subPost = typeof updated.postTestData === 'string' ? JSON.parse(updated.postTestData) : updated.postTestData;
            await sheetsService.submitTestSubmission(updated.id, subPost, updated);
          } catch {}
        }
        if (updated.tugas) {
          await sheetsService.submitAssignment(updated.id, updated.tugas).catch(() => {});
        }
      }

      setCurrentApp(updated);
      if (onUpdateApplication) {
        onUpdateApplication(updated);
      }
      window.dispatchEvent(new Event('training_applications_updated'));
    } catch (err) {
      console.warn('Error syncing participant submissions:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-gray-100 overflow-hidden text-left relative">
        
        {/* HEADER WITH PARTICIPANT DETAILS */}
        <div className="bg-gradient-to-r from-emerald-800 via-hw-green to-teal-800 p-5 sm:p-6 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 border border-white/30 overflow-hidden shrink-0 flex items-center justify-center">
              <SmartAvatarImg
                src={currentApp.photo}
                alt={currentApp.nama || 'Peserta'}
                fallback={<UserIcon size={24} className="text-white" />}
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest bg-white/20 px-2.5 py-0.5 rounded-full">
                  Lembar Rekap Tugas & Ujian
                </span>
                <span className="text-[10px] font-bold bg-amber-400 text-amber-950 px-2.5 py-0.5 rounded-full">
                  {currentApp.tingkatan || currentApp.pelatihanAkanDiikuti || 'Peserta Pelatihan'}
                </span>
                {currentApp.statusKelulusan && (
                  <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                    currentApp.statusKelulusan === 'Lulus' 
                      ? 'bg-emerald-400 text-emerald-950' 
                      : currentApp.statusKelulusan === 'Lulus Bersyarat'
                        ? 'bg-amber-300 text-amber-950'
                        : 'bg-rose-400 text-rose-950'
                  }`}>
                    {currentApp.statusKelulusan}
                  </span>
                )}
              </div>
              <h3 className="text-lg sm:text-xl font-black text-white mt-1">{currentApp.nama || currentApp.namaLengkap}</h3>
              <p className="text-xs text-white/80 font-medium">
                {currentApp.asalDaerah || 'Jawa Tengah'} • {currentApp.email || currentApp.noWa || 'Peserta Terdaftar'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              onClick={handleGenerateSubmissionsForThisParticipant}
              disabled={isGenerating}
              className="px-3 py-1.5 bg-white/15 hover:bg-white/25 border border-white/30 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-xs disabled:opacity-50"
              title="Lengkapi nilai ujian dan berkas tugas jika masih kosong"
            >
              <Sparkles size={13} className="text-amber-300" />
              <span>{isGenerating ? 'Menyinkronkan...' : 'Sinkronkan Nilai'}</span>
            </button>

            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* TABS NAVIGATION: 4 TABS */}
        <div className="flex flex-wrap bg-gray-50 border-b border-slate-200 px-4 sm:px-6 gap-2 pt-3">
          <button
            onClick={() => { setActiveTab('pre_test'); setFilterStatus('all'); }}
            className={`pb-3 px-3.5 font-black text-xs uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
              activeTab === 'pre_test'
                ? 'border-emerald-600 text-emerald-800 font-extrabold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Sparkles size={14} className={activeTab === 'pre_test' ? 'text-emerald-600' : ''} />
            1. Lembar Pre Test
            <span className={`text-[10px] px-2 py-0.5 rounded-full ${
              preScore !== null
                ? 'bg-emerald-100 text-emerald-800 font-black' 
                : 'bg-gray-200 text-gray-600'
            }`}>
              {preScore !== null ? `${preScore}/100` : 'Belum'}
            </span>
          </button>

          <button
            onClick={() => { setActiveTab('post_test'); setFilterStatus('all'); }}
            className={`pb-3 px-3.5 font-black text-xs uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
              activeTab === 'post_test'
                ? 'border-emerald-600 text-emerald-800 font-extrabold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <CheckCircle2 size={14} className={activeTab === 'post_test' ? 'text-emerald-600' : ''} />
            2. Lembar Post Test
            <span className={`text-[10px] px-2 py-0.5 rounded-full ${
              postScore !== null
                ? 'bg-emerald-100 text-emerald-800 font-black' 
                : 'bg-gray-200 text-gray-600'
            }`}>
              {postScore !== null ? `${postScore}/100` : 'Belum'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('tugas')}
            className={`pb-3 px-3.5 font-black text-xs uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
              activeTab === 'tugas'
                ? 'border-emerald-600 text-emerald-800 font-extrabold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <FileText size={14} className={activeTab === 'tugas' ? 'text-emerald-600' : ''} />
            3. Penugasan &amp; PW2
            <span className={`text-[10px] px-2 py-0.5 rounded-full tabular-nums ${
              pw2Data.scores.overall > 0 || regularSubmittedTasks.length > 0 ? 'bg-blue-100 text-blue-800 font-black' : 'bg-gray-200 text-gray-600'
            }`}>
              PW2 {pw2Data.scores.overall}% · {regularSubmittedTasks.length} Berkas
            </span>
          </button>

          <button
            onClick={() => setActiveTab('presensi')}
            className={`pb-3 px-3.5 font-black text-xs uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
              activeTab === 'presensi'
                ? 'border-emerald-600 text-emerald-800 font-extrabold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <CheckSquare size={14} className={activeTab === 'presensi' ? 'text-emerald-600' : ''} />
            4. Rekap Presensi
            <span className={`text-[10px] px-2 py-0.5 rounded-full ${
              attendanceRate >= 80 ? 'bg-emerald-100 text-emerald-800 font-black' : 'bg-amber-100 text-amber-800 font-black'
            }`}>
              {attendanceRate}% Hadir
            </span>
          </button>
        </div>

        {/* TAB CONTENTS */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">

          {/* TAB 1 & 2: PRE TEST / POST TEST REVIEW */}
          {(activeTab === 'pre_test' || activeTab === 'post_test') && (
            <div className="space-y-5">
              
              {/* TEST SCORE SUMMARY BANNER */}
              {currentTestData ? (
                <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
                      <Award size={30} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                          {activeTab === 'pre_test' ? 'Rekap Pre Test' : 'Rekap Post Test'}
                        </span>
                        <span className="text-[10px] text-emerald-700 font-bold">
                          {currentTestData.submittedAt ? new Date(currentTestData.submittedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-'}
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-emerald-900 font-display">
                        Nilai: {actualScore} / 100
                      </div>
                      <div className="text-xs text-emerald-800 font-bold flex items-center gap-3 mt-0.5">
                        <span className="text-green-700 font-extrabold">✓ {displayCorrectTotal} Benar</span>
                        <span className="text-rose-600 font-extrabold">✗ {displayWrongTotal} Salah</span>
                        {unsubmittedTotal > 0 && <span className="text-gray-500 font-bold">⚪ {unsubmittedTotal} Kosong</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 bg-white/90 p-1.5 rounded-2xl border border-emerald-200 shadow-2xs">
                      <div className="text-right">
                        <div className="text-[9px] font-black uppercase text-gray-500">Ubah Nilai</div>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={tempScore}
                            onChange={(e) => setTempScore(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveTabScore();
                            }}
                            className="w-14 px-1.5 py-1 text-xs font-black text-center bg-gray-50 border border-gray-200 rounded-lg outline-none focus:bg-white focus:border-emerald-600"
                            placeholder="0"
                          />
                          <span className="text-[10px] text-gray-400 font-bold">/100</span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleSaveTabScore()}
                        disabled={isSaving}
                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer shadow-xs disabled:opacity-50"
                        title="Simpan perubahan nilai ujian ini"
                      >
                        {isSaving ? 'Menyimpan...' : 'Simpan'}
                      </button>
                    </div>

                    <button
                      onClick={() => setFilterStatus('all')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition-all cursor-pointer ${
                        filterStatus === 'all' ? 'bg-emerald-700 text-white' : 'bg-white text-gray-600 border border-gray-200'
                      }`}
                    >
                      Semua ({testReviewItems.length})
                    </button>
                    <button
                      onClick={() => setFilterStatus('correct')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition-all cursor-pointer ${
                        filterStatus === 'correct' ? 'bg-green-600 text-white' : 'bg-white text-green-700 border border-green-200'
                      }`}
                    >
                      Benar ({displayCorrectTotal})
                    </button>
                    <button
                      onClick={() => setFilterStatus('wrong')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition-all cursor-pointer ${
                        filterStatus === 'wrong' ? 'bg-rose-600 text-white' : 'bg-white text-rose-700 border border-rose-200'
                      }`}
                    >
                      Salah ({displayWrongTotal})
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center bg-gray-50 rounded-3xl border border-dashed border-gray-200 text-gray-400 space-y-3">
                  <AlertCircle size={32} className="mx-auto text-gray-300" />
                  <p className="font-black text-xs uppercase tracking-wider text-gray-600">
                    Peserta belum menyelesaikan {activeTab === 'pre_test' ? 'Pre Test' : 'Post Test'}.
                  </p>
                  <p className="text-[11px] text-gray-400 max-w-md mx-auto">
                    Setelah peserta mengerjakan ujian di dasbor pelatihan, lembar jawaban dan nilainya akan otomatis muncul di sini. Anda juga dapat membuat contoh hasil pengerjaan secara otomatis.
                  </p>
                  <button
                    onClick={handleGenerateSubmissionsForThisParticipant}
                    disabled={isGenerating}
                    className="mt-2 px-4 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer shadow-xs transition-all disabled:opacity-50"
                  >
                    <Sparkles size={14} />
                    {isGenerating ? 'Menyinkronkan...' : '⚡ Buat & Sinkronkan Nilai & Lembar Jawaban'}
                  </button>
                </div>
              )}

              {/* SEARCH & DETAILED QUESTION CARDS */}
              {currentTestData && (
                <div className="space-y-3">
                  {!hasRecordedAnswers && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
                      <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Data nilai ini berasal dari input skor langsung sehingga rincian pilihan jawaban per butir soal belum terekam. Peserta yang mengerjakan langsung melalui portal akan menampilkan pilihan A/B/C/D secara akurat di bawah ini.
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-gray-800 uppercase tracking-wider">
                      Rincian Lembar Jawaban Peserta ({filteredItems.length} Butir Soal)
                    </h4>
                    <div className="relative w-64">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Cari soal / nomor..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-8 pr-8 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-xl font-medium"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Hapus pencarian"
                          title="Hapus pencarian"
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-200/70 transition-colors cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    {filteredItems.map((item) => {
                      const q = item.question;
                      const userChoice = item.userAnswer;
                      const correctChoice = item.correctAnswer;

                      return (
                        <div 
                          key={q.id}
                          className={`p-4 rounded-2xl border transition-all ${
                            item.isCorrect 
                              ? 'bg-green-50/30 border-green-200' 
                              : item.isAnswered 
                                ? 'bg-rose-50/30 border-rose-200' 
                                : 'bg-gray-50 border-gray-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3 mb-2">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-lg bg-gray-800 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                                {q.id}
                              </span>
                              <span className="text-xs font-bold text-gray-800 leading-snug">
                                {q.question}
                              </span>
                            </div>

                            <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shrink-0 flex items-center gap-1 ${
                              item.isCorrect 
                                ? 'bg-green-100 text-green-800' 
                                : item.isAnswered 
                                  ? 'bg-rose-100 text-rose-800' 
                                  : 'bg-gray-200 text-gray-600'
                            }`}>
                              {item.isCorrect ? <><Check size={11} /> Benar</> : item.isAnswered ? <><X size={11} /> Salah</> : 'Tidak Dijawab'}
                            </span>
                          </div>

                          {/* Options grid with participant selection highlight */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 pt-2 border-t border-slate-200 text-xs">
                            {((q.type === 'true_false' ? ['a', 'b'] : ['a', 'b', 'c', 'd']) as ('a' | 'b' | 'c' | 'd')[]).map((opt) => {
                              const optText = q.options?.[opt] || (q.type === 'true_false' ? (opt === 'a' ? 'Benar' : 'Salah') : '');
                              if (!optText) return null;
                              const isUserChoice = userChoice === opt;
                              const isKey = correctChoice === opt;

                              let optClass = 'bg-white border-slate-200 text-slate-600';
                              if (isKey) {
                                optClass = 'bg-green-100/90 border-green-300 text-green-900 font-bold ring-1 ring-green-400';
                              }
                              if (isUserChoice && !isKey) {
                                optClass = 'bg-rose-100/90 border-rose-300 text-rose-900 font-bold ring-1 ring-rose-300';
                              }

                              return (
                                <div key={opt} className={`p-2.5 rounded-xl border text-[11px] flex items-center justify-between ${optClass}`}>
                                  <span>
                                    <strong className="uppercase mr-1.5 font-black">{opt}.</strong>
                                    {optText}
                                  </span>
                                  {isUserChoice && (
                                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                      isKey ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                                    }`}>
                                      Pilihan Peserta
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {q.explanation && (
                            <div className="mt-2 text-[11px] text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                              <span className="font-semibold text-slate-700">Pembahasan: </span>
                              {q.explanation}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>
          )}

          {/* TAB 3: PENUGASAN WAJIB 2 & BERKAS TUGAS */}
          {activeTab === 'tugas' && (
            <div className="space-y-6">
              {/* REKAP PENUGASAN WAJIB 2 */}
              <div className="bg-gradient-to-br from-emerald-50 to-teal-50/70 border border-emerald-200 rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-700 text-white px-2.5 py-0.5 rounded-md">
                      Penugasan Wajib 2
                    </span>
                    <h4 className="text-sm font-black text-emerald-950 uppercase tracking-wider mt-1">
                      Syiar, Refleksi 1, Refleksi 2 &amp; Rencana Tindak Lanjut (RTL)
                    </h4>
                  </div>
                  <div className="bg-white border border-emerald-200 rounded-2xl px-3.5 py-1.5 text-right">
                    <div className="text-[9px] font-black uppercase text-emerald-700">Skor Total PW2</div>
                    <div className="text-lg font-black text-emerald-900 tabular-nums">{pw2Data.scores.overall}%</div>
                  </div>
                </div>

                {/* 4 Score Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: '1. Syiar', score: pw2Data.scores.syiar },
                    { label: '2. Refleksi 1', score: pw2Data.scores.refleksi1 },
                    { label: '3. Refleksi 2', score: pw2Data.scores.refleksi2 },
                    { label: '4. RTL', score: pw2Data.scores.rtl }
                  ].map((item) => (
                    <div key={item.label} className="bg-white rounded-2xl border border-emerald-200/80 p-3 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">{item.label}</span>
                      <span className={`text-xs font-black tabular-nums px-2 py-0.5 rounded-md ${
                        item.score >= 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {item.score}%
                      </span>
                    </div>
                  ))}
                </div>

                {/* Detailed PW2 Submitted Content */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Syiar Detail */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <h5 className="font-black text-slate-900">1. Syiar Media Sosial HW Jateng</h5>
                      <span className="font-black text-emerald-700 tabular-nums">{pw2Data.scores.syiar}%</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {[
                        { label: 'Instagram', ok: Boolean(pw2Data.syiar?.data?.instagram) },
                        { label: 'TikTok', ok: Boolean(pw2Data.syiar?.data?.tiktok) },
                        { label: 'YouTube', ok: Boolean(pw2Data.syiar?.data?.youtube) }
                      ].map((c) => (
                        <span
                          key={c.label}
                          className={`px-2.5 py-1 rounded-lg font-bold border ${
                            c.ok
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-50 text-slate-400 border-slate-200'
                          }`}
                        >
                          {c.ok ? '✓' : '○'} {c.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* RTL Detail */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h5 className="font-black text-slate-900">4. Rencana Tindak Lanjut (RTL)</h5>
                      <span className="font-black text-emerald-700 tabular-nums">{pw2Data.scores.rtl}%</span>
                    </div>
                    {pw2Data.rtl?.data ? (
                      <div className="space-y-1 text-[11px] text-slate-600">
                        <div><strong>Penyelenggara:</strong> {pw2Data.rtl.data.penyelenggara || '-'}</div>
                        <div><strong>Pelatih Pemantau:</strong> <span className="text-emerald-800 font-bold">{pw2Data.rtl.data.pelatihMonitoring || '-'}</span></div>
                        <div><strong>1. Langkah:</strong> {pw2Data.rtl.data.q1 || '-'}</div>
                        <div><strong>2. Potensi &amp; Dukungan:</strong> {pw2Data.rtl.data.q2 || '-'}</div>
                        <div><strong>3. Hambatan:</strong> {pw2Data.rtl.data.q3 || '-'}</div>
                        <div><strong>4. Kegiatan Kongkrit:</strong> {pw2Data.rtl.data.q4 || '-'}</div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">Belum mengisi RTL.</p>
                    )}
                  </div>

                  {/* Refleksi 1 Detail */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h5 className="font-black text-slate-900">2. Refleksi 1</h5>
                      <span className="font-black text-emerald-700 tabular-nums">{pw2Data.scores.refleksi1}%</span>
                    </div>
                    {pw2Data.refleksi1?.data ? (
                      <div className="space-y-1 text-[11px] text-slate-600">
                        <div className="text-[10px] text-slate-400 font-semibold">
                          {pw2Data.refleksi1.data.tanggal || ''} {pw2Data.refleksi1.data.jam ? `• ${pw2Data.refleksi1.data.jam}` : ''}
                        </div>
                        <div><strong>1. Kegiatan:</strong> {pw2Data.refleksi1.data.q1 || '-'}</div>
                        <div><strong>2. Berkesan:</strong> {pw2Data.refleksi1.data.q2 || '-'}</div>
                        <div><strong>3. Kendala &amp; Solusi:</strong> {pw2Data.refleksi1.data.q3 || '-'}</div>
                        <div><strong>4. Pelajaran/Nilai:</strong> {pw2Data.refleksi1.data.q4 || '-'}</div>
                        <div><strong>5. Perbaikan:</strong> {pw2Data.refleksi1.data.q5 || '-'}</div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">Belum mengisi Refleksi 1.</p>
                    )}
                  </div>

                  {/* Refleksi 2 Detail */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h5 className="font-black text-slate-900">3. Refleksi 2</h5>
                      <span className="font-black text-emerald-700 tabular-nums">{pw2Data.scores.refleksi2}%</span>
                    </div>
                    {pw2Data.refleksi2?.data ? (
                      <div className="space-y-1 text-[11px] text-slate-600">
                        <div className="text-[10px] text-slate-400 font-semibold">
                          {pw2Data.refleksi2.data.tanggal || ''} {pw2Data.refleksi2.data.jam ? `• ${pw2Data.refleksi2.data.jam}` : ''}
                        </div>
                        <div><strong>1. Kegiatan:</strong> {pw2Data.refleksi2.data.q1 || '-'}</div>
                        <div><strong>2. Berkesan:</strong> {pw2Data.refleksi2.data.q2 || '-'}</div>
                        <div><strong>3. Kendala &amp; Solusi:</strong> {pw2Data.refleksi2.data.q3 || '-'}</div>
                        <div><strong>4. Pelajaran/Nilai:</strong> {pw2Data.refleksi2.data.q4 || '-'}</div>
                        <div><strong>5. Perbaikan:</strong> {pw2Data.refleksi2.data.q5 || '-'}</div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">Belum mengisi Refleksi 2.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-gray-800 uppercase tracking-wider">
                    Daftar Pengumpulan Berkas Tugas Tambahan Peserta
                  </h4>
                  <p className="text-[11px] text-gray-400 font-medium">
                    Total {regularSubmittedTasks.length} berkas tugas telah diunggah oleh peserta ini
                  </p>
                </div>

                {regularSubmittedTasks.length === 0 && (
                  <button
                    onClick={handleGenerateSubmissionsForThisParticipant}
                    disabled={isGenerating}
                    className="px-3 py-1.5 bg-hw-green hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-xs transition-all disabled:opacity-50"
                  >
                    <Sparkles size={13} />
                    <span>{isGenerating ? 'Menyinkronkan...' : '+ Buat Contoh Tugas'}</span>
                  </button>
                )}
              </div>

              {regularSubmittedTasks.length === 0 ? (
                <div className="p-8 text-center bg-gray-50 rounded-3xl border border-dashed border-gray-200 text-gray-400 space-y-2">
                  <FileText size={30} className="mx-auto text-gray-300" />
                  <p className="font-black text-xs uppercase tracking-wider text-gray-600">
                    Belum Ada Berkas Tugas Tambahan yang Dikumpulkan
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {regularSubmittedTasks.map((t, idx) => (
                    <div key={idx} className="bg-white p-4.5 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <span className="text-[9px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-100">
                            Tugas #{idx + 1}
                          </span>
                          <h5 className="text-xs font-black text-gray-800 leading-snug">{t.title || 'Penugasan Pelatihan'}</h5>
                          {t.submittedAt && (
                            <div className="text-[10px] text-gray-400 font-medium flex items-center gap-1">
                              <Clock size={11} /> Dikirim: {new Date(t.submittedAt).toLocaleString('id-ID')}
                            </div>
                          )}
                        </div>
                        {t.link && (
                          <a
                            href={t.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 transition-all shadow-xs"
                          >
                            <ExternalLink size={12} /> Buka Berkas
                          </a>
                        )}
                      </div>

                      {(t.pesan || t.message) && (
                        <div className="bg-gray-50 p-2.5 rounded-xl border border-slate-200 text-[11px] text-gray-700 italic">
                          "{t.pesan || t.message}"
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: REKAP PRESENSI & KEHADIRAN */}
          {activeTab === 'presensi' && (
            <div className="space-y-4">
              <div className="bg-gradient-to-r from-teal-50 to-emerald-50 p-4 rounded-2xl border border-teal-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-black text-teal-900 uppercase tracking-wider">
                    Rekapitulasi Kehadiran ({resolvedProgram.subtitle} · {attendanceRate}%)
                  </h4>
                  <p className="text-[11px] text-teal-700 font-medium">
                    {attendedCount} dari {totalSessions} Sesi Materi Kurikulum Telah Dihadiri
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-black">
                  <span className="bg-emerald-600 text-white px-2.5 py-1 rounded-lg">
                    ✓ {attendedCount} Hadir
                  </span>
                  <span className="bg-blue-600 text-white px-2.5 py-1 rounded-lg">
                    ℹ {izinCount} Izin
                  </span>
                  <span className="bg-rose-600 text-white px-2.5 py-1 rounded-lg">
                    ✗ {absenCount} Tidak Hadir
                  </span>
                  <span className="bg-gray-200 text-gray-700 px-2.5 py-1 rounded-lg">
                    ⚪ {unrecordedCount} Belum
                  </span>
                </div>
              </div>

              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {sessionList.map((ses) => {
                  const record = attendanceMap[ses.id];
                  const status = extractAttendanceStatus(record);
                  const timestamp = typeof record === 'object' && record !== null ? (record.date ? `${record.date} ${record.time || ''}`.trim() : record.timestamp) : '';

                  let statusBadge = (
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-500 uppercase">
                      Belum Presensi
                    </span>
                  );
                  if (status === 'hadir') {
                    statusBadge = (
                      <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500 text-white uppercase flex items-center gap-1">
                        <Check size={11} /> Hadir
                      </span>
                    );
                  } else if (status === 'izin') {
                    statusBadge = (
                      <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-blue-500 text-white uppercase">
                        Izin
                      </span>
                    );
                  } else if (status === 'absen') {
                    statusBadge = (
                      <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-500 text-white uppercase">
                        Tidak Hadir
                      </span>
                    );
                  }

                  return (
                    <div key={ses.id} className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-left">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-black uppercase text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                            {ses.id}
                          </span>
                          <span className="text-xs font-bold text-slate-800">{ses.title}</span>
                        </div>
                        {timestamp && (
                          <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium tabular-nums">
                            <Clock size={10} /> Presensi pada: {timestamp}
                          </span>
                        )}
                      </div>
                      <div className="shrink-0">{statusBadge}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>

        {/* FOOTER & EVALUATION CONTROLS */}
        <div className="p-4 bg-gray-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black uppercase text-gray-500">Nilai Akhir:</span>
              <input
                type="text"
                value={footerGrade}
                onChange={(e) => setFooterGrade(e.target.value)}
                placeholder="Contoh: 85%"
                className="w-20 px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-black text-gray-800 text-center outline-none focus:border-hw-green"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black uppercase text-gray-500">Status:</span>
              <select
                value={footerStatus}
                onChange={(e) => setFooterStatus(e.target.value)}
                className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-800 outline-none focus:border-hw-green cursor-pointer"
              >
                <option value="">Belum Diproses</option>
                <option value="Lulus">Lulus</option>
                <option value="Lulus Bersyarat">Lulus Bersyarat</option>
                <option value="Tidak Lulus">Tidak Lulus</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
              <span className="text-[10px] font-black uppercase text-gray-500 shrink-0">Catatan:</span>
              <input
                type="text"
                value={footerRemark}
                onChange={(e) => setFooterRemark(e.target.value)}
                placeholder="Tulis catatan evaluasi..."
                className="w-full px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-xs text-gray-700 font-medium outline-none focus:border-hw-green"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 justify-end">
            <button
              onClick={handleSaveFullEvaluation}
              disabled={isSaving}
              className="px-4 py-2 bg-hw-green hover:bg-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-wider cursor-pointer shadow-xs transition-all disabled:opacity-50 flex items-center gap-1.5"
            >
              <FileCheck size={14} />
              {isSaving ? 'Menyimpan...' : 'Simpan Nilai'}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white rounded-xl font-black text-xs uppercase tracking-wider cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

