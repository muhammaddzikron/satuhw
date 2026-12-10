import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Database,
  Globe,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
  MessageSquare,
  AlertTriangle
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { gptConversationService } from '../../services/gptHw/gptConversationService';
import { GPTKnowledgeService } from '../../services/gptHw/gptKnowledgeService';
import {
  GptAdminSettingsData,
  GptKnowledgeStatusData,
  GptUsageStatsData
} from '../../services/gptHw/types';
import { cn } from '../../lib/utils';

const CATEGORY_LABELS: Record<string, string> = {
  umum: 'Umum',
  umum_pandu: 'Umum Pandu',
  jati1: 'Jaya Melati 1',
  jati2: 'Jaya Melati 2',
  jari1: 'Jaya Matahari 1',
  jari2: 'Jaya Matahari 2',
  jawi: 'Jaya Pertiwi',
  sugli: 'Dewan Sugli',
  kwarda: 'Kwarda',
  ptma: 'Qabilah PTMA',
  artikel: 'Artikel & Berita'
};

export const GPTAdminSettings: React.FC = () => {
  const { user, token } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [settings, setSettings] = useState<GptAdminSettingsData | null>(null);
  const [stats, setStats] = useState<GptUsageStatsData | null>(null);
  const [knowledge, setKnowledge] = useState<GptKnowledgeStatusData | null>(null);

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      if (!gptConversationService.hasSessionForUser(user.id)) {
        await gptConversationService.initSession(user, token);
      }
      const overview = await gptConversationService.getAdminOverview();
      setSettings(overview.settings);
      setStats(overview.stats);
      setKnowledge(overview.knowledge);
      setFeedback(null);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal memuat panel pengaturan GPT HW.'
      });
    } finally {
      setLoading(false);
    }
  }, [user, token]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSave = async () => {
    if (!settings || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await gptConversationService.updateAdminSettings({
        enabled: settings.enabled,
        assistantName: settings.assistantName,
        assistantSubtitle: settings.assistantSubtitle,
        welcomeMessage: settings.welcomeMessage,
        model: settings.model,
        thinkingLevel: settings.thinkingLevel,
        enableGoogleSearch: settings.enableGoogleSearch !== false,
        maxContextChunks: Number(settings.maxContextChunks) || 7,
        maxQuestionLength: Number(settings.maxQuestionLength) || 800,
        rateLimitMaxRequests: Number(settings.rateLimitMaxRequests) || 20,
        rateLimitWindowSeconds: Number(settings.rateLimitWindowSeconds) || 60
      });
      setSettings(res.settings);
      window.dispatchEvent(new Event('gpt_hw_settings_updated'));
      setFeedback({
        type: 'success',
        text: 'Pengaturan GPT HW berhasil disimpan dan langsung aktif.'
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pengaturan GPT HW.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncIndex = async () => {
    if (!user || syncing) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await GPTKnowledgeService.syncKnowledgeIndex(user, token);
      if (res) {
        setKnowledge(res.knowledge);
        setStats(res.stats);
        window.dispatchEvent(new Event('gpt_hw_settings_updated'));
        setFeedback({
          type: 'success',
          text: `Indeks pengetahuan GPT HW disinkronkan (${res.knowledge.totalDocuments} materi, ${res.knowledge.totalChunks} bagian teks).`
        });
      } else {
        throw new Error('Gagal menyinkronkan indeks materi.');
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Sinkronisasi indeks materi gagal.'
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">
            Asisten AI Pengetahuan — GPT HW
          </h4>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Kelola status aktif, indeks materi pembelajaran, dan parameter AI GPT HW secara aman.
          </p>
        </div>
        {settings && (
          <button
            type="button"
            onClick={() => setSettings({ ...settings, enabled: !settings.enabled })}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2',
              settings.enabled
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
            )}
          >
            <span
              className={cn(
                'w-2.5 h-2.5 rounded-full',
                settings.enabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              )}
            />
            {settings.enabled ? 'GPT HW Aktif untuk Anggota' : 'GPT HW Dinonaktifkan (Anggota)'}
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={cn(
            'p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs font-semibold',
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          )}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading || !settings ? (
        <div className="bg-white p-8 rounded-[2rem] border border-gray-100 text-center space-y-2 shadow-sm">
          <div className="w-7 h-7 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-gray-500 font-medium">Memuat konfigurasi &amp; indeks GPT HW...</p>
        </div>
      ) : (
        <div className="bg-white p-5 sm:p-6 rounded-[2rem] border border-gray-100 shadow-sm space-y-6">
          {/* Usage Statistics */}
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                  <MessageSquare size={12} className="text-teal-600" />
                  Total Pertanyaan
                </p>
                <p className="text-xl font-black text-slate-900 mt-1">{stats.totalQuestions}</p>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-emerald-700 uppercase flex items-center gap-1">
                  <Sparkles size={12} />
                  Terjawab Materi
                </p>
                <p className="text-xl font-black text-emerald-900 mt-1">{stats.totalAnswersFound}</p>
              </div>
              <div className="bg-sky-50/70 border border-sky-200/80 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-sky-700 uppercase flex items-center gap-1">
                  <Users size={12} />
                  Pengguna Aktif
                </p>
                <p className="text-xl font-black text-sky-900 mt-1">{stats.uniqueUsersCount}</p>
              </div>
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-amber-700 uppercase flex items-center gap-1">
                  <Bot size={12} />
                  Total Percakapan
                </p>
                <p className="text-xl font-black text-amber-900 mt-1">{stats.totalConversations}</p>
              </div>
            </div>
          )}

          {/* Knowledge Base Status & Sync */}
          {knowledge && (
            <div className="bg-gradient-to-br from-emerald-50/80 via-teal-50/60 to-sky-50/70 border border-teal-200/80 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                    <Database size={18} />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 flex flex-wrap items-center gap-2">
                      Indeks Pengetahuan Multi-Sumber SATU HW
                      <span
                        className={cn(
                          'text-[9px] font-bold px-2 py-0.5 rounded-full uppercase',
                          knowledge.sheetsConnected
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        )}
                      >
                        {knowledge.sheetsConnected ? 'Sheets Live + Lokal' : 'Materi Default + Kurikulum'}
                      </span>
                      <span
                        className={cn(
                          'text-[9px] font-bold px-2 py-0.5 rounded-full uppercase',
                          knowledge.googleSearchReady && knowledge.googleSearchEnabled !== false
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-slate-200 text-slate-600'
                        )}
                      >
                        {knowledge.googleSearchReady && knowledge.googleSearchEnabled !== false
                          ? 'Google Search Aktif'
                          : 'Google Search Nonaktif'}
                      </span>
                    </h5>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      <strong>{knowledge.totalDocuments}</strong> dokumen terindeks (
                      <strong>{knowledge.customMateriCount ?? 0}</strong> materi khusus,{' '}
                      <strong>{knowledge.materiCount ?? 0}</strong> manajemen materi,{' '}
                      <strong>{knowledge.articleCount ?? 0}</strong> artikel) &bull;{' '}
                      <strong>{knowledge.totalChunks}</strong> potongan pengetahuan
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSyncIndex}
                  disabled={syncing}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                  {syncing ? 'Menyinkronkan...' : 'Sinkronkan Indeks Materi'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {Object.entries(knowledge.categoryCounts || {}).map(([cat, count]) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-teal-200/70 text-[10px] font-semibold text-slate-700"
                  >
                    <span>{CATEGORY_LABELS[cat] || cat}:</span>
                    <strong className="text-teal-700">{count}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Identity & Welcome Copy */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">
                Nama Asisten AI
              </label>
              <input
                type="text"
                value={settings.assistantName}
                onChange={(e) => setSettings({ ...settings, assistantName: e.target.value })}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">
                Subjudul Asisten
              </label>
              <input
                type="text"
                value={settings.assistantSubtitle}
                onChange={(e) => setSettings({ ...settings, assistantSubtitle: e.target.value })}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">
                Pesan Pembuka (Welcome Message)
              </label>
              <textarea
                rows={2}
                value={settings.welcomeMessage}
                onChange={(e) => setSettings({ ...settings, welcomeMessage: e.target.value })}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 leading-relaxed"
              />
            </div>
          </div>

          {/* Model & Guardrails */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">
                Model Gemini
              </label>
              <select
                value={settings.model}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    model: e.target.value as GptAdminSettingsData['model']
                  })
                }
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800"
              >
                <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Cepat &amp; Cerdas)</option>
                <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Ringan &amp; Cepat)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">
                Kedalaman Penalaran
              </label>
              <select
                value={settings.thinkingLevel}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    thinkingLevel: e.target.value as 'LOW' | 'MEDIUM'
                  })
                }
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800"
              >
                <option value="LOW">LOW (Respons Cepat)</option>
                <option value="MEDIUM">MEDIUM (Analisis Mendalam)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">
                Konteks Materi / Tanya
              </label>
              <input
                type="number"
                min={3}
                max={12}
                value={settings.maxContextChunks}
                onChange={(e) =>
                  setSettings({ ...settings, maxContextChunks: Number(e.target.value) || 7 })
                }
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">
                Batas Tanya / Menit
              </label>
              <input
                type="number"
                min={3}
                max={60}
                value={settings.rateLimitMaxRequests}
                onChange={(e) =>
                  setSettings({ ...settings, rateLimitMaxRequests: Number(e.target.value) || 20 })
                }
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 bg-sky-50/60 border border-sky-200/80 rounded-2xl px-4 py-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Globe size={16} className="text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Pencarian Internet (Google Search Grounding)
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Saat aktif, GPT HW dapat mencari informasi tambahan atau berita terbaru dari internet (memprioritaskan situs resmi Muhammadiyah &amp; Hizbul Wathan) apabila materi internal SATU HW belum mencukupi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSettings({
                    ...settings,
                    enableGoogleSearch: settings.enableGoogleSearch === false
                  })
                }
                className={cn(
                  'px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0',
                  settings.enableGoogleSearch !== false
                    ? 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                    : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                )}
              >
                {settings.enableGoogleSearch !== false ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-teal-600 shrink-0" />
              Kunci API AI tersimpan aman di sisi server dan hak akses materi mengikuti role &amp; KTA anggota.
            </p>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer transition-all"
            >
              <Save size={14} />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan GPT HW'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
