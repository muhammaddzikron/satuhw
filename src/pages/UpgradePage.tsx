import React from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { motion } from 'motion/react';
import { Star, ArrowUpCircle, MessageCircle, Info, ArrowLeft, CheckCircle2, ShieldCheck, Clock } from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import { cn } from '../lib/utils';
import RoleUpgradeRequestModal, { RoleUpgradeTarget } from '../components/upgrade/RoleUpgradeRequestModal';
import { getRoleUpgradeConfig, buildMedkomUpgradeWaUrl, DEFAULT_MEDKOM_WA } from '../utils/roleUpgradeConfig';

const ROLE_OPTIONS = [
  { id: 'jati1', title: 'Jaya Melati 1 (Jati 1)', price: 'Rp 50.000', description: 'Akses penuh materi pelatihan tingkat Jaya Melati 1. Pengajuan wajib diaktifkan Admin / Super Admin.' },
  { id: 'jati2', title: 'Jaya Melati 2 (Jati 2)', price: 'Rp 50.000', description: 'Akses penuh materi pelatihan tingkat Jaya Melati 2. Pengajuan wajib diaktifkan Admin / Super Admin.' },
  { id: 'jari1', title: 'Jaya Matahari 1 (Jari 1)', price: 'Rp 50.000', description: 'Akses penuh materi & modul pelatih tingkat Jaya Matahari 1. Pengajuan wajib diaktifkan Admin / Super Admin.' },
  { id: 'sugli', title: 'Dewan Sugli', price: 'Rp 0', description: 'Akses manajemen materi Dewan Sugli dan koordinasi daerah. Wajib aktivasi Admin / Super Admin.' },
  { id: 'kwarda', title: 'Kwarda / Qabilah PTMA', price: 'Rp 0', description: 'Akses manajemen data dan materi tingkat Kwarda / Qabilah PTMA. Wajib aktivasi Admin / Super Admin.' },
];

const ROLE_ACTIVE_ALIASES: Record<string, string[]> = {
  jati1: ['jati1', 'jayamelati1'],
  jati2: ['jati2', 'jayamelati2'],
  jari1: ['jari1', 'jayamatahari1'],
  sugli: ['sugli', 'sugli_daerah', 'sugli_wilayah'],
  kwarda: ['kwarda', 'ptma', 'admin_kwarda', 'qabilah_ptma'],
};

export default function UpgradePage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, updateUser } = useAuthStore();
  const [modalRole, setModalRole] = React.useState<RoleUpgradeTarget | null>(null);
  const [lastSubmitted, setLastSubmitted] = React.useState<{
    roleLabel: string;
    fee: string;
    noKta: string;
    documentLabel: string;
    documentUrl: string;
  } | null>(null);
  const [message, setMessage] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [roleOptions, setRoleOptions] = React.useState(ROLE_OPTIONS);
  const [waNumber, setWaNumber] = React.useState(DEFAULT_MEDKOM_WA);

  React.useEffect(() => {
    const fetchFeesAndFreshStatus = async () => {
      try {
        const [s, members] = await Promise.all([
          sheetsService.getSettings().catch(() => null),
          user ? sheetsService.getMembers(true).catch(() => []) : Promise.resolve([])
        ]);

        if (s && Array.isArray(s.upgradeFees) && s.upgradeFees.length > 0) {
          const feeMap = new Map<string, any>();
          s.upgradeFees.forEach((fee: any) => {
            const rawId = (fee.id || fee.key || fee.label || '').toString().trim().toLowerCase();
            if (rawId) feeMap.set(rawId, fee);
          });
          const merged = ROLE_OPTIONS.map(opt => {
            const matched = feeMap.get(opt.id);
            return matched
              ? {
                  ...opt,
                  title: matched.label || matched.title || opt.title,
                  price: matched.value || matched.price || opt.price,
                  description: matched.note || matched.description || opt.description
                }
              : opt;
          });
          setRoleOptions(merged);
        }
        if (s?.waConfirmation) {
          setWaNumber(s.waConfirmation);
        }

        if (user && Array.isArray(members) && members.length > 0) {
          const fresh = members.find(
            (m: any) =>
              m.id === user.id ||
              (m.email && user.email && m.email.toLowerCase().trim() === user.email.toLowerCase().trim())
          );
          if (fresh) {
            updateUser({
              ...user,
              role: fresh.role || user.role,
              roles: Array.isArray(fresh.roles) && fresh.roles.length > 0 ? fresh.roles : user.roles,
              noKta: fresh.noKta || user.noKta,
              upgradeRequests: Array.isArray(fresh.upgradeRequests) ? fresh.upgradeRequests : [],
              upgradeRequestDetails: fresh.upgradeRequestDetails || user.upgradeRequestDetails
            });
          }
        }
      } catch (error) {
        console.error('Error fetching upgrade page data:', error);
      }
    };
    fetchFeesAndFreshStatus();
  }, [user?.id]);

  const activeRolesSet = React.useMemo(() => {
    const rolesList = Array.isArray(user?.roles) && user.roles.length > 0
      ? user.roles
      : (user?.role ? [user.role] : []);
    return new Set(rolesList.map((r) => String(r || '').trim().toLowerCase()));
  }, [user?.roles, user?.role]);

  const isRoleActive = (roleId: string): boolean => {
    const keys = ROLE_ACTIVE_ALIASES[roleId] || [roleId];
    return keys.some((k) => activeRolesSet.has(k));
  };

  if (!isAuthenticated) return <Navigate to="/login" />;

  const handleModalSubmitted = (result: {
    roleId: string;
    roleLabel: string;
    noKta: string;
    documentUrl: string;
    upgradeRequests: string[];
    upgradeRequestDetails?: Record<string, any>;
  }) => {
    if (!user) return;
    const opt = roleOptions.find((r) => r.id === result.roleId);
    const cfg = getRoleUpgradeConfig(result.roleId, opt?.title || result.roleLabel, opt?.price);
    updateUser({
      ...user,
      noKta: result.noKta || user.noKta,
      nomorKta: result.noKta || (user as any).nomorKta,
      nbm: result.noKta || user.nbm,
      upgradeRequests: result.upgradeRequests,
      upgradeRequestDetails: result.upgradeRequestDetails || user.upgradeRequestDetails
    });
    setLastSubmitted({
      roleLabel: cfg.label,
      fee: opt?.price || cfg.defaultFee,
      noKta: result.noKta,
      documentLabel: cfg.inputLabel,
      documentUrl: result.documentUrl
    });
    setMessage({
      type: 'success',
      text: `Pengajuan role ${cfg.label} berhasil tersimpan realtime di Spreadsheet! Bagi Peserta Pelatihan di Jawa Tengah dan telah Lulus biaya Free. Tunggu verifikasi Admin & konfirmasi ke WhatsApp Medkom HW Jateng.`
    });
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 text-white p-6 rounded-3xl shadow-lg shadow-teal-600/15">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              onClick={() => navigate('/profile')}
              className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="p-2.5 bg-white/15 text-white rounded-2xl shrink-0">
              <ArrowUpCircle size={24} />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white">Pengajuan Akses Role</h2>
              <p className="text-[11px] text-emerald-50/90 font-bold uppercase tracking-widest">Jaya Melati 1 · Jaya Melati 2 · Jaya Matahari 1 · Dewan Sugli · Kwarda / Qabilah PTMA</p>
            </div>
          </div>

          <div className="bg-white/15 backdrop-blur-xs p-3.5 rounded-2xl border border-white/20 flex gap-3 items-center max-w-md">
            <Info className="text-emerald-100 shrink-0" size={18} />
            <p className="text-xs text-white/95 font-medium leading-relaxed">
              Anggota hanya dapat mengajukan role di halaman ini. Seluruh pengajuan masuk ke antrian dan <strong>hak aktivasi sepenuhnya di Admin / Super Admin</strong>.
            </p>
          </div>
        </div>
      </div>

      {message && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "p-4 rounded-2xl border text-xs font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-3",
            message.type === 'success' ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-600"
          )}
        >
          <span className="leading-relaxed">{message.text}</span>
          {message.type === 'success' && lastSubmitted && user && (
            <a
              href={buildMedkomUpgradeWaUrl({
                waNumber,
                roleLabel: lastSubmitted.roleLabel,
                fee: lastSubmitted.fee,
                namaLengkap: user.namaLengkap || '',
                email: user.email || '',
                asalKwarda: user.asalKwarda || user.qabilah || '',
                noKta: lastSubmitted.noKta,
                documentLabel: lastSubmitted.documentLabel,
                documentUrl: lastSubmitted.documentUrl
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <MessageCircle size={14} /> Konfirmasi WA Medkom HW Jateng
            </a>
          )}
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {roleOptions.map((option, idx) => {
          const isActive = isRoleActive(option.id);
          const isRequested = !isActive && Array.isArray(user?.upgradeRequests) && user.upgradeRequests.includes(option.id);
          const itemKey = option.id ? `role-option-${option.id}` : `role-option-index-${idx}`;
          const cfg = getRoleUpgradeConfig(option.id, option.title, option.price);

          return (
            <div
              key={itemKey}
              className={cn(
                "p-6 rounded-3xl border transition-all relative overflow-hidden flex flex-col justify-between gap-4",
                isActive
                  ? "bg-gradient-to-br from-emerald-50 via-teal-50/90 to-emerald-100/70 border-emerald-400 shadow-sm ring-1 ring-emerald-200/80"
                  : isRequested
                  ? "bg-amber-50/40 border-amber-200 shadow-2xs"
                  : "bg-white border-slate-200/80 shadow-xs hover:border-teal-300 hover:shadow-md"
              )}
            >
              <div className="space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h4 className={cn(
                      "font-display font-black text-lg leading-tight",
                      isActive ? "text-emerald-950" : "text-slate-800"
                    )}>
                      {option.title}
                    </h4>
                    <p className={cn(
                      "text-[10px] font-bold uppercase tracking-widest mt-0.5",
                      isActive
                        ? "text-emerald-700"
                        : isRequested
                        ? "text-amber-700"
                        : "text-slate-400"
                    )}>
                      {isActive
                        ? 'Hak Akses Telah Aktif'
                        : isRequested
                        ? 'Menunggu Aktivasi Admin / Super Admin'
                        : 'Aktivasi oleh Admin / Super Admin'}
                    </p>
                  </div>
                  {isActive ? (
                    <div className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-white bg-emerald-600 px-3 py-1.5 rounded-xl shrink-0 shadow-xs">
                      <ShieldCheck size={14} />
                      Telah Aktif
                    </div>
                  ) : (
                    <div className="text-base font-black text-teal-700 bg-emerald-50 border border-teal-100 px-3 py-1 rounded-xl shrink-0">
                      {option.price}
                    </div>
                  )}
                </div>

                <p className={cn(
                  "text-xs leading-relaxed",
                  isActive ? "text-emerald-900/85 font-medium" : "text-slate-500"
                )}>
                  {option.description}
                </p>

                {!isActive && (
                  <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50/70 border border-emerald-100 rounded-xl px-3 py-2">
                    Syarat: {cfg.requirementLabel}
                  </p>
                )}
              </div>

              {isActive ? (
                <div className="w-full py-3 px-4 rounded-xl bg-emerald-600/15 border border-emerald-400/70 text-emerald-900 text-xs font-black flex items-center justify-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
                  Role Telah Aktif pada Akun Anda
                </div>
              ) : isRequested ? (
                <div className="flex items-center justify-center gap-2 text-amber-800 text-xs font-bold bg-amber-50 border border-amber-200 p-3 rounded-xl">
                  <Clock size={16} className="text-amber-600 shrink-0" />
                  Menunggu Aktivasi Admin / Super Admin
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setModalRole({
                      id: option.id,
                      label: option.title,
                      price: option.price
                    })
                  }
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white text-xs font-black rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Star size={16} />
                  AJUKAN AKSES ROLE
                </button>
              )}
            </div>
          );
        })}
      </div>

      <RoleUpgradeRequestModal
        isOpen={Boolean(modalRole)}
        role={modalRole}
        user={user}
        waNumber={waNumber}
        onClose={() => setModalRole(null)}
        onSubmitted={handleModalSubmitted}
      />
    </div>
  );
}
