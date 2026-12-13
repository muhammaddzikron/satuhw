import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, 
  Phone, 
  Mail, 
  Lock, 
  ChevronRight, 
  ChevronLeft,
  Loader2, 
  CheckCircle2, 
  Sparkles,
  Check,
  ArrowLeft,
  ShieldCheck,
  CreditCard
} from 'lucide-react';
import { sheetsService } from '../services/sheetsService';
import { KWARDA_QABILAH_JATENG } from '../data/kwardaList';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string>('');
  const [duplicateFields, setDuplicateFields] = useState<{ email: boolean; noKta: boolean }>({
    email: false,
    noKta: false
  });

  const [formData, setFormData] = useState({
    namaLengkap: '',
    jenisKelamin: 'L',
    golongan: 'Dewasa',
    pelatihan: [] as string[],
    pendidikan: 'SMA/SMK/MA',
    asalKwarda: 'Kabupaten Banyumas',
    qabilah: '',
    alamat: '',
    noHp: '',
    noKta: '',
    email: '',
    password: ''
  });

  useEffect(() => {
    const emailParam = searchParams.get('email') || (location.state as any)?.email;
    if (emailParam) {
      setFormData(prev => ({ ...prev, email: emailParam }));
    }
  }, [searchParams, location]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === 'email' || name === 'noKta') {
      setDuplicateFields(prev => ({ ...prev, [name]: false }));
      if (validationError) setValidationError('');
    }
  };

  const handleCheckboxChange = (value: string) => {
    setFormData(prev => {
      const current = prev.pelatihan;
      if (current.includes(value)) {
        return { ...prev, pelatihan: current.filter(i => i !== value) };
      } else {
        return { ...prev, pelatihan: [...current, value] };
      }
    });
  };

  const validateStep = (currentStep: number) => {
    setValidationError('');
    
    if (currentStep === 1) {
      if (!formData.noKta.trim()) {
        setValidationError('Nomor KTA HW Jateng wajib diisi. Jika belum memiliki KTA, silakan buat melalui https://kta.hwjateng.org');
        return false;
      }
      if (!formData.namaLengkap.trim()) {
        setValidationError('Nama lengkap wajib diisi');
        return false;
      }
      if (!formData.email.trim() || !formData.email.includes('@')) {
        setValidationError('Email tidak valid');
        return false;
      }
      if (!formData.password || formData.password.length < 5) {
        setValidationError('Password minimal terdiri dari 5 karakter');
        return false;
      }
      if (!formData.noHp.trim()) {
        setValidationError('Nomor WhatsApp wajib diisi');
        return false;
      }
    } else if (currentStep === 2) {
      if (!formData.alamat.trim()) {
        setValidationError('Alamat lengkap wajib diisi');
        return false;
      }
    }
    return true;
  };

  const nextStep = async () => {
    if (!validateStep(step)) return;
    if (step === 1) {
      setIsCheckingDuplicate(true);
      setDuplicateFields({ email: false, noKta: false });
      try {
        const dup = await sheetsService.checkRegistrationDuplicate(formData.email, formData.noKta, true);
        if (dup.duplicateEmail || dup.duplicateKta) {
          setDuplicateFields({ email: dup.duplicateEmail, noKta: dup.duplicateKta });
          setValidationError(dup.message);
          return;
        }
        setStep(prev => prev + 1);
      } catch (err: any) {
        setValidationError(err?.message || 'Gagal memeriksa ketersediaan Email & Nomor KTA. Silakan coba lagi.');
      } finally {
        setIsCheckingDuplicate(false);
      }
      return;
    }
    setStep(prev => prev + 1);
  };

  const prevStep = () => {
    setValidationError('');
    setStep(prev => prev - 1);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(1) || !validateStep(2)) return;

    setIsLoading(true);
    setValidationError('');
    setDuplicateFields({ email: false, noKta: false });
    try {
      const cleanEmail = formData.email.trim().toLowerCase();
      const cleanNoKta = (formData.noKta || '').trim();

      // 1. Strict uniqueness check for both Nomor KTA HW Jateng & Email against latest database
      const dup = await sheetsService.checkRegistrationDuplicate(cleanEmail, cleanNoKta, true);
      if (dup.duplicateEmail || dup.duplicateKta) {
        setDuplicateFields({ email: dup.duplicateEmail, noKta: dup.duplicateKta });
        setStep(1);
        throw new Error(dup.message);
      }

      // 2. Register account & synchronize directly to Google Spreadsheet (starts as role 'umum' & pending Admin activation)
      await sheetsService.register({
        ...formData,
        email: cleanEmail,
        noKta: cleanNoKta,
        nomorKta: cleanNoKta
      });

      setIsSuccess(true);
    } catch (err: any) {
      setValidationError(err.message || 'Pendaftaran gagal. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }} 
        animate={{ opacity: 1, scale: 1 }} 
        className="flex flex-col items-center justify-center min-h-[70vh] text-center p-4 space-y-6 max-w-2xl mx-auto"
      >
        <div className="w-20 h-20 bg-emerald-50 text-teal-700 rounded-full flex items-center justify-center border border-teal-200 shadow-inner">
          <CheckCircle2 size={44} className="stroke-[2.5]" />
        </div>
        
        <div className="space-y-2">
          <h2 className="text-2xl font-display font-black text-slate-800">Pendaftaran Akun Berhasil!</h2>
          <p className="text-slate-500 text-xs sm:text-sm">
            Data pendaftaran Anda telah tersimpan dengan role <strong>Umum</strong> dan sedang <strong>Menunggu Aktivasi oleh Admin / Super Admin</strong>.
          </p>
        </div>

        {/* ACCOUNT INFO CARD */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm w-full space-y-4 text-left">
          <div className="border-b border-gray-100 pb-3">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">DATA PENDAFTARAN ANDA</span>
            <div className="text-xs space-y-1 text-gray-600">
              <p>Nama: <strong className="text-gray-800">{formData.namaLengkap}</strong></p>
              <p>Email: <strong className="text-gray-800">{formData.email}</strong></p>
              <p>Password: <strong className="text-gray-800 font-mono">{(formData.password || '').replace(/./g, '*')} (Sesuai yang Anda input)</strong></p>
              {formData.noKta?.trim() && (
                <p>Nomor KTA HW Jateng: <strong className="text-teal-700 font-mono">{formData.noKta.trim()}</strong></p>
              )}
              <p>Wilayah: <strong className="text-gray-800">{formData.asalKwarda}{formData.qabilah ? ` — ${formData.qabilah}` : ''}</strong></p>
              <p>Role Awal: <strong className="text-teal-700">Umum</strong></p>
              <p>Status Akun: <strong className="text-amber-700">Menunggu Aktivasi Admin / Super Admin</strong></p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 font-medium">
            <ShieldCheck size={18} className="text-amber-600 shrink-0" />
            <span>Hak aktivasi akun dan penetapan role sepenuhnya berada di Admin / Super Admin. Setelah akun diaktifkan, Anda dapat langsung masuk menggunakan email dan password Anda.</span>
          </div>
        </div>

        <button 
          type="button"
          onClick={() => {
            const redirectUrl = (location.state as any)?.redirectTo;
            const activityState = (location.state as any)?.activity;
            navigate('/login', { state: { redirectTo: redirectUrl, activity: activityState, email: formData.email } });
          }}
          className="w-full py-4 rounded-2xl gradient-bg text-white font-bold shadow-xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
        >
          Menuju Halaman Login <ChevronRight size={18} />
        </button>
      </motion.div>
    );
  }

  return (
    <div className="pt-2 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate('/')}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:border-teal-300 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft size={14} /> Beranda
          </button>
          <div>
            <h2 className="text-xl sm:text-2xl font-display font-black text-slate-800 flex items-center gap-2">
              <Sparkles className="text-teal-600 fill-teal-600/20" size={20} />
              Pendaftaran Akun HW Jateng
            </h2>
            <p className="text-slate-500 text-xs">Buat Akun Resmi Aplikasi SATU HW JATENG</p>
          </div>
        </div>

        <p className="text-slate-500 text-xs">
          Sudah memiliki akun?{' '}
          <Link to="/login" className="text-teal-700 font-extrabold hover:underline">Masuk Aplikasi</Link>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Progress Sidebar */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="bg-gradient-to-br from-emerald-700 via-teal-600 to-sky-600 text-white p-6 rounded-3xl shadow-lg space-y-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-100">Tahapan Pendaftaran</p>
              <h3 className="text-lg font-display font-bold mt-0.5">Langkah {step} dari 2</h3>
            </div>
            <div className="space-y-2.5">
              {[
                { num: 1, title: 'Informasi Login & Akun' },
                { num: 2, title: 'Struktur Kepanduan & Wilayah' },
              ].map((item) => (
                <div
                  key={item.num}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                    step === item.num
                      ? 'bg-white text-teal-800 border-white shadow-sm'
                      : step > item.num
                        ? 'bg-white/20 text-white border-white/25'
                        : 'bg-white/5 text-white/75 border-white/10'
                  }`}
                >
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                    step === item.num ? 'bg-teal-600 text-white' : 'bg-white/20 text-white'
                  }`}>
                    {step > item.num ? <Check size={12} /> : item.num}
                  </span>
                  <span>{item.title}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-8">
          {/* Progress Bars (mobile) */}
          <div className="flex lg:hidden gap-2 mb-5 h-1.5">
            {[1, 2].map(i => (
              <div 
                key={`step-${i}`} 
                className={`flex-1 rounded-full transition-all duration-500 ${step >= i ? 'bg-teal-600' : 'bg-slate-200'}`} 
              />
            ))}
          </div>

          {validationError && (
            <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-semibold text-rose-700 space-y-2">
              <div className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 bg-rose-500 rounded-full shrink-0 mt-1.5" />
                <span>{validationError}</span>
              </div>
              {(duplicateFields.email || duplicateFields.noKta) && (
                <div className="pl-3.5">
                  <Link
                    to="/login"
                    state={{ email: formData.email }}
                    className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-extrabold underline"
                  >
                    Masuk ke Halaman Login <ChevronRight size={14} />
                  </Link>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-6 pb-8">
            <AnimatePresence mode="wait">
              {/* STEP 1: LOGIN INFO */}
              {step === 1 && (
                <motion.div 
                  key="step1"
                  initial={{ opacity: 0, x: 10 }} 
                  animate={{ opacity: 1, x: 0 }} 
                  exit={{ opacity: 0, x: -10 }}
                  className="space-y-4"
                >
                  <h3 className="font-bold text-sm text-gray-700 flex items-center gap-2 px-1">
                    <span className="w-5 h-5 rounded-full bg-hw-green text-white text-[10px] flex items-center justify-center font-black">1</span>
                    Informasi Login &amp; Akun
                  </h3>
                  
                  <div className="space-y-4 bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50/90 to-emerald-50/70 border-2 border-emerald-400 shadow-xs space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label
                          htmlFor="register-noKta"
                          className="text-[11px] font-black text-emerald-900 uppercase tracking-wider flex items-center gap-1.5"
                        >
                          <CreditCard size={14} className="text-emerald-700 shrink-0" />
                          Nomor KTA HW Jateng <span className="text-rose-600">*</span>
                        </label>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-700 text-white">
                          Wajib Diisi
                        </span>
                      </div>
                      <div className="relative">
                        <CreditCard className="absolute left-3.5 top-3.5 text-emerald-600" size={16} />
                        <input
                          id="register-noKta"
                          name="noKta"
                          value={formData.noKta || ''}
                          onChange={handleChange}
                          placeholder="Contoh: 11.33.0001 (Wajib diisi)"
                          required
                          className={`w-full bg-white border-2 rounded-xl p-3.5 pl-11 text-xs font-mono font-bold text-emerald-950 placeholder:text-emerald-700/50 outline-none transition-all ${
                            duplicateFields.noKta
                              ? 'border-rose-500 ring-4 ring-rose-500/15'
                              : 'border-emerald-300 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-500/15'
                          }`}
                        />
                      </div>
                      <p className="text-[11px] text-emerald-950 bg-white/90 border border-emerald-200 rounded-xl px-3 py-2 leading-relaxed">
                        Belum mempunyai KTA HW Jateng? Silakan membuat terlebih dahulu melalui link:{' '}
                        <a
                          href="https://kta.hwjateng.org"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-black text-emerald-700 underline hover:text-emerald-900"
                        >
                          https://kta.hwjateng.org
                        </a>
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Nama Lengkap Sesuai KTP/Ijazah</label>
                      <div className="relative">
                        <User className="absolute left-4 top-3.5 text-gray-400" size={16} />
                        <input 
                          name="namaLengkap" 
                          value={formData.namaLengkap || ''} 
                          onChange={handleChange} 
                          placeholder="Masukkan nama lengkap Anda" 
                          required 
                          className="w-full bg-gray-50 border-none rounded-2xl p-3.5 pl-11 text-xs font-semibold focus:ring-2 focus:ring-hw-green/20 outline-none" 
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Email Utama</label>
                      <div className="relative">
                        <Mail className="absolute left-4 top-3.5 text-gray-400" size={16} />
                        <input 
                          name="email" 
                          type="email"
                          value={formData.email || ''} 
                          onChange={handleChange} 
                          placeholder="nama@email.com" 
                          required 
                          className={`w-full rounded-2xl p-3.5 pl-11 text-xs font-semibold outline-none transition-all ${
                            duplicateFields.email
                              ? 'bg-rose-50 border-2 border-rose-400 focus:ring-2 focus:ring-rose-500/20'
                              : 'bg-gray-50 border-none focus:ring-2 focus:ring-hw-green/20'
                          }`} 
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Password Baru</label>
                      <div className="relative">
                        <Lock className="absolute left-4 top-3.5 text-gray-400" size={16} />
                        <input 
                          name="password" 
                          type="password"
                          value={formData.password || ''} 
                          onChange={handleChange} 
                          placeholder="Minimal 5 karakter" 
                          required 
                          className="w-full bg-gray-50 border-none rounded-2xl p-3.5 pl-11 text-xs font-semibold focus:ring-2 focus:ring-hw-green/20 outline-none" 
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">No. WhatsApp / Handphone</label>
                      <div className="relative">
                        <Phone className="absolute left-4 top-3.5 text-gray-400" size={16} />
                        <input 
                          name="noHp" 
                          value={formData.noHp || ''} 
                          onChange={(e) => setFormData(prev => ({ ...prev, noHp: e.target.value.replace(/\D/g, '') }))}
                          placeholder="Contoh: 08123456789" 
                          required 
                          className="w-full bg-gray-50 border-none rounded-2xl p-3.5 pl-11 text-xs font-semibold focus:ring-2 focus:ring-hw-green/20 outline-none" 
                        />
                      </div>
                    </div>
                  </div>
                  
                  <button 
                    type="button" 
                    onClick={nextStep}
                    disabled={isCheckingDuplicate}
                    className="w-full bg-hw-dark hover:scale-[1.01] active:scale-[0.99] transition-all text-white font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 shadow-lg text-xs cursor-pointer disabled:opacity-70"
                  >
                    {isCheckingDuplicate ? (
                      <>
                        <Loader2 className="animate-spin" size={16} /> Memeriksa Nomor KTA &amp; Email...
                      </>
                    ) : (
                      <>
                        Lanjut ke Struktur &amp; Wilayah <ChevronRight size={16} />
                      </>
                    )}
                  </button>
                </motion.div>
              )}

              {/* STEP 2: SCOUTING STRUCTURE & REGION */}
              {step === 2 && (
                <motion.div 
                  key="step2"
                  initial={{ opacity: 0, x: 10 }} 
                  animate={{ opacity: 1, x: 0 }} 
                  exit={{ opacity: 0, x: -10 }}
                  className="space-y-4"
                >
                  <h3 className="font-bold text-sm text-gray-700 flex items-center gap-2 px-1">
                    <span className="w-5 h-5 rounded-full bg-hw-green text-white text-[10px] flex items-center justify-center font-black">2</span>
                    Struktur Kepanduan &amp; Wilayah
                  </h3>

                  <div className="space-y-4 bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Jenis Kelamin</label>
                        <select 
                          name="jenisKelamin" 
                          value={formData.jenisKelamin || 'L'} 
                          onChange={handleChange} 
                          className="w-full bg-gray-50 border-none rounded-2xl p-3.5 text-xs font-semibold outline-none"
                        >
                          <option value="L">Laki-laki</option>
                          <option value="P">Perempuan</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Tingkatan HW</label>
                        <select 
                          name="golongan" 
                          value={formData.golongan || 'Pengenal'} 
                          onChange={handleChange} 
                          className="w-full bg-gray-50 border-none rounded-2xl p-3.5 text-xs font-semibold outline-none"
                        >
                          {['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun', 'Dewasa'].map(g => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Pendidikan Terakhir</label>
                        <select 
                          name="pendidikan" 
                          value={formData.pendidikan || 'SMA/SMK/MA'} 
                          onChange={handleChange} 
                          className="w-full bg-gray-50 border-none rounded-2xl p-3.5 text-xs font-semibold outline-none"
                        >
                          {['SD', 'SMP/MTs', 'SMA/SMK/MA', 'D1/D2/D3', 'S1', 'S2', 'S3'].map(p => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Asal Kwarda atau Qabilah PTMA</label>
                      <select 
                        name="asalKwarda" 
                        value={formData.asalKwarda || ''} 
                        onChange={handleChange} 
                        className="w-full bg-gray-50 border-none rounded-2xl p-3.5 text-xs font-semibold outline-none text-gray-700"
                      >
                        <optgroup label="1. Kwarda (Kabupaten / Kota)">
                          {KWARDA_QABILAH_JATENG.slice(0, 35).map(item => (
                            <option key={item.code} value={item.name}>{parseInt(item.code, 10)}. {item.name}</option>
                          ))}
                        </optgroup>
                        <optgroup label="2. Qabilah PTMA (Perguruan Tinggi Muhammadiyah 'Aisyiyah)">
                          {KWARDA_QABILAH_JATENG.slice(35).map(item => (
                            <option key={item.code} value={item.name}>{parseInt(item.code, 10)}. {item.name}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">
                        {formData.asalKwarda?.includes('Universitas') || formData.asalKwarda?.includes('Institut') || formData.asalKwarda?.includes('Politeknik') || formData.asalKwarda?.includes('Sekolah Tinggi') || formData.asalKwarda?.includes('STIKES') || formData.asalKwarda?.includes('ITS')
                          ? 'Kafilah / Fakultas / Unit Kegiatan PTMA (Opsional)'
                          : 'Asal Qabilah (Sekolah / Pangkalan HW) (Opsional)'}
                      </label>
                      <input 
                        name="qabilah" 
                        value={formData.qabilah || ''} 
                        onChange={handleChange} 
                        placeholder={formData.asalKwarda?.includes('Universitas') || formData.asalKwarda?.includes('Institut') || formData.asalKwarda?.includes('Politeknik') ? 'Contoh: Kafilah Penuntun / Fakultas Agama Islam' : 'Contoh: SMK Muhammadiyah 1 / SMA / SMP / MIM'} 
                        className="w-full bg-gray-50 border-none rounded-2xl p-3.5 text-xs font-semibold focus:ring-2 focus:ring-hw-green/20 outline-none" 
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Alamat Lengkap Rumah</label>
                      <textarea 
                        name="alamat" 
                        value={formData.alamat || ''} 
                        onChange={handleChange} 
                        rows={2} 
                        placeholder="Masukkan alamat domisili lengkap Anda"
                        required
                        className="w-full bg-gray-50 border-none rounded-2xl p-3.5 text-xs font-semibold focus:ring-2 focus:ring-hw-green/20 outline-none resize-none" 
                      />
                    </div>

                    {/* Pelatihan List */}
                    <div className="space-y-2 pt-1 border-t border-gray-50">
                      <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-wider">Pelatihan HW yang Pernah Diikuti</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {['Jati 1', 'Jati 2', 'Jari 1', 'Jari 2', 'Jawi'].map(p => {
                          const isSelected = formData.pelatihan.includes(p);
                          return (
                            <button 
                              key={p} 
                              type="button" 
                              onClick={() => handleCheckboxChange(p)}
                              className={`p-2.5 rounded-xl text-[11px] font-bold text-center border-2 transition-all flex items-center justify-between px-3 cursor-pointer ${isSelected ? 'bg-hw-green/5 border-hw-green text-hw-green' : 'bg-gray-50 border-transparent text-gray-400'}`}
                            >
                              {p}
                              {isSelected && <Check size={10} className="stroke-[3]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      type="button" 
                      onClick={prevStep} 
                      className="w-full bg-gray-100 hover:bg-gray-200 transition-colors text-gray-600 font-bold py-3.5 rounded-2xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                    >
                      <ChevronLeft size={16} /> Kembali
                    </button>
                    <button 
                      type="submit" 
                      disabled={isLoading} 
                      className="w-full gradient-bg hover:scale-[1.01] active:scale-[0.99] transition-all text-white font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 shadow-lg text-xs cursor-pointer"
                    >
                      {isLoading ? (
                        <Loader2 className="animate-spin" size={16} />
                      ) : (
                        <>Daftar Akun Sekarang <ChevronRight size={16} /></>
                      )}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        </div>
      </div>
    </div>
  );
}
