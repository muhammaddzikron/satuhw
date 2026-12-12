import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  FileImage,
  FileText,
  Loader2,
  X
} from 'lucide-react';
import {
  downloadKegiatanPiagamPdf,
  downloadKegiatanPiagamPng,
  formatPiagamDateIndonesian,
  renderKegiatanPiagamToCanvas
} from '../../utils/kegiatanPiagamGenerator';

interface KegiatanPiagamModalProps {
  participantName: string;
  ktaNumber: string;
  initialNomorSurat: string;
  initialJenisKegiatan: string;
  initialTanggalKegiatan: string;
  initialTempatKegiatan: string;
  initialTemplateUrl?: string;
  readOnly?: boolean;
  onClose: () => void;
  showToast?: (type: 'success' | 'error', text: string) => void;
}

export const KegiatanPiagamModal: React.FC<KegiatanPiagamModalProps> = ({
  participantName,
  ktaNumber,
  initialNomorSurat,
  initialJenisKegiatan,
  initialTanggalKegiatan,
  initialTempatKegiatan,
  initialTemplateUrl = '',
  readOnly = false,
  onClose,
  showToast
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [nomorSurat, setNomorSurat] = useState(initialNomorSurat || '');
  const [namaLengkap, setNamaLengkap] = useState(participantName || '');
  const [jenisKegiatan, setJenisKegiatan] = useState(initialJenisKegiatan || '');
  const [tanggalKegiatan, setTanggalKegiatan] = useState(initialTanggalKegiatan || '');
  const [tempatKegiatan, setTempatKegiatan] = useState(initialTempatKegiatan || '');
  const [tanggalCetak, setTanggalCetak] = useState(todayIso);

  const [previewUrl, setPreviewUrl] = useState('');
  const [usedCustomTemplate, setUsedCustomTemplate] = useState(false);
  const [templateWarning, setTemplateWarning] = useState('');
  const [rendering, setRendering] = useState(false);
  const [downloading, setDownloading] = useState<'pdf' | 'png' | null>(null);

  useEffect(() => {
    let active = true;
    setRendering(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await renderKegiatanPiagamToCanvas({
          nomorSurat,
          namaLengkap,
          jenisKegiatan,
          tanggalKegiatan,
          tempatKegiatan,
          tanggalCetak,
          templateUrl: initialTemplateUrl
        });
        if (!active) return;
        setPreviewUrl(res.canvas.toDataURL('image/png'));
        setUsedCustomTemplate(res.usedCustomTemplate);
        setTemplateWarning(res.templateWarning || '');
      } catch {
        if (active) {
          setTemplateWarning('Gagal membuat pratinjau piagam.');
        }
      } finally {
        if (active) setRendering(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [nomorSurat, namaLengkap, jenisKegiatan, tanggalKegiatan, tempatKegiatan, tanggalCetak, initialTemplateUrl]);

  const handleDownload = async (format: 'pdf' | 'png') => {
    setDownloading(format);
    try {
      const payload = {
        nomorSurat,
        namaLengkap,
        jenisKegiatan,
        tanggalKegiatan,
        tempatKegiatan,
        tanggalCetak,
        templateUrl: initialTemplateUrl
      };
      if (format === 'pdf') {
        await downloadKegiatanPiagamPdf(payload);
      } else {
        await downloadKegiatanPiagamPng(payload);
      }
      showToast?.('success', `Piagam ${namaLengkap} berhasil diunduh (${format.toUpperCase()}).`);
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal mengunduh piagam.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center shrink-0">
              <Award size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-black text-base sm:text-lg truncate">
                Download Piagam Penghargaan
              </h3>
              <p className="text-xs text-emerald-100/90 truncate">
                {participantName} · KTA HW Jateng: <span className="font-mono font-bold">{ktaNumber}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-50/70">
          {/* Left: Editable fields */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
                  <CheckCircle2 size={15} />
                  Data Piagam Peserta
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {usedCustomTemplate ? 'Template Drive' : 'Template Bawaan'}
                </span>
              </div>

              {templateWarning && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed flex items-start gap-2">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>{templateWarning}</span>
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">1. Nomor Surat Piagam</label>
                  <input
                    type="text"
                    value={nomorSurat}
                    readOnly={readOnly}
                    onChange={(e) => { if (!readOnly) setNomorSurat(e.target.value); }}
                    placeholder="Contoh: 001/PIAGAM/KW.11/A/XII/2026"
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 font-medium ${readOnly ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none' : 'bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none'}`}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">2. Nama Lengkap Peserta</label>
                  <input
                    type="text"
                    value={namaLengkap}
                    readOnly={readOnly}
                    onChange={(e) => { if (!readOnly) setNamaLengkap(e.target.value); }}
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold ${readOnly ? 'bg-slate-100 text-slate-800 cursor-default focus:outline-none' : 'bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none'}`}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">3. Jenis Kegiatan</label>
                  <input
                    type="text"
                    value={jenisKegiatan}
                    readOnly={readOnly}
                    onChange={(e) => { if (!readOnly) setJenisKegiatan(e.target.value); }}
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 ${readOnly ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none' : 'bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none'}`}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">4. Tanggal Kegiatan</label>
                  <input
                    type="text"
                    value={tanggalKegiatan}
                    readOnly={readOnly}
                    onChange={(e) => { if (!readOnly) setTanggalKegiatan(e.target.value); }}
                    placeholder="Contoh: 12 Desember 2026"
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 ${readOnly ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none' : 'bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none'}`}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">5. Tempat Kegiatan</label>
                  <input
                    type="text"
                    value={tempatKegiatan}
                    readOnly={readOnly}
                    onChange={(e) => { if (!readOnly) setTempatKegiatan(e.target.value); }}
                    placeholder="Lokasi pelaksanaan kegiatan"
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 ${readOnly ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none' : 'bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none'}`}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    6. Tanggal Cetak / Download ({formatPiagamDateIndonesian(tanggalCetak)})
                  </label>
                  <input
                    type="date"
                    value={tanggalCetak}
                    readOnly={readOnly}
                    onChange={(e) => { if (!readOnly) setTanggalCetak(e.target.value); }}
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 ${readOnly ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none' : 'bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none'}`}
                  />
                </div>
              </div>

              <div className="pt-2 space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownload('pdf')}
                  disabled={downloading !== null}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {downloading === 'pdf' ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileText size={15} />
                  )}
                  <span>Download Piagam (PDF)</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownload('png')}
                  disabled={downloading !== null}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {downloading === 'png' ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileImage size={15} />
                  )}
                  <span>Download Piagam (PNG)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live preview */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Download size={14} className="text-emerald-700" />
                Pratinjau Piagam Penghargaan
              </span>
              {rendering && (
                <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <Loader2 size={12} className="animate-spin" /> Memperbarui pratinjau...
                </span>
              )}
            </div>
            <div className="w-full max-w-[460px] bg-white rounded-2xl border border-slate-200 shadow-lg p-2.5">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`Pratinjau Piagam ${namaLengkap}`}
                  className="w-full h-auto rounded-lg"
                />
              ) : (
                <div className="aspect-[1303/2000] w-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
                  <Loader2 size={24} className="animate-spin text-emerald-600" />
                  <span>Menyiapkan pratinjau piagam...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
