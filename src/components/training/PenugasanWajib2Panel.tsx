import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Share2,
  BookOpen,
  ClipboardCheck,
  Target,
  User as UserIcon,
  Calendar,
  Clock,
  Building2,
  Save,
  Loader2,
  Check,
  AlertCircle,
  Sparkles,
  Award,
  Instagram,
  Youtube,
  Video,
  Star,
  Users
} from 'lucide-react';
import {
  PENUGASAN_WAJIB_2_IDS,
  extractPenugasanWajib2
} from '../../utils/trainingUtils';
import { ParticipantEvaluationProgress } from '../../types/trainerEvaluation';
import { TrainingEvaluationProgress } from '../../types/trainingEvaluation';
import { ParticipantPeerProgress } from '../../types/peerEvaluation';

interface PenugasanWajib2PanelProps {
  userApp: any;
  participantName: string;
  penyelenggaraPelatihan: string;
  trainerOptions: string[];
  onSaveSection: (sectionRecord: {
    id: string;
    type: 'penugasan_wajib_2';
    category: 'syiar' | 'refleksi1' | 'refleksi2' | 'rtl';
    title: string;
    score: number;
    nilai: number;
    data: Record<string, any>;
    submittedAt: string;
    updatedAt: string;
  }) => Promise<void>;
  trainerEvaluationContent?: React.ReactNode;
  trainerEvaluationProgress?: ParticipantEvaluationProgress;
  trainingEvaluationContent?: React.ReactNode;
  trainingEvaluationProgress?: TrainingEvaluationProgress;
  peerEvaluationContent?: React.ReactNode;
  peerEvaluationProgress?: ParticipantPeerProgress;
}

const SYIAR_CHANNELS = [
  {
    key: 'instagram' as const,
    name: 'Instagram HW Jateng',
    handle: '@hwjateng',
    actionLabel: 'Follow Instagram',
    doneLabel: 'Sudah Follow Instagram',
    url: 'https://www.instagram.com/hwjateng',
    accentBg: 'bg-pink-50 border-pink-200',
    iconBg: 'bg-gradient-to-br from-pink-500 to-rose-600 text-white',
    Icon: Instagram
  },
  {
    key: 'tiktok' as const,
    name: 'TikTok HW Jateng',
    handle: '@hwjateng',
    actionLabel: 'Follow TikTok',
    doneLabel: 'Sudah Follow TikTok',
    url: 'https://www.tiktok.com/@hwjateng',
    accentBg: 'bg-slate-50 border-slate-200',
    iconBg: 'bg-slate-900 text-white',
    Icon: Video
  },
  {
    key: 'youtube' as const,
    name: 'YouTube HW Jateng',
    handle: '@hwjateng',
    actionLabel: 'Subscribe YouTube',
    doneLabel: 'Sudah Subscribe YouTube',
    url: 'https://www.youtube.com/@hwjateng',
    accentBg: 'bg-red-50 border-red-200',
    iconBg: 'bg-red-600 text-white',
    Icon: Youtube
  }
];

const REFLEKSI_QUESTIONS = [
  {
    key: 'q1' as const,
    num: 1,
    label: 'Tuliskan secara singkat kegiatan yang telah diikuti pada hari ini.',
    placeholder: 'Uraikan secara singkat rangkaian materi atau kegiatan pelatihan hari ini...'
  },
  {
    key: 'q2' as const,
    num: 2,
    label: 'Apa yang paling berkesan dari kegiatan hari ini?',
    placeholder: 'Ceritakan momen, materi, atau pengalaman yang paling berkesan...'
  },
  {
    key: 'q3' as const,
    num: 3,
    label: 'Apa kesulitan atau kendala yang dialami? Bagaimana cara mengatasinya?',
    placeholder: 'Jelaskan kendala yang dihadapi beserta langkah solusi yang Anda lakukan...'
  },
  {
    key: 'q4' as const,
    num: 4,
    label: 'Apa pelajaran atau nilai yang bisa diambil dari kegiatan hari ini?',
    placeholder: 'Tuliskan hikmah, nilai kepanduan, atau pembelajaran utama hari ini...'
  },
  {
    key: 'q5' as const,
    num: 5,
    label: 'Apa yang akan diperbaiki atau ditingkatkan untuk kegiatan selanjutnya?',
    placeholder: 'Tuliskan komitmen perbaikan atau peningkatan untuk sesi berikutnya...'
  }
];

const RTL_TEXT_QUESTIONS = [
  {
    key: 'q1' as const,
    num: 1,
    label: 'Langkah apa yang akan dilakukan setelah mengikuti pelatihan ini ?',
    placeholder: 'Tuliskan langkah strategis yang akan Anda ambil setelah pelatihan selesai...'
  },
  {
    key: 'q2' as const,
    num: 2,
    label: 'Potensi dan Dukungan yang diperkirakan mempermudah RTL?',
    placeholder: 'Jelaskan potensi pribadi, dukungan qabilah, sekolah/kampus, atau kwarda...'
  },
  {
    key: 'q3' as const,
    num: 3,
    label: 'Perkiraan Hambatan yang akan menghadang RTL (Jelaskan baik dari sisi Internal atau Eksternal)',
    placeholder: 'Uraikan perkiraan hambatan internal (diri/unit) maupun eksternal...'
  },
  {
    key: 'q4' as const,
    num: 4,
    label: 'Kegiatan kongkrit yang akan diadakan sebagai Rencana Tindak Lanjut?',
    placeholder: 'Sebutkan program atau kegiatan nyata beserta target pelaksanaannya...'
  }
];

const formatCurrentDateId = (date = new Date()) => {
  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
};

const formatCurrentTimeId = (date = new Date()) => {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }) + ' WIB';
};

export const PenugasanWajib2Panel: React.FC<PenugasanWajib2PanelProps> = ({
  userApp,
  participantName,
  penyelenggaraPelatihan,
  trainerOptions,
  onSaveSection,
  trainerEvaluationContent,
  trainerEvaluationProgress,
  trainingEvaluationContent,
  trainingEvaluationProgress,
  peerEvaluationContent,
  peerEvaluationProgress
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'syiar' | 'refleksi1' | 'refleksi2' | 'rtl' | 'penilaian_pelatih' | 'penilaian_pelatihan' | 'penilaian_peserta'>('syiar');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [sectionFeedback, setSectionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const extracted = useMemo(() => extractPenugasanWajib2(userApp), [userApp]);

  // 1. Syiar state
  const [syiarState, setSyiarState] = useState<{ instagram: boolean; tiktok: boolean; youtube: boolean }>({
    instagram: false,
    tiktok: false,
    youtube: false
  });

  // 2. Refleksi 1 state
  const [ref1Answers, setRef1Answers] = useState({ q1: '', q2: '', q3: '', q4: '', q5: '' });
  const [ref1Meta, setRef1Meta] = useState<{ tanggal: string; jam: string }>(() => ({
    tanggal: formatCurrentDateId(),
    jam: formatCurrentTimeId()
  }));

  // 3. Refleksi 2 state
  const [ref2Answers, setRef2Answers] = useState({ q1: '', q2: '', q3: '', q4: '', q5: '' });
  const [ref2Meta, setRef2Meta] = useState<{ tanggal: string; jam: string }>(() => ({
    tanggal: formatCurrentDateId(),
    jam: formatCurrentTimeId()
  }));

  // 4. RTL state
  const [rtlAnswers, setRtlAnswers] = useState({
    q1: '',
    q2: '',
    q3: '',
    q4: '',
    pelatihMonitoring: ''
  });
  const [customPelatih, setCustomPelatih] = useState('');

  // Hydrate forms from saved userApp records
  useEffect(() => {
    if (extracted.syiar?.data) {
      setSyiarState({
        instagram: Boolean(extracted.syiar.data.instagram),
        tiktok: Boolean(extracted.syiar.data.tiktok),
        youtube: Boolean(extracted.syiar.data.youtube)
      });
    }
    if (extracted.refleksi1?.data) {
      const d = extracted.refleksi1.data;
      setRef1Answers({
        q1: String(d.q1 || ''),
        q2: String(d.q2 || ''),
        q3: String(d.q3 || ''),
        q4: String(d.q4 || ''),
        q5: String(d.q5 || '')
      });
      if (d.tanggal || d.jam) {
        setRef1Meta({
          tanggal: d.tanggal || formatCurrentDateId(),
          jam: d.jam || formatCurrentTimeId()
        });
      }
    }
    if (extracted.refleksi2?.data) {
      const d = extracted.refleksi2.data;
      setRef2Answers({
        q1: String(d.q1 || ''),
        q2: String(d.q2 || ''),
        q3: String(d.q3 || ''),
        q4: String(d.q4 || ''),
        q5: String(d.q5 || '')
      });
      if (d.tanggal || d.jam) {
        setRef2Meta({
          tanggal: d.tanggal || formatCurrentDateId(),
          jam: d.jam || formatCurrentTimeId()
        });
      }
    }
    if (extracted.rtl?.data) {
      const d = extracted.rtl.data;
      const savedPelatih = String(d.pelatihMonitoring || '');
      const isInOptions = trainerOptions.includes(savedPelatih);
      setRtlAnswers({
        q1: String(d.q1 || ''),
        q2: String(d.q2 || ''),
        q3: String(d.q3 || ''),
        q4: String(d.q4 || ''),
        pelatihMonitoring: savedPelatih && !isInOptions && trainerOptions.length > 0 ? '__custom__' : savedPelatih
      });
      if (savedPelatih && !isInOptions) {
        setCustomPelatih(savedPelatih);
      }
    }
  }, [extracted.syiar, extracted.refleksi1, extracted.refleksi2, extracted.rtl, trainerOptions]);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setSectionFeedback({ type, text });
    setTimeout(() => {
      setSectionFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // Live computed Syiar score from local toggle state
  const liveSyiarDoneCount = [syiarState.instagram, syiarState.tiktok, syiarState.youtube].filter(Boolean).length;
  const liveSyiarScore = liveSyiarDoneCount === 3 ? 100 : Math.round((liveSyiarDoneCount / 3) * 100);

  const handleToggleSyiar = async (channelKey: 'instagram' | 'tiktok' | 'youtube', forceTrue?: boolean) => {
    const nextState = {
      ...syiarState,
      [channelKey]: forceTrue ? true : !syiarState[channelKey]
    };
    setSyiarState(nextState);
    const doneCount = [nextState.instagram, nextState.tiktok, nextState.youtube].filter(Boolean).length;
    const score = doneCount === 3 ? 100 : Math.round((doneCount / 3) * 100);
    const nowIso = new Date().toISOString();

    setSavingKey('syiar');
    try {
      await onSaveSection({
        id: PENUGASAN_WAJIB_2_IDS.syiar,
        type: 'penugasan_wajib_2',
        category: 'syiar',
        title: '1. Syiar Media Sosial HW Jateng',
        score,
        nilai: score,
        data: {
          namaLengkap: participantName,
          ...nextState,
          completedAt: score === 100 ? nowIso : ''
        },
        submittedAt: extracted.syiar?.submittedAt || nowIso,
        updatedAt: nowIso
      });
      if (score === 100) {
        showFeedback('success', 'Syiar HW Jateng lengkap 3/3! Skor Syiar Anda 100% dan langsung tersimpan.');
      }
    } catch (err: any) {
      showFeedback('error', err?.message || 'Gagal menyimpan progres Syiar.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSubmitRefleksi = async (which: 'refleksi1' | 'refleksi2', e: React.FormEvent) => {
    e.preventDefault();
    const answers = which === 'refleksi1' ? ref1Answers : ref2Answers;
    const allFilled = REFLEKSI_QUESTIONS.every((q) => String(answers[q.key] || '').trim().length > 0);
    if (!allFilled) {
      showFeedback('error', 'Mohon lengkapi seluruh 5 pertanyaan refleksi sebelum mengirim.');
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const tanggal = formatCurrentDateId(now);
    const jam = formatCurrentTimeId(now);

    if (which === 'refleksi1') setRef1Meta({ tanggal, jam });
    else setRef2Meta({ tanggal, jam });

    setSavingKey(which);
    try {
      await onSaveSection({
        id: which === 'refleksi1' ? PENUGASAN_WAJIB_2_IDS.refleksi1 : PENUGASAN_WAJIB_2_IDS.refleksi2,
        type: 'penugasan_wajib_2',
        category: which,
        title: which === 'refleksi1' ? '2. Refleksi 1' : '3. Refleksi 2',
        score: 100,
        nilai: 100,
        data: {
          namaLengkap: participantName,
          tanggal,
          jam,
          q1: answers.q1.trim(),
          q2: answers.q2.trim(),
          q3: answers.q3.trim(),
          q4: answers.q4.trim(),
          q5: answers.q5.trim()
        },
        submittedAt: (which === 'refleksi1' ? extracted.refleksi1?.submittedAt : extracted.refleksi2?.submittedAt) || nowIso,
        updatedAt: nowIso
      });
      showFeedback(
        'success',
        `${which === 'refleksi1' ? 'Refleksi 1' : 'Refleksi 2'} berhasil dikirim! Skor Anda: 100%.`
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Gagal mengirim refleksi.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSubmitRtl = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedPelatih =
      rtlAnswers.pelatihMonitoring === '__custom__'
        ? customPelatih.trim()
        : rtlAnswers.pelatihMonitoring.trim();

    const textAllFilled = RTL_TEXT_QUESTIONS.every((q) => String(rtlAnswers[q.key] || '').trim().length > 0);
    if (!textAllFilled || !resolvedPelatih) {
      showFeedback('error', 'Mohon lengkapi seluruh 5 pertanyaan Rencana Tindak Lanjut (RTL) termasuk pilihan Nama Pelatih.');
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    setSavingKey('rtl');
    try {
      await onSaveSection({
        id: PENUGASAN_WAJIB_2_IDS.rtl,
        type: 'penugasan_wajib_2',
        category: 'rtl',
        title: '4. Rencana Tindak Lanjut (RTL)',
        score: 100,
        nilai: 100,
        data: {
          namaLengkap: participantName,
          penyelenggara: penyelenggaraPelatihan,
          tanggal: formatCurrentDateId(now),
          jam: formatCurrentTimeId(now),
          q1: rtlAnswers.q1.trim(),
          q2: rtlAnswers.q2.trim(),
          q3: rtlAnswers.q3.trim(),
          q4: rtlAnswers.q4.trim(),
          pelatihMonitoring: resolvedPelatih
        },
        submittedAt: extracted.rtl?.submittedAt || nowIso,
        updatedAt: nowIso
      });
      showFeedback('success', 'Rencana Tindak Lanjut (RTL) berhasil dikirim! Skor Anda: 100%.');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Gagal menyimpan RTL.');
    } finally {
      setSavingKey(null);
    }
  };

  const scores = {
    syiar: liveSyiarScore,
    refleksi1: extracted.scores.refleksi1,
    refleksi2: extracted.scores.refleksi2,
    rtl: extracted.scores.rtl
  };
  const overallScore = Math.round((scores.syiar + scores.refleksi1 + scores.refleksi2 + scores.rtl) / 4);
  const completedSections = [scores.syiar, scores.refleksi1, scores.refleksi2, scores.rtl].filter((s) => s >= 100).length;

  const subTabs = [
    { id: 'syiar' as const, num: '1', label: 'Syiar', score: scores.syiar, Icon: Share2 },
    { id: 'refleksi1' as const, num: '2', label: 'Refleksi 1', score: scores.refleksi1, Icon: BookOpen },
    { id: 'refleksi2' as const, num: '3', label: 'Refleksi 2', score: scores.refleksi2, Icon: ClipboardCheck },
    { id: 'rtl' as const, num: '4', label: 'RTL', score: scores.rtl, Icon: Target },
    ...(trainerEvaluationContent
      ? [{
          id: 'penilaian_pelatih' as const,
          num: '5',
          label: 'Penilaian Pelatih',
          score: trainerEvaluationProgress?.percentage ?? 0,
          Icon: Star
        }]
      : []),
    ...(trainingEvaluationContent
      ? [{
          id: 'penilaian_pelatihan' as const,
          num: '6',
          label: 'Penilaian Pelatihan',
          score: Math.round(trainingEvaluationProgress?.percentage ?? 0),
          Icon: ClipboardCheck
        }]
      : []),
    ...(peerEvaluationContent
      ? [{
          id: 'penilaian_peserta' as const,
          num: '7',
          label: 'Penilaian Peserta',
          score: Math.round(peerEvaluationProgress?.percentage ?? 0),
          Icon: Users
        }]
      : [])
  ];

  const renderRefleksiForm = (
    which: 'refleksi1' | 'refleksi2',
    title: string,
    answers: { q1: string; q2: string; q3: string; q4: string; q5: string },
    setAnswers: React.Dispatch<React.SetStateAction<{ q1: string; q2: string; q3: string; q4: string; q5: string }>>,
    meta: { tanggal: string; jam: string },
    score: number
  ) => {
    const filledCount = REFLEKSI_QUESTIONS.filter((q) => answers[q.key].trim().length > 0).length;
    const isSaving = savingKey === which;
    const isDone = score >= 100;

    return (
      <form onSubmit={(e) => handleSubmitRefleksi(which, e)} className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
              {which === 'refleksi1' ? 'Bagian 2 dari 4' : 'Bagian 3 dari 4'}
            </span>
            <h4 className="text-base font-black text-slate-900 mt-1">{title}</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Jawab seluruh 5 pertanyaan di bawah ini. Setelah terkirim, skor otomatis menjadi 100%.
            </p>
          </div>
          <div className={`px-4 py-2 rounded-2xl border text-center shrink-0 ${
            isDone
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}>
            <div className="text-[10px] font-black uppercase tracking-wider">Skor {title}</div>
            <div className="text-xl font-black tabular-nums">{score}%</div>
          </div>
        </div>

        {/* Auto-detected identity & timestamp strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <UserIcon size={15} />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-500">Nama Lengkap (Otomatis)</div>
              <div className="text-xs font-black text-slate-900 truncate">{participantName}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
              <Calendar size={15} />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-500">Tanggal Mengerjakan</div>
              <div className="text-xs font-bold text-slate-900 truncate">{meta.tanggal}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Clock size={15} />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-500">Jam</div>
              <div className="text-xs font-bold text-slate-900 tabular-nums">{meta.jam}</div>
            </div>
          </div>
        </div>

        {/* 5 Questions */}
        <div className="space-y-4">
          {REFLEKSI_QUESTIONS.map((q) => (
            <div key={q.key} className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-700 text-white text-[10px] font-black mr-2">
                  {q.num}
                </span>
                {q.label} <span className="text-rose-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={answers[q.key]}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                placeholder={q.placeholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 outline-none text-xs text-slate-800 leading-relaxed transition-all"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="text-xs text-slate-500 font-medium tabular-nums">
            Terisi: <strong className="text-slate-900">{filledCount} / 5</strong> pertanyaan wajib
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all disabled:opacity-60"
          >
            {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{isSaving ? 'Menyimpan...' : isDone ? `Perbarui ${title} (100%)` : `Kirim ${title}`}</span>
          </button>
        </div>
      </form>
    );
  };

  return (
    <div className="space-y-5 text-left">
      {/* OVERALL PENUGASAN WAJIB 2 SUMMARY BANNER */}
      <div className="bg-gradient-to-br from-emerald-900 via-teal-800 to-emerald-950 rounded-3xl p-5 sm:p-6 text-white shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Sparkles size={22} className="text-amber-300" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-200 bg-white/10 px-2.5 py-0.5 rounded-md">
                Syiar, Refleksi &amp; Rencana Tindak Lanjut
              </span>
              <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wide mt-1">
                Penugasan Wajib 2 Pelatihan
              </h3>
              <p className="text-xs text-emerald-100/90 mt-0.5">
                Selesaikan ke-4 bagian berikut untuk memperoleh skor kelengkapan 100% dan terekap otomatis di dasbor Admin.
              </p>
            </div>
          </div>

          <div className="bg-white/15 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/20 text-center sm:text-right shrink-0">
            <span className="text-[10px] text-emerald-200 uppercase font-black tracking-wider block">
              Skor Total Penugasan 2
            </span>
            <span className="text-2xl font-black text-amber-300 font-display tabular-nums">
              {overallScore}%
            </span>
            <span className="text-[10px] text-emerald-100 block tabular-nums">
              {completedSections} / 4 Bagian Selesai
            </span>
          </div>
        </div>

        {/* Section Selector Tabs with Individual Score % */}
        <div className={`grid grid-cols-2 sm:grid-cols-3 ${subTabs.length >= 6 ? 'lg:grid-cols-4' : subTabs.length >= 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-2.5 pt-1`}>
          {subTabs.map((tab) => {
            const Icon = tab.Icon;
            const isActive = activeSubTab === tab.id;
            const isDone = tab.score >= 100;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isActive
                    ? 'bg-white text-emerald-950 border-white shadow-md'
                    : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-emerald-700 text-white'
                      : isDone
                        ? 'bg-emerald-400 text-emerald-950'
                        : 'bg-white/15 text-white'
                  }`}>
                    {isDone ? <Check size={15} /> : <Icon size={15} />}
                  </div>
                  <div className="min-w-0">
                    <div className={`text-[11px] font-black uppercase truncate ${isActive ? 'text-emerald-950' : 'text-white'}`}>
                      {tab.num}. {tab.label}
                    </div>
                    <div className={`text-[10px] font-semibold ${isActive ? 'text-emerald-700' : 'text-emerald-200'}`}>
                      {isDone ? 'Selesai ✓' : 'Belum Selesai'}
                    </div>
                  </div>
                </div>
                <span className={`text-xs font-black tabular-nums px-2 py-0.5 rounded-lg shrink-0 ${
                  isDone
                    ? isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-400/25 text-emerald-100'
                    : isActive ? 'bg-amber-100 text-amber-800' : 'bg-black/25 text-amber-200'
                }`}>
                  {tab.score}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {sectionFeedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2.5 ${
            sectionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {sectionFeedback.type === 'success' ? (
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle size={16} className="text-rose-600 shrink-0" />
          )}
          <span>{sectionFeedback.text}</span>
        </div>
      )}

      {/* SECTION 1: SYIAR */}
      {activeSubTab === 'syiar' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                Bagian 1 dari 4 · Syiar Digital
              </span>
              <h4 className="text-base font-black text-slate-900 mt-1">
                1. Syiar Media Sosial Resmi HW Jawa Tengah
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Follow dan Subscribe seluruh akun resmi HW Jawa Tengah berikut, lalu centang konfirmasi pada masing-masing akun untuk mendapatkan skor 100%.
              </p>
            </div>
            <div className={`px-4 py-2 rounded-2xl border text-center shrink-0 ${
              liveSyiarScore === 100
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              <div className="text-[10px] font-black uppercase tracking-wider">Skor Syiar</div>
              <div className="text-xl font-black tabular-nums">{liveSyiarScore}%</div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 tabular-nums">
              <span>Progres Syiar Akun Resmi HW Jateng</span>
              <span className="text-emerald-700">{liveSyiarDoneCount} / 3 Akun ({liveSyiarScore}%)</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full transition-all duration-300"
                style={{ width: `${liveSyiarScore}%` }}
              />
            </div>
          </div>

          {/* 3 Channel Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SYIAR_CHANNELS.map((ch) => {
              const Icon = ch.Icon;
              const isChecked = syiarState[ch.key];
              return (
                <div
                  key={ch.key}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-4 ${
                    isChecked
                      ? 'bg-emerald-50/70 border-emerald-300 shadow-xs'
                      : `${ch.accentBg} shadow-2xs`
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${ch.iconBg}`}>
                        <Icon size={20} />
                      </div>
                      <div>
                        <div className="text-xs font-black text-slate-900">{ch.name}</div>
                        <div className="text-[11px] font-semibold text-slate-500">{ch.handle}</div>
                      </div>
                    </div>
                    {isChecked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase">
                        <Check size={11} /> Selesai
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-600 break-all bg-white/80 px-2.5 py-1.5 rounded-lg border border-slate-200/80 font-mono">
                    {ch.url}
                  </div>

                  <div className="space-y-2">
                    <a
                      href={ch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (!isChecked) {
                          handleToggleSyiar(ch.key, true);
                        }
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all"
                    >
                      <ExternalLink size={13} /> {ch.actionLabel}
                    </a>

                    <button
                      type="button"
                      disabled={savingKey === 'syiar'}
                      onClick={() => handleToggleSyiar(ch.key)}
                      className={`w-full py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        isChecked
                          ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                          : 'bg-white border-slate-300 text-slate-700 hover:border-emerald-500 hover:text-emerald-700'
                      }`}
                    >
                      {isChecked ? <CheckCircle2 size={14} /> : <Check size={14} />}
                      <span>{isChecked ? ch.doneLabel : 'Tandai Sudah Dilakukan'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {liveSyiarScore === 100 && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-emerald-900 text-xs font-bold">
                <Award size={18} className="text-emerald-600 shrink-0" />
                <span>Selamat! Seluruh Syiar (Instagram, TikTok, dan YouTube HW Jateng) telah selesai — Skor 100%.</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubTab('refleksi1')}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Lanjut Refleksi 1 →
              </button>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: REFLEKSI 1 */}
      {activeSubTab === 'refleksi1' &&
        renderRefleksiForm('refleksi1', 'Refleksi 1', ref1Answers, setRef1Answers, ref1Meta, scores.refleksi1)}

      {/* SECTION 3: REFLEKSI 2 */}
      {activeSubTab === 'refleksi2' &&
        renderRefleksiForm('refleksi2', 'Refleksi 2', ref2Answers, setRef2Answers, ref2Meta, scores.refleksi2)}

      {/* SECTION 4: RENCANA TINDAK LANJUT (RTL) */}
      {activeSubTab === 'rtl' && (() => {
        const resolvedPelatih =
          rtlAnswers.pelatihMonitoring === '__custom__'
            ? customPelatih.trim()
            : rtlAnswers.pelatihMonitoring.trim();
        const rtlFilledCount =
          RTL_TEXT_QUESTIONS.filter((q) => rtlAnswers[q.key].trim().length > 0).length +
          (resolvedPelatih ? 1 : 0);
        const isSaving = savingKey === 'rtl';
        const isDone = scores.rtl >= 100;

        return (
          <form onSubmit={handleSubmitRtl} className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                  Bagian 4 dari 4 · Tindak Lanjut
                </span>
                <h4 className="text-base font-black text-slate-900 mt-1">
                  4. Rencana Tindak Lanjut (RTL)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Isi seluruh 5 pertanyaan RTL di bawah ini dengan lengkap untuk mendapatkan skor 100%.
                </p>
              </div>
              <div className={`px-4 py-2 rounded-2xl border text-center shrink-0 ${
                isDone
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}>
                <div className="text-[10px] font-black uppercase tracking-wider">Skor RTL</div>
                <div className="text-xl font-black tabular-nums">{scores.rtl}%</div>
              </div>
            </div>

            {/* Auto-detected Nama Lengkap & Penyelenggara Pelatihan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <UserIcon size={15} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Nama Lengkap (Otomatis)</div>
                  <div className="text-xs font-black text-slate-900 truncate">{participantName}</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                  <Building2 size={15} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Penyelenggara Pelatihan (Otomatis)</div>
                  <div className="text-xs font-black text-slate-900 truncate">{penyelenggaraPelatihan}</div>
                </div>
              </div>
            </div>

            {/* 4 Text Questions */}
            <div className="space-y-4">
              {RTL_TEXT_QUESTIONS.map((q) => (
                <div key={q.key} className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-700 text-white text-[10px] font-black mr-2">
                      {q.num}
                    </span>
                    {q.label} <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={rtlAnswers[q.key]}
                    onChange={(e) => setRtlAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                    placeholder={q.placeholder}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 outline-none text-xs text-slate-800 leading-relaxed transition-all"
                  />
                </div>
              ))}

              {/* Question 5: Monitoring Trainer Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-700 text-white text-[10px] font-black mr-2">
                    5
                  </span>
                  Pemantauan atau monitoring terhadap RTL dilakukan oleh ... <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={rtlAnswers.pelatihMonitoring}
                  onChange={(e) => setRtlAnswers((prev) => ({ ...prev, pelatihMonitoring: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 outline-none text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <option value="">-- Pilih Nama Pelatih Pemantau RTL --</option>
                  {trainerOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  <option value="__custom__">Pelatih Lainnya (Tulis Nama Pelatih)</option>
                </select>

                {rtlAnswers.pelatihMonitoring === '__custom__' && (
                  <input
                    type="text"
                    required
                    value={customPelatih}
                    onChange={(e) => setCustomPelatih(e.target.value)}
                    placeholder="Ketik nama lengkap Pelatih pemantau RTL..."
                    className="w-full mt-2 px-3.5 py-2.5 rounded-xl bg-white border border-emerald-300 focus:border-emerald-600 outline-none text-xs text-slate-800"
                  />
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-xs text-slate-500 font-medium tabular-nums">
                Terisi: <strong className="text-slate-900">{rtlFilledCount} / 5</strong> pertanyaan wajib
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isDone && trainerEvaluationContent && (
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('penilaian_pelatih')}
                    className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                  >
                    <Star size={14} className="text-amber-600" />
                    <span>Lanjut 5. Penilaian Pelatih →</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all disabled:opacity-60"
                >
                  {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  <span>{isSaving ? 'Menyimpan...' : isDone ? 'Perbarui RTL (100%)' : 'Kirim Rencana Tindak Lanjut'}</span>
                </button>
              </div>
            </div>
          </form>
        );
      })()}

      {/* SECTION 5: PENILAIAN PELATIH (ADD-ON — INDEPENDENT PROGRESS) */}
      {activeSubTab === 'penilaian_pelatih' && trainerEvaluationContent}

      {/* SECTION 6: PENILAIAN PELATIHAN (ADD-ON — INDEPENDENT PROGRESS) */}
      {activeSubTab === 'penilaian_pelatihan' && trainingEvaluationContent}

      {/* SECTION 7: PENILAIAN PESERTA (ADD-ON — INDEPENDENT PROGRESS) */}
      {activeSubTab === 'penilaian_peserta' && peerEvaluationContent}
    </div>
  );
};
