import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileImage,
  FileText,
  Loader2
} from 'lucide-react';
import {
  PelatihanPiagamData,
  downloadPelatihanPiagamPdf,
  downloadPelatihanPiagamPng,
  renderPelatihanPiagamToCanvas
} from '../../utils/pelatihanPiagamGenerator';
import { formatPiagamDateIndonesian } from '../../utils/kegiatanPiagamGenerator';

interface PelatihanPiagamViewProps {
  initialData: PelatihanPiagamData;
  editable?: boolean;
  compact?: boolean;
  showToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const PelatihanPiagamView: React.FC<PelatihanPiagamViewProps> = ({
  initialData,
  editable = false,
  compact = false,
  showToast
}) => {
  const [nomorSurat, setNomorSurat] = useState(initialData.nomorSurat || '');
  const [namaPeserta, setNamaPeserta] = useState(
    String(initialData.namaPeserta || '').toUpperCase()
  );
  const [penyelenggaraPelatihan, setPenyelenggaraPelatihan] = useState(
    initialData.penyelenggaraPelatihan || ''
  );
  const [tanggalDanTempat, setTanggalDanTempat] = useState(
    initialData.tanggalDanTempat || ''
  );
  const [tanggalCetak, setTanggalCetak] = useState(
    initialData.tanggalCetak || new Date().toISOString().slice(0, 10)
  );

  const [previewUrl, setPreviewUrl] = useState('');
  const [usedCustomTemplate, setUsedCustomTemplate] = useState(false);
  const [templateWarning, setTemplateWarning] = useState('');
  const [rendering, setRendering] = useState(false);
  const [downloading, setDownloading] = useState<'pdf' | 'png' | null>(null);

  // Sync if participant or program metadata updates externally
  useEffect(() => {
    setNomorSurat(initialData.nomorSurat || '');
    setNamaPeserta(String(initialData.namaPeserta || '').toUpperCase());
    setPenyelenggaraPelatihan(initialData.penyelenggaraPelatihan || '');
    setTanggalDanTempat(initialData.tanggalDanTempat || '');
    setTanggalCetak(initialData.tanggalCetak || new Date().toISOString().slice(0, 10));
  }, [
    initialData.nomorSurat,
    initialData.namaPeserta,
    initialData.penyelenggaraPelatihan,
    initialData.tanggalDanTempat,
    initialData.tanggalCetak,
    initialData.templateUrl
  ]);

  useEffect(() => {
    let active = true;
    setRendering(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await renderPelatihanPiagamToCanvas({
          nomorSurat,
          namaPeserta: namaPeserta.toUpperCase(),
          penyelenggaraPelatihan,
          tanggalDanTempat,
          tanggalCetak,
          templateUrl: initialData.templateUrl
        });
        if (!active) return;
        setPreviewUrl(res.canvas.toDataURL('image/png'));
        setUsedCustomTemplate(res.usedCustomTemplate);
        setTemplateWarning(res.templateWarning || '');
      } catch {
        if (active) {
          setTemplateWarning('Gagal menyiapkan pratinjau piagam pelatihan.');
        }
      } finally {
        if (active) setRendering(false);
      }
    }, 160);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    nomorSurat,
    namaPeserta,
    penyelenggaraPelatihan,
    tanggalDanTempat,
    tanggalCetak,
    initialData.templateUrl
  ]);

  const handleDownload = async (format: 'pdf' | 'png') => {
    setDownloading(format);
    try {
      const payload: PelatihanPiagamData = {
        nomorSurat,
        namaPeserta: namaPeserta.toUpperCase(),
        penyelenggaraPelatihan,
        tanggalDanTempat,
        tanggalCetak,
        templateUrl: initialData.templateUrl
      };
      if (format === 'pdf') {
        await downloadPelatihanPiagamPdf(payload);
      } else {
        await downloadPelatihanPiagamPng(payload);
      }
      showToast?.(
        'success',
        `Piagam ${namaPeserta.toUpperCase()} berhasil diunduh (${format.toUpperCase()}).`
      );
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal mengunduh piagam pelatihan.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-12' : 'xl:grid-cols-12'} gap-5 items-start text-left`}>
      {/* Kolom Isian 5 Posisi Piagam */}
      <div className={`${compact ? 'lg:col-span-5' : 'xl:col-span-4'} space-y-3`}>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
              <CheckCircle2 size={15} />
              Isian Data Piagam Pelatihan
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
              {usedCustomTemplate ? 'Template Kustom' : 'Master Template Resmi'}
            </span>
          </div>

          {!nomorSurat.trim() && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600" />
              <span>
                Nomor surat piagam belum diisi di <strong>Manajemen Pelatihan → Edit Program Pelatihan</strong>.
                {editable ? ' Anda dapat mengisinya sementara di kolom di bawah ini.' : ''}
              </span>
            </div>
          )}

          {templateWarning && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600" />
              <span>{templateWarning}</span>
            </div>
          )}

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block font-bold text-slate-600 mb-1">
                1. Nomor Surat Piagam
              </label>
              <input
                type="text"
                value={nomorSurat}
                readOnly={!editable}
                onChange={(e) => {
                  if (editable) setNomorSurat(e.target.value);
                }}
                placeholder="Diinput dari Manajemen Pelatihan"
                className={`w-full px-3 py-2 rounded-xl border border-slate-200 font-medium ${
                  !editable
                    ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none'
                    : 'bg-slate-50 text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none'
                }`}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-1">
                2. Nama Peserta Pelatihan (CAPSLOCK)
              </label>
              <input
                type="text"
                value={namaPeserta}
                readOnly={!editable}
                onChange={(e) => {
                  if (editable) setNamaPeserta(e.target.value.toUpperCase());
                }}
                placeholder="NAMA LENGKAP PESERTA"
                className={`w-full px-3 py-2 rounded-xl border border-slate-200 font-bold uppercase tracking-wide ${
                  !editable
                    ? 'bg-slate-100 text-slate-900 cursor-default focus:outline-none'
                    : 'bg-slate-50 text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none'
                }`}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-1">
                3. Penyelenggara Pelatihan
              </label>
              <input
                type="text"
                value={penyelenggaraPelatihan}
                readOnly={!editable}
                onChange={(e) => {
                  if (editable) setPenyelenggaraPelatihan(e.target.value);
                }}
                placeholder="Contoh: Kwartir Daerah Hizbul Wathan Kota Semarang"
                className={`w-full px-3 py-2 rounded-xl border border-slate-200 ${
                  !editable
                    ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none'
                    : 'bg-slate-50 text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none'
                }`}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-1">
                4. Tanggal dan Tempat Pelatihan
              </label>
              <input
                type="text"
                value={tanggalDanTempat}
                readOnly={!editable}
                onChange={(e) => {
                  if (editable) setTanggalDanTempat(e.target.value);
                }}
                placeholder="Contoh: 22–23 Agustus 2026 di Pusdiklat Delingan"
                className={`w-full px-3 py-2 rounded-xl border border-slate-200 ${
                  !editable
                    ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none'
                    : 'bg-slate-50 text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none'
                }`}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-1">
                5. Tanggal Cetak ({formatPiagamDateIndonesian(tanggalCetak)})
              </label>
              <input
                type="date"
                value={tanggalCetak}
                readOnly={!editable}
                onChange={(e) => {
                  if (editable) setTanggalCetak(e.target.value);
                }}
                className={`w-full px-3 py-2 rounded-xl border border-slate-200 ${
                  !editable
                    ? 'bg-slate-100 text-slate-700 cursor-default focus:outline-none'
                    : 'bg-slate-50 text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none'
                }`}
              />
            </div>
          </div>

          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleDownload('pdf')}
              disabled={downloading !== null}
              className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {downloading === 'pdf' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileText size={14} />
              )}
              <span>Unduh PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownload('png')}
              disabled={downloading !== null}
              className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {downloading === 'png' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileImage size={14} />
              )}
              <span>Unduh PNG</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pratinjau Langsung Piagam Resmi Landscape (3300x2100) */}
      <div className={`${compact ? 'lg:col-span-7' : 'xl:col-span-8'} flex flex-col`}>
        <div className="w-full flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Download size={14} className="text-emerald-700" />
            Pratinjau Piagam Penghargaan Resmi
          </span>
          {rendering && (
            <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
              <Loader2 size={12} className="animate-spin" /> Memperbarui pratinjau...
            </span>
          )}
        </div>

        <div className="w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-2.5">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`Piagam Pelatihan ${namaPeserta}`}
              className="w-full h-auto rounded-lg border border-slate-100"
            />
          ) : (
            <div className="aspect-[3300/2100] w-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2 bg-slate-50 rounded-lg">
              <Loader2 size={24} className="animate-spin text-emerald-600" />
              <span>Menyiapkan pratinjau piagam...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
