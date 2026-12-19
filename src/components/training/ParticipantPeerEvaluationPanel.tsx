import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Lock,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  PEER_EVALUATION_GROUPS,
  PEER_RATING_OPTIONS,
  ParticipantPeerProgress,
  PeerAggregatedStats,
  PeerEvaluationAnswers,
  PeerEvaluationRecord,
  PeerParticipantTarget,
  PeerRatingGrade,
  TOTAL_PEER_INDICATORS,
  countAnsweredPeerIndicators,
  createEmptyPeerEvaluationAnswers,
  formatPeerAverage,
  formatPeerPercent,
  getMissingPeerIndicators,
  getPeerAnswer,
  getPeerCategoryBadgeClass,
  setPeerAnswer,
} from '../../types/peerEvaluation';
import { peerEvaluationService } from '../../services/peerEvaluationService';
import { PeerEvaluationCharts } from './PeerEvaluationCharts';

interface ParticipantPeerEvaluationPanelProps {
  trainingId: string;
  trainingName: string;
  participantId: string;
  participantName: string;
  participantEmail?: string;
  participantNoKta?: string;
  peersToEvaluate: PeerParticipantTarget[];
  givenEvaluations: PeerEvaluationRecord[];
  receivedSummary: PeerAggregatedStats;
  progress: ParticipantPeerProgress;
  isPreviewMode?: boolean;
  onEvaluationSaved?: (record: PeerEvaluationRecord) => void;
}

const formatTodayIndonesian = (iso?: string): string => {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

export const ParticipantPeerEvaluationPanel: React.FC<ParticipantPeerEvaluationPanelProps> = ({
  trainingId,
  trainingName,
  participantId,
  participantName,
  participantEmail,
  participantNoKta,
  peersToEvaluate,
  givenEvaluations,
  receivedSummary,
  progress,
  isPreviewMode = false,
  onEvaluationSaved,
}) => {
  const [sectionTab, setSectionTab] = useState<'assess' | 'results'>('assess');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');

  // Active peer being evaluated or viewed
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  const [draftAnswers, setDraftAnswers] = useState<PeerEvaluationAnswers>(
    createEmptyPeerEvaluationAnswers()
  );
  const [savingMode, setSavingMode] = useState<'draft' | 'final' | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [justSubmittedPeerName, setJustSubmittedPeerName] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );

  // Map evaluatedParticipantId -> PeerEvaluationRecord given by current participant
  const givenByPeerId = useMemo(() => {
    const map = new Map<string, PeerEvaluationRecord>();
    for (const ev of givenEvaluations) {
      if (ev.evaluatedParticipantId) {
        map.set(ev.evaluatedParticipantId, ev);
      }
    }
    return map;
  }, [givenEvaluations]);

  const activePeer = useMemo(
    () => peersToEvaluate.find((p) => p.participantId === activePeerId) || null,
    [peersToEvaluate, activePeerId]
  );

  const activePeerRecord = useMemo(
    () => (activePeer ? givenByPeerId.get(activePeer.participantId) || null : null),
    [activePeer, givenByPeerId]
  );

  const isActivePeerLocked =
    activePeerRecord?.completionStatus === 'completed' &&
    countAnsweredPeerIndicators(activePeerRecord.answers) >= TOTAL_PEER_INDICATORS;

  // Load answers when opening a peer form
  useEffect(() => {
    if (!activePeer) return;
    const existing = givenByPeerId.get(activePeer.participantId);
    if (existing?.answers) {
      setDraftAnswers({
        attitude: { ...(existing.answers.attitude || {}) },
        learningMastery: { ...(existing.answers.learningMastery || {}) },
        leadership: { ...(existing.answers.leadership || {}) },
        relationships: { ...(existing.answers.relationships || {}) },
        achievements: { ...(existing.answers.achievements || {}) },
      });
    } else {
      setDraftAnswers(createEmptyPeerEvaluationAnswers());
    }
    setBanner(null);
    setJustSubmittedPeerName(null);
    setConfirmModalOpen(false);
  }, [activePeer?.participantId]);

  const answeredCount = useMemo(
    () => countAnsweredPeerIndicators(draftAnswers),
    [draftAnswers]
  );
  const missingIndicators = useMemo(
    () => getMissingPeerIndicators(draftAnswers),
    [draftAnswers]
  );

  // Filtered peer list
  const filteredPeers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return peersToEvaluate.filter((peer) => {
      const rec = givenByPeerId.get(peer.participantId);
      const isDone =
        rec?.completionStatus === 'completed' &&
        countAnsweredPeerIndicators(rec.answers) >= TOTAL_PEER_INDICATORS;

      if (statusFilter === 'pending' && isDone) return false;
      if (statusFilter === 'completed' && !isDone) return false;

      if (!q) return true;
      return (
        peer.name.toLowerCase().includes(q) ||
        (peer.noKta || '').toLowerCase().includes(q) ||
        (peer.asalDaerah || '').toLowerCase().includes(q) ||
        (peer.qabilah || '').toLowerCase().includes(q)
      );
    });
  }, [peersToEvaluate, givenByPeerId, searchQuery, statusFilter]);

  // Next unevaluated peer helper
  const nextPendingPeer = useMemo(() => {
    return (
      peersToEvaluate.find((p) => {
        if (p.participantId === activePeerId) return false;
        const rec = givenByPeerId.get(p.participantId);
        return !(
          rec?.completionStatus === 'completed' &&
          countAnsweredPeerIndicators(rec.answers) >= TOTAL_PEER_INDICATORS
        );
      }) || null
    );
  }, [peersToEvaluate, givenByPeerId, activePeerId]);

  const handleSelectGrade = (
    groupKey: (typeof PEER_EVALUATION_GROUPS)[number]['key'],
    key: string,
    grade: PeerRatingGrade
  ) => {
    if (isActivePeerLocked || isPreviewMode) return;
    setDraftAnswers((prev) => setPeerAnswer(prev, { groupKey, key }, grade));
    if (banner?.type === 'error') setBanner(null);
  };

  const handleSaveDraft = async () => {
    if (!activePeer || isActivePeerLocked) return;
    if (isPreviewMode) {
      setBanner({
        type: 'info',
        message: 'Mode Pratinjau Super Admin aktif — penyimpanan penilaian dinonaktifkan.',
      });
      return;
    }
    setSavingMode('draft');
    setBanner(null);
    try {
      const saved = await peerEvaluationService.saveEvaluation({
        trainingId,
        trainingName,
        evaluatorId: participantId,
        evaluatorName: participantName,
        evaluatorEmail: participantEmail,
        evaluatorNoKta: participantNoKta,
        evaluatedParticipantId: activePeer.participantId,
        evaluatedParticipantName: activePeer.name,
        evaluatedParticipantNoKta: activePeer.noKta,
        evaluatedParticipantAsalDaerah: activePeer.asalDaerah,
        answers: draftAnswers,
        submitFinal: false,
      });
      onEvaluationSaved?.(saved);
      setBanner({
        type: 'success',
        message: `Draft penilaian untuk ${activePeer.name} tersimpan (${answeredCount}/${TOTAL_PEER_INDICATORS} indikator). Anda dapat melanjutkan kapan saja.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        message: err?.message || 'Gagal menyimpan draft penilaian.',
      });
    } finally {
      setSavingMode(null);
    }
  };

  const handleOpenConfirmSubmit = () => {
    if (!activePeer || isActivePeerLocked) return;
    if (missingIndicators.length > 0) {
      const firstMissing = missingIndicators[0];
      setBanner({
        type: 'error',
        message: `Masih ada ${missingIndicators.length} indikator yang belum dijawab. Lengkapi mulai dari ${firstMissing.groupCode}.${firstMissing.sectionNum} (${firstMissing.label}).`,
      });
      const el = document.getElementById(
        `peer-ind-${firstMissing.groupKey}-${firstMissing.key}`
      );
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setBanner(null);
    setConfirmModalOpen(true);
  };

  const handleConfirmFinalSubmit = async () => {
    if (!activePeer || isActivePeerLocked) return;
    if (isPreviewMode) {
      setConfirmModalOpen(false);
      setBanner({
        type: 'info',
        message: 'Mode Pratinjau Super Admin aktif — pengiriman penilaian dinonaktifkan.',
      });
      return;
    }
    setSavingMode('final');
    setBanner(null);
    try {
      const saved = await peerEvaluationService.saveEvaluation({
        trainingId,
        trainingName,
        evaluatorId: participantId,
        evaluatorName: participantName,
        evaluatorEmail: participantEmail,
        evaluatorNoKta: participantNoKta,
        evaluatedParticipantId: activePeer.participantId,
        evaluatedParticipantName: activePeer.name,
        evaluatedParticipantNoKta: activePeer.noKta,
        evaluatedParticipantAsalDaerah: activePeer.asalDaerah,
        answers: draftAnswers,
        submitFinal: true,
      });
      onEvaluationSaved?.(saved);
      setConfirmModalOpen(false);
      setJustSubmittedPeerName(activePeer.name);
      setBanner({
        type: 'success',
        message: `Penilaian untuk ${activePeer.name} berhasil dikirim secara permanen.`,
      });
    } catch (err: any) {
      setConfirmModalOpen(false);
      setBanner({
        type: 'error',
        message: err?.message || 'Gagal mengirim penilaian. Silakan coba lagi.',
      });
    } finally {
      setSavingMode(null);
    }
  };

  const statusBadgeClass =
    progress.status === 'completed'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
      : progress.status === 'in_progress'
        ? 'bg-amber-100 text-amber-800 border-amber-200'
        : 'bg-slate-100 text-slate-700 border-slate-200';

  /* ==========================================================================
   * VIEW A: SINGLE-PEER ASSESSMENT FORM (FORMULIR PENILAIAN ANTAR PESERTA)
   * ======================================================================== */
  if (sectionTab === 'assess' && activePeer) {
    const formProgressPct = Math.round((answeredCount / TOTAL_PEER_INDICATORS) * 100);

    return (
      <div className="space-y-5">
        {/* Top back bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActivePeerId(null);
              setBanner(null);
              setJustSubmittedPeerName(null);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-xs transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Daftar Peserta
          </button>

          <div className="flex items-center gap-2">
            {isActivePeerLocked ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <Lock className="w-3.5 h-3.5" />
                Tersimpan Permanen (Sudah Dinilai)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold tabular-nums">
                Terjawab {answeredCount} / {TOTAL_PEER_INDICATORS} Indikator ({formProgressPct}%)
              </span>
            )}
          </div>
        </div>

        {/* Form Header & Locked Auto-filled Identity */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 px-5 sm:px-6 py-5 text-white">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  7. Penilaian Peserta · Peer Assessment
                </p>
                <h3 className="text-lg sm:text-xl font-black tracking-tight mt-0.5">
                  FORMULIR PENILAIAN ANTAR PESERTA
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/15 text-white text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                23 Indikator Wajib
              </span>
            </div>

            {/* Locked identity grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-white/15">
              <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  Program Pelatihan
                </div>
                <div className="text-xs font-bold text-white mt-0.5 line-clamp-2">
                  {trainingName}
                </div>
              </div>
              <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  Nama Penilai (Otomatis)
                </div>
                <div className="text-xs font-bold text-white mt-0.5 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-emerald-200 shrink-0" />
                  <span className="truncate">{participantName}</span>
                </div>
              </div>
              <div className="bg-emerald-950/50 border border-emerald-400/30 rounded-xl px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                  Peserta yang Dinilai
                </div>
                <div className="text-xs font-black text-white mt-0.5 truncate">
                  {activePeer.name}
                </div>
                {activePeer.asalDaerah && (
                  <div className="text-[10px] text-emerald-100/90 truncate mt-0.5">
                    {activePeer.asalDaerah}
                  </div>
                )}
              </div>
              <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  Tanggal Penilaian
                </div>
                <div className="text-xs font-bold text-white mt-0.5">
                  {formatTodayIndonesian(activePeerRecord?.completedAt || activePeerRecord?.updatedAt)}
                </div>
              </div>
            </div>
          </div>

          {/* Objectivity Reminder + Scale Legend */}
          <div className="px-5 sm:px-6 py-4 bg-emerald-50/70 border-b border-emerald-100 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-emerald-950">
              <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed font-medium">
                Berikan penilaian berdasarkan pengamatan dan interaksi selama kegiatan pelatihan.
                Hindari penilaian berdasarkan kedekatan pribadi.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PEER_RATING_OPTIONS.map((opt) => (
                <div
                  key={opt.grade}
                  className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5"
                >
                  <span
                    className={`w-6 h-6 rounded-lg inline-flex items-center justify-center text-xs font-black border ${opt.badgeClass}`}
                  >
                    {opt.grade}
                  </span>
                  <span className="text-xs font-bold text-slate-800">{opt.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Sticky progress strip inside form */}
          {!isActivePeerLocked && (
            <div className="px-5 sm:px-6 py-3 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex-1">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-slate-700">
                    Kelengkapan Formulir ({activePeer.name})
                  </span>
                  <span className="font-black text-emerald-800 tabular-nums">
                    {answeredCount} / {TOTAL_PEER_INDICATORS} ({formProgressPct}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                    style={{ width: `${formProgressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Inline Status Banner */}
        {banner && (
          <div
            className={`rounded-2xl border px-4 py-3.5 flex items-start justify-between gap-3 text-xs font-semibold ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : banner.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {banner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="space-y-2">
                <p className="leading-relaxed">{banner.message}</p>
                {justSubmittedPeerName && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {nextPendingPeer ? (
                      <button
                        type="button"
                        onClick={() => setActivePeerId(nextPendingPeer.participantId)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition"
                      >
                        Nilai Peserta Berikutnya: {nextPendingPeer.name}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setActivePeerId(null);
                        setBanner(null);
                        setJustSubmittedPeerName(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-50 text-xs font-bold transition"
                    >
                      Kembali ke Daftar Peserta
                    </button>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-slate-400 hover:text-slate-600 p-0.5"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 5 Assessment Groups (23 Indicators) */}
        <div className="space-y-4">
          {PEER_EVALUATION_GROUPS.map((group) => {
            const groupAnswered = group.indicators.filter((ind) =>
              Boolean(getPeerAnswer(draftAnswers, ind))
            ).length;
            const groupComplete = groupAnswered === group.indicators.length;

            return (
              <div
                key={group.key}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
              >
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-black text-slate-900 tracking-tight">
                      {group.fullTitle}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {group.indicators.length} indikator penilaian
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border tabular-nums ${
                      groupComplete
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {groupAnswered} / {group.indicators.length}
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.indicators.map((ind) => {
                    const selected = getPeerAnswer(draftAnswers, ind);
                    return (
                      <div
                        key={ind.key}
                        id={`peer-ind-${ind.groupKey}-${ind.key}`}
                        className="px-5 py-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="text-sm font-semibold text-slate-800 leading-snug">
                            <span className="inline-block font-black text-emerald-800 mr-2 tabular-nums">
                              {ind.sectionNum}.
                            </span>
                            {ind.label}
                          </div>
                          {selected ? (
                            <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Terpilih: {selected}
                            </span>
                          ) : (
                            <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                              Wajib
                            </span>
                          )}
                        </div>

                        <div
                          role="radiogroup"
                          aria-label={`${ind.groupCode}.${ind.sectionNum} ${ind.label}`}
                          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                        >
                          {PEER_RATING_OPTIONS.map((opt) => {
                            const isSelected = selected === opt.grade;
                            return (
                              <button
                                key={opt.grade}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                disabled={isActivePeerLocked || isPreviewMode}
                                onClick={() =>
                                  handleSelectGrade(ind.groupKey, ind.key, opt.grade)
                                }
                                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition ${
                                  isSelected
                                    ? opt.activeClass
                                    : isActivePeerLocked
                                      ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-default'
                                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                                }`}
                              >
                                <span
                                  className={`w-6 h-6 rounded-lg inline-flex items-center justify-center text-xs font-black shrink-0 ${
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {opt.grade}
                                </span>
                                <span className="text-xs font-bold leading-tight">
                                  {opt.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Action Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActivePeerId(null);
                setBanner(null);
                setJustSubmittedPeerName(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Daftar Peserta
            </button>
            {nextPendingPeer && (
              <button
                type="button"
                onClick={() => setActivePeerId(nextPendingPeer.participantId)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
              >
                Peserta Berikutnya
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {!isActivePeerLocked ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={savingMode !== null || isPreviewMode}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 text-xs font-bold transition"
              >
                <Save className="w-4 h-4" />
                {savingMode === 'draft' ? 'Menyimpan...' : 'Simpan Draft'}
              </button>
              <button
                type="button"
                disabled={savingMode !== null || isPreviewMode}
                onClick={handleOpenConfirmSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black shadow-xs transition"
              >
                <Send className="w-4 h-4" />
                {savingMode === 'final' ? 'Mengirim...' : 'Konfirmasi Penilaian'}
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Penilaian untuk {activePeer.name} sudah final dan tersimpan permanen.
            </div>
          )}
        </div>

        {/* Inline Confirmation Modal (No window.confirm) */}
        {confirmModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900">
                    Konfirmasi Pengiriman Penilaian
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Anda telah melengkapi seluruh <strong>23 indikator</strong> untuk rekan peserta{' '}
                    <strong className="text-slate-900">{activePeer.name}</strong>. Setelah dikirim,
                    penilaian tersimpan secara permanen dan tidak dapat diubah kembali oleh peserta.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Peserta Dinilai:</span>
                  <span className="font-bold text-slate-900">{activePeer.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Kelengkapan:</span>
                  <span className="font-bold text-emerald-700">23 / 23 Indikator (100%)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Kerahasiaan:</span>
                  <span className="font-bold text-slate-800">Anonim pada rekap penerima</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingMode === 'final'}
                  onClick={() => setConfirmModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                >
                  Periksa Kembali
                </button>
                <button
                  type="button"
                  disabled={savingMode === 'final'}
                  onClick={handleConfirmFinalSubmit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  {savingMode === 'final' ? 'Menyimpan...' : 'Ya, Kirim Permanen'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ==========================================================================
   * MAIN VIEW: SUB-TABS (1. PENILAIAN ANTAR PESERTA | 2. HASIL PENILAIAN DIRI)
   * ======================================================================== */
  return (
    <div className="space-y-5">
      {/* Section Header + Sub-tab Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                7. Penilaian Peserta · Wajib
              </span>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${statusBadgeClass}`}>
                Status: {progress.statusLabel}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {sectionTab === 'assess' ? 'PENILAIAN ANTAR PESERTA' : 'HASIL PENILAIAN DIRI'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
              {sectionTab === 'assess'
                ? 'Berikan penilaian secara jujur, objektif, dan bertanggung jawab kepada seluruh rekan peserta pelatihan. Penilaian ini bertujuan untuk mengetahui perkembangan sikap, kemampuan, kepemimpinan, dan kontribusi setiap peserta selama mengikuti pelatihan.'
                : 'Rekap hasil penilaian yang Anda terima dari rekan-rekan peserta dalam program pelatihan yang sama. Identitas penilai dirahasiakan untuk menjaga objektivitas.'}
            </p>
          </div>

          {/* 2 Sub-tabs */}
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0 self-start lg:self-center">
            <button
              type="button"
              onClick={() => setSectionTab('assess')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
                sectionTab === 'assess'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Nilai Rekan ({progress.evaluatedPeersCount}/{progress.requiredPeersCount})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('results')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
                sectionTab === 'results'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Hasil Penilaian Diri ({receivedSummary.respondentCount})
            </button>
          </div>
        </div>
      </div>

      {/* ====================================================================
       * TAB 1: DAFTAR PESERTA YANG HARUS DINILAI
       * ================================================================== */}
      {sectionTab === 'assess' && (
        <div className="space-y-5">
          {/* Overview Stats & Realtime Progress */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Program Pelatihan
                </div>
                <div className="text-sm font-black text-slate-900 mt-0.5">{trainingName}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Peserta Penilai (Login)
                </div>
                <div className="text-sm font-black text-slate-900 mt-0.5">
                  {participantName}
                  {participantNoKta && participantNoKta !== '-' && (
                    <span className="text-xs font-semibold text-slate-500 ml-2">
                      · KTA {participantNoKta}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-slate-500">Total Peserta Program</div>
                <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">
                  {progress.totalPeersInProgram}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Termasuk Anda</div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-slate-500">Rekan Wajib Dinilai</div>
                <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">
                  {progress.requiredPeersCount}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Selain diri sendiri</div>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-emerald-800">Sudah Dinilai</div>
                <div className="text-2xl font-black text-emerald-800 tabular-nums mt-1">
                  {progress.evaluatedPeersCount}
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">Lengkap 23 indikator</div>
              </div>
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-amber-800">Belum Dinilai</div>
                <div className="text-2xl font-black text-amber-800 tabular-nums mt-1">
                  {progress.remainingPeersCount}
                </div>
                <div className="text-[11px] text-amber-700 mt-0.5">
                  {progress.inProgressPeersCount > 0
                    ? `${progress.inProgressPeersCount} draft tersimpan`
                    : 'Menunggu penilaian'}
                </div>
              </div>
            </div>

            {/* Realtime Progress Bar */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-bold text-slate-700">Progres Penyelesaian Penilaian</span>
                <span className="font-black text-emerald-800 tabular-nums">
                  {formatPeerPercent(progress.percentage)} ({progress.evaluatedPeersCount}/
                  {progress.requiredPeersCount})
                </span>
              </div>
              <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-600 to-teal-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, progress.percentage)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Solo Participant Edge Case */}
          {progress.isSoloParticipant ? (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-6 text-center space-y-2">
              <UserCheck className="w-8 h-8 text-emerald-700 mx-auto" />
              <h4 className="text-sm font-black text-emerald-950">
                Belum Ada Rekan Peserta Lain Terdaftar pada Program Ini
              </h4>
              <p className="text-xs text-emerald-800 max-w-lg mx-auto leading-relaxed">
                Saat ini hanya akun Anda yang tercatat aktif pada program pelatihan ini. Daftar
                rekan peserta akan muncul secara otomatis begitu peserta lain disetujui dalam
                program pelatihan yang sama.
              </p>
            </div>
          ) : (
            /* Peer List Card */
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">
                    DAFTAR PESERTA YANG HARUS DINILAI
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih salah satu rekan peserta untuk mengisi 23 indikator penilaian.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  {/* Search box */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama peserta / daerah..."
                      className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-full sm:w-60"
                    />
                  </div>
                  {/* Status filter */}
                  <div className="flex bg-slate-100 p-0.5 rounded-xl">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'pending', label: 'Belum' },
                        { id: 'completed', label: 'Sudah' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                          statusFilter === f.id
                            ? 'bg-white text-emerald-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredPeers.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Tidak ada peserta yang cocok dengan pencarian atau filter yang dipilih.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredPeers.map((peer, idx) => {
                    const rec = givenByPeerId.get(peer.participantId);
                    const recAnswered = rec ? countAnsweredPeerIndicators(rec.answers) : 0;
                    const isDone =
                      rec?.completionStatus === 'completed' &&
                      recAnswered >= TOTAL_PEER_INDICATORS;
                    const isDraft = !isDone && recAnswered > 0;

                    return (
                      <div
                        key={peer.participantId}
                        className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-black text-xs flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {peer.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                              {peer.asalDaerah && <span>{peer.asalDaerah}</span>}
                              {peer.noKta && (
                                <span className="font-mono text-[10px]">KTA: {peer.noKta}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                          {isDone ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Sudah Dinilai
                            </span>
                          ) : isDraft ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold tabular-nums">
                              <Clock className="w-3.5 h-3.5" />
                              Draft ({recAnswered}/{TOTAL_PEER_INDICATORS})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold">
                              Belum Dinilai
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => setActivePeerId(peer.participantId)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                              isDone
                                ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                            }`}
                          >
                            {isDone
                              ? 'Lihat Status'
                              : isDraft
                                ? 'Lanjutkan Penilaian'
                                : 'Mulai Penilaian'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
       * TAB 2: HASIL PENILAIAN DIRI (STRICTLY ANONYMIZED RECAP)
       * ================================================================== */}
      {sectionTab === 'results' && (
        <div className="space-y-5">
          {/* Participant Identity & Participation Overview */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Dashboard Rekap Pribadi (Anonim)
                </div>
                <h3 className="text-lg font-black text-slate-900 mt-0.5">{participantName}</h3>
                <p className="text-xs text-slate-500">{trainingName}</p>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                Identitas Penilai Dirahasiakan
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-slate-500">Jumlah Rekan Penilai</div>
                <div className="text-2xl font-black text-slate-900 tabular-nums mt-1">
                  {receivedSummary.respondentCount}
                  {receivedSummary.expectedPeersCount > 0 && (
                    <span className="text-sm font-bold text-slate-400">
                      {' '}
                      / {receivedSummary.expectedPeersCount}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Penilaian masuk</div>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-slate-500">Partisipasi Penilai</div>
                <div className="text-2xl font-black text-emerald-800 tabular-nums mt-1">
                  {formatPeerPercent(receivedSummary.participationPct)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Dari rekan satu program</div>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-emerald-800">Rata-rata Keseluruhan</div>
                <div className="text-2xl font-black text-emerald-900 tabular-nums mt-1">
                  {receivedSummary.respondentCount > 0
                    ? formatPeerAverage(receivedSummary.overallAverageScore)
                    : '-'}
                  {receivedSummary.respondentCount > 0 && (
                    <span className="text-xs font-bold text-emerald-700"> / 4,00</span>
                  )}
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">
                  Capaian {receivedSummary.overallAchievementPct}%
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                <div className="text-[11px] font-bold text-slate-500">Kategori Hasil</div>
                <div className="mt-2">
                  <span
                    className={`inline-block text-xs font-black px-3 py-1 rounded-lg border ${getPeerCategoryBadgeClass(
                      receivedSummary.overallAverageScore
                    )}`}
                  >
                    {receivedSummary.respondentCount > 0
                      ? receivedSummary.overallCategory
                      : 'Belum Ada Penilaian'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {receivedSummary.respondentCount === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 shadow-xs">
              <Award className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-base font-black text-slate-800">
                Belum ada penilaian yang diterima.
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Rekap nilai per kelompok, grafik radar, tabel 23 indikator, dan kesimpulan penilaian
                akan tampil secara otomatis setelah rekan peserta lain mengirimkan penilaian untuk
                Anda.
              </p>
            </div>
          ) : (
            <>
              {/* 5-Group Recap Cards */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div>
                  <h4 className="text-sm font-black text-slate-900 tracking-tight">
                    Rekap Nilai Per 5 Kelompok Penilaian
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Konversi bobot A=4 (Baik Sekali), B=3 (Baik), C=2 (Cukup), D=1 (Kurang)
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {receivedSummary.groupStats.map((gs) => (
                    <div
                      key={gs.group.key}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="text-[11px] font-black text-emerald-800">
                          {gs.group.code}. {gs.group.shortLabel}
                        </div>
                        <div className="text-2xl font-black text-slate-900 tabular-nums mt-1.5">
                          {formatPeerAverage(gs.averageScore)}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500 tabular-nums">
                          Capaian {gs.achievementPct}%
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getPeerCategoryBadgeClass(
                            gs.averageScore
                          )}`}
                        >
                          {gs.category}
                        </span>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          A:{gs.countA} B:{gs.countB}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Visual Charts */}
              <PeerEvaluationCharts stats={receivedSummary} />

              {/* 23-Indicator Detail Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h4 className="text-sm font-black text-slate-900 tracking-tight">
                    Tabel Rekap Detail 23 Indikator
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Distribusi jawaban rekan penilai (tanpa menampilkan identitas penilai)
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                        <th className="py-3 px-3 text-center w-12">No</th>
                        <th className="py-3 px-3">Indikator</th>
                        <th className="py-3 px-2.5 text-center w-12">A</th>
                        <th className="py-3 px-2.5 text-center w-12">B</th>
                        <th className="py-3 px-2.5 text-center w-12">C</th>
                        <th className="py-3 px-2.5 text-center w-12">D</th>
                        <th className="py-3 px-3 text-right w-24">Rata-rata</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {receivedSummary.indicatorStats.map((st) => (
                        <tr key={`${st.indicator.groupKey}-${st.indicator.key}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 text-center font-black text-emerald-800 tabular-nums">
                            {st.indicator.globalNum}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="text-[10px] font-bold text-slate-400 mr-1.5">
                              [{st.indicator.groupCode}.{st.indicator.sectionNum}]
                            </span>
                            <span className="font-medium text-slate-800">{st.indicator.label}</span>
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold text-emerald-700 tabular-nums">
                            {st.countA}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold text-teal-700 tabular-nums">
                            {st.countB}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold text-amber-700 tabular-nums">
                            {st.countC}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold text-rose-700 tabular-nums">
                            {st.countD}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-slate-900 tabular-nums">
                            {formatPeerAverage(st.averageScore)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Constructive Conclusions Card */}
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-700" />
                  <h4 className="text-sm font-black text-emerald-950">
                    Kesimpulan Penilaian Diri
                  </h4>
                </div>
                <ul className="space-y-2">
                  {receivedSummary.conclusions.map((line, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 text-xs text-emerald-950 leading-relaxed"
                    >
                      <span className="w-5 h-5 rounded-full bg-emerald-200/80 text-emerald-900 font-black text-[10px] inline-flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
