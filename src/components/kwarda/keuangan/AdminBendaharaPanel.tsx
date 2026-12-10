import React, { useEffect, useRef, useState } from 'react';
import {
  Phone,
  Upload,
  CheckCircle2,
  Power,
  Edit2,
  Lock,
} from 'lucide-react';
import { FinanceEntityStatus, FinanceTreasurerContact, User } from '../../../types';
import { canManageBendaharaContact } from '../../../utils/authRoles';
import {
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from '../../../utils/keuanganUtils';
import { PROFILE_DRIVE_FOLDER_ID, uploadImageToDrive } from '../../../utils/imageUploadUtils';
import { kwardaKeuanganService } from '../../../services/kwardaKeuanganService';
import { BendaharaContactCard } from './FinanceStatusBadge';

interface AdminBendaharaPanelProps {
  treasurer: FinanceTreasurerContact | null;
  currentUser: User | null;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export const AdminBendaharaPanel: React.FC<AdminBendaharaPanelProps> = ({
  treasurer,
  currentUser,
  onChanged,
  onNotify,
}) => {
  const canEdit = canManageBendaharaContact(currentUser);

  const [isEditing, setIsEditing] = useState(!treasurer);
  const [namaBendahara, setNamaBendahara] = useState(treasurer?.namaBendahara || '');
  const [jabatan, setJabatan] = useState(treasurer?.jabatan || 'Bendahara Kwartir Wilayah');
  const [noWhatsapp, setNoWhatsapp] = useState(treasurer?.noWhatsapp || '');
  const [email, setEmail] = useState(treasurer?.email || '');
  const [fotoUrl, setFotoUrl] = useState(treasurer?.fotoUrl || '');
  const [keterangan, setKeterangan] = useState(
    treasurer?.keterangan ||
      'Hubungi kami apabila terdapat ketidaksesuaian nominal tagihan, konfirmasi bukti transfer, atau klarifikasi pelunasan iuran.'
  );
  const [status, setStatus] = useState<FinanceEntityStatus>(treasurer?.status || 'aktif');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (treasurer) {
      setNamaBendahara(treasurer.namaBendahara || '');
      setJabatan(treasurer.jabatan || 'Bendahara Kwartir Wilayah');
      setNoWhatsapp(treasurer.noWhatsapp || '');
      setEmail(treasurer.email || '');
      setFotoUrl(treasurer.fotoUrl || '');
      setKeterangan(treasurer.keterangan || '');
      setStatus(treasurer.status || 'aktif');
    }
  }, [treasurer]);

  const normalizedPreview = normalizeWhatsappNumber(noWhatsapp);

  const previewTreasurer: FinanceTreasurerContact | null = namaBendahara.trim()
    ? {
        id: treasurer?.id || 'treasurer-main',
        namaBendahara: namaBendahara.trim(),
        jabatan: jabatan.trim() || 'Bendahara Kwartir Wilayah',
        noWhatsapp: normalizedPreview,
        email: email.trim(),
        fotoUrl: fotoUrl.trim(),
        keterangan: keterangan.trim(),
        status,
        updatedAt: treasurer?.updatedAt || new Date().toISOString(),
      }
    : null;

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const res = await uploadImageToDrive(file, {
        prefix: 'Bendahara_Profil',
        nameHint: namaBendahara || 'Bendahara',
        folder: 'Profil',
        folderId: PROFILE_DRIVE_FOLDER_ID,
        maxDim: 500,
        quality: 0.84,
      });
      if (res.url) {
        setFotoUrl(res.url);
        if (res.isDriveUrl) {
          onNotify('success', 'Foto profil Bendahara berhasil diunggah ke Google Drive.');
        } else if (res.error) {
          onNotify('error', res.error);
        }
      }
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengunggah foto profil.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onNotify('error', 'Anda tidak memiliki kewenangan mengubah pengaturan Kontak Bendahara.');
      return;
    }
    setSaving(true);
    try {
      await kwardaKeuanganService.saveTreasurerContact(
        {
          id: treasurer?.id || 'treasurer-main',
          namaBendahara: namaBendahara.trim(),
          jabatan: jabatan.trim() || 'Bendahara Kwartir Wilayah',
          noWhatsapp: noWhatsapp.trim(),
          email: email.trim(),
          fotoUrl: fotoUrl.trim(),
          keterangan: keterangan.trim(),
          status,
        },
        currentUser
      );
      onNotify('success', 'Pengaturan Kontak Bendahara berhasil disimpan dan diterapkan ke seluruh Kwarda / PTMA.');
      setIsEditing(false);
      onChanged();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan kontak Bendahara.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleStatus = async () => {
    if (!treasurer || !canEdit) return;
    const nextStatus: FinanceEntityStatus = treasurer.status === 'aktif' ? 'tidak_aktif' : 'aktif';
    setSaving(true);
    try {
      await kwardaKeuanganService.saveTreasurerContact(
        {
          id: treasurer.id,
          namaBendahara: treasurer.namaBendahara,
          jabatan: treasurer.jabatan,
          noWhatsapp: treasurer.noWhatsapp,
          email: treasurer.email,
          fotoUrl: treasurer.fotoUrl,
          keterangan: treasurer.keterangan,
          status: nextStatus,
        },
        currentUser
      );
      setStatus(nextStatus);
      onNotify(
        'success',
        `Kontak Bendahara berhasil ${nextStatus === 'aktif' ? 'diaktifkan' : 'dinonaktifkan'}.`
      );
      onChanged();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengubah status kontak Bendahara.');
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center space-y-3">
        <Lock size={28} className="mx-auto text-amber-600" />
        <h4 className="text-base font-display font-black text-slate-900">
          Pengaturan Kontak Bendahara Terbatas
        </h4>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Hanya Super Admin atau administrator dengan kewenangan pengaturan kontak yang dapat mengubah data Kontak Bendahara.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Form Card */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base sm:text-lg font-display font-black text-slate-900 flex items-center gap-2">
              <Phone size={18} className="text-emerald-600" />
              <span>Pengaturan Kontak Bendahara Wilayah</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kontak utama Bendahara yang ditampilkan pada dashboard seluruh Kwarda / Qabilah PTMA dan terhubung langsung ke WhatsApp Click-to-Chat.
            </p>
          </div>

          {treasurer && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 size={13} />
                  <span>Edit Kontak</span>
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleQuickToggleStatus}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  treasurer.status === 'aktif'
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                }`}
              >
                <Power size={13} />
                <span>{treasurer.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</span>
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                1. Nama Bendahara <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={namaBendahara}
                onChange={(e) => setNamaBendahara(e.target.value)}
                disabled={!isEditing && Boolean(treasurer)}
                placeholder="Contoh: Ramanda H. Ahmad Fauzi"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-70"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                2. Jabatan <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                disabled={!isEditing && Boolean(treasurer)}
                placeholder="Contoh: Bendahara Kwartir Wilayah HW Jawa Tengah"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-70"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                3. Nomor WhatsApp <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                value={noWhatsapp}
                onChange={(e) => setNoWhatsapp(e.target.value)}
                disabled={!isEditing && Boolean(treasurer)}
                placeholder="Contoh: 081234567890 atau 6281234567890"
                className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-70"
                required
              />
              {normalizedPreview && (
                <p className="text-[11px] text-emerald-700 mt-1 font-mono">
                  Format WA: https://wa.me/{normalizedPreview} ({formatWhatsappDisplay(normalizedPreview)})
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                4. Email (Opsional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!isEditing && Boolean(treasurer)}
                placeholder="bendahara@hwjateng.com"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-70"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                5. Foto Profil Bendahara (Opsional)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={fotoUrl}
                  onChange={(e) => setFotoUrl(e.target.value)}
                  disabled={!isEditing && Boolean(treasurer)}
                  placeholder="Tautan Google Drive / URL foto atau unggah gambar..."
                  className="flex-1 px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-70"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadPhoto}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto || (!isEditing && Boolean(treasurer))}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Upload size={14} />
                  <span>{uploadingPhoto ? 'Mengunggah...' : 'Unggah Foto'}</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                6. Keterangan / Informasi Tambahan
              </label>
              <textarea
                rows={2}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                disabled={!isEditing && Boolean(treasurer)}
                placeholder="Jam layanan bendahara, rekening resmi Kwarwil, atau catatan konfirmasi pembayaran..."
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                7. Status Kontak
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FinanceEntityStatus)}
                disabled={!isEditing && Boolean(treasurer)}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-500 focus:outline-none disabled:opacity-70"
              >
                <option value="aktif">Aktif (Tampil di Dashboard Kwarda / PTMA)</option>
                <option value="tidak_aktif">Tidak Aktif (Disembunyikan)</option>
              </select>
            </div>
          </div>

          {(isEditing || !treasurer) && (
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              {treasurer && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setNamaBendahara(treasurer.namaBendahara);
                    setJabatan(treasurer.jabatan);
                    setNoWhatsapp(treasurer.noWhatsapp);
                    setEmail(treasurer.email || '');
                    setFotoUrl(treasurer.fotoUrl || '');
                    setKeterangan(treasurer.keterangan || '');
                    setStatus(treasurer.status);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <CheckCircle2 size={15} />
                <span>{saving ? 'Menyimpan...' : 'Simpan Kontak'}</span>
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Live Preview */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-slate-500 px-1">
          Pratinjau Tampilan di Dashboard Kwarda / Qabilah PTMA:
        </p>
        <BendaharaContactCard
          treasurer={previewTreasurer}
          orgName="Kwarda Kabupaten Banjarnegara (Contoh)"
        />
      </div>
    </div>
  );
};
