import { safeStorageSet } from '../utils/safeStorage';
import React from 'react';
import { motion } from 'motion/react';
import { 
  User as UserIcon, 
  Mail, 
  Phone, 
  MapPin, 
  GraduationCap, 
  ShieldCheck, 
  ShieldAlert,
  Shield,
  Award,
  LogOut,
  ChevronRight,
  ExternalLink,
  Edit2,
  Save,
  X,
  Lock,
  Camera,
  Check,
  Calendar,
  Building2,
  QrCode
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService } from '../services/sheetsService';
import { User, UserRole } from '../types';
import { formatTempatTanggalLahir, normalizeDateForInput } from '../lib/utils';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { cn, safeJsonParse } from '../lib/utils';
import { KWARDA_QABILAH_JATENG } from '../data/kwardaList';
import { syncRolesAndPelatihan } from '../utils/trainingUtils';
import { uploadImageToDrive, PROFILE_DRIVE_FOLDER_ID } from '../utils/imageUploadUtils';
import { SmartAvatarImg } from '../components/common/SmartAvatarImg';
import { getDriveDirectLink } from '../lib/utils';
import { isAdminPortalUser } from '../utils/authRoles';
import RoleUpgradeRequestModal, { RoleUpgradeTarget } from '../components/upgrade/RoleUpgradeRequestModal';
import { DEFAULT_MEDKOM_WA, getRoleUpgradeConfig } from '../utils/roleUpgradeConfig';
import { DigitalMemberCardModal } from '../components/qr/DigitalMemberCardModal';
import { MemberAttendanceHistorySection } from '../components/qr/MemberAttendanceHistorySection';
import { qrAttendanceService } from '../services/qrAttendanceService';

const ProfileItem = ({ icon: Icon, label, value }: { icon: any, label: string, value: string }) => (
  <div className="flex items-center gap-4 p-4">
    <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center text-gray-400">
      <Icon size={18} />
    </div>
    <div className="flex-1">
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{label}</p>
      <p className="text-sm font-semibold text-gray-800">{value || '-'}</p>
    </div>
  </div>
);

const ROLE_LABELS: Record<string, string> = {
  umum: 'Umum',
  umum_pandu: 'Umum Pandu',
  sugli: 'Dewan Sugli',
  kwarda: 'Kwarda / Qabilah PTMA',
  jati1: 'Jaya Melati 1 (Jati 1)',
  jati2: 'Jaya Melati 2 (Jati 2)',
  jawi: 'Jaya Pertiwi (Jawi)',
  jari1: 'Jaya Matahari 1 (Jari 1)',
  jari2: 'Jaya Matahari 2 (Jari 2)',
  admin_pandu: 'Admin Pandu',
  admin_bendahara: 'Admin Bendahara',
  admin: 'Admin Petugas',
  superadmin: 'Super Admin'
};

const APPROVAL_ROLE_OPTIONS = [
  { id: 'jati1', label: 'Jaya Melati 1 (Jati 1)', desc: 'Akses materi & modul tingkat Jaya Melati 1', aliases: ['jati1', 'jayamelati1'] },
  { id: 'jati2', label: 'Jaya Melati 2 (Jati 2)', desc: 'Akses materi & modul tingkat Jaya Melati 2', aliases: ['jati2', 'jayamelati2'] },
  { id: 'jari1', label: 'Jaya Matahari 1 (Jari 1)', desc: 'Akses pelatih & materi tingkat Jaya Matahari 1', aliases: ['jari1', 'jayamatahari1'] },
  { id: 'sugli', label: 'Dewan Sugli', desc: 'Akses koordinasi & materi Dewan Sugli', aliases: ['sugli', 'sugli_daerah', 'sugli_wilayah'] },
  { id: 'kwarda', label: 'Kwarda / Qabilah PTMA', desc: 'Akses pengelolaan Kwarda & Qabilah PTMA', aliases: ['kwarda', 'ptma', 'admin_kwarda', 'qabilah_ptma'] }
];

export default function ProfilePage() {
  const location = useLocation();
  const { user, isAuthenticated, logout, updateUser, setAuth, activeRole, setActiveRole } = useAuthStore();
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  const [highlightKta, setHighlightKta] = React.useState(false);
  const ktaInputRef = React.useRef<HTMLInputElement>(null);
  const [loading, setLoading] = React.useState(false);
  const [upgradeModalRole, setUpgradeModalRole] = React.useState<RoleUpgradeTarget | null>(null);
  const [showDigitalCardModal, setShowDigitalCardModal] = React.useState(false);
  const [upgradeFeeMap, setUpgradeFeeMap] = React.useState<Record<string, string>>({});
  const [waNumber, setWaNumber] = React.useState(DEFAULT_MEDKOM_WA);
  const [message, setMessage] = React.useState<{type: 'success' | 'error', text: string} | null>(null);
  const [trainingActivities, setTrainingActivities] = React.useState<any[]>([]);
  const isSuperAdminUser = Boolean(user?.role === 'superadmin' || (Array.isArray(user?.roles) && user.roles.includes('superadmin')));
  const hasKwardaPtmaRole = React.useMemo(() => {
    const roleList = Array.isArray(user?.roles) && user.roles.length > 0
      ? user.roles.map((r) => String(r || '').trim().toLowerCase())
      : [String(user?.role || '').trim().toLowerCase()];
    const active = String(activeRole || user?.activeRole || '').trim().toLowerCase();
    const combined = [...roleList, active].filter(Boolean);
    return combined.some((r) => ['kwarda', 'ptma', 'admin_kwarda', 'qabilah_ptma', 'kwarda_ptma'].includes(r));
  }, [user?.roles, user?.role, user?.activeRole, activeRole]);

  React.useEffect(() => {
    const state = location.state as { openEdit?: boolean; focusKta?: boolean } | null;
    if (state?.openEdit && !isSuperAdminUser) {
      setIsEditing(true);
      if (state.focusKta) {
        setHighlightKta(true);
        setTimeout(() => {
          ktaInputRef.current?.focus();
          ktaInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 180);
      }
    }
  }, [location.state, isSuperAdminUser]);

  React.useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await sheetsService.getSettings();
        if (settings && settings.trainingActivities) {
          setTrainingActivities(settings.trainingActivities);
        }
        if (settings && Array.isArray(settings.upgradeFees)) {
          const map: Record<string, string> = {};
          settings.upgradeFees.forEach((fee: any) => {
            const key = String(fee.id || fee.key || '').trim().toLowerCase();
            const val = String(fee.value || fee.price || '').trim();
            if (key && val) map[key] = val;
          });
          setUpgradeFeeMap(map);
        }
        if (settings?.waConfirmation) {
          setWaNumber(settings.waConfirmation);
        }
      } catch (e) {
        console.error('Error loading training activities in ProfilePage:', e);
      }
    };
    loadSettings();
  }, []);
  
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Ukuran foto maksimal 10MB' });
      return;
    }

    try {
      setLoading(true);
      const uploaded = await uploadImageToDrive(file, {
        prefix: 'Profil',
        folder: 'Profil',
        folderId: PROFILE_DRIVE_FOLDER_ID,
        nameHint: user?.namaLengkap || 'Anggota',
        maxDim: 400,
        quality: 0.78
      });
      const finalPhotoUrl = uploaded.isDriveUrl
        ? (getDriveDirectLink(uploaded.previewUrl || uploaded.url) || uploaded.previewUrl || uploaded.url)
        : (uploaded.previewUrl || uploaded.url);
      setFormData(prev => ({ ...prev, photo: finalPhotoUrl }));

      if (!isEditing && user) {
        const updatedUser = { ...user, photo: finalPhotoUrl };
        const saveRes = await sheetsService.saveMember(updatedUser, { allowRoleAndActivationChange: false });
        if (saveRes?.error) {
          throw new Error(saveRes.error);
        }
        const syncedPhotoUrl = saveRes?.member?.photo || finalPhotoUrl;
        setFormData(prev => ({ ...prev, photo: syncedPhotoUrl }));
        updateUser({ photo: syncedPhotoUrl });

        if (!uploaded.isDriveUrl && syncedPhotoUrl.startsWith('data:')) {
          setMessage({
            type: 'error',
            text:
              uploaded.error ||
              saveRes?.driveWarning ||
              'Foto belum tersimpan ke Google Drive (masih lokal). Pastikan Code.gs terbaru sudah di-deploy ulang dan izin Google Drive disetujui.'
          });
        } else if (saveRes?.synced === false) {
          setMessage({
            type: 'error',
            text: saveRes.message || 'Foto gagal tersimpan realtime ke Google Spreadsheet. Cek koneksi/URL Web App.'
          });
        } else {
          await fetchFreshProfile(false);
          setMessage({
            type: 'success',
            text: 'Foto profil berhasil diunggah ke Google Drive & tersimpan realtime di Spreadsheet!'
          });
          setTimeout(() => setMessage(null), 3500);
        }
      } else if (!uploaded.isDriveUrl) {
        setMessage({
          type: 'error',
          text: uploaded.error || 'Foto belum berhasil diunggah ke Google Drive.'
        });
      }
    } catch (err: any) {
      console.error('Error auto saving photo:', err);
      setMessage({ type: 'error', text: 'Gagal memperbarui foto profil: ' + (err.message || 'Error') });
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };
  
  const [superAdminPass, setSuperAdminPass] = React.useState({
    newPassword: '',
    confirmPassword: ''
  });
  const [savingSuperPass, setSavingSuperPass] = React.useState(false);

  const handleSaveSuperAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setMessage(null);
    const nextPass = superAdminPass.newPassword.trim();
    const confirmPass = superAdminPass.confirmPassword.trim();
    if (nextPass.length < 5) {
      setMessage({ type: 'error', text: 'Password baru minimal 5 karakter.' });
      return;
    }
    if (nextPass !== confirmPass) {
      setMessage({ type: 'error', text: 'Konfirmasi password baru tidak sama.' });
      return;
    }
    setSavingSuperPass(true);
    try {
      const res = await sheetsService.updateSuperAdminPassword(user, nextPass);
      setSuperAdminPass({ newPassword: '', confirmPassword: '' });
      setMessage({ type: 'success', text: res?.message || 'Password Super Admin berhasil diperbarui!' });
      setTimeout(() => setMessage(null), 4000);
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Gagal memperbarui password Super Admin.' });
    } finally {
      setSavingSuperPass(false);
    }
  };

  // Form state
  const [formData, setFormData] = React.useState({
    namaLengkap: user?.namaLengkap || '',
    noKta: (user as any)?.noKta || (user as any)?.nomorKta || (user as any)?.nbm || '',
    tempatLahir: user?.tempatLahir || '',
    tanggalLahir: normalizeDateForInput(user?.tanggalLahir || (user as any)?.tanggallahir || ''),
    golongan: user?.golongan === 'Pelatih' ? 'Dewasa' : (user?.golongan || 'Penghela'),
    golonganPelatih: (user as any)?.golonganPelatih || (['Athfal', 'Pengenal', 'Penghela', 'Penuntun'].includes(user?.golongan || '') ? user?.golongan : 'Penghela'),
    pendidikan: user?.pendidikan || 'SMA/SMK/MA',
    noHp: user?.noHp || '',
    alamat: user?.alamat || '',
    sosmed: user?.sosmed || '',
    asalKwarda: user?.asalKwarda || '',
    qabilah: user?.qabilah || '',
    pelatihan: user?.pelatihan || [],
    role: user?.role || 'umum',
    roles: Array.isArray(user?.roles) ? user.roles : (user?.role ? [user.role] : ['umum']),
    password: '', // New password field
    photo: user?.photo || '',
  });

  // Update formData when user changes
  React.useEffect(() => {
    if (user && !isEditing) {
      const rolesArr = Array.isArray(user.roles) ? user.roles : (user.role ? [user.role] : ['umum']);
      setFormData({
        namaLengkap: user.namaLengkap || '',
        noKta: (user as any)?.noKta || (user as any)?.nomorKta || (user as any)?.nbm || '',
        tempatLahir: user.tempatLahir || '',
        tanggalLahir: normalizeDateForInput(user.tanggalLahir || (user as any)?.tanggallahir || ''),
        golongan: user.golongan === 'Pelatih' ? 'Dewasa' : (user.golongan || 'Penghela'),
        golonganPelatih: (user as any)?.golonganPelatih || (['Athfal', 'Pengenal', 'Penghela', 'Penuntun'].includes(user.golongan || '') ? user.golongan : 'Penghela'),
        pendidikan: user.pendidikan || 'SMA/SMK/MA',
        noHp: user.noHp || '',
        alamat: user.alamat || '',
        sosmed: user.sosmed || '',
        asalKwarda: user.asalKwarda || '',
        qabilah: user.qabilah || '',
        pelatihan: user.pelatihan || [],
        role: user.role || 'umum',
        roles: rolesArr,
        password: '',
        photo: user.photo || '',
      });
    }
  }, [user, isEditing]);

  const fetchFreshProfile = async (showLoadingSpinner = false) => {
    if (!user) return;
    if (showLoadingSpinner) setIsRefreshing(true);
    try {
      const members = await sheetsService.getMembers(true);
      const freshUser = members.find(
        (m) => m.id === user.id || (m.email && user.email && m.email.toLowerCase().trim() === user.email.toLowerCase().trim())
      );
      if (freshUser) {
        const currentUser = useAuthStore.getState().user || user;
        const freshRoles = (Array.isArray(freshUser.roles) && freshUser.roles.length > 0
          ? freshUser.roles
          : (freshUser.role ? [freshUser.role] : ['umum'])) as UserRole[];
        const cleanTgl = normalizeDateForInput(freshUser.tanggalLahir || (freshUser as any)?.tanggallahir || currentUser.tanggalLahir || '');
        const freshUpgrades = Array.isArray(freshUser.upgradeRequests)
          ? freshUser.upgradeRequests
          : safeJsonParse(freshUser.upgradeRequests, []);

        const mergedUser: User = {
          ...currentUser,
          ...freshUser,
          role: freshRoles[0] || 'umum',
          roles: freshRoles,
          activeRole: freshRoles.includes(currentUser.activeRole as UserRole)
            ? currentUser.activeRole
            : (freshRoles[0] || 'umum'),
          upgradeRequests: Array.isArray(freshUpgrades) ? freshUpgrades : [],
          upgradeRequestDetails: freshUser.upgradeRequestDetails || currentUser.upgradeRequestDetails,
          namaLengkap: freshUser.namaLengkap && freshUser.namaLengkap !== 'Tanpa Nama' ? freshUser.namaLengkap : currentUser.namaLengkap,
          noKta: (freshUser as any).noKta ?? (freshUser as any).nomorKta ?? (freshUser as any).nbm ?? (currentUser as any).noKta ?? '',
          nomorKta: (freshUser as any).noKta ?? (freshUser as any).nomorKta ?? (freshUser as any).nbm ?? (currentUser as any).noKta ?? '',
          nbm: (freshUser as any).noKta ?? (freshUser as any).nomorKta ?? (freshUser as any).nbm ?? (currentUser as any).nbm ?? '',
          tempatLahir: freshUser.tempatLahir ?? currentUser.tempatLahir ?? '',
          tanggalLahir: cleanTgl,
          noHp: freshUser.noHp ?? currentUser.noHp ?? '',
          alamat: freshUser.alamat ?? currentUser.alamat ?? '',
          asalKwarda: freshUser.asalKwarda ?? currentUser.asalKwarda ?? '',
          qabilah: freshUser.qabilah ?? currentUser.qabilah ?? '',
          sosmed: freshUser.sosmed ?? currentUser.sosmed ?? '',
          pendidikan: freshUser.pendidikan || currentUser.pendidikan,
          golongan: freshUser.golongan || currentUser.golongan,
          statusAktivasi: freshUser.statusAktivasi || currentUser.statusAktivasi || 'Belum Aktif',
          statusPembayaran: freshUser.statusPembayaran || currentUser.statusPembayaran || 'Belum Bayar',
          golonganPelatih: (freshUser as any).golonganPelatih || (currentUser as any).golonganPelatih,
          photo: freshUser.photo || currentUser.photo || ''
        };
        updateUser(mergedUser);
      }
    } catch (e) {
      console.error('Error fetching fresh profile info:', e);
    } finally {
      if (showLoadingSpinner) setIsRefreshing(false);
    }
  };

  const handleOpenUpgradeModal = (roleId: string, roleLabel: string) => {
    const cfg = getRoleUpgradeConfig(roleId, roleLabel, upgradeFeeMap[roleId]);
    setUpgradeModalRole({
      id: roleId,
      label: roleLabel,
      price: upgradeFeeMap[roleId] || cfg.defaultFee
    });
  };

  const handleRoleUpgradeSubmitted = async (result: {
    roleId: string;
    roleLabel: string;
    noKta: string;
    documentUrl: string;
    upgradeRequests: string[];
    upgradeRequestDetails?: Record<string, any>;
  }) => {
    if (!user) return;
    updateUser({
      ...user,
      noKta: result.noKta || user.noKta,
      nomorKta: result.noKta || (user as any).nomorKta,
      nbm: result.noKta || user.nbm,
      upgradeRequests: result.upgradeRequests,
      upgradeRequestDetails: result.upgradeRequestDetails || user.upgradeRequestDetails
    });
    setMessage({
      type: 'success',
      text: `Pengajuan role ${result.roleLabel} berhasil tersimpan realtime di Spreadsheet dan menunggu verifikasi Admin / Super Admin.`
    });
    await fetchFreshProfile(false);
  };

  React.useEffect(() => {
    fetchFreshProfile();
  }, [user?.id]);

  if (!isAuthenticated) return <Navigate to="/login" />;

  const handleRefresh = async () => {
    await fetchFreshProfile(true);
  };

  const handleSave = async () => {
    if (!user) return;
    setMessage(null);
    try {
      setLoading(true);

      // Special check for super admin
      if (user.id === 'super-admin') {
        throw new Error('Akun Super Admin (Demo) tidak dapat diubah datanya.');
      }
      
      // Member profile edits NEVER alter approved roles or account activation status (strictly Admin / Super Admin only)
      const approvedRoles: string[] = Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles.map(String) : [String(user?.role || 'umum')];
      const primaryRole = String(user?.role || approvedRoles[0] || 'umum');
      const isJM = approvedRoles.some((r) => ['jari1', 'jari2', 'jayamatahari1', 'jayamatahari2'].includes(r.toLowerCase())) || primaryRole === 'jari1' || primaryRole === 'jari2';
      const synced = syncRolesAndPelatihan(approvedRoles, formData.pelatihan || user?.pelatihan || [], primaryRole, true);

      const cleanTgl = normalizeDateForInput(formData.tanggalLahir || '');

      const cleanNoKta = String(formData.noKta || '').trim();
      const payload = {
        ...user,
        ...formData,
        noKta: cleanNoKta,
        nomorKta: cleanNoKta,
        nbm: cleanNoKta,
        previousEmail: user.email || '',
        previousName: user.namaLengkap || '',
        tempatLahir: (formData.tempatLahir ?? '').trim(),
        tanggalLahir: cleanTgl,
        noHp: (formData.noHp ?? '').trim(),
        alamat: (formData.alamat ?? '').trim(),
        sosmed: (formData.sosmed ?? '').trim(),
        asalKwarda: formData.asalKwarda ?? '',
        qabilah: formData.qabilah ?? '',
        role: primaryRole,
        roles: synced.roles,
        pelatihan: formData.pelatihan || [],
        activeRole: synced.roles.includes(user?.activeRole as any) ? user?.activeRole : primaryRole,
        golongan: String(formData.golongan || '').trim() || 'Dewasa',
        golonganPelatih: isJM ? String(formData.golonganPelatih || '').trim() : String((user as any)?.golonganPelatih || '').trim(),
        photo: formData.photo || user.photo || ''
      };
      
      // Only include password in payload if it is not empty
      if (!formData.password) {
        delete (payload as any).password;
      }
      
      // Save member via sheetsService with role & activation fields strictly locked
      const res = await sheetsService.saveMember(payload, { allowRoleAndActivationChange: false });
      
      if (res && res.error) {
        throw new Error(res.error);
      }

      // Update local state - Merge with current user to keep fields not in formData
      const { password, ...formDataWithoutPassword } = formData;
      const syncedPhoto = res?.member?.photo || payload.photo;
      updateUser({
        ...user,
        ...formDataWithoutPassword,
        noKta: cleanNoKta,
        nomorKta: cleanNoKta,
        nbm: cleanNoKta,
        tempatLahir: payload.tempatLahir,
        tanggalLahir: payload.tanggalLahir,
        role: payload.role as UserRole,
        roles: payload.roles as UserRole[],
        activeRole: payload.activeRole as UserRole,
        golongan: payload.golongan,
        golonganPelatih: payload.golonganPelatih,
        photo: syncedPhoto
      } as any);
      setFormData(prev => ({ ...prev, photo: syncedPhoto }));
      setHighlightKta(false);
      
      // Fetch fresh profile immediately from Spreadsheet to ensure perfect sync
      await fetchFreshProfile(false);

      // Automatically activate Digital Member Card & opaque QR Code when Nomor KTA HW Jateng is saved
      let cardActivatedText = '';
      if (cleanNoKta && cleanNoKta !== '-' && cleanNoKta.length >= 3) {
        try {
          const cardRes = await qrAttendanceService.getMyDigitalCard({
            ...user,
            ...payload,
            noKta: cleanNoKta
          } as User);
          if (cardRes.status === 'AKTIF') {
            cardActivatedText = ' Kartu Anggota Digital & QR Code Anda telah aktif otomatis.';
          }
        } catch {
          // Non-blocking: card can still be opened from the Kartu Anggota Digital button
        }
      }
      
      setIsEditing(false);
      setMessage({ type: 'success', text: `Data anggota berhasil diperbarui dan tersinkron realtime ke Google Spreadsheet.${cardActivatedText}` });
      
      // Clear message after 4 seconds
      setTimeout(() => setMessage(null), 4000);
    } catch (error: any) {
      console.error('Update profile error:', error);
      setMessage({ 
        type: 'error', 
        text: `Gagal memperbaharui profil: ${error.message || 'Cek koneksi internet atau konfigurasi API'}` 
      });
    } finally {
      setLoading(false);
    }
  };

  if (isSuperAdminUser) {
    return (
      <div className="w-full space-y-6 pb-12">
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "p-3.5 rounded-2xl text-xs font-bold border",
              message.type === 'success'
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-700"
            )}
          >
            {message.text}
          </motion.div>
        )}

        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-100">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-600 to-red-700 text-white flex items-center justify-center shadow-md shadow-rose-500/20 shrink-0">
                <Lock size={22} />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-display font-black text-slate-900">
                  Ubah Password Super Admin
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Akun: <span className="font-bold text-slate-700">{user?.namaLengkap || 'Super Admin'}</span> ({user?.email || 'admin@hw.org'})
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-xl bg-red-50 text-red-700 border border-red-200 text-[11px] font-black uppercase tracking-wider">
              <Shield size={13} /> Khusus Super Admin
            </span>
          </div>

          <form onSubmit={handleSaveSuperAdminPassword} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                  Password Baru *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="password"
                    required
                    minLength={5}
                    value={superAdminPass.newPassword}
                    onChange={(e) => setSuperAdminPass((p) => ({ ...p, newPassword: e.target.value }))}
                    placeholder="Minimal 5 karakter"
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-10 pr-4 text-xs font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                  Konfirmasi Password Baru *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="password"
                    required
                    minLength={5}
                    value={superAdminPass.confirmPassword}
                    onChange={(e) => setSuperAdminPass((p) => ({ ...p, confirmPassword: e.target.value }))}
                    placeholder="Ulangi password baru"
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-10 pr-4 text-xs font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-[11px] text-slate-500">
                Gunakan kombinasi huruf dan angka yang kuat untuk menjaga keamanan akun Super Admin.
              </p>
              <button
                type="submit"
                disabled={savingSuperPass}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-rose-500/20 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                <Save size={15} />
                <span>{savingSuperPass ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-24 sm:pb-32">
      {/* Dashboard Header */}
      <section className="pt-2">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-display font-bold text-gray-800">
            {isEditing ? 'Ubah Profil' : 'Dasbor Anggota'}
          </h2>
          <div className="flex gap-2">
            {!isEditing ? (
              <>
                <button 
                  onClick={() => setIsEditing(true)}
                  className="p-2 text-hw-blue hover:bg-hw-blue/5 rounded-xl transition-all flex items-center gap-2"
                >
                  <span className="text-[10px] font-bold">Edit</span>
                  <Edit2 size={18} />
                </button>
                <button 
                  onClick={handleRefresh}
                  className={cn("p-2 text-hw-green hover:bg-hw-green/5 rounded-xl transition-all", isRefreshing && "animate-spin")}
                  title="Refresh Data"
                >
                  <ShieldCheck size={20} />
                </button>
              </>
            ) : (
              <button 
                onClick={() => setIsEditing(false)}
                className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
              >
                <X size={20} />
              </button>
            )}
          </div>
        </div>
        
        {/* Profile Update Prompt */}
        {!isEditing && (
          <div className="mb-4 p-3 bg-hw-blue/5 border border-hw-blue/10 rounded-2xl flex items-center justify-between gap-3">
            <p className="text-[10px] font-medium text-hw-blue leading-tight">
              Lengkapi data profil Anda untuk memudahkan koordinasi dan verifikasi anggota HW.
            </p>
            <button 
              onClick={() => setIsEditing(true)}
              className="shrink-0 px-3 py-1.5 bg-hw-blue text-white text-[9px] font-black uppercase rounded-lg shadow-sm"
            >
              Update Sekarang
            </button>
          </div>
        )}

        {/* Profile Card / Edit Form Header */}
        {message && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "mb-4 p-3 rounded-xl text-xs font-bold text-center border",
              message.type === 'success' ? "bg-hw-green/10 border-hw-green/20 text-hw-green" : "bg-red-50 border-red-100 text-red-500"
            )}
          >
            {message.text}
          </motion.div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Avatar & Quick Actions */}
          <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <div className="relative p-6 bg-white rounded-3xl shadow-xs border border-slate-200/80 overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-emerald-500/10 to-sky-500/10 rounded-full -mr-16 -mt-16 pointer-events-none"></div>
              <div className="flex flex-row lg:flex-col lg:text-center items-center gap-4">
                <div className="relative shrink-0">
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handlePhotoChange} 
                    accept="image/*" 
                    className="hidden" 
                  />
                  <div className="w-20 h-20 lg:w-24 lg:h-24 rounded-2xl bg-slate-50 flex items-center justify-center border-4 border-white shadow-md overflow-hidden text-slate-300 relative group">
                    <SmartAvatarImg
                      src={formData.photo || user?.photo}
                      alt={user?.namaLengkap || 'Foto Profil'}
                      fallback={<UserIcon size={40} />}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute inset-0 bg-black/40 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Ubah Foto Profil"
                    >
                      <Camera size={20} />
                    </button>
                  </div>
                  {!isEditing && (
                    <div className={cn(
                      "absolute -bottom-1 -right-1 w-6 h-6 text-white rounded-lg flex items-center justify-center border-2 border-white shadow-sm",
                      user?.isVerified ? "bg-emerald-600" : "bg-rose-500"
                    )}>
                      {user?.isVerified ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0 lg:w-full">
                  {isEditing ? (
                    <div className="space-y-1 text-left">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Nama Lengkap</label>
                      <input 
                        type="text"
                        value={formData.namaLengkap || ''}
                        onChange={(e) => setFormData({...formData, namaLengkap: e.target.value})}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-teal-500 transition-all"
                      />
                      <div className="mt-1 flex flex-wrap gap-1">
                        {user?.roles && user.roles.length > 0 ? (
                          user.roles.map((r: string) => (
                            <span key={`edit-role-${r}`} className="px-2 py-0.5 rounded-md bg-emerald-50 text-teal-700 text-[9px] font-black uppercase tracking-wider">
                              {ROLE_LABELS[r] || r}
                            </span>
                          ))
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-teal-700 text-[9px] font-black uppercase tracking-wider">
                            {ROLE_LABELS[user?.role || 'umum']}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <h3 className="text-lg font-bold text-slate-800 leading-tight truncate">{user?.namaLengkap}</h3>
                      <p className="text-xs text-slate-400 font-medium mb-2.5 truncate">{user?.email}</p>
                      <div className="flex flex-wrap lg:justify-center gap-1.5">
                        {user?.roles && user.roles.length > 0 ? (
                          user.roles.map((r: string) => (
                            <span key={`profile-role-${r}`} className="px-2 py-0.5 rounded-md bg-emerald-50 text-teal-700 text-[9px] font-black uppercase tracking-wider border border-teal-100">
                              {ROLE_LABELS[r] || r}
                            </span>
                          ))
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-teal-700 text-[9px] font-black uppercase tracking-wider border border-teal-100">
                            {ROLE_LABELS[user?.role || 'umum']}
                          </span>
                        )}
                        {user?.isVerified ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                            <ShieldCheck size={8} /> Terverifikasi
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-500 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border border-rose-100">
                            <ShieldAlert size={8} /> Belum Terverifikasi
                          </span>
                        )}

                        {user?.statusAktivasi === 'Aktif' || user?.isVerified ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                            Aktif
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-amber-400 text-amber-950 text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                            Menunggu Verifikasi
                          </span>
                        )}
                      </div>
                      {user?.roles && user.roles.length > 1 && (
                        <div className="mt-3 text-left">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">Pilih Akses Aktif</label>
                          <select 
                            value={activeRole || 'umum'}
                            onChange={(e) => setActiveRole(e.target.value as any)}
                            className="w-full bg-white border border-slate-200 text-slate-800 rounded-xl px-2.5 py-2 text-xs font-bold focus:ring-2 focus:ring-teal-500 outline-none"
                          >
                            {user.roles.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r] || r}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            {!isEditing && (
              <div className="grid grid-cols-1 gap-2.5">
                {isAdminPortalUser(user) && (
                  <Link
                    to="/admin"
                    className="w-full bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white font-bold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-md shadow-teal-600/20 hover:opacity-95 transition-all text-xs"
                  >
                    <Shield size={16} /> Buka Dasbor Admin
                  </Link>
                )}
                {hasKwardaPtmaRole && (
                  <Link
                    to="/kwarda-ptma"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-all text-xs"
                  >
                    <Building2 size={16} /> Portal Kwarda &amp; Qabilah PTMA
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setShowDigitalCardModal(true)}
                  className="w-full bg-gradient-to-r from-emerald-700 via-teal-700 to-cyan-700 hover:opacity-95 text-white font-bold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-md shadow-emerald-900/15 transition-all cursor-pointer text-xs"
                >
                  <QrCode size={16} /> Kartu Anggota Digital
                </button>
                <button 
                  onClick={() => {
                    setIsEditing(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full bg-sky-600 hover:bg-sky-700 text-white font-bold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer text-xs"
                >
                  <UserIcon size={16} /> Update Profil Akun
                </button>
                <button 
                  onClick={logout}
                  className="w-full bg-rose-50 text-rose-600 font-bold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 border border-rose-200 hover:bg-rose-100 transition-all cursor-pointer text-xs"
                >
                  <LogOut size={16} /> Keluar Aplikasi
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Edit Form or Member Details */}
          <div className="lg:col-span-8 space-y-5">
            {isEditing ? (
              /* Edit Form Body */
              <div className="space-y-4">
          <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Nama Lengkap</label>
                <input 
                  type="text"
                  value={formData.namaLengkap || ''}
                  onChange={(e) => setFormData({...formData, namaLengkap: e.target.value})}
                  className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all"
                />
              </div>
              <div className={`space-y-1 ${highlightKta ? 'p-3 -m-1 rounded-2xl bg-emerald-50/70 border border-emerald-300' : ''}`}>
                <label className="text-[10px] font-black text-emerald-800 uppercase tracking-widest ml-1">Nomor KTA HW Jateng</label>
                <input 
                  ref={ktaInputRef}
                  type="text"
                  placeholder="Contoh: 11.33.0001"
                  value={formData.noKta || ''}
                  onChange={(e) => setFormData({...formData, noKta: e.target.value})}
                  className={`w-full rounded-xl px-3 py-3 text-xs font-mono font-bold focus:ring-2 focus:ring-hw-green transition-all ${highlightKta ? 'bg-white border border-emerald-400 ring-2 ring-emerald-200' : 'bg-gray-50 border-none'}`}
                />
                <p className="text-[10px] text-gray-600 ml-1 leading-relaxed">
                  Bagi yang belum mempunyai KTA HW Jateng dapat membuat melalui link:{' '}
                  <a
                    href="https://kta.hwjateng.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-hw-green hover:text-emerald-700 underline underline-offset-2"
                  >
                    https://kta.hwjateng.org
                  </a>
                </p>
              </div>
            </div>

            {/* Hak Akses / Role Selection (Hanya Super Admin bisa mengubah langsung; Anggota wajib mengajukan) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">
                  Hak Akses (Role)
                </label>
                {!isSuperAdminUser && (
                  <Link
                    to="/upgrade"
                    className="text-[10px] font-bold text-hw-green hover:text-emerald-700 underline underline-offset-2"
                  >
                    Ajukan Akses Role &rarr;
                  </Link>
                )}
              </div>

              {isSuperAdminUser ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.entries(ROLE_LABELS).map(([key, label]) => {
                    const isSelected = formData.roles.includes(key);
                    return (
                      <button
                        key={`prof-role-${key}`}
                        type="button"
                        onClick={() => {
                          const current = [...formData.roles];
                          let next;
                          if (isSelected) {
                            if (current.length > 1) {
                              next = current.filter(k => k !== key);
                            } else {
                              return;
                            }
                          } else {
                            next = [...current, key];
                          }
                          setFormData({ ...formData, roles: next, role: next[0] });
                        }}
                        className={cn(
                          "flex items-center gap-2 p-2.5 rounded-xl border text-[11px] font-bold transition-all text-left cursor-pointer",
                          isSelected
                            ? "bg-hw-green/10 border-hw-green/20 text-hw-green"
                            : "bg-gray-50 border-transparent text-gray-400 hover:bg-gray-100"
                        )}
                      >
                        <div className={cn(
                          "w-4 h-4 rounded flex items-center justify-center border shrink-0",
                          isSelected ? "bg-hw-green border-hw-green text-white" : "border-gray-200 bg-white"
                        )}>
                          {isSelected && <Check size={10} />}
                        </div>
                        <span className="leading-tight">{label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role || 'umum']).map((r: string) => (
                      <span key={`locked-role-${r}`} className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider">
                        {ROLE_LABELS[r] || r}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed font-medium">
                    Perubahan atau penambahan role akses (<strong>Jati 1, Jati 2, Jari 1, Jari 2, Jawi, Dewan Sugli, Kwarda / Qabilah PTMA</strong>) hanya dapat diajukan oleh anggota dan hak aktivasi sepenuhnya di <strong>Admin / Super Admin</strong>.
                  </p>
                </div>
              )}
            </div>

            {/* Conditional: Golongan Pelatih Ahli Pandu for Jaya Matahari 1 & 2 */}
            {(formData.roles.includes('jari1') || formData.roles.includes('jari2') || formData.roles.includes('jaya_matahari_1') || formData.roles.includes('jaya_matahari_2') || formData.role === 'jari1' || formData.role === 'jari2') && (
              <div className="space-y-2 p-4 bg-amber-50/80 rounded-2xl border border-amber-200/80 animate-fade-in">
                <label className="text-[10px] font-black text-amber-900 uppercase tracking-widest flex items-center gap-1.5">
                  <Award size={14} className="text-amber-600" />
                  Golongan Pelatih Ahli Pandu (Jaya Matahari)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {['Athfal', 'Pengenal', 'Penghela', 'Penuntun'].map((gol) => {
                    const isSelected = formData.golonganPelatih === gol;
                    return (
                      <button
                        key={`prof-gol-pelatih-${gol}`}
                        type="button"
                        onClick={() => setFormData({ ...formData, golonganPelatih: gol })}
                        className={cn(
                          "py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                          isSelected
                            ? "bg-amber-500 border-amber-600 text-amber-950 font-black shadow-sm"
                            : "bg-white border-amber-200 text-gray-600 hover:bg-amber-100/50"
                        )}
                      >
                        {isSelected && <Check size={12} />}
                        {gol}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Golongan HW</label>
                <select 
                  value={formData.golongan === 'Pelatih' ? 'Dewasa' : (formData.golongan || 'Pengenal')}
                  onChange={(e) => setFormData({...formData, golongan: e.target.value})}
                  className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all outline-none"
                >
                  {['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun', 'Dewasa'].map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Pendidikan</label>
                <select 
                  value={formData.pendidikan || 'SMA/SMK/MA'}
                  onChange={(e) => setFormData({...formData, pendidikan: e.target.value})}
                  className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all outline-none"
                >
                  {['SD', 'SMP/MTs', 'SMA/SMK/MA', 'D1/D2/D3', 'S1', 'S2', 'S3'].map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Asal Kwarda / Qabilah PTMA Select Dropdown */}
            <div className="space-y-1">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">
                Asal Kwarda / Qabilah PTMA
              </label>
              <select
                value={formData.asalKwarda || formData.qabilah || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const found = KWARDA_QABILAH_JATENG.find(k => k.name === val);
                  if (found) {
                    const codeNum = parseInt(found.code, 10);
                    if (codeNum >= 36) {
                      setFormData({ ...formData, asalKwarda: val, qabilah: val });
                    } else {
                      setFormData({ ...formData, asalKwarda: val });
                    }
                  } else {
                    setFormData({ ...formData, asalKwarda: val, qabilah: val });
                  }
                }}
                className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all outline-none"
              >
                <option value="">-- Pilih Asal Kwarda / Qabilah PTMA --</option>
                <optgroup label="--- KWARDA (KABUPATEN / KOTA) ---">
                  {KWARDA_QABILAH_JATENG.slice(0, 35).map((item) => (
                    <option key={item.code} value={item.name}>
                      {item.code}. {item.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="--- QABILAH PTMA (UNIVERSITAS / STIKES / POLITEKNIK) ---">
                  {KWARDA_QABILAH_JATENG.slice(35).map((item) => (
                    <option key={item.code} value={item.name}>
                      {item.code}. {item.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Tempat Lahir</label>
                <input 
                  type="text"
                  placeholder="Contoh: Semarang"
                  value={formData.tempatLahir || ''}
                  onChange={(e) => setFormData({...formData, tempatLahir: e.target.value})}
                  className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Tanggal Lahir</label>
                <input 
                  type="date"
                  value={formData.tanggalLahir || ''}
                  onChange={(e) => setFormData({...formData, tanggalLahir: e.target.value})}
                  className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">WhatsApp</label>
              <input 
                type="text"
                value={formData.noHp || ''}
                onChange={(e) => setFormData({...formData, noHp: e.target.value})}
                className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Alamat Lengkap</label>
              <textarea 
                value={formData.alamat || ''}
                onChange={(e) => setFormData({...formData, alamat: e.target.value})}
                className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all h-20 resize-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Sosial Media</label>
              <input 
                type="text"
                value={formData.sosmed || ''}
                onChange={(e) => setFormData({...formData, sosmed: e.target.value})}
                className="w-full bg-gray-50 border-none rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-green transition-all"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Pelatihan Diikuti</label>
              <div className="grid grid-cols-2 gap-2">
                {['Jati 1', 'Jati 2', 'Jari 1', 'Jari 2', 'Jawi'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      const current = formData.pelatihan;
                      if (current.includes(p)) {
                        setFormData({ ...formData, pelatihan: current.filter(item => item !== p) });
                      } else {
                        setFormData({ ...formData, pelatihan: [...current, p] });
                      }
                    }}
                    className={cn(
                      "flex items-center gap-2 p-3 rounded-xl border text-[10px] font-bold transition-all",
                      formData.pelatihan.includes(p)
                        ? "bg-hw-green/10 border-hw-green/20 text-hw-green"
                        : "bg-gray-50 border-transparent text-gray-400 hover:bg-gray-100"
                    )}
                  >
                    <div className={cn(
                      "w-4 h-4 rounded-md flex items-center justify-center border",
                      formData.pelatihan.includes(p) ? "bg-hw-green border-hw-green text-white" : "border-gray-200 bg-white"
                    )}>
                      {formData.pelatihan.includes(p) && <ShieldCheck size={10} />}
                    </div>
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 pt-2 border-t border-gray-50">
              <label className="text-[10px] font-black text-hw-blue uppercase tracking-widest ml-1 flex items-center gap-1">
                <Lock size={10} /> Password Baru (Kosongkan jika tidak diubah)
              </label>
              <input 
                type="password"
                placeholder="Masukkan password baru..."
                value={formData.password || ''}
                onChange={(e) => setFormData({...formData, password: e.target.value})}
                className="w-full bg-gray-50 border border-hw-blue/10 rounded-xl px-3 py-3 text-xs font-bold focus:ring-2 focus:ring-hw-blue transition-all"
              />
            </div>
          </div>

          <div className="pt-2 pb-10">
            <button 
              onClick={handleSave}
              disabled={loading}
              className="w-full py-4 rounded-2xl bg-hw-green text-white font-black shadow-lg shadow-hw-green/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Save size={18} />}
              SIMPAN PERUBAHAN
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Stats/Quick Info Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm flex flex-col gap-1">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Golongan</span>
              <span className="text-sm font-bold text-gray-800">{user?.golongan || '-'}</span>
              {(user as any)?.golonganPelatih && (
                <span className="text-[10px] font-semibold text-amber-700">
                  Pelatih: {(user as any).golonganPelatih}
                </span>
              )}
            </div>
            <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm flex flex-col gap-1">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Pendidikan</span>
              <span className="text-sm font-bold text-gray-800">{user?.pendidikan || '-'}</span>
            </div>
          </div>

          {/* Info Sections Side-by-Side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl shadow-xs border border-slate-200/80 overflow-hidden divide-y divide-slate-100">
              <div className="p-4 bg-slate-50/50 flex items-center justify-between">
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2">Data Pribadi</h3>
                <UserIcon size={14} className="text-slate-300" />
              </div>
              <ProfileItem icon={Phone} label="WhatsApp" value={user?.noHp || ''} />
              <ProfileItem icon={Calendar} label="Tempat, Tanggal Lahir" value={formatTempatTanggalLahir(user?.tempatLahir, user?.tanggalLahir)} />
              <ProfileItem icon={MapPin} label="Alamat" value={user?.alamat || ''} />
              <ProfileItem icon={ExternalLink} label="Sosial Media" value={user?.sosmed || ''} />
            </div>

            <div className="bg-white rounded-3xl shadow-xs border border-slate-200/80 overflow-hidden divide-y divide-slate-100">
              <div className="p-4 bg-slate-50/50 flex items-center justify-between">
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2">Organisasi</h3>
                <Award size={14} className="text-slate-300" />
              </div>
              <ProfileItem icon={ShieldCheck} label="Nomor KTA HW Jateng" value={(user as any)?.noKta || (user as any)?.nomorKta || (user as any)?.nbm || '-'} />
              <ProfileItem icon={Award} label="Pelatihan Diikuti" value={user?.pelatihan?.join(', ') || 'Belum ada'} />
              <ProfileItem icon={MapPin} label="Kwarda / Qabilah" value={`${user?.asalKwarda || '-'} / ${user?.qabilah || '-'}`} />
            </div>
          </div>

          {/* Riwayat Presensi Kegiatan Anggota (QR Code HW Jateng) */}
          <MemberAttendanceHistorySection user={user} />

          {/* Pengajuan Hak Akses Role (Wajib Persetujuan Super Admin) */}
          {!isSuperAdminUser && (
            <div className="bg-white rounded-3xl shadow-xs border border-slate-200/80 overflow-hidden">
              <div className="p-5 bg-gradient-to-r from-emerald-50 via-teal-50/60 to-sky-50/60 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-display font-black text-slate-900">Pengajuan Hak Akses Role</h3>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    Anggota hanya dapat mengajukan akses role di bawah ini. Hak persetujuan &amp; aktivasi sepenuhnya berada di <strong>Admin / Super Admin</strong>.
                  </p>
                </div>
                <Link
                  to="/upgrade"
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-sky-700 transition-colors"
                >
                  <span>Halaman Upgrade</span>
                  <ChevronRight size={14} />
                </Link>
              </div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {APPROVAL_ROLE_OPTIONS.map((opt) => {
                  const userRoles = (Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : (user?.role ? [user.role] : []))
                    .map((r) => String(r || '').trim().toLowerCase());
                  const userReqs = Array.isArray(user?.upgradeRequests)
                    ? user.upgradeRequests
                    : safeJsonParse((user as any)?.upgradeRequests, []);
                  const isApproved = opt.aliases.some((alias) => userRoles.includes(alias));
                  const isPending = !isApproved && Array.isArray(userReqs) && userReqs.includes(opt.id);

                  return (
                    <div
                      key={`req-role-${opt.id}`}
                      className={cn(
                        "p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all",
                        isApproved
                          ? "bg-gradient-to-r from-emerald-50 via-teal-50/80 to-emerald-100/60 border-emerald-400 shadow-2xs"
                          : "border-slate-200/80 bg-slate-50/50"
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-extrabold truncate", isApproved ? "text-emerald-950" : "text-slate-800")}>{opt.label}</p>
                        <p className={cn("text-[10px] mt-0.5 leading-snug", isApproved ? "text-emerald-800 font-medium" : "text-slate-500")}>{opt.desc}</p>
                      </div>
                      <div className="shrink-0">
                        {isApproved ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[10px] font-black shadow-2xs">
                            <ShieldCheck size={12} /> Telah Aktif
                          </span>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-black">
                            Menunggu ACC
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenUpgradeModal(opt.id, opt.label)}
                            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs transition-all cursor-pointer"
                          >
                            Ajukan
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
          </div>
        </div>
      </section>

      <RoleUpgradeRequestModal
        isOpen={Boolean(upgradeModalRole)}
        role={upgradeModalRole}
        user={user}
        waNumber={waNumber}
        onClose={() => setUpgradeModalRole(null)}
        onSubmitted={handleRoleUpgradeSubmitted}
      />

      <DigitalMemberCardModal
        isOpen={showDigitalCardModal}
        onClose={() => setShowDigitalCardModal(false)}
        user={user}
        onRequestEditKta={() => {
          setIsEditing(true);
          setHighlightKta(true);
          setTimeout(() => {
            ktaInputRef.current?.focus();
            ktaInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 180);
        }}
      />
    </div>
  );
}
