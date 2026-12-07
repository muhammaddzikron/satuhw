import React from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { motion } from 'motion/react';
import { Award, Star, ArrowUpCircle, MessageCircle, Info, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import { cn } from '../lib/utils';

const ROLE_OPTIONS = [
  { id: 'sugli', title: 'Dewan Sugli', price: 'Rp 0', description: 'Akses manajemen materi Sugli dan kordinasi daerah. Memerlukan lampiran SK Keanggotaan via WhatsApp.' },
  { id: 'kwarda', title: 'Kwarda', price: 'Rp 0', description: 'Akses manajemen data anggota dan materi tingkat kwarda. Memerlukan lampiran SK Keanggotaan via WhatsApp.' },
  { id: 'jati1', title: 'Jaya Melati 1', price: 'Rp 50.000', description: 'Akses penuh materi pelatihan tingkat Jaya Melati 1.' },
  { id: 'jati2', title: 'Jaya Melati 2', price: 'Rp 50.000', description: 'Akses penuh materi pelatihan tingkat Jaya Melati 2.' },
  { id: 'jari1', title: 'Jaya Matahari 1', price: 'Rp 50.000', description: 'Akses penuh materi pelatihan tingkat Jaya Matahari 1.' },
  { id: 'jari2', title: 'Jaya Matahari 2', price: 'Rp 50.000', description: 'Akses penuh materi pelatihan tingkat Jaya Matahari 2.' },
  { id: 'jawi', title: 'Jaya Pertiwi', price: 'Rp 50.000', description: 'Akses penuh materi pelatihan tingkat Jaya Pertiwi.' },
];

export default function UpgradePage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, updateUser } = useAuthStore();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [message, setMessage] = React.useState<{type: 'success' | 'error', text: string} | null>(null);
  const [roleOptions, setRoleOptions] = React.useState(ROLE_OPTIONS);
  const [waNumber, setWaNumber] = React.useState('6281234567890');

  React.useEffect(() => {
    const fetchFees = async () => {
      try {
        const s = await sheetsService.getSettings();
        if (Array.isArray(s.upgradeFees) && s.upgradeFees.length > 0) {
          const seenIds = new Set<string>();
          const mapped = s.upgradeFees
            .map((fee: any, idx: number) => {
              const rawId = (fee.id || fee.key || fee.label || `role_${idx}`).toString().trim().toLowerCase();
              const id = rawId || `role_${idx}`;
              return {
                id,
                title: fee.label || fee.title || fee.name || id,
                price: fee.value || fee.price || 'Rp 50.000',
                description: fee.note || fee.description || ''
              };
            })
            .filter((item: any) => {
              if (!item.id || seenIds.has(item.id)) return false;
              seenIds.add(item.id);
              return true;
            });

          if (mapped.length > 0) {
            setRoleOptions(mapped);
          }
        }
        if (s.waConfirmation) {
          setWaNumber(s.waConfirmation);
        }
      } catch (error) {
        console.error('Error fetching fees:', error);
      }
    };
    fetchFees();
  }, []);

  if (!isAuthenticated) return <Navigate to="/login" />;

  const handleRequestUpgrade = async (roleId: string) => {
    if (!user) return;
    setLoading(true);
    setSelectedId(roleId);
    setMessage(null);
    
    try {
      const res = await sheetsService.requestUpgrade(user.id, roleId, user);
      
      if (res.success) {
        setMessage({ 
          type: 'success', 
          text: 'Permintaan upgrade berhasil dikirim! Silakan hubungi admin untuk aktivasi.' 
        });
        
        // Update local state to reflect the request
        const currentRequests = Array.isArray(user.upgradeRequests) ? user.upgradeRequests : [];
        const updatedRequests = currentRequests.includes(roleId) ? currentRequests : [...currentRequests, roleId];
        updateUser({ ...user, upgradeRequests: updatedRequests });
      } else {
        setMessage({ type: 'error', text: res.message || 'Gagal mengirim permintaan.' });
      }
    } catch (error) {
      console.error('Upgrade request error:', error);
      setMessage({ type: 'error', text: 'Terjadi kesalahan sistem. Coba lagi nanti.' });
    } finally {
      setLoading(false);
    }
  };

  const handleWhatsApp = (roleTitle: string, price: string) => {
    let text = "";
    if (price === 'Rp 0') {
      text = encodeURIComponent(`Assalamu'alaikum Admin, Saya ingin mengajukan upgrade ke ${roleTitle}.\n\nNama: ${user?.namaLengkap}\nEmail: ${user?.email}\n\nBerikut saya lampirkan SK Keanggotaan saya.`);
    } else {
      text = encodeURIComponent(`Assalamu'alaikum Admin, Saya ingin konfirmasi pembayaran upgrade ke ${roleTitle}.\n\nNama: ${user?.namaLengkap}\nEmail: ${user?.email}`);
    }
    window.open(`https://wa.me/${String(waNumber).replace(/[^0-9]/g, '')}?text=${text}`, '_blank');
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
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white">Ajuan Upgrade Role</h2>
              <p className="text-[11px] text-emerald-50/90 font-bold uppercase tracking-widest">Tingkatkan Level Keanggotaan</p>
            </div>
          </div>

          <div className="bg-white/15 backdrop-blur-xs p-3.5 rounded-2xl border border-white/20 flex gap-3 items-center max-w-md">
            <Info className="text-emerald-100 shrink-0" size={18} />
            <p className="text-xs text-white/95 font-medium leading-relaxed">
              Pilih role yang Anda kehendaki. Biaya infak pengembangan adalah <strong>Rp 50.000</strong> per role pelatihan (Dewan Sugli &amp; Kwarda Rp 0 dengan SK).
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
          <span>{message.text}</span>
          {message.type === 'success' && (
            <button 
              onClick={() => {
                const opt = roleOptions.find(r => r.id === selectedId);
                handleWhatsApp(opt?.title || '', opt?.price || '');
              }}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <MessageCircle size={14} /> Konfirmasi via WhatsApp
            </button>
          )}
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {roleOptions.filter(option => {
          const isCurrentRole = user?.role === option.id;
          const isInRolesList = user?.roles?.includes(option.id as any);
          return !isCurrentRole && !isInRolesList;
        }).map((option, idx) => {
          const isRequested = Array.isArray(user?.upgradeRequests) && user.upgradeRequests.includes(option.id);
          const itemKey = option.id ? `role-option-${option.id}` : `role-option-index-${idx}`;
          
          return (
            <div 
              key={itemKey}
              className={cn(
                "p-6 rounded-3xl border transition-all relative overflow-hidden flex flex-col justify-between gap-4",
                isRequested 
                  ? "bg-slate-50 border-slate-200 opacity-85" 
                  : "bg-white border-slate-200/80 shadow-xs hover:border-teal-300 hover:shadow-md"
              )}
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-3">
                  <div>
                    <h4 className="font-display font-black text-slate-800 text-lg leading-tight">{option.title}</h4>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-0.5">
                      {isRequested ? 'Dalam Antrian Verifikasi' : 'Syarat Administrasi'}
                    </p>
                  </div>
                  <div className="text-base font-black text-teal-700 bg-emerald-50 border border-teal-100 px-3 py-1 rounded-xl shrink-0">
                    {option.price}
                  </div>
                </div>
                
                <p className="text-xs leading-relaxed text-slate-500">
                  {option.description}
                </p>
              </div>

              {!isRequested ? (
                <button 
                  onClick={() => handleRequestUpgrade(option.id)}
                  disabled={loading}
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white text-xs font-black rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && selectedId === option.id ? <Loader2 size={16} className="animate-spin" /> : <Star size={16} />}
                  AJUKAN UPGRADE SEKARANG
                </button>
              ) : (
                <div className="flex items-center justify-center gap-2 text-emerald-700 text-xs font-bold bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
                  <CheckCircle2 size={16} />
                  Sudah Diajukan
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
