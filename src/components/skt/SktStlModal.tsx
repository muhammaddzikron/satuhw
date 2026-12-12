import React, { useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, Download, FileImage, FileText, Loader2, ShieldCheck, X } from 'lucide-react';
import { SktExamSession, SktStlRecord, User } from '../../types';
import { sktService } from '../../services/sktService';
import { kwardaPtmaService } from '../../services/kwardaPtmaService';
import { downloadStlPdf, downloadStlPng, renderStlToCanvas } from '../../utils/sktStlGenerator';
import {
  formatIndonesianDateLong,
  generateUniqueStlNumber,
  getSktFullLabel,
  getSktStlNomenclature,
  normalizeStlNumberForPrint,
} from '../../utils/sktUtils';

interface SktStlModalProps {
  exam: SktExamSession;
  existingStl?: SktStlRecord | null;
  defaultQabilahName?: string;
  actor: User | null;
  readOnly?: boolean;
  onClose: () => void;
  onIssued?: (stl: SktStlRecord) => void;
}

function pickValidQabilah(...values: Array<string | undefined | null>): string {
  for (const val of values) {
    const clean = String(val || '').trim();
    if (clean && clean !== '-') return clean;
  }
  return '';
}

export const SktStlModal: React.FC<SktStlModalProps> = ({
  exam,
  existingStl,
  defaultQabilahName,
  actor,
  readOnly = false,
  onClose,
  onIssued,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const participantQabilah = sktService
    .getLocalSnapshot()
    .peserta.find((p) => p.id === exam.participantId)?.qabilahName;
  const [qabilahName, setQabilahName] = useState(
    pickValidQabilah(exam.qabilahName, participantQabilah, existingStl?.qabilahName, defaultQabilahName)
  );
  const qabilahEditedRef = useRef(false);
  const [tanggalPelantikan, setTanggalPelantikan] = useState(existingStl?.tanggalPelantikan || today);
  const [tempatPenerbitan, setTempatPenerbitan] = useState(existingStl?.tempatPenerbitan || exam.orgName || 'Jawa Tengah');
  const [pemimpinQabilah, setPemimpinQabilah] = useState(existingStl?.pemimpinQabilah || '');
  const [jabatanPenandatangan, setJabatanPenandatangan] = useState(existingStl?.jabatanPenandatangan || 'Pemimpin Qabilah');
  const [noKta, setNoKta] = useState(existingStl?.noKta || exam.noKta || '');

  const [issuedStl, setIssuedStl] = useState<SktStlRecord | null>(existingStl || null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState<'pdf' | 'png' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (existingStl) {
      setIssuedStl(existingStl);
    }
  }, [existingStl]);

  useEffect(() => {
    if (qabilahEditedRef.current) return;
    if (!pickValidQabilah(qabilahName)) {
      const synced = pickValidQabilah(
        exam.qabilahName,
        participantQabilah,
        existingStl?.qabilahName,
        defaultQabilahName
      );
      if (synced) setQabilahName(synced);
    }
  }, [defaultQabilahName, exam.qabilahName, participantQabilah, existingStl?.qabilahName, qabilahName]);

  // Auto-resolve Pemimpin Qabilah name from existing Qabilah/Pengurus database if available
  useEffect(() => {
    if (existingStl?.pemimpinQabilah) return;
    let cancelled = false;
    (async () => {
      try {
        const ws = await kwardaPtmaService.getOrgWorkspaceData(exam.orgCode, exam.orgType === 'Kwarda', false);
        const targetQab = pickValidQabilah(qabilahName, exam.qabilahName).toLowerCase();
        const matchQabilah = targetQab
          ? ws.qabilah.find((q) => q.namaQabilah.toLowerCase() === targetQab)
          : undefined;
        const ketuaPengurus = ws.pengurus.find((p) =>
          String(p.jabatan || '').toLowerCase().includes('ketua')
        );
        const resolved =
          (matchQabilah as any)?.namaPembina ||
          ketuaPengurus?.nama ||
          actor?.namaLengkap ||
          'Pemimpin Qabilah';
        if (!cancelled) setPemimpinQabilah(resolved);
      } catch {
        if (!cancelled) setPemimpinQabilah(actor?.namaLengkap || 'Pemimpin Qabilah');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exam.orgCode, exam.orgType, exam.qabilahName, qabilahName, existingStl?.pemimpinQabilah, actor?.namaLengkap]);

  // Build live preview canvas whenever metadata updates
  useEffect(() => {
    let active = true;
    const resolvedQabilah =
      pickValidQabilah(qabilahName, exam.qabilahName, participantQabilah, existingStl?.qabilahName, defaultQabilahName) ||
      '-';
    const localSnapshot = sktService.getLocalSnapshot();
    const previewStlNumber =
      issuedStl?.stlNumber || exam.stlNumber
        ? normalizeStlNumberForPrint(issuedStl?.stlNumber || exam.stlNumber, new Date())
        : generateUniqueStlNumber(
            exam.orgCode,
            exam.tingkat,
            localSnapshot.stlList.map((s) => s.stlNumber),
            new Date()
          );
    const draftStl: SktStlRecord = issuedStl
      ? {
          ...issuedStl,
          stlNumber: previewStlNumber,
          qabilahName: resolvedQabilah,
          tanggalPelantikan,
          tempatPenerbitan,
          pemimpinQabilah: pemimpinQabilah || issuedStl.pemimpinQabilah,
          jabatanPenandatangan: jabatanPenandatangan || issuedStl.jabatanPenandatangan,
          noKta: noKta || issuedStl.noKta || '-',
        }
      : {
          id: 'PREVIEW',
          stlNumber: previewStlNumber,
          examId: exam.id,
          participantId: exam.participantId,
          memberId: exam.memberId,
          namaLengkap: exam.namaLengkap,
          noKta: noKta || '-',
          orgCode: exam.orgCode,
          orgName: exam.orgName,
          orgType: exam.orgType,
          qabilahId: exam.qabilahId,
          qabilahName: resolvedQabilah,
          jenjang: exam.jenjang,
          tingkat: exam.tingkat,
          tingkatStlLabel: getSktStlNomenclature(exam.tingkat),
          tanggalPelantikan,
          tanggalPenerbitan: today,
          tempatPenerbitan: tempatPenerbitan || exam.orgName,
          pemimpinQabilah: pemimpinQabilah || 'Pemimpin Qabilah',
          jabatanPenandatangan: jabatanPenandatangan || 'Pemimpin Qabilah',
          issuedById: actor?.id || '',
          issuedByName: actor?.namaLengkap || '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

    setRendering(true);
    const timer = window.setTimeout(async () => {
      try {
        const canvas = await renderStlToCanvas(draftStl);
        if (active) setPreviewUrl(canvas.toDataURL('image/png'));
      } catch {
        // ignore preview error
      } finally {
        if (active) setRendering(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    issuedStl,
    qabilahName,
    defaultQabilahName,
    participantQabilah,
    existingStl?.qabilahName,
    tanggalPelantikan,
    tempatPenerbitan,
    pemimpinQabilah,
    jabatanPenandatangan,
    noKta,
    exam,
    today,
    actor,
  ]);

  const ensureIssued = async (): Promise<SktStlRecord | null> => {
    setErrorMsg('');
    if (readOnly && issuedStl) return issuedStl;
    if (!pemimpinQabilah.trim()) {
      setErrorMsg('Nama Pemimpin Qabilah wajib dikonfirmasi.');
      return null;
    }
    if (!tanggalPelantikan) {
      setErrorMsg('Tanggal pelantikan wajib diisi.');
      return null;
    }

    setSaving(true);
    try {
      const res = await sktService.issueOrGetStl(
        {
          examId: exam.id,
          tanggalPelantikan,
          tempatPenerbitan: tempatPenerbitan.trim() || exam.orgName,
          pemimpinQabilah: pemimpinQabilah.trim(),
          jabatanPenandatangan: jabatanPenandatangan.trim() || 'Pemimpin Qabilah',
          noKtaOverride: noKta.trim(),
          qabilahNameOverride: pickValidQabilah(qabilahName, defaultQabilahName, exam.qabilahName),
        },
        actor
      );
      if (!res.ok || !res.stl) {
        setErrorMsg(res.error || 'Gagal menerbitkan STL.');
        return null;
      }
      setIssuedStl(res.stl);
      onIssued?.(res.stl);
      return res.stl;
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (format: 'pdf' | 'png') => {
    const stlRecord = await ensureIssued();
    if (!stlRecord) return;
    setDownloading(format);
    try {
      if (format === 'pdf') {
        await downloadStlPdf(stlRecord);
      } else {
        await downloadStlPng(stlRecord);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunduh file STL.');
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
                Surat Tanda Lulus (STL) Hizbul Wathan
              </h3>
              <p className="text-xs text-emerald-100/90 truncate">
                {exam.namaLengkap} · {getSktFullLabel(exam.jenjang, exam.tingkat)}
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
          {/* Left: Form & Confirmation */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold">
                <ShieldCheck size={16} />
                <span>Data Kelulusan &amp; Penerbitan STL</span>
              </div>

              {issuedStl && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                    <CheckCircle2 size={14} />
                    <span>Nomor STL Permanen Terbit</span>
                  </div>
                  <p className="font-mono text-[11px] font-bold text-emerald-950 break-all">
                    {normalizeStlNumberForPrint(issuedStl.stlNumber, new Date())}
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    Diterbitkan: {formatIndonesianDateLong(issuedStl.tanggalPenerbitan)}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Tingkat pada Dokumen STL</label>
                  <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-black tracking-wide">
                    {getSktStlNomenclature(exam.tingkat)}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Asal Qabilah</label>
                  <input
                    type="text"
                    value={qabilahName}
                    onChange={(e) => {
                      qabilahEditedRef.current = true;
                      setQabilahName(e.target.value);
                    }}
                    disabled={readOnly}
                    placeholder="Otomatis dari Manajemen SKT"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">No. KTA HW Jateng</label>
                  <input
                    type="text"
                    value={noKta}
                    onChange={(e) => setNoKta(e.target.value)}
                    disabled={readOnly}
                    placeholder="Otomatis dari profil anggota (isi jika belum lengkap)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Tanggal Pelantikan</label>
                  <input
                    type="date"
                    value={tanggalPelantikan}
                    onChange={(e) => setTanggalPelantikan(e.target.value)}
                    disabled={readOnly}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Tempat Penerbitan</label>
                  <input
                    type="text"
                    value={tempatPenerbitan}
                    onChange={(e) => setTempatPenerbitan(e.target.value)}
                    disabled={readOnly}
                    placeholder="Contoh: Surakarta / Klaten"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Nama Pemimpin Qabilah</label>
                  <input
                    type="text"
                    value={pemimpinQabilah}
                    onChange={(e) => setPemimpinQabilah(e.target.value)}
                    disabled={readOnly}
                    placeholder="Konfirmasi nama Pemimpin Qabilah"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Jabatan Penandatangan</label>
                  <input
                    type="text"
                    value={jabatanPenandatangan}
                    onChange={(e) => setJabatanPenandatangan(e.target.value)}
                    disabled={readOnly}
                    placeholder="Pemimpin Qabilah"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              <div className="pt-2 space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleDownload('pdf')}
                  disabled={saving || downloading !== null}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {downloading === 'pdf' || saving ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileText size={15} />
                  )}
                  <span>Download STL (PDF A4 Portrait)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload('png')}
                  disabled={saving || downloading !== null}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {downloading === 'png' ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileImage size={15} />
                  )}
                  <span>Download STL (PNG Resolusi Tinggi)</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Nomor STL dibuat otomatis oleh sistem, unik, tersinkron ke Google Spreadsheet, dan tidak berubah saat dokumen diunduh kembali.
              </p>
            </div>
          </div>

          {/* Right: Live Formal A4 Portrait Preview */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Download size={14} className="text-emerald-700" />
                Pratinjau Dokumen Resmi A4 Portrait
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
                  alt={`Pratinjau STL ${exam.namaLengkap}`}
                  className="w-full h-auto rounded-lg"
                />
              ) : (
                <div className="aspect-[210/297] w-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
                  <Loader2 size={24} className="animate-spin text-emerald-600" />
                  <span>Menyiapkan dokumen STL A4...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
