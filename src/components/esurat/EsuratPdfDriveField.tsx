import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ESURAT_PDF_MAX_SIZE_MB,
  EsuratPdfUploadCategory,
  EsuratPdfUploadResult,
  uploadEsuratPdfToDrive,
} from '../../services/esuratService';
import { getGoogleDriveDownloadUrl, isValidSafeHttpUrl } from '../../types/esurat';

interface EsuratPdfDriveFieldProps {
  label: string;
  value: string;
  fileName?: string;
  onChangeUrl: (url: string) => void;
  onChangeFileName?: (fileName: string) => void;
  onUploaded?: (result: EsuratPdfUploadResult) => void;
  category: EsuratPdfUploadCategory;
  folderUrl?: string;
  folderLinkLabel?: string;
  prefixHint?: string;
  placeholder?: string;
  helperText?: string;
  onNotify?: (type: 'success' | 'error' | 'info', message: string) => void;
  disabled?: boolean;
}

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const EsuratPdfDriveField: React.FC<EsuratPdfDriveFieldProps> = ({
  label,
  value,
  fileName,
  onChangeUrl,
  onChangeFileName,
  onUploaded,
  category,
  folderUrl,
  folderLinkLabel = 'Buka Folder Drive',
  prefixHint,
  placeholder = 'https://drive.google.com/file/d/...',
  helperText,
  onNotify,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadedMeta, setUploadedMeta] = useState<{
    fileName: string;
    sizeBytes: number;
    url: string;
  } | null>(null);

  const hasValidUrl = Boolean(value && isValidSafeHttpUrl(value));
  const downloadUrl = hasValidUrl ? getGoogleDriveDownloadUrl(value) : '';
  const activeFileName =
    (uploadedMeta && uploadedMeta.url === value ? uploadedMeta.fileName : '') ||
    fileName ||
    '';

  const processFile = async (file: File | null | undefined) => {
    if (!file || uploading || disabled) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const result = await uploadEsuratPdfToDrive({
        file,
        category,
        folderUrl,
        prefixHint,
      });
      onChangeUrl(result.url);
      if (onChangeFileName) {
        onChangeFileName(result.fileName);
      }
      setUploadedMeta({
        fileName: result.fileName,
        sizeBytes: result.sizeBytes,
        url: result.url,
      });
      if (onUploaded) {
        onUploaded(result);
      }
      if (onNotify) {
        onNotify('success', `PDF "${result.fileName}" berhasil diunggah dan tersimpan di Google Drive.`);
      }
    } catch (err: any) {
      const msg = err?.message || 'Gagal mengunggah dokumen PDF ke Google Drive.';
      setErrorMsg(msg);
      if (onNotify) {
        onNotify('error', msg);
      }
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || uploading) return;
    const file = e.dataTransfer.files?.[0];
    void processFile(file);
  };

  const handleClear = () => {
    setErrorMsg(null);
    setUploadedMeta(null);
    onChangeUrl('');
    if (onChangeFileName) {
      onChangeFileName('');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-bold text-slate-700">{label}</label>
        {folderUrl && isValidSafeHttpUrl(folderUrl) && (
          <a
            href={folderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            <FolderOpen className="h-3 w-3" />
            {folderLinkLabel}
          </a>
        )}
      </div>

      {/* Upload PDF Dropzone / Action Box */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border border-dashed p-3 transition ${
          isDragging
            ? 'border-emerald-500 bg-emerald-50/80'
            : hasValidUrl
            ? 'border-emerald-200 bg-emerald-50/40'
            : 'border-slate-300 bg-slate-50/70 hover:border-emerald-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFileChange}
          disabled={disabled || uploading}
          className="hidden"
        />

        {uploading ? (
          <div className="flex items-center gap-3 py-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-emerald-900">Mengunggah PDF ke Google Drive...</p>
              <p className="text-[11px] text-emerald-700">Mohon tunggu, berkas sedang disimpan otomatis ke Drive penyimpanan.</p>
            </div>
          </div>
        ) : hasValidUrl ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <p className="truncate text-xs font-bold text-emerald-950">
                    {activeFileName || 'Dokumen Tersimpan di Google Drive'}
                  </p>
                </div>
                <p className="truncate text-[11px] text-emerald-700">
                  {uploadedMeta && uploadedMeta.url === value && uploadedMeta.sizeBytes
                    ? `PDF • ${formatFileSize(uploadedMeta.sizeBytes)} • Tersimpan di Drive`
                    : 'Tautan dokumen aktif dan siap diakses'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={value}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
              >
                <ExternalLink className="h-3 w-3" />
                Lihat
              </a>
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-50"
                >
                  <Download className="h-3 w-3" />
                  Unduh
                </a>
              )}
              <button
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50"
              >
                <Upload className="h-3 w-3" />
                Ganti PDF
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={handleClear}
                title="Hapus tautan dokumen"
                className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-emerald-700">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">Unggah Dokumen PDF ke Google Drive</p>
                <p className="text-[11px] text-slate-500">
                  Pilih atau tarik berkas <span className="font-semibold text-slate-700">.pdf</span> (maks. {ESURAT_PDF_MAX_SIZE_MB} MB), otomatis tersimpan di Drive.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-800 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Pilih File PDF
            </button>
          </div>
        )}
      </div>

      {/* Inline Error Message */}
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Preserved Manual Google Drive URL Input */}
      <div>
        <input
          type="url"
          value={value}
          disabled={disabled || uploading}
          onChange={(e) => {
            setErrorMsg(null);
            onChangeUrl(e.target.value);
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          {helperText || 'Tautan Google Drive terisi otomatis setelah unggah PDF, atau tempel tautan Drive secara manual.'}
        </p>
      </div>
    </div>
  );
};
