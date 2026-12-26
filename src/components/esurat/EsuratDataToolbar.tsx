import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileDown, FileSpreadsheet, Upload } from 'lucide-react';
import {
  EsuratExcelTemplateType,
  ParsedImportRow,
  downloadEsuratTemplate,
  parseExcelFileRows,
} from '../../utils/esuratExportImport';
import { EsuratModalShell } from './EsuratShared';

interface EsuratDataToolbarProps {
  moduleLabel: string;
  templateType: EsuratExcelTemplateType;
  importHint?: string;
  onExportExcel: () => void | Promise<void>;
  onExportPdf: () => void | Promise<void>;
  onParseImportRows: (rows: Array<Record<string, string>>) => Array<ParsedImportRow<any>>;
  onExecuteImport: (validPayloads: any[]) => Promise<{ imported: number; failed: number; errors: string[] }>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  compact?: boolean;
}

export const EsuratDataToolbar: React.FC<EsuratDataToolbarProps> = ({
  moduleLabel,
  templateType,
  importHint,
  onExportExcel,
  onExportPdf,
  onParseImportRows,
  onExecuteImport,
  onNotify,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [parsedRows, setParsedRows] = useState<Array<ParsedImportRow<any>>>([]);
  const [parseError, setParseError] = useState('');

  const validRows = parsedRows.filter((r) => r.valid);
  const invalidRows = parsedRows.filter((r) => !r.valid);

  const resetImportModal = () => {
    setFileName('');
    setParsedRows([]);
    setParseError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleOpenImport = () => {
    resetImportModal();
    setShowImport(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setParseError('');
    setParsedRows([]);
    setFileName(file.name);
    try {
      const rawRows = await parseExcelFileRows(file);
      const mapped = onParseImportRows(rawRows);
      setParsedRows(mapped);
    } catch (err: any) {
      setParseError(err?.message || 'Gagal membaca file Excel.');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    try {
      const result = await onExecuteImport(validRows.map((r) => r.payload));
      setShowImport(false);
      resetImportModal();
      if (result.failed > 0) {
        onNotify(
          result.imported > 0 ? 'info' : 'error',
          `Import ${moduleLabel}: ${result.imported} berhasil, ${result.failed} gagal.${result.errors[0] ? ` (${result.errors[0]})` : ''}`,
        );
      } else {
        onNotify('success', `Berhasil mengimpor ${result.imported} baris ${moduleLabel} dari Excel.`);
      }
    } catch (err: any) {
      onNotify('error', err?.message || `Gagal mengimpor ${moduleLabel}.`);
    } finally {
      setImporting(false);
    }
  };

  const btnPad = compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2 text-xs';

  return (
    <>
      <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center print:hidden">
        <button
          type="button"
          onClick={handleOpenImport}
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 font-semibold text-sky-800 transition hover:bg-sky-100 ${btnPad}`}
          title={`Import Excel ${moduleLabel}`}
        >
          <Upload className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Import Excel</span>
        </button>
        <button
          type="button"
          onClick={() => {
            void onExportExcel();
          }}
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 font-semibold text-emerald-800 transition hover:bg-emerald-100 ${btnPad}`}
          title={`Export Excel ${moduleLabel}`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Export Excel</span>
        </button>
        <button
          type="button"
          onClick={() => {
            void onExportPdf();
          }}
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 font-semibold text-rose-700 transition hover:bg-rose-100 ${btnPad}`}
          title={`Export PDF ${moduleLabel}`}
        >
          <FileDown className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Export PDF</span>
        </button>
      </div>

      {showImport && (
        <EsuratModalShell
          title={`Import Excel — ${moduleLabel}`}
          subtitle="Unggah file .xlsx, .xls, atau .csv (maksimal 5 MB, 500 baris)"
          onClose={() => {
            if (!importing) setShowImport(false);
          }}
          maxWidthClass="max-w-3xl"
        >
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-emerald-900">
                <p className="font-bold">Gunakan Template Resmi agar kolom terbaca otomatis</p>
                {importHint && <p className="mt-0.5 text-emerald-800">{importHint}</p>}
              </div>
              <button
                type="button"
                onClick={() => downloadEsuratTemplate(templateType)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 shadow-sm hover:bg-emerald-100"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Template
              </button>
            </div>

            <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/80 p-5 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
                disabled={parsing || importing}
              />
              <FileSpreadsheet className="mx-auto mb-2 h-8 w-8 text-emerald-700" />
              <p className="text-sm font-semibold text-slate-800">
                {fileName || 'Pilih file Excel (.xlsx / .xls / .csv)'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Baris yang valid akan disimpan ke sistem dan disinkronkan ke Google Spreadsheet.
              </p>
              <button
                type="button"
                disabled={parsing || importing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {parsing ? 'Membaca file...' : fileName ? 'Ganti File' : 'Pilih File Excel'}
              </button>
            </div>

            {parseError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}

            {parsedRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    {validRows.length} baris siap diimpor
                  </span>
                  {invalidRows.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                      <AlertCircle className="h-4 w-4" />
                      {invalidRows.length} baris dilewati (tidak valid)
                    </span>
                  )}
                </div>
                <div className="max-h-60 overflow-auto rounded-xl border border-slate-200 bg-white">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 font-bold uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Baris</th>
                        <th className="px-3 py-2">Ringkasan Data</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.map((row) => (
                        <tr key={row.rowNumber} className={row.valid ? 'bg-white' : 'bg-rose-50/50'}>
                          <td className="px-3 py-2 font-mono text-slate-500">#{row.rowNumber}</td>
                          <td className="px-3 py-2 text-slate-800">{row.summary}</td>
                          <td className="px-3 py-2">
                            {row.valid ? (
                              <span className="font-semibold text-emerald-700">Valid</span>
                            ) : (
                              <span className="text-rose-700">{row.error || 'Tidak valid'}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                disabled={importing}
                onClick={() => setShowImport(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || validRows.length === 0}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {importing ? 'Mengimpor...' : `Import ${validRows.length} Baris`}
              </button>
            </div>
          </div>
        </EsuratModalShell>
      )}
    </>
  );
};
