import React, { useState, useEffect, startTransition } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  Lock, 
  Mail, 
  Eye, 
  EyeOff, 
  Loader2, 
  ChevronLeft, 
  MessageCircle, 
  Search, 
  CheckCircle2, 
  XCircle, 
  UserPlus,
  X,
  Phone,
  Key,
  HelpCircle,
  ArrowRight,
  Copy,
  Check,
  Save
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService } from '../services/sheetsService';
import { isAdminPortalUser, getMemberRoleLabel } from '../utils/authRoles';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Forgot password states
  const [resetEmail, setResetEmail] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [waNumber, setWaNumber] = useState('6281234567890');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [isCheckingForgot, setIsCheckingForgot] = useState(false);
  const [forgotResult, setForgotResult] = useState<{
    checked: boolean;
    success: boolean;
    userName?: string;
    password?: string;
    message?: string;
    user?: any;
  } | null>(null);
  const [showRetrievedPass, setShowRetrievedPass] = useState(true);
  const [copiedRetrievedPass, setCopiedRetrievedPass] = useState(false);
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmNewPassInput, setConfirmNewPassInput] = useState('');
  const [showNewPassInput, setShowNewPassInput] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordUpdateNotice, setPasswordUpdateNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  
  // Cek Email Status states
  const [checkEmailInput, setCheckEmailInput] = useState('');
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    checked: boolean;
    found: boolean;
    user?: any;
    emailSearched?: string;
  } | null>(null);

  const navigate = useNavigate();
  const { setAuth, isAuthenticated, user } = useAuthStore();

  React.useEffect(() => {
    const fetchSettings = async () => {
      try {
        const s = await sheetsService.getSettings();
        if (s.waConfirmation) {
          setWaNumber(s.waConfirmation);
        }
      } catch (error) {
        console.error('Error fetching settings:', error);
      }
    };
    fetchSettings();
  }, []);

  // Allow the browser to paint the loading state immediately before running heavy auth/cache work (prevents INP blocking)
  const yieldToPaint = () =>
    new Promise<void>((resolve) => {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => setTimeout(resolve, 0));
      } else {
        setTimeout(resolve, 0);
      }
    });

  const handleCheckEmailStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = checkEmailInput.trim().toLowerCase();
    if (!cleanEmail) return;

    setIsCheckingEmail(true);
    await yieldToPaint();
    try {
      const members = await sheetsService.getMembers();
      const found = members.find((m: any) => 
        (m.email && m.email.trim().toLowerCase() === cleanEmail) ||
        (m.id && String(m.id).trim().toLowerCase() === cleanEmail)
      );

      if (found) {
        setCheckResult({
          checked: true,
          found: true,
          user: found,
          emailSearched: cleanEmail
        });
        setEmail(found.email || cleanEmail);
      } else {
        setCheckResult({
          checked: true,
          found: false,
          emailSearched: cleanEmail
        });
      }
    } catch (err) {
      console.error('Error checking email status:', err);
    } finally {
      setIsCheckingEmail(false);
    }
  };

  const location = useLocation();

  const handleLoginDirect = async (loginEmail: string, loginPass: string) => {
    setIsLoading(true);
    setError('');
    await yieldToPaint();
    
    try {
      const { user, token } = await sheetsService.login(loginEmail, loginPass);
      setAuth(user, token);
      const redirectUrl = (location.state as any)?.redirectTo;
      const activityState = (location.state as any)?.activity;

      startTransition(() => {
        if (isAdminPortalUser(user)) {
          navigate('/admin');
        } else if (redirectUrl && !String(redirectUrl).startsWith('/admin')) {
          navigate(redirectUrl, { state: { activity: activityState } });
        } else {
          navigate('/');
        }
      });
    } catch (err: any) {
      setError(err.message || 'Login gagal. Periksa kembali email dan password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleLoginDirect(email, password);
  };

  const handleCheckForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim().toLowerCase();
    const cleanPhoneInput = resetPhone.replace(/[^0-9]/g, '');

    if (!cleanEmail || !cleanPhoneInput) {
      setForgotResult({
        checked: true,
        success: false,
        message: 'Silakan isi Email aktif dan Nomor WhatsApp aktif yang terdaftar secara lengkap.'
      });
      return;
    }

    setIsCheckingForgot(true);
    setForgotResult(null);
    setPasswordUpdateNotice(null);
    setNewPassInput('');
    setConfirmNewPassInput('');
    await yieldToPaint();

    try {
      const res = await sheetsService.verifyForgotPassword(cleanEmail, resetPhone.trim());

      if (res.success && res.password) {
        setShowRetrievedPass(true);
        setForgotResult({
          checked: true,
          success: true,
          userName: res.user?.namaLengkap || (res.user as any)?.nama || 'Anggota HW',
          password: res.password,
          user: res.user
        });
      } else {
        setForgotResult({
          checked: true,
          success: false,
          message: res.message || 'Email atau Nomor WhatsApp aktif tidak cocok atau belum terdaftar.'
        });
      }
    } catch (err: any) {
      console.error('Error checking forgot password:', err);
      setForgotResult({
        checked: true,
        success: false,
        message: err?.message || 'Gagal memverifikasi data. Silakan hubungi Admin atau lakukan pendaftaran jika belum terdaftar.'
      });
    } finally {
      setIsCheckingForgot(false);
    }
  };

  const handleSaveNewForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotResult?.success || isUpdatingPassword) return;

    const nextPass = newPassInput.trim();
    const confirmPass = confirmNewPassInput.trim();

    if (nextPass.length < 5) {
      setPasswordUpdateNotice({ type: 'error', text: 'Password baru minimal 5 karakter.' });
      return;
    }
    if (nextPass.length > 64) {
      setPasswordUpdateNotice({ type: 'error', text: 'Password baru maksimal 64 karakter.' });
      return;
    }
    if (nextPass !== confirmPass) {
      setPasswordUpdateNotice({ type: 'error', text: 'Konfirmasi password baru tidak sama.' });
      return;
    }

    setIsUpdatingPassword(true);
    setPasswordUpdateNotice(null);
    try {
      const targetEmail = (forgotResult.user?.email || resetEmail || '').trim();
      const res = await sheetsService.resetMemberPassword(targetEmail, resetPhone.trim(), nextPass);
      setForgotResult((prev) =>
        prev
          ? {
              ...prev,
              password: res.password || nextPass,
              user: res.user ? { ...(prev.user || {}), ...res.user } : prev.user
            }
          : prev
      );
      setNewPassInput('');
      setConfirmNewPassInput('');
      setShowRetrievedPass(true);
      setPasswordUpdateNotice({
        type: 'success',
        text: res.message || 'Password baru berhasil disimpan realtime ke Spreadsheet!'
      });
    } catch (err: any) {
      setPasswordUpdateNotice({
        type: 'error',
        text: err?.message || 'Gagal menyimpan password baru ke Spreadsheet.'
      });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleCopyRetrievedPassword = () => {
    const passVal = forgotResult?.password;
    if (!passVal) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(passVal);
      setCopiedRetrievedPass(true);
      setTimeout(() => setCopiedRetrievedPass(false), 2000);
    }
  };

  const handleOpenWhatsAppAdmin = () => {
    const text = encodeURIComponent(`Assalamu'alaikum Admin Medkom HW Jateng,
Saya mengalami kendala saat lupa password / reset password akun saya:

Email: ${resetEmail || email || '-'}
No HP: ${resetPhone || '-'}

Mohon bantuan verifikasi akun saya. Terima kasih.`);

    window.open(`https://wa.me/${String(waNumber).replace(/[^0-9]/g, '')}?text=${text}`, '_blank');
  };

  return (
    <div className="pt-2 pb-20">
      {/* Top Back Button Row (Above Title & Cards) */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <button 
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-700 hover:text-emerald-900 hover:border-emerald-400 shadow-2xs transition-colors text-xs font-semibold cursor-pointer"
        >
          <ChevronLeft size={16} />
          <span>Kembali</span>
        </button>

        <p className="text-slate-500 text-xs">
          Belum punya akun?{' '}
          <Link to="/register" className="text-emerald-800 font-bold hover:text-emerald-950 hover:underline">
            Daftar
          </Link>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Right Branding & Benefits Panel (Obsidian-Emerald Gold matching Footer) */}
        <div className="order-2 lg:order-2 lg:col-span-5 bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 text-white p-7 sm:p-9 rounded-3xl border border-emerald-500/25 shadow-[0_22px_54px_rgba(2,6,23,0.22)] space-y-6 relative overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/65 to-transparent" />
          <div className="relative z-10 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white/95 p-2 flex items-center justify-center shadow-md ring-1 ring-amber-300/40 shrink-0">
                <img
                  src="https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png"
                  alt="Logo HW"
                  className="h-full w-auto"
                />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/90">Kwarwil Jawa Tengah</p>
                <h1 className="text-xl font-display font-black tracking-tight text-white">SATU HW JATENG</h1>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-display font-bold leading-snug text-white">
                Portal Terpadu Anggota &amp; Pelatih Hizbul Wathan
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Masuk untuk mengakses materi kepanduan, pendaftaran &amp; ujian pelatihan, direktori Kwarda/PTMA, serta sinkronisasi data anggota.
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              {[
                'Akses Materi Kurikulum & Perangkat Kepanduan',
                'Portal Pelatihan, Presensi & Piagam Kelulusan',
                'Akses Database Kwarda & Qabilah PTMA se-Jateng'
              ].map((item) => (
                <div key={item} className="flex items-center gap-2.5 text-xs font-medium text-slate-100 bg-white/[0.07] px-3.5 py-2.5 rounded-xl border border-white/12">
                  <CheckCircle2 size={15} className="text-amber-300 shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="absolute -top-12 -right-12 w-44 h-44 bg-amber-300/12 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-12 -left-12 w-40 h-40 bg-emerald-400/18 rounded-full blur-2xl pointer-events-none" />
        </div>

        {/* Left Login / Forgot Card */}
        <div className="order-1 lg:order-1 lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200/85 shadow-sm p-6 sm:p-8 flex flex-col items-center">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-16 h-16 bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 border border-emerald-500/30 rounded-2xl flex items-center justify-center mb-4 shadow-md shadow-emerald-950/15"
            >
              <Lock className="text-amber-300" size={26} />
            </motion.div>
            
            {isAuthenticated && user && (
              <div className="w-full mb-5 p-3.5 rounded-2xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-950 truncate">
                    Sudah masuk: {user.namaLengkap || user.email}
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    Akses: {getMemberRoleLabel(user.role)}
                  </p>
                </div>
                <Link
                  to={isAdminPortalUser(user) ? '/admin' : '/'}
                  className="px-3.5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-950 text-amber-200 text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                >
                  {isAdminPortalUser(user) ? 'Buka Dasbor Admin' : 'Ke Dasbor Anggota'}
                </Link>
              </div>
            )}

            <div className="text-center mb-6">
              <h2 className="text-2xl font-display font-extrabold text-slate-900 tracking-tight">
                {showForgotModal ? 'Lupa Password' : 'Masuk ke Portal HW'}
              </h2>
              <p className="text-slate-500 text-xs sm:text-sm mt-1">
                {showForgotModal 
                  ? 'Masukkan Email aktif dan Nomor WhatsApp aktif terdaftar untuk membaca atau mengubah password Anda' 
                  : 'Masukkan Username/Email dan Password akun Anda untuk masuk'}
              </p>
            </div>

            {!showForgotModal ? (
        <form onSubmit={handleLogin} className="w-full space-y-4">
          {error && (
            <div className="bg-red-50 text-red-600 text-xs p-3 rounded-xl border border-red-200 mb-4 font-medium">
              {error}
            </div>
          )}
          
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 ml-1 uppercase tracking-wider">Username / Email Terdaftar</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text"
                value={email || ''}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Masukkan username (admin) atau email..."
                required
                className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl py-4 pl-12 pr-4 focus:bg-white focus:ring-4 focus:ring-emerald-700/10 focus:border-emerald-700 outline-none transition-all text-sm font-medium"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 ml-1 uppercase tracking-wider">Password</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type={showPassword ? 'text' : 'password'}
                value={password || ''}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl py-4 pl-12 pr-12 focus:bg-white focus:ring-4 focus:ring-emerald-700/10 focus:border-emerald-700 outline-none transition-all text-sm font-medium"
              />
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button 
            type="submit"
            disabled={isLoading || !email.trim() || !password.trim()}
            className="w-full bg-gradient-to-r from-slate-900 via-emerald-950 to-emerald-900 hover:from-slate-950 hover:to-emerald-950 border border-emerald-500/30 text-white font-bold py-4 rounded-2xl shadow-lg shadow-emerald-950/20 hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? <Loader2 className="animate-spin text-amber-300" size={20} /> : <span>Masuk Sekarang</span>}
          </button>

          {/* Card Cek Status Akun / Email */}
          <div className="w-full bg-gradient-to-br from-slate-50 via-white to-emerald-50/50 border border-emerald-200/80 rounded-2xl p-4 my-3 shadow-xs">
            <div className="flex items-center gap-2 mb-1 text-emerald-950">
              <Search size={16} className="text-emerald-800" />
              <h3 className="text-xs font-extrabold font-display">Cek Status Akun / Email</h3>
            </div>
            <p className="text-[11px] text-slate-600 mb-2.5 leading-relaxed">
              Ketik email Anda untuk mendeteksi apakah akun Anggota HW sudah aktif di aplikasi.
            </p>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  type="email"
                  value={checkEmailInput || ''}
                  onChange={(e) => {
                    setCheckEmailInput(e.target.value);
                    if (checkResult) setCheckResult(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCheckEmailStatus(e);
                    }
                  }}
                  placeholder="nama@email.com"
                  className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-8 pr-7 text-xs font-medium focus:ring-2 focus:ring-emerald-700/15 focus:border-emerald-700 outline-none transition-all"
                />
                {checkEmailInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckEmailInput('');
                      if (checkResult) setCheckResult(null);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-800 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => handleCheckEmailStatus(e)}
                disabled={isCheckingEmail}
                className="bg-emerald-900 hover:bg-emerald-950 text-amber-200 font-bold text-xs px-3.5 py-2.5 rounded-xl shadow-xs transition-all flex items-center justify-center gap-1 shrink-0 cursor-pointer"
              >
                {isCheckingEmail ? <Loader2 size={14} className="animate-spin" /> : 'Cek Status'}
              </button>
            </div>

            {checkResult && checkResult.checked && (
              <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="mt-3">
                {checkResult.found ? (
                  <div className="bg-emerald-50 border border-emerald-200/90 rounded-2xl p-3.5 text-xs text-emerald-950 space-y-2">
                    <div className="flex items-center gap-2 font-extrabold text-emerald-900 text-xs">
                      <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                      <span>Akun Anggota HW Aktif!</span>
                    </div>
                    <p className="text-gray-700 text-[11px] leading-relaxed">
                      Akun atas nama <strong className="text-emerald-950 font-black">{checkResult.user?.namaLengkap || 'Anggota HW'}</strong> ({checkResult.emailSearched}) terdeteksi <span className="bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded font-extrabold">SUDAH AKTIF</span>.
                    </p>
                    <div className="pt-2 border-t border-emerald-200/60 flex flex-col gap-1.5">
                      <p className="text-[10px] text-gray-600">
                        👉 Email telah otomatis diisikan di form login di atas. Klik tombol <strong>"Masuk Sekarang"</strong> di atas untuk login.
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowForgotModal(true);
                            setResetEmail(checkResult.user?.email || checkResult.emailSearched || '');
                            setResetPhone('');
                            setForgotResult(null);
                            setPasswordUpdateNotice(null);
                          }}
                          className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1 cursor-pointer"
                        >
                          Lupa Password? Cek Di Sini
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200/90 rounded-2xl p-3.5 text-xs text-amber-950 space-y-2">
                    <div className="flex items-center gap-2 font-extrabold text-amber-900 text-xs">
                      <XCircle size={16} className="text-amber-600 shrink-0" />
                      <span>Akun Belum Terdaftar / Belum Aktif</span>
                    </div>
                    <p className="text-gray-700 text-[11px] leading-relaxed">
                      Email <span className="font-bold text-amber-900">{checkResult.emailSearched}</span> belum terdeteksi aktif di sistem aplikasi HW.
                    </p>
                    <div className="pt-2 border-t border-amber-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[10px] text-amber-900 font-medium">Silakan lakukan pendaftaran akun baru:</span>
                      <Link
                        to={`/register?email=${encodeURIComponent(checkResult.emailSearched || '')}`}
                        className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] shadow-sm transition-all flex items-center justify-center gap-1 shrink-0"
                      >
                        Daftar Sekarang <UserPlus size={12} />
                      </Link>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        </form>
      ) : (
        <div className="w-full space-y-4">
          {!forgotResult ? (
            <form onSubmit={handleCheckForgot} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-600 ml-1 uppercase tracking-wider">Email Aktif Terdaftar</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input 
                    type="email"
                    value={resetEmail || ''}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="nama@email.com"
                    required
                    className="w-full bg-white border border-gray-200 rounded-2xl py-4 pl-12 pr-4 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none transition-all text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-600 ml-1 uppercase tracking-wider">Nomor WhatsApp Aktif Terdaftar</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input 
                    type="tel"
                    value={resetPhone || ''}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="081234567890"
                    required
                    className="w-full bg-white border border-gray-200 rounded-2xl py-4 pl-12 pr-4 focus:ring-2 focus:ring-hw-green/20 focus:border-hw-green outline-none transition-all text-sm"
                  />
                </div>
              </div>

              <button 
                type="submit"
                disabled={isCheckingForgot}
                className="w-full bg-gradient-to-r from-slate-900 via-emerald-950 to-emerald-900 hover:from-slate-950 hover:to-emerald-950 border border-emerald-500/30 text-white font-bold py-4 rounded-2xl shadow-lg shadow-emerald-950/20 hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isCheckingForgot ? <Loader2 className="animate-spin text-amber-300" size={20} /> : <><Key size={18} className="text-amber-300" /> <span>Cek Password Akun</span></>}
              </button>
            </form>
          ) : (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4">
              {forgotResult.success ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center shrink-0">
                      <CheckCircle2 size={24} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-emerald-950">Verifikasi Berhasil!</h3>
                      <p className="text-xs text-emerald-800 truncate">Assalamu&apos;alaikum <strong>{forgotResult.userName}</strong></p>
                    </div>
                  </div>

                  {/* Saved Password Display */}
                  <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 text-center space-y-2 shadow-xs">
                    <p className="text-xs text-gray-600 font-medium">Password Tersimpan Akun Anda:</p>
                    <div className="flex items-center justify-center gap-2">
                      <div className="text-xl sm:text-2xl font-mono font-black text-emerald-800 tracking-wider bg-emerald-50 py-2 px-4 rounded-xl border border-emerald-200 select-all break-all">
                        {showRetrievedPass ? (forgotResult.password || '12345hw') : '••••••••'}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowRetrievedPass((prev) => !prev)}
                        className="p-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl transition-colors cursor-pointer"
                        title={showRetrievedPass ? 'Sembunyikan password' : 'Tampilkan password'}
                      >
                        {showRetrievedPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyRetrievedPassword}
                        className="p-2.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-xl transition-colors cursor-pointer"
                        title="Salin password"
                      >
                        {copiedRetrievedPass ? <Check size={16} /> : <Copy size={16} />}
                      </button>
                    </div>
                    <p className="text-[11px] text-gray-500">Gunakan password di atas untuk masuk, atau ubah password baru di bawah ini.</p>
                  </div>

                  {/* Realtime Change Password Form */}
                  <form
                    onSubmit={handleSaveNewForgotPassword}
                    className="bg-white p-4 rounded-2xl border border-teal-200/90 space-y-3 shadow-xs"
                  >
                    <div className="flex items-center gap-2 text-teal-900">
                      <Lock size={15} className="text-teal-700 shrink-0" />
                      <h4 className="text-xs font-black uppercase tracking-wider">Ubah Password Baru (Realtime)</h4>
                    </div>

                    {passwordUpdateNotice && (
                      <div
                        className={`p-3 rounded-xl text-xs font-medium border flex items-start gap-2 ${
                          passwordUpdateNotice.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        {passwordUpdateNotice.type === 'success' ? (
                          <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-600" />
                        ) : (
                          <XCircle size={15} className="shrink-0 mt-0.5 text-rose-600" />
                        )}
                        <span>{passwordUpdateNotice.text}</span>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                        <input
                          type={showNewPassInput ? 'text' : 'password'}
                          value={newPassInput}
                          onChange={(e) => setNewPassInput(e.target.value)}
                          placeholder="Password baru (min. 5 karakter)"
                          minLength={5}
                          maxLength={64}
                          required
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2.5 pl-10 pr-10 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassInput((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        >
                          {showNewPassInput ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>

                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                        <input
                          type={showNewPassInput ? 'text' : 'password'}
                          value={confirmNewPassInput}
                          onChange={(e) => setConfirmNewPassInput(e.target.value)}
                          placeholder="Ulangi password baru"
                          minLength={5}
                          maxLength={64}
                          required
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2.5 pl-10 pr-4 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isUpdatingPassword || !newPassInput.trim() || !confirmNewPassInput.trim()}
                        className="w-full bg-teal-700 hover:bg-teal-800 text-white font-bold py-2.5 rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs disabled:opacity-50"
                      >
                        {isUpdatingPassword ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Save size={15} />
                        )}
                        <span>{isUpdatingPassword ? 'Menyimpan ke Spreadsheet...' : 'Simpan Password Baru'}</span>
                      </button>
                    </div>
                  </form>

                  <button
                    type="button"
                    onClick={() => {
                      const targetEmail = forgotResult.user?.email || forgotResult.user?.id || resetEmail || email;
                      const targetPass = forgotResult.password || '12345hw';
                      setEmail(targetEmail);
                      setPassword(targetPass);
                      setShowForgotModal(false);
                      setForgotResult(null);
                      setPasswordUpdateNotice(null);
                      handleLoginDirect(targetEmail, targetPass);
                    }}
                    className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-3.5 rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
                  >
                    <span>Masuk Menggunakan Password Ini</span> <ArrowRight size={16} />
                  </button>
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center shrink-0">
                      <XCircle size={24} />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-amber-950">Data Tidak Cocok / Belum Terdaftar</h3>
                      <p className="text-xs text-amber-800">Email dan Nomor HP/WhatsApp tidak terdeteksi cocok.</p>
                    </div>
                  </div>

                  <p className="text-xs text-gray-700 leading-relaxed bg-white p-3.5 rounded-2xl border border-amber-200/80 font-medium">
                    {forgotResult.message || 'Silakan hubungi Admin atau lakukan pendaftaran jika belum terdaftar.'}
                  </p>

                  <div className="flex flex-col gap-2 pt-1">
                    <Link
                      to="/register"
                      onClick={() => {
                        setShowForgotModal(false);
                        setForgotResult(null);
                      }}
                      className="w-full bg-hw-green hover:bg-hw-green/90 text-white font-bold py-3 rounded-2xl shadow-sm transition-all text-xs text-center flex items-center justify-center gap-2"
                    >
                      <UserPlus size={16} /> Daftar Akun Baru
                    </Link>
                    <button
                      type="button"
                      onClick={handleOpenWhatsAppAdmin}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-2xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
                    >
                      <MessageCircle size={16} /> Hubungi Admin via WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgotResult(null)}
                      className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-2xl transition-all text-xs cursor-pointer"
                    >
                      Coba Lagi
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* Button Bantuan Admin WhatsApp */}
          <div className="pt-3 border-t border-gray-100 space-y-2">
            <p className="text-xs text-gray-500 text-center">Jika ada kendala lain, hubungi Admin:</p>
            <button 
              type="button"
              onClick={handleOpenWhatsAppAdmin}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
            >
              <MessageCircle size={18} /> Chat Admin via WhatsApp
            </button>

            <button 
              type="button"
              onClick={() => {
                setShowForgotModal(false);
                setForgotResult(null);
                setError('');
              }}
              className="w-full text-gray-500 text-xs font-bold py-2 hover:text-hw-green transition-colors cursor-pointer text-center block"
            >
              Kembali ke Form Login
            </button>
          </div>
        </div>
      )}

      <div className="mt-8 mb-2 text-center flex flex-col gap-3 pt-5 border-t border-slate-100 w-full">
        <p className="text-slate-600 text-sm font-medium">
          Belum punya akun?{' '}
          <Link to="/register" className="text-emerald-800 font-extrabold hover:text-emerald-950 hover:underline">
            Daftar Sekarang
          </Link>
        </p>
        {!showForgotModal && (
          <button 
            type="button"
            onClick={() => setShowForgotModal(true)}
            className="text-xs font-bold text-slate-700 hover:text-emerald-950 uppercase tracking-wider cursor-pointer py-2 px-4 bg-slate-50 hover:bg-emerald-50/70 rounded-xl border border-slate-200 hover:border-emerald-300 transition-all inline-block mx-auto"
          >
            Lupa Password / Hubungi Admin
          </button>
        )}
      </div>
          </div>
        </div>
      </div>
    </div>
  );
}

