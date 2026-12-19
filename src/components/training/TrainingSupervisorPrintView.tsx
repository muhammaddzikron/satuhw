import React from 'react';
import {
  ArrowLeft,
  Edit3,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import {
  SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS,
  SUPERVISOR_STATUS_META,
  TrainingSupervisorFormRecord,
} from '../../types/trainingSupervisorForm';

interface TrainingSupervisorPrintViewProps {
  form: TrainingSupervisorFormRecord;
  canEdit: boolean;
  onBackToList: () => void;
  onSwitchToEdit: () => void;
  onExportPdf: () => void;
  onExportExcel: () => void;
}

const formatIndoDate = (raw?: string): string => {
  if (!raw) return '-';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dt);
  } catch {
    return raw;
  }
};

export const TrainingSupervisorPrintView: React.FC<TrainingSupervisorPrintViewProps> = ({
  form,
  canEdit,
  onBackToList,
  onSwitchToEdit,
  onExportPdf,
  onExportExcel,
}) => {
  const statusMeta = SUPERVISOR_STATUS_META[form.status] || SUPERVISOR_STATUS_META.draft;
  const successTotal =
    form.successSummary.passedUnconditional +
    form.successSummary.passedConditional +
    form.successSummary.failed;

  const renderChecklistBadge = (st: string) => {
    if (st === 'ADA') {
      return (
        <span className="inline-block px-2 py-0.5 rounded border border-emerald-700 bg-emerald-50 text-emerald-900 font-bold text-xs">
          ADA
        </span>
      );
    }
    if (st === 'TIDAK_ADA') {
      return (
        <span className="inline-block px-2 py-0.5 rounded border border-rose-700 bg-rose-50 text-rose-900 font-bold text-xs">
          TIDAK ADA
        </span>
      );
    }
    return <span className="text-slate-400 italic text-xs">Belum diisi</span>;
  };

  return (
    <div className="space-y-4">
      {/* Action Toolbar (Hidden when printing) */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft size={14} />
            Kembali ke Daftar
          </button>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${statusMeta.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
            {statusMeta.label} · v{form.version}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={onSwitchToEdit}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
            >
              <Edit3 size={14} />
              Mode Input / Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <Printer size={14} />
            Print Form
          </button>
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
          >
            <FileText size={14} />
            Export PDF
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
          >
            <FileSpreadsheet size={14} />
            Export Excel
          </button>
        </div>
      </div>

      {/* Printable Official A4 Sheet */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 sm:p-10 max-w-[900px] mx-auto text-slate-900 print:border-0 print:shadow-none print:rounded-none print:p-0 print:max-w-none">
        {/* Letterhead */}
        <div className="text-center border-b-2 border-slate-900 pb-4 mb-5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-900">
            Gerakan Kepanduan Hizbul Wathan — SATU HW JATENG
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 mt-1">
            FORM SUPERVISOR PELATIHAN
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Status: <strong>{statusMeta.label}</strong> · Versi {form.version} (
            {form.periodLabel || 'Periode Utama'}) · Sinkronisasi Data:{' '}
            {formatIndoDate(form.lastSyncedAt)}
          </p>
        </div>

        {/* Section 1-4, 5, 8, 13 */}
        <table className="w-full border-collapse border border-slate-400 text-xs sm:text-[13px] mb-5">
          <thead>
            <tr className="bg-emerald-900 text-white print:bg-slate-200 print:text-slate-950">
              <th className="border border-slate-400 px-2.5 py-2 w-12 text-center">No</th>
              <th className="border border-slate-400 px-3 py-2 w-52 text-left">
                Identitas &amp; Rekapitulasi
              </th>
              <th className="border border-slate-400 px-3 py-2 text-left">Uraian Data</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold">1</td>
              <td className="border border-slate-400 px-3 py-2 font-semibold">Nama Pelatihan</td>
              <td className="border border-slate-400 px-3 py-2 font-bold">
                {form.trainingName || '-'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold">2</td>
              <td className="border border-slate-400 px-3 py-2 font-semibold">Tempat Pelatihan</td>
              <td className="border border-slate-400 px-3 py-2">
                {form.trainingLocation || '-'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold">3</td>
              <td className="border border-slate-400 px-3 py-2 font-semibold">Tanggal Pelatihan</td>
              <td className="border border-slate-400 px-3 py-2">
                {form.trainingDateLabel || '-'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold">4</td>
              <td className="border border-slate-400 px-3 py-2 font-semibold">Pelaksana</td>
              <td className="border border-slate-400 px-3 py-2">{form.organizer || '-'}</td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold align-top">
                5
              </td>
              <td className="border border-slate-400 px-3 py-2 font-semibold align-top">
                Jumlah Peserta
              </td>
              <td className="border border-slate-400 px-3 py-2 space-y-1">
                <div>
                  a. Laki-laki : <strong>{form.participantSummary.male}</strong> Orang
                </div>
                <div>
                  b. Perempuan : <strong>{form.participantSummary.female}</strong> Orang
                </div>
                {form.participantSummary.unknownGender > 0 && (
                  <div className="text-[11px] text-slate-600">
                    (Jenis kelamin belum terisi: {form.participantSummary.unknownGender} Orang)
                  </div>
                )}
                <div className="pt-1 border-t border-slate-200 font-bold">
                  Total Peserta Aktif : {form.participantSummary.total} Orang
                </div>
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold align-top">
                8
              </td>
              <td className="border border-slate-400 px-3 py-2 font-semibold align-top">
                Penggolongan
              </td>
              <td className="border border-slate-400 px-3 py-2">
                <div className="grid grid-cols-2 gap-y-1 gap-x-4">
                  <div>
                    a. Athfal : <strong>{form.participantSummary.golongan.athfal}</strong> Orang
                  </div>
                  <div>
                    b. Pengenal : <strong>{form.participantSummary.golongan.pengenal}</strong> Orang
                  </div>
                  <div>
                    c. Penghela : <strong>{form.participantSummary.golongan.penghela}</strong> Orang
                  </div>
                  <div>
                    d. Penuntun : <strong>{form.participantSummary.golongan.penuntun}</strong> Orang
                  </div>
                </div>
                {form.participantSummary.golongan.unclassified > 0 && (
                  <div className="text-[11px] text-slate-600 mt-1">
                    (Belum terklasifikasi pada profil anggota:{' '}
                    {form.participantSummary.golongan.unclassified} Orang)
                  </div>
                )}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold align-top">
                13
              </td>
              <td className="border border-slate-400 px-3 py-2 font-semibold align-top">
                Jumlah Pelatih
              </td>
              <td className="border border-slate-400 px-3 py-2 space-y-1">
                <div>
                  a. Laki-laki : <strong>{form.trainerSummary.male}</strong> Orang
                </div>
                <div>
                  b. Perempuan : <strong>{form.trainerSummary.female}</strong> Orang
                </div>
                <div className="pt-1 border-t border-slate-200 font-bold">
                  Total Tim Pelatih : {form.trainerSummary.total} Orang (
                  {form.trainerSummary.pelatihCount} Pelatih, {form.trainerSummary.asistenCount}{' '}
                  Asisten Pelatih)
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Section 16-20 (a,b,c) & 24-28: Pemeriksaan Administrasi */}
        <table className="w-full border-collapse border border-slate-400 text-xs sm:text-[13px] mb-5">
          <thead>
            <tr className="bg-emerald-900 text-white print:bg-slate-200 print:text-slate-950">
              <th className="border border-slate-400 px-2.5 py-2 w-12 text-center">No</th>
              <th className="border border-slate-400 px-3 py-2 text-left">
                Pemeriksaan Administrasi Pelatihan
              </th>
              <th className="border border-slate-400 px-3 py-2 w-28 text-center">Status</th>
              <th className="border border-slate-400 px-3 py-2 w-56 text-left">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS.map((item, idx) => {
              const showGroup20Header =
                item.sectionGroup === 'kelengkapan_peserta' &&
                (idx === 0 ||
                  SUPERVISOR_DOCUMENT_CHECKLIST_ITEMS[idx - 1].sectionGroup !==
                    'kelengkapan_peserta');
              const val = form.documentChecklist[item.key] || { status: '', note: '' };
              return (
                <React.Fragment key={item.key}>
                  {showGroup20Header && (
                    <tr className="bg-slate-50">
                      <td className="border border-slate-400 px-2.5 py-1.5 text-center font-bold">
                        20
                      </td>
                      <td
                        colSpan={3}
                        className="border border-slate-400 px-3 py-1.5 font-bold text-slate-800"
                      >
                        Kelengkapan Peserta
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="border border-slate-400 px-2.5 py-1.5 text-center font-bold">
                      {item.indentLevel === 1
                        ? `${item.numberLabel.replace('20.', '')}.`
                        : item.numberLabel}
                    </td>
                    <td
                      className={`border border-slate-400 px-3 py-1.5 ${
                        item.indentLevel === 1 ? 'pl-6' : 'font-medium'
                      }`}
                    >
                      {item.label}
                    </td>
                    <td className="border border-slate-400 px-2.5 py-1.5 text-center">
                      {renderChecklistBadge(val.status)}
                    </td>
                    <td className="border border-slate-400 px-3 py-1.5 text-slate-700">
                      {val.note || '-'}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>

        {/* Section 29, 33, 36, 37 */}
        <table className="w-full border-collapse border border-slate-400 text-xs sm:text-[13px] mb-8">
          <thead>
            <tr className="bg-emerald-900 text-white print:bg-slate-200 print:text-slate-950">
              <th className="border border-slate-400 px-2.5 py-2 w-12 text-center">No</th>
              <th className="border border-slate-400 px-3 py-2 w-52 text-left">
                Keberhasilan &amp; Evaluasi
              </th>
              <th className="border border-slate-400 px-3 py-2 text-left">Uraian</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold align-top">
                29
              </td>
              <td className="border border-slate-400 px-3 py-2 font-semibold align-top">
                Keberhasilan
              </td>
              <td className="border border-slate-400 px-3 py-2 space-y-1">
                <div>
                  a. Berhasil tanpa syarat :{' '}
                  <strong>{form.successSummary.passedUnconditional}</strong> Orang
                </div>
                <div>
                  b. Berhasil dengan syarat :{' '}
                  <strong>{form.successSummary.passedConditional}</strong> Orang
                </div>
                <div>
                  c. Tidak berhasil : <strong>{form.successSummary.failed}</strong> Orang
                </div>
                <div className="pt-1 border-t border-slate-200 font-bold">
                  Total Terevaluasi : {successTotal} Orang (dari {form.participantSummary.total}{' '}
                  peserta aktif)
                </div>
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold align-top">
                33
              </td>
              <td className="border border-slate-400 px-3 py-2 font-semibold align-top">
                Masalah yang Ditemukan
              </td>
              <td className="border border-slate-400 px-3 py-2 whitespace-pre-wrap">
                {form.problemsFound || '-'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold align-top">
                36
              </td>
              <td className="border border-slate-400 px-3 py-2 font-semibold align-top">
                Kesimpulan
              </td>
              <td className="border border-slate-400 px-3 py-2 whitespace-pre-wrap">
                {form.conclusion || '-'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-bold align-top">
                37
              </td>
              <td className="border border-slate-400 px-3 py-2 font-semibold align-top">Saran</td>
              <td className="border border-slate-400 px-3 py-2 whitespace-pre-wrap">
                {form.recommendations || '-'}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Dual Pengesahan Signature Block */}
        <div className="grid grid-cols-2 gap-8 pt-2 text-center text-xs sm:text-[13px] break-inside-avoid">
          <div className="flex flex-col items-center">
            <p className="text-slate-600 min-h-[1.25rem]">
              {form.organizerApproval.signerDate ? `Tanggal: ${form.organizerApproval.signerDate}` : '\u00A0'}
            </p>
            <p className="font-extrabold uppercase tracking-wide mt-1">
              {form.organizerApproval.roleTitle || 'PANITIA PELAKSANA'}
            </p>
            <div className="h-16 flex items-center justify-center">
              {form.organizerApproval.confirmed && (
                <span className="text-[11px] font-semibold text-emerald-800 border border-emerald-300 bg-emerald-50 px-2 py-0.5 rounded">
                  Terkonfirmasi secara digital
                </span>
              )}
            </div>
            <div className="w-52 border-b border-slate-800 mb-1.5" />
            <p className="font-bold">
              ( {form.organizerApproval.signerName || '........................................'} )
            </p>
          </div>

          <div className="flex flex-col items-center">
            <p className="text-slate-700 min-h-[1.25rem]">
              {form.trainingLocation || 'Tempat'},{' '}
              {form.supervisorApproval.signerDate || formatIndoDate(form.updatedAt)}
            </p>
            <p className="font-extrabold uppercase tracking-wide mt-1">
              {form.supervisorApproval.roleTitle || 'SUPERVISOR'}
            </p>
            <div className="h-16 flex items-center justify-center">
              {form.supervisorApproval.confirmed && (
                <span className="text-[11px] font-semibold text-emerald-800 border border-emerald-300 bg-emerald-50 px-2 py-0.5 rounded">
                  Terkonfirmasi secara digital
                </span>
              )}
            </div>
            <div className="w-52 border-b border-slate-800 mb-1.5" />
            <p className="font-bold">
              ({' '}
              {form.supervisorApproval.signerName ||
                form.supervisorName ||
                '........................................'}{' '}
              )
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
