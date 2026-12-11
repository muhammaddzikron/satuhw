import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  History,
  Landmark,
  MapPin,
  RefreshCw,
  Save,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import { KwardaPtmaEntity, ProfilOrgItem } from '../../types';
import { kwardaPtmaService } from '../../services/kwardaPtmaService';

interface ProfilSejarahPanelProps {
  org: KwardaPtmaEntity;
  canManage: boolean;
  currentUserName?: string;
}

interface ProfilFormState {
  tahunBerdiri: string;
  tanggalBerdiri: string;
  tokohPendiri: string;
  lokasiAwal: string;
  nomorSk: string;
  sejarahSingkat: string;
  sejarahLengkap: string;
  tonggakSejarah: string;
}

const EMPTY_FORM: ProfilFormState = {
  tahunBerdiri: '',
  tanggalBerdiri: '',
  tokohPendiri: '',
  lokasiAwal: '',
  nomorSk: '',
  sejarahSingkat: '',
  sejarahLengkap: '',
  tonggakSejarah: ''
};

const toFormState = (profil: ProfilOrgItem | null): ProfilFormState => {
  if (!profil) return { ...EMPTY_FORM };
  return {
    tahunBerdiri: profil.tahunBerdiri || '',
    tanggalBerdiri: profil.tanggalBerdiri || '',
    tokohPendiri: profil.tokohPendiri || '',
    lokasiAwal: profil.lokasiAwal || '',
    nomorSk: profil.nomorSk || '',
    sejarahSingkat: profil.sejarahSingkat || '',
    sejarahLengkap: profil.sejarahLengkap || '',
    tonggakSejarah: profil.tonggakSejarah || ''
  };
};

const formatSyncTime = (iso?: string): string => {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  } catch {
    return iso;
  }
};

export const ProfilSejarahPanel: React.FC<ProfilSejarahPanelProps> = ({
  org,
  canManage,
  currentUserName
}) => {
  const [profil, setProfil] = useState<ProfilOrgItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<ProfilFormState>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isEditingRef = useRef(false);
  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  const loadData = async (forceRefresh = false, silent = false) => {
    if (!silent) setLoading(true);
    if (forceRefresh && silent) setRefreshing(true);
    try {
      const data = await kwardaPtmaService.getProfilByOrg(org.code, forceRefresh);
      setProfil(data);
      if (!isEditingRef.current) {
        setForm(toFormState(data));
      }
    } catch (err) {
      console.error('Failed to load profil sejarah:', err);
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setIsEditing(false);
    setErrorMsg('');
    setSuccessMsg('');
    loadData(false, false);

    return kwardaPtmaService.subscribeToKwardaPtma((info) => {
      if (!info?.type || info.type === 'profil') {
        loadData(Boolean(info?.forceRefresh), true);
      }
    });
  }, [org.code]);

  const orgLabel =
    org.type === 'Kwarda'
      ? `Kwartir Daerah Hizbul Wathan ${org.name}`
      : `Qabilah Hizbul Wathan ${org.name}`;

  const shortOrgTitle =
    org.type === 'Kwarda' ? `Kwarda ${org.name}` : `Qabilah ${org.name}`;

  const hasContent = Boolean(
    profil &&
      (profil.sejarahLengkap?.trim() ||
        profil.sejarahSingkat?.trim() ||
        profil.tahunBerdiri?.trim() ||
        profil.tanggalBerdiri?.trim() ||
        profil.tokohPendiri?.trim() ||
        profil.lokasiAwal?.trim() ||
        profil.nomorSk?.trim() ||
        profil.tonggakSejarah?.trim())
  );

  const milestoneLines = (profil?.tonggakSejarah || '')
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

  const paragraphs = (profil?.sejarahLengkap || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleStartEdit = () => {
    setForm(toFormState(profil));
    setErrorMsg('');
    setSuccessMsg('');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setForm(toFormState(profil));
    setErrorMsg('');
    setIsEditing(false);
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await loadData(true, true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || isSaving) return;

    const cleanSejarahLengkap = form.sejarahLengkap.trim();
    if (!cleanSejarahLengkap) {
      setErrorMsg('Uraian sejarah berdirinya Hizbul Wathan wajib diisi.');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const payload: ProfilOrgItem = {
        id: profil?.id || `profil-${org.code}`,
        orgCode: org.code,
        tahunBerdiri: form.tahunBerdiri.trim(),
        tanggalBerdiri: form.tanggalBerdiri.trim(),
        tokohPendiri: form.tokohPendiri.trim(),
        lokasiAwal: form.lokasiAwal.trim(),
        nomorSk: form.nomorSk.trim(),
        sejarahSingkat: form.sejarahSingkat.trim(),
        sejarahLengkap: cleanSejarahLengkap,
        tonggakSejarah: form.tonggakSejarah.trim(),
        updatedBy: currentUserName?.trim() || profil?.updatedBy || `Pengelola ${shortOrgTitle}`,
        createdAt: profil?.createdAt
      };

      const saved = await kwardaPtmaService.saveProfil(payload);
      setProfil(saved);
      setForm(toFormState(saved));
      setIsEditing(false);
      setSuccessMsg('Profil sejarah berhasil disimpan dan disinkronkan realtime ke Spreadsheet.');
      window.setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan profil sejarah ke Spreadsheet.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden">
      {/* Header Bar */}
      <div className="p-6 sm:p-7 border-b border-gray-100 bg-gradient-to-r from-emerald-50/70 via-white to-amber-50/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Landmark size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-md">
                Profil &amp; Sejarah
              </span>
              <span className="text-[11px] font-semibold text-gray-500">
                Kode Wilayah {org.kodeWilayah}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-display font-black text-gray-900 mt-1">
              Sejarah Berdirinya Hizbul Wathan di {shortOrgTitle}
            </h3>
            <p className="text-xs text-gray-600 mt-0.5">
              Catatan historis pendirian, tokoh perintis, dan perjalanan kaderisasi {orgLabel}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-60"
            title="Sinkronkan ulang data profil dari Spreadsheet"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin text-emerald-600' : 'text-gray-500'} />
            <span>Segarkan</span>
          </button>

          {canManage && !isEditing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <Edit3 size={14} />
              <span>{hasContent ? 'Edit Sejarah' : 'Tulis Sejarah'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Notifications */}
      {(errorMsg || successMsg) && (
        <div className="px-6 pt-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>
      )}

      {/* Body Content */}
      <div className="p-6 sm:p-7">
        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-20 bg-gray-100 rounded-2xl" />
              ))}
            </div>
            <div className="h-32 bg-gray-100 rounded-2xl" />
            <div className="h-40 bg-gray-100 rounded-2xl" />
          </div>
        ) : isEditing ? (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Tahun Berdiri
                </label>
                <input
                  type="text"
                  value={form.tahunBerdiri}
                  onChange={(e) => setForm((prev) => ({ ...prev, tahunBerdiri: e.target.value }))}
                  placeholder="Contoh: 1968 atau 1999"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Tanggal / Momen Pendirian
                </label>
                <input
                  type="text"
                  value={form.tanggalBerdiri}
                  onChange={(e) => setForm((prev) => ({ ...prev, tanggalBerdiri: e.target.value }))}
                  placeholder="Contoh: 18 November 1999"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Lokasi / Pangkalan Awal
                </label>
                <input
                  type="text"
                  value={form.lokasiAwal}
                  onChange={(e) => setForm((prev) => ({ ...prev, lokasiAwal: e.target.value }))}
                  placeholder={org.type === 'Kwarda' ? 'Contoh: Gedung Dakwah Muhammadiyah' : 'Contoh: Kampus Utama / Sekretariat UKM'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Nomor SK / Dasar Pendirian
                </label>
                <input
                  type="text"
                  value={form.nomorSk}
                  onChange={(e) => setForm((prev) => ({ ...prev, nomorSk: e.target.value }))}
                  placeholder="Opsional, misal: SK Kwarwil No. ..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                Tokoh Perintis / Pendiri
              </label>
              <input
                type="text"
                value={form.tokohPendiri}
                onChange={(e) => setForm((prev) => ({ ...prev, tokohPendiri: e.target.value }))}
                placeholder="Tuliskan nama-nama tokoh perintis atau pendiri (pisahkan dengan koma)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                Ringkasan Sejarah (Sorotan Utama)
              </label>
              <textarea
                rows={2}
                value={form.sejarahSingkat}
                onChange={(e) => setForm((prev) => ({ ...prev, sejarahSingkat: e.target.value }))}
                placeholder={`Ringkasan singkat latar belakang lahirnya Hizbul Wathan di ${shortOrgTitle}...`}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                Uraian Lengkap Sejarah Berdirinya Hizbul Wathan <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={8}
                required
                value={form.sejarahLengkap}
                onChange={(e) => setForm((prev) => ({ ...prev, sejarahLengkap: e.target.value }))}
                placeholder={`Tuliskan sejarah lengkap berdirinya Gerakan Kepanduan Hizbul Wathan di ${orgLabel}, mulai dari awal perintisan, kebangkitan kembali pasca Muktamar/Tanwir, hingga peranannya saat ini...`}
                className="w-full px-3.5 py-3 rounded-xl border border-gray-200 text-sm text-gray-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Gunakan baris kosong antar paragraf agar kisah sejarah tampil rapi dan nyaman dibaca.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                Tonggak Sejarah &amp; Perkembangan (1 poin per baris, opsional)
              </label>
              <textarea
                rows={4}
                value={form.tonggakSejarah}
                onChange={(e) => setForm((prev) => ({ ...prev, tonggakSejarah: e.target.value }))}
                placeholder={'Contoh:\n1961: Perintisan awal kepanduan Muhammadiyah di daerah\n1999: Deklarasi kebangkitan kembali Hizbul Wathan\n2023: Penyelenggaraan Musyawarah Daerah / Pelantikan Periode Baru'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-60"
              >
                <X size={14} />
                <span>Batal</span>
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Menyimpan ke Spreadsheet...</span>
                  </>
                ) : (
                  <>
                    <Save size={14} />
                    <span>Simpan Profil Sejarah</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : !hasContent ? (
          <div className="text-center py-12 px-4 bg-gray-50/70 rounded-2xl border border-dashed border-gray-200">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100/70 text-emerald-700 flex items-center justify-center mb-3">
              <History size={26} />
            </div>
            <h4 className="text-base font-bold text-gray-900">
              Sejarah Berdirinya HW {shortOrgTitle} Belum Diisi
            </h4>
            <p className="text-xs text-gray-600 max-w-md mx-auto mt-1.5 leading-relaxed">
              Dokumentasikan sejarah pendirian, tokoh perintis, serta tonggak perjalanan Gerakan Kepanduan Hizbul Wathan di {orgLabel} agar dapat menjadi arsip dan rujukan kader.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={handleStartEdit}
                className="mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Edit3 size={14} />
                <span>Tulis Profil Sejarah Sekarang</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Key Identity Metadata Grid */}
            {(profil?.tahunBerdiri ||
              profil?.tanggalBerdiri ||
              profil?.tokohPendiri ||
              profil?.lokasiAwal ||
              profil?.nomorSk) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {(profil?.tahunBerdiri || profil?.tanggalBerdiri) && (
                  <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100">
                    <div className="flex items-center gap-2 text-emerald-700 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                      <Calendar size={14} />
                      <span>Waktu Berdiri</span>
                    </div>
                    <p className="text-sm font-bold text-gray-900">
                      {profil.tanggalBerdiri || `Tahun ${profil.tahunBerdiri}`}
                    </p>
                    {profil.tanggalBerdiri && profil.tahunBerdiri && !profil.tanggalBerdiri.includes(profil.tahunBerdiri) && (
                      <p className="text-[11px] text-gray-600 mt-0.5">Tahun {profil.tahunBerdiri}</p>
                    )}
                  </div>
                )}

                {profil?.tokohPendiri && (
                  <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-100">
                    <div className="flex items-center gap-2 text-amber-800 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                      <Users size={14} />
                      <span>Tokoh Perintis / Pendiri</span>
                    </div>
                    <p className="text-sm font-bold text-gray-900 leading-snug">
                      {profil.tokohPendiri}
                    </p>
                  </div>
                )}

                {profil?.lokasiAwal && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="flex items-center gap-2 text-slate-700 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                      <MapPin size={14} />
                      <span>Lokasi / Pangkalan Awal</span>
                    </div>
                    <p className="text-sm font-bold text-gray-900 leading-snug">
                      {profil.lokasiAwal}
                    </p>
                  </div>
                )}

                {profil?.nomorSk && (
                  <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100">
                    <div className="flex items-center gap-2 text-blue-800 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                      <FileText size={14} />
                      <span>SK / Dasar Pendirian</span>
                    </div>
                    <p className="text-sm font-bold text-gray-900 leading-snug">
                      {profil.nomorSk}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Highlight Summary */}
            {profil?.sejarahSingkat && (
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-50/80 to-teal-50/40 border-l-4 border-emerald-600 border border-emerald-100">
                <div className="flex items-center gap-2 text-emerald-800 text-xs font-extrabold uppercase tracking-wider mb-1.5">
                  <Sparkles size={14} />
                  <span>Ikhtisar Historis</span>
                </div>
                <p className="text-sm text-emerald-950 font-medium leading-relaxed whitespace-pre-line">
                  {profil.sejarahSingkat}
                </p>
              </div>
            )}

            {/* Full Narrative History */}
            {paragraphs.length > 0 && (
              <div className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-6">
                <h4 className="text-sm font-extrabold text-gray-900 flex items-center gap-2 mb-3.5 pb-3 border-b border-gray-100">
                  <BookOpen size={17} className="text-emerald-700" />
                  <span>Kronik &amp; Sejarah Berdirinya Hizbul Wathan</span>
                </h4>
                <div className="space-y-4 text-sm text-gray-700 leading-relaxed">
                  {paragraphs.map((para, idx) => (
                    <p key={idx} className="whitespace-pre-line">
                      {para}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Historical Milestones */}
            {milestoneLines.length > 0 && (
              <div className="rounded-2xl border border-amber-100 bg-amber-50/30 p-5 sm:p-6">
                <h4 className="text-sm font-extrabold text-gray-900 flex items-center gap-2 mb-4">
                  <History size={17} className="text-amber-700" />
                  <span>Tonggak Sejarah &amp; Perkembangan</span>
                </h4>
                <ol className="space-y-3">
                  {milestoneLines.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="text-sm text-gray-800 leading-relaxed">{line}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Footer Sync Info */}
            {(profil?.updatedAt || profil?.updatedBy) && (
              <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                <div className="flex items-center gap-1.5">
                  <Clock size={13} className="text-emerald-600" />
                  <span>
                    Tersinkronisasi Spreadsheet
                    {profil.updatedAt ? ` • Terakhir diperbarui ${formatSyncTime(profil.updatedAt)}` : ''}
                  </span>
                </div>
                {profil.updatedBy && (
                  <span>Oleh: <strong className="text-gray-700">{profil.updatedBy}</strong></span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
