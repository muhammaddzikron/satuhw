import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import { Content } from '../../types';
import { sheetsService } from '../../services/sheetsService';
import {
  DEFAULT_RUNNING_TEXT,
  DEFAULT_RUNNING_TEXT_LABEL,
  parseRunningTextData,
  pickLatestSingletonContent,
} from '../../utils/contentUtils';

interface AdminRunningTextManagerProps {
  initialItem?: Content | null;
  onSaved?: (saved: Content) => void;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const AdminRunningTextManager: React.FC<AdminRunningTextManagerProps> = ({
  initialItem,
  onSaved,
  showToast,
}) => {
  const initialParsed = parseRunningTextData(initialItem);

  const [recordId, setRecordId] = useState<string>(initialParsed.id || 'running-text-1');
  const [text, setText] = useState<string>(initialParsed.text);
  const [label, setLabel] = useState<string>(initialParsed.label);
  const [active, setActive] = useState<boolean>(initialParsed.active);
  const [updatedAt, setUpdatedAt] = useState<string>(initialParsed.updatedAt);
  const [hasSavedRecord, setHasSavedRecord] = useState<boolean>(initialParsed.hasSavedRecord);

  const [loadingRemote, setLoadingRemote] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const applyRecord = useCallback((item: Content | null) => {
    const parsed = parseRunningTextData(item);
    setRecordId(parsed.id || 'running-text-1');
    setText(parsed.text);
    setLabel(parsed.label);
    setActive(parsed.active);
    setUpdatedAt(parsed.updatedAt);
    setHasSavedRecord(parsed.hasSavedRecord);
  }, []);

  const fetchFromSpreadsheet = useCallback(
    async (showFeedback = false) => {
      setLoadingRemote(true);
      try {
        const fresh = await sheetsService.getContents('running-text', true);
        const latest =
          pickLatestSingletonContent(fresh, 'running-text') ||
          (Array.isArray(fresh) && fresh.length > 0 ? fresh[0] : null);
        if (latest) {
          applyRecord(latest);
          onSaved?.(latest);
          if (showFeedback) {
            showToast('success', 'Data Running Text berhasil dimuat ulang dari Google Spreadsheet.');
          }
        } else if (showFeedback) {
          showToast('info', 'Belum ada data Running Text di Spreadsheet. Silakan simpan teks baru.');
        }
      } catch {
        if (showFeedback) {
          showToast('error', 'Gagal memuat data Running Text dari Google Spreadsheet.');
        }
      } finally {
        setLoadingRemote(false);
      }
    },
    [applyRecord, onSaved, showToast]
  );

  useEffect(() => {
    fetchFromSpreadsheet(false);
  }, [fetchFromSpreadsheet]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = text.trim();
    const cleanLabel = label.trim() || DEFAULT_RUNNING_TEXT_LABEL;

    if (active && !cleanText) {
      showToast('error', 'Teks pengumuman berjalan tidak boleh kosong jika status Aktif.');
      return;
    }

    setSaving(true);
    try {
      const targetId =
        recordId && !recordId.startsWith('init-') ? recordId : 'running-text-1';

      const payload: any = {
        id: targetId,
        section: 'running-text',
        type: 'single',
        field1: cleanText || DEFAULT_RUNNING_TEXT,
        field2: active ? 'aktif' : 'nonaktif',
        field3: cleanLabel,
        field4: '',
        field5: '',
        judul: 'Running Text',
        title: 'Running Text',
        updatedAt: new Date().toISOString(),
      };

      const res = await sheetsService.saveContent(payload);
      const confirmed: Content = (res?.content || payload) as Content;

      applyRecord(confirmed);
      onSaved?.(confirmed);

      if (res?.spreadsheetSynced) {
        // Pull authoritative row back from Spreadsheet to verify realtime persistence
        try {
          const verifiedList = await sheetsService.getContents('running-text', true);
          const verified = pickLatestSingletonContent(verifiedList, 'running-text');
          if (verified) {
            applyRecord(verified);
            onSaved?.(verified);
          }
        } catch {
          // Keep confirmed state
        }
        showToast(
          'success',
          'Running Text berhasil disimpan & tersinkron realtime ke Google Spreadsheet!'
        );
      } else if (sheetsService.isMockEnabled()) {
        showToast(
          'info',
          'Running Text tersimpan lokal. Pastikan URL Google Apps Script aktif di menu Pengaturan agar tersimpan ke Spreadsheet.'
        );
      } else {
        showToast(
          'error',
          `Running Text tersimpan lokal, tetapi gagal sinkron ke Spreadsheet: ${
            res?.syncError || 'Periksa koneksi atau deployment Apps Script.'
          }`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyimpan Running Text.');
    } finally {
      setSaving(false);
    }
  };

  const formattedUpdatedAt = updatedAt
    ? (() => {
        const d = new Date(updatedAt);
        if (Number.isNaN(d.getTime())) return updatedAt;
        return d.toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      })()
    : '';

  return (
    <div className="space-y-5">
      {/* Live Preview Bar matching Beranda Hero Strip */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 p-4 sm:p-5 text-white shadow-sm space-y-2.5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200">
            <Megaphone size={13} />
            <span>Pratinjau Teks Berjalan di Beranda</span>
          </span>
          <span className="text-emerald-100/80 font-medium">
            {active ? 'Status: Aktif tampil di Beranda' : 'Status: Nonaktif (Disembunyikan)'}
          </span>
        </div>

        <div className="pt-2.5 border-t border-white/15 flex items-center gap-2.5 text-xs text-white/95 overflow-hidden">
          <span className="font-semibold text-emerald-200 shrink-0">
            {label.trim() || DEFAULT_RUNNING_TEXT_LABEL}
          </span>
          <div className="flex-1 overflow-hidden">
            {active ? (
              <div className="animate-marquee text-white/95">
                <span className="pr-12">{text.trim() || DEFAULT_RUNNING_TEXT}</span>
                <span className="pr-12" aria-hidden="true">
                  {text.trim() || DEFAULT_RUNNING_TEXT}
                </span>
              </div>
            ) : (
              <span className="text-white/55 italic">
                Running text sedang dinonaktifkan dan tidak tampil di Beranda.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Realtime Spreadsheet Editor Form */}
      <form
        onSubmit={handleSave}
        className="bg-gray-50/90 p-5 sm:p-6 rounded-3xl border border-gray-200/80 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-display font-bold text-gray-900">
              Pengaturan Teks Pengumuman Berjalan
            </h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Perubahan akan langsung tersimpan ke sheet <strong>Contents</strong> (section{' '}
              <code className="text-[11px] bg-white px-1.5 py-0.5 rounded border border-gray-200">
                running-text
              </code>
              ) dan diperbarui realtime di Beranda.
            </p>
          </div>

          <button
            type="button"
            onClick={() => fetchFromSpreadsheet(true)}
            disabled={loadingRemote || saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw size={14} className={loadingRemote ? 'animate-spin' : ''} />
            <span>{loadingRemote ? 'Memuat...' : 'Muat Ulang'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-gray-700">
              Label Awalan
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Info:"
              maxLength={32}
              className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-gray-700">
              Status Tampil di Beranda
            </label>
            <select
              value={active ? 'aktif' : 'nonaktif'}
              onChange={(e) => setActive(e.target.value === 'aktif')}
              className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 focus:outline-none focus:border-emerald-600"
            >
              <option value="aktif">Aktif — Tampil di Beranda</option>
              <option value="nonaktif">Nonaktif — Sembunyikan di Beranda</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-bold text-gray-700">
              Isi Teks Pengumuman Berjalan <span className="text-rose-500">*</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setText(DEFAULT_RUNNING_TEXT);
                setLabel(DEFAULT_RUNNING_TEXT_LABEL);
                setActive(true);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Gunakan Teks Default</span>
            </button>
          </div>

          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Masukkan teks pengumuman yang akan berjalan di bagian atas Beranda..."
            className="w-full px-4 py-3 bg-white border border-gray-200 rounded-2xl text-xs sm:text-sm text-gray-800 leading-relaxed focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
            <span>
              Tips: Pisahkan beberapa pengumuman dengan tanda <strong className="text-gray-700">|</strong> atau <strong className="text-gray-700">&bull;</strong> agar nyaman dibaca saat berjalan.
            </span>
            <span className="font-mono tabular-nums">{text.trim().length} karakter</span>
          </div>
        </div>

        <div className="pt-3 border-t border-gray-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-600">
            <CheckCircle2
              size={15}
              className={hasSavedRecord ? 'text-emerald-600 shrink-0' : 'text-amber-500 shrink-0'}
            />
            <span>
              {hasSavedRecord
                ? formattedUpdatedAt
                  ? `Tersimpan di Spreadsheet · Diperbarui ${formattedUpdatedAt}`
                  : 'Tersimpan di Google Spreadsheet'
                : 'Belum tersimpan di Spreadsheet — klik Simpan untuk mengaktifkan sinkronisasi'}
            </span>
          </div>

          <button
            type="submit"
            disabled={saving || loadingRemote}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{saving ? 'Menyimpan ke Spreadsheet...' : 'Simpan ke Spreadsheet'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
