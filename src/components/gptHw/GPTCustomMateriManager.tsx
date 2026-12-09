import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  Database,
  Edit3,
  ExternalLink,
  FileText,
  Layers,
  Link as LinkIcon,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { sheetsService } from '../../services/sheetsService';
import { gptConversationService } from '../../services/gptHw/gptConversationService';
import { GPTKnowledgeService } from '../../services/gptHw/gptKnowledgeService';
import {
  GptCustomMateriItem,
  GptKnowledgeStatusData
} from '../../services/gptHw/types';
import { GPTAdminSettings } from './GPTAdminSettings';
import { isSafeHttpUrl } from '../../utils/articleUtils';
import { cn } from '../../lib/utils';

const CATEGORY_OPTIONS = [
  { id: 'umum', label: 'Umum (Semua Anggota)' },
  { id: 'umum_pandu', label: 'Umum Pandu (Pemilik KTA)' },
  { id: 'jati1', label: 'Jaya Melati 1 (Jati 1)' },
  { id: 'jati2', label: 'Jaya Melati 2 (Jati 2)' },
  { id: 'jari1', label: 'Jaya Matahari 1 (Jari 1)' },
  { id: 'jari2', label: 'Jaya Matahari 2 (Jari 2)' },
  { id: 'jawi', label: 'Jaya Pertiwi (Jawi)' },
  { id: 'sugli', label: 'Dewan Sugli' },
  { id: 'kwarda', label: 'Kwarda / PTMA' }
];

const CATEGORY_BADGE_MAP: Record<string, string> = {
  umum: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  umum_pandu: 'bg-teal-50 text-teal-700 border-teal-200',
  jati1: 'bg-sky-50 text-sky-700 border-sky-200',
  jati2: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  jari1: 'bg-amber-50 text-amber-800 border-amber-200',
  jari2: 'bg-orange-50 text-orange-800 border-orange-200',
  jawi: 'bg-rose-50 text-rose-700 border-rose-200',
  sugli: 'bg-purple-50 text-purple-700 border-purple-200',
  kwarda: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  ptma: 'bg-cyan-50 text-cyan-700 border-cyan-200'
};

interface GPTCustomMateriManagerProps {
  isSuperAdmin?: boolean;
  materiList?: any[];
  onNavigateToMateri?: () => void;
}

function getCategoryLabel(id: string): string {
  return CATEGORY_OPTIONS.find((c) => c.id === id)?.label || id.toUpperCase();
}

function readLocalCustomCache(): GptCustomMateriItem[] {
  try {
    const raw = localStorage.getItem('hw_gpt_custom_materi');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCustomCache(items: GptCustomMateriItem[]) {
  try {
    localStorage.setItem('hw_gpt_custom_materi', JSON.stringify(items));
  } catch {
    // ignore quota issues
  }
}

export const GPTCustomMateriManager: React.FC<GPTCustomMateriManagerProps> = ({
  isSuperAdmin = false,
  materiList = [],
  onNavigateToMateri
}) => {
  const { user, token } = useAuthStore();

  const [subTab, setSubTab] = useState<'materi_khusus' | 'pengaturan'>('materi_khusus');
  const [items, setItems] = useState<GptCustomMateriItem[]>([]);
  const [knowledge, setKnowledge] = useState<GptKnowledgeStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState('semua');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formJudul, setFormJudul] = useState('');
  const [formKategori, setFormKategori] = useState('umum');
  const [formPemateri, setFormPemateri] = useState('');
  const [formReferensiUrl, setFormReferensiUrl] = useState('');
  const [formKonten, setFormKonten] = useState('');
  const [formActive, setFormActive] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      sheetsService.updateApiUrlFromStorage();

      // 1. Always load directly from Google Spreadsheet (section: gpt_khusus) + local cache first
      const [sheetContents, serverItems, syncRes] = await Promise.all([
        sheetsService.getContents('gpt_khusus').catch(() => []),
        (async () => {
          try {
            if (!gptConversationService.hasSessionForUser(user.id, user.email)) {
              await gptConversationService.initSession(user, token);
            }
            return await gptConversationService.listCustomMateri();
          } catch {
            return [] as GptCustomMateriItem[];
          }
        })(),
        GPTKnowledgeService.syncKnowledgeIndex(user, token).catch(() => null)
      ]);

      let deletedIds: string[] = [];
      try {
        const rawSettings = localStorage.getItem('hw_settings');
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (Array.isArray(parsed?.deletedContentIds)) {
            deletedIds = parsed.deletedContentIds.map(String);
          }
        }
      } catch {}
      const deletedSet = new Set(deletedIds);

      const sheetMapped: GptCustomMateriItem[] = (Array.isArray(sheetContents) ? sheetContents : [])
        .filter((c: any) => c && (c.field1 || c.judul) && (c.field2 || c.konten))
        .map((c: any) => ({
          id: String(c.id),
          judul: String(c.field1 || c.judul),
          konten: String(c.field2 || c.konten),
          kategori: String(c.field3 || c.kategori || 'umum'),
          pemateri: String(c.field4 || c.pemateri || '') || undefined,
          referensiUrl: String(c.field5 || c.referensiUrl || '') || undefined,
          active: String(c.field6 || c.status || 'active').toLowerCase() !== 'inactive',
          createdAt: String(c.createdAt || new Date().toISOString()),
          updatedAt: String(c.updatedAt || new Date().toISOString())
        }));

      const localCached = readLocalCustomCache();
      const mergedMap = new Map<string, GptCustomMateriItem>();
      const upsertNewest = (item: GptCustomMateriItem) => {
        if (!item?.id || !item?.judul || !item?.konten || deletedSet.has(item.id)) return;
        const prev = mergedMap.get(item.id);
        if (!prev) {
          mergedMap.set(item.id, item);
          return;
        }
        const prevTs = prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
        const nextTs = item.updatedAt ? new Date(item.updatedAt).getTime() : 0;
        if (nextTs >= prevTs) {
          mergedMap.set(item.id, item);
        }
      };

      [...localCached, ...serverItems, ...sheetMapped].forEach(upsertNewest);

      const merged = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      setItems(merged);
      writeLocalCustomCache(merged);

      if (syncRes?.knowledge) {
        setKnowledge(syncRes.knowledge);
      }
      setFeedback(null);
    } catch (err: any) {
      setItems(readLocalCustomCache());
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal memuat daftar materi khusus GPT HW.'
      });
    } finally {
      setLoading(false);
    }
  }, [user, token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setFormJudul('');
    setFormKategori('umum');
    setFormPemateri('');
    setFormReferensiUrl('');
    setFormKonten('');
    setFormActive(true);
  };

  const openCreateForm = () => {
    resetForm();
    setIsFormOpen(true);
    setFeedback(null);
  };

  const openEditForm = (item: GptCustomMateriItem) => {
    setEditingId(item.id);
    setFormJudul(item.judul);
    setFormKategori(item.kategori || 'umum');
    setFormPemateri(item.pemateri || '');
    setFormReferensiUrl(item.referensiUrl || '');
    setFormKonten(item.konten);
    setFormActive(item.active !== false);
    setIsFormOpen(true);
    setFeedback(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;

    const judul = formJudul.trim();
    const konten = formKonten.trim();
    const refUrl = formReferensiUrl.trim();
    const pemateriClean = formPemateri.trim();

    if (!judul || !konten) {
      setFeedback({ type: 'error', text: 'Judul dan isi materi khusus wajib diisi.' });
      return;
    }

    if (refUrl) {
      try {
        const parsed = new URL(refUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setFeedback({ type: 'error', text: 'Tautan referensi harus menggunakan http:// atau https://.' });
          return;
        }
      } catch {
        setFeedback({ type: 'error', text: 'Format tautan referensi tidak valid.' });
        return;
      }
    }

    setSaving(true);
    setFeedback(null);
    try {
      const nowIso = new Date().toISOString();
      const existingItem = editingId ? items.find((it) => it.id === editingId) : undefined;
      const itemId = editingId || `gptk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const localSavedItem: GptCustomMateriItem = {
        id: itemId,
        judul,
        konten,
        kategori: formKategori,
        pemateri: pemateriClean || undefined,
        referensiUrl: refUrl || undefined,
        active: formActive,
        createdAt: existingItem?.createdAt || nowIso,
        updatedAt: nowIso
      };

      // 1. Save directly in real time to Google Spreadsheet (Contents sheet, section: gpt_khusus)
      const sheetRes = await sheetsService.saveContent({
        id: localSavedItem.id,
        section: 'gpt_khusus',
        type: 'article',
        field1: localSavedItem.judul,
        field2: localSavedItem.konten,
        field3: localSavedItem.kategori,
        field4: localSavedItem.pemateri || '',
        field5: localSavedItem.referensiUrl || '',
        field6: localSavedItem.active ? 'active' : 'inactive',
        updatedAt: localSavedItem.updatedAt
      });

      const spreadsheetSynced = Boolean(sheetRes?.spreadsheetSynced);

      // 2. Sync to GPT HW backend API cleanly (non-fatal if backend is still warming up)
      let syncedKnowledge = knowledge;
      let aiServerSynced = false;
      try {
        if (!gptConversationService.hasSessionForUser(user.id, user.email)) {
          await gptConversationService.initSession(user, token);
        }
        const serverRes = await gptConversationService.saveCustomMateri({
          id: localSavedItem.id,
          judul: localSavedItem.judul,
          konten: localSavedItem.konten,
          kategori: localSavedItem.kategori,
          pemateri: localSavedItem.pemateri,
          referensiUrl: localSavedItem.referensiUrl,
          active: localSavedItem.active
        });
        if (serverRes?.knowledge) syncedKnowledge = serverRes.knowledge;
        aiServerSynced = true;
      } catch {
        // Fallback: spreadsheet & local cache remain saved; next sync picks it up automatically
      }

      const nextList = editingId
        ? items.map((it) => (it.id === localSavedItem.id ? localSavedItem : it))
        : [localSavedItem, ...items.filter((it) => it.id !== localSavedItem.id)];
      setItems(nextList);
      writeLocalCustomCache(nextList);
      if (syncedKnowledge) setKnowledge(syncedKnowledge);

      window.dispatchEvent(new Event('gpt_hw_settings_updated'));
      setIsFormOpen(false);
      resetForm();

      const syncSummary = spreadsheetSynced
        ? aiServerSynced
          ? 'Tersimpan real-time ke Google Spreadsheet & langsung aktif dibaca GPT HW.'
          : 'Tersimpan real-time ke Google Spreadsheet.'
        : 'Tersimpan di cache aplikasi (periksa URL Google Apps Script di Pengaturan jika ingin sinkronisasi Spreadsheet).';

      setFeedback({
        type: 'success',
        text: editingId
          ? `Materi khusus "${localSavedItem.judul}" berhasil diperbarui. ${syncSummary}`
          : `Materi khusus "${localSavedItem.judul}" berhasil ditambahkan. ${syncSummary}`
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal menyimpan materi khusus GPT HW.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: GptCustomMateriItem) => {
    if (!user) return;
    try {
      const nextActive = !item.active;
      const nowIso = new Date().toISOString();
      const updatedItem: GptCustomMateriItem = {
        ...item,
        active: nextActive,
        updatedAt: nowIso
      };

      await sheetsService.saveContent({
        id: updatedItem.id,
        section: 'gpt_khusus',
        type: 'article',
        field1: updatedItem.judul,
        field2: updatedItem.konten,
        field3: updatedItem.kategori,
        field4: updatedItem.pemateri || '',
        field5: updatedItem.referensiUrl || '',
        field6: updatedItem.active ? 'active' : 'inactive',
        updatedAt: updatedItem.updatedAt
      });

      const nextList = items.map((it) => (it.id === updatedItem.id ? updatedItem : it));
      setItems(nextList);
      writeLocalCustomCache(nextList);

      try {
        if (!gptConversationService.hasSessionForUser(user.id, user.email)) {
          await gptConversationService.initSession(user, token);
        }
        const res = await gptConversationService.saveCustomMateri({
          id: updatedItem.id,
          judul: updatedItem.judul,
          konten: updatedItem.konten,
          kategori: updatedItem.kategori,
          pemateri: updatedItem.pemateri,
          referensiUrl: updatedItem.referensiUrl,
          active: updatedItem.active
        });
        if (res.knowledge) setKnowledge(res.knowledge);
      } catch {
        // non-blocking
      }

      window.dispatchEvent(new Event('gpt_hw_settings_updated'));
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal mengubah status materi khusus.' });
    }
  };

  const handleDelete = async (id: string) => {
    if (!user || deletingId) return;
    setDeletingId(id);
    setFeedback(null);
    try {
      const sheetRes = await sheetsService.deleteContent(id, { section: 'gpt_khusus' });

      const nextList = items.filter((it) => it.id !== id);
      setItems(nextList);
      writeLocalCustomCache(nextList);
      setConfirmDeleteId(null);

      try {
        if (!gptConversationService.hasSessionForUser(user.id, user.email)) {
          await gptConversationService.initSession(user, token);
        }
        const res = await gptConversationService.deleteCustomMateri(id);
        if (res.knowledge) setKnowledge(res.knowledge);
      } catch {
        // non-blocking
      }

      window.dispatchEvent(new Event('gpt_hw_settings_updated'));
      setFeedback({
        type: 'success',
        text: sheetRes?.spreadsheetSynced
          ? 'Materi khusus GPT HW berhasil dihapus dari Google Spreadsheet.'
          : 'Materi khusus GPT HW berhasil dihapus.'
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal menghapus materi khusus.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleSyncAll = async () => {
    if (!user || syncing) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await GPTKnowledgeService.syncKnowledgeIndex(user, token);
      if (res?.knowledge) {
        setKnowledge(res.knowledge);
        window.dispatchEvent(new Event('gpt_hw_settings_updated'));
        setFeedback({
          type: 'success',
          text: `Sinkronisasi berhasil: ${res.knowledge.totalDocuments} total dokumen (${res.knowledge.customMateriCount || 0} materi khusus GPT HW & link Manajemen Materi) siap dibaca AI.`
        });
      } else {
        throw new Error('Sinkronisasi tidak mengembalikan status terbaru.');
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal menyinkronkan indeks GPT HW.' });
    } finally {
      setSyncing(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterCat !== 'semua' && item.kategori !== filterCat) return false;
      if (!q) return true;
      return (
        item.judul.toLowerCase().includes(q) ||
        item.konten.toLowerCase().includes(q) ||
        (item.pemateri || '').toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, filterCat]);

  const materiWithLinks = useMemo(() => {
    return (Array.isArray(materiList) ? materiList : []).filter(
      (m) => m && (m.driveUrl || m.linkExternal)
    );
  }, [materiList]);

  const activeCustomCount = items.filter((it) => it.active !== false).length;

  return (
    <div className="p-5 sm:p-8 space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-sky-700 rounded-3xl p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold uppercase tracking-wider">
              <Bot size={13} />
              Pusat Pengetahuan GPT HW
            </div>
            <h3 className="text-lg sm:text-xl font-display font-black tracking-tight">
              Manajemen Pengetahuan &amp; Materi Khusus GPT HW
            </h3>
            <p className="text-xs text-sky-50/95 max-w-2xl leading-relaxed">
              Tambahkan materi khusus yang berisi uraian, pedoman, atau tanya-jawab untuk dibaca secara khusus dan diprioritaskan oleh GPT HW. Untuk materi lain di tab <strong>Materi</strong>, GPT HW membaca informasi dasarnya dan menyarankan link materinya kepada anggota.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSyncAll}
              disabled={syncing}
              className="px-3.5 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Menyinkronkan...' : 'Sinkronkan Indeks'}
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="px-4 py-2.5 rounded-2xl bg-white text-teal-800 hover:bg-emerald-50 text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Plus size={15} />
              Tambah Materi Khusus
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Tabs for Materi Khusus vs Pengaturan AI (Superadmin) */}
      {isSuperAdmin && (
        <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
          <button
            type="button"
            onClick={() => setSubTab('materi_khusus')}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer',
              subTab === 'materi_khusus'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            )}
          >
            <FileText size={14} />
            Materi Khusus GPT HW ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pengaturan')}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer',
              subTab === 'pengaturan'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            )}
          >
            <Settings size={14} />
            Pengaturan &amp; Statistik AI
          </button>
        </div>
      )}

      {subTab === 'pengaturan' && isSuperAdmin ? (
        <GPTAdminSettings />
      ) : (
        <div className="space-y-6">
          {feedback && (
            <div
              className={cn(
                'p-3.5 rounded-2xl border flex items-start justify-between gap-3 text-xs font-semibold',
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              )}
            >
              <div className="flex items-start gap-2.5">
                {feedback.type === 'success' ? (
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-current opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* KPI Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Sparkles size={18} />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-emerald-700">Materi Khusus GPT HW</p>
                <p className="text-xl font-black text-emerald-950">
                  {activeCustomCount}{' '}
                  <span className="text-xs font-semibold text-emerald-700">Aktif ({items.length} total)</span>
                </p>
              </div>
            </div>

            <div className="bg-sky-50/70 border border-sky-200/80 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                <LinkIcon size={18} />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-sky-700">Link Manajemen Materi</p>
                <p className="text-xl font-black text-sky-950">
                  {materiWithLinks.length}{' '}
                  <span className="text-xs font-semibold text-sky-700">Tautan disarankan AI</span>
                </p>
              </div>
            </div>

            <div className="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Database size={18} />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-teal-700">Total Indeks GPT HW</p>
                <p className="text-xl font-black text-teal-950">
                  {knowledge?.totalDocuments ?? '-'}{' '}
                  <span className="text-xs font-semibold text-teal-700">
                    Dokumen ({knowledge?.totalChunks ?? 0} blok)
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Add / Edit Form */}
          {isFormOpen && (
            <form
              onSubmit={handleSave}
              className="bg-slate-50/90 border border-teal-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-teal-100">
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Bot size={17} className="text-teal-600" />
                  {editingId ? 'Edit Materi Khusus GPT HW' : 'Tambah Materi Khusus GPT HW Baru'}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    resetForm();
                  }}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-600 ml-1">
                    Judul Materi Khusus *
                  </label>
                  <input
                    type="text"
                    required
                    value={formJudul}
                    onChange={(e) => setFormJudul(e.target.value)}
                    placeholder="Contoh: Panduan Lengkap Janji & Undang-Undang Pandu HW"
                    className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-600 ml-1">
                    Hak Akses Kategori Materi *
                  </label>
                  <select
                    value={formKategori}
                    onChange={(e) => setFormKategori(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-600 ml-1">
                    Penyusun / Pemateri (Opsional)
                  </label>
                  <input
                    type="text"
                    value={formPemateri}
                    onChange={(e) => setFormPemateri(e.target.value)}
                    placeholder="Contoh: Bidang Diklat Kwarwil HW Jateng"
                    className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-600 ml-1">
                    Tautan Referensi / Berkas Tambahan (Opsional)
                  </label>
                  <input
                    type="url"
                    value={formReferensiUrl}
                    onChange={(e) => setFormReferensiUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none"
                  />
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-600 ml-1">
                      Isi Lengkap Materi Khusus (Dibaca Secara Khusus oleh GPT HW) *
                    </label>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {formKonten.length.toLocaleString('id-ID')} / 30.000 karakter
                    </span>
                  </div>
                  <textarea
                    required
                    rows={8}
                    maxLength={30000}
                    value={formKonten}
                    onChange={(e) => setFormKonten(e.target.value)}
                    placeholder="Masukkan teks lengkap materi, poin penting, definisi, aturan kepanduan, sejarah, silabus, atau rangkuman modul agar GPT HW dapat membaca dan menjawab pertanyaan secara akurat berdasarkan naskah ini..."
                    className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-xs leading-relaxed text-slate-800 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                  />
                  Aktifkan materi ini untuk dibaca GPT HW
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFormOpen(false);
                      resetForm();
                    }}
                    className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Save size={14} />
                    {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Materi Khusus'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Search & Category Filter */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, isi materi khusus, atau penyusun..."
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-2.5 pl-10 pr-8 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-gray-700 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none cursor-pointer"
            >
              <option value="semua">Semua Kategori</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Custom Materials List */}
          {loading ? (
            <div className="py-12 text-center space-y-2 bg-gray-50/50 rounded-3xl border border-gray-100">
              <div className="w-7 h-7 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-gray-500 font-medium">Memuat materi khusus GPT HW...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-3 bg-gray-50/60 rounded-3xl border border-dashed border-gray-200">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto border border-teal-100">
                <Bot size={26} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-gray-800">
                  {items.length === 0
                    ? 'Belum Ada Materi Khusus GPT HW'
                    : 'Tidak Ada Materi Khusus yang Cocok'}
                </h4>
                <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                  {items.length === 0
                    ? 'Klik "Tambah Materi Khusus" untuk memasukkan teks materi, pedoman, atau rangkuman yang akan dibaca secara khusus oleh GPT HW.'
                    : 'Ubah kata kunci pencarian atau pilih kategori lain.'}
                </p>
              </div>
              {items.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 cursor-pointer"
                >
                  <Plus size={14} />
                  Tambah Materi Khusus Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((item) => {
                const badgeCls =
                  CATEGORY_BADGE_MAP[item.kategori] || 'bg-slate-50 text-slate-700 border-slate-200';
                const isConfirming = confirmDeleteId === item.id;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'p-5 rounded-3xl border transition-all flex flex-col justify-between gap-3 bg-white shadow-2xs',
                      item.active !== false
                        ? 'border-gray-200/90 hover:border-teal-300'
                        : 'border-gray-200 opacity-70 bg-gray-50/60'
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'px-2.5 py-0.5 rounded-lg border text-[10px] font-bold',
                              badgeCls
                            )}
                          >
                            {getCategoryLabel(item.kategori)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            className={cn(
                              'px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-colors',
                              item.active !== false
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                            )}
                            title="Klik untuk aktif/nonaktifkan"
                          >
                            {item.active !== false ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            title="Edit Materi Khusus"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer"
                          >
                            <Edit3 size={15} />
                          </button>
                          {!isConfirming ? (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Hapus Materi Khusus"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 size={15} />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => handleDelete(item.id)}
                                className="text-[10px] font-black text-rose-700 hover:underline cursor-pointer"
                              >
                                {deletingId === item.id ? '...' : 'Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[10px] font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                        {item.judul}
                      </h4>

                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3 whitespace-pre-line">
                        {item.konten}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                      <div className="flex items-center gap-2">
                        <span>{item.konten.length.toLocaleString('id-ID')} karakter</span>
                        {item.pemateri && <span>&bull; {item.pemateri}</span>}
                      </div>
                      {item.referensiUrl && isSafeHttpUrl(item.referensiUrl) && (
                        <a
                          href={item.referensiUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-700 font-bold hover:underline"
                        >
                          Referensi
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Reference section showing existing Manajemen Materi links */}
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-3xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <Layers size={17} />
                </div>
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    Link Materi dari Menu Manajemen Materi ({materiWithLinks.length} tautan aktif)
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Selain membaca materi khusus di atas, GPT HW otomatis membaca judul &amp; deskripsi dari menu <strong>Materi</strong> serta menyarankan tautan Google Drive / Link Eksternalnya kepada anggota.
                  </p>
                </div>
              </div>
              {onNavigateToMateri && (
                <button
                  type="button"
                  onClick={onNavigateToMateri}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-teal-400 hover:text-teal-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen size={14} />
                  Kelola Menu Materi
                </button>
              )}
            </div>

            {materiWithLinks.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                {materiWithLinks.slice(0, 6).map((m: any) => {
                  const linkTarget = String(m.driveUrl || m.linkExternal || '').trim();
                  const safeLink = isSafeHttpUrl(linkTarget);
                  return (
                    <div
                      key={m.id || m.judul}
                      className="bg-white border border-slate-200/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-800 truncate">{m.judul}</p>
                        <p className="text-[10px] text-slate-500 uppercase truncate">
                          {m.kategori || 'umum'}
                        </p>
                      </div>
                      {safeLink && (
                        <a
                          href={linkTarget}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-sky-700 bg-sky-50 hover:bg-sky-100 shrink-0"
                          title="Buka link materi"
                        >
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
