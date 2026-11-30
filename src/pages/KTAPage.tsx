import { safeStorageSet } from '../utils/safeStorage';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  MapPin, 
  Phone, 
  Mail, 
  Share2, 
  ShieldCheck, 
  ShieldAlert, 
  Award, 
  CreditCard, 
  Printer, 
  Download, 
  Upload, 
  User as UserIcon, 
  Info, 
  Check, 
  BookOpen, 
  Sparkles,
  QrCode,
  CheckCircle,
  HelpCircle,
  RefreshCw,
  Edit
} from 'lucide-react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { sheetsService } from '../services/sheetsService';
import { firestoreService } from '../services/firestoreService';
import { User } from '../types';
import { cn, getDriveDirectLink, getCorsSafeUrl, safeHtml2Canvas, safeCanvasToDataURL, formatIndonesianDate } from '../lib/utils';
import { KWARDA_QABILAH_JATENG, getKwardaCode, parseKtaNumber, generateNextKtaForRegion } from '../utils/ktaUtils';
export { KWARDA_QABILAH_JATENG };
import LoadingPage from './LoadingPage';
import { jsPDF } from 'jspdf';
import { KTACard } from '../components/KTACard';
import { CopyAccountButton } from '../components/CopyAccountButton';
import { DEFAULT_LOCAL_KTA_FRONT, DEFAULT_LOCAL_KTA_BACK, getSafeKtaFront, getSafeKtaBack } from '../assets/ktaTemplates';
import { printKtaAsPdf, downloadKtaPdfBlob } from '../utils/ktaPrintUtils';

const TINGKATAN_LIST = [
  'Tunas Athfal', 
  'Athfal', 
  'Pengenal', 
  'Penghela', 
  'Penuntun', 
  'Dewasa'
];

const KABUPATEN_KOTA_JATENG = KWARDA_QABILAH_JATENG.map(item => item.name);

export const getCurrentIndonesianDate = (): string => {
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const d = new Date();
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const DefaultSignatureKetua = () => (
  <svg viewBox="0 0 100 40" className="w-16 h-8 text-blue-700 opacity-80" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 25c10-2 20-15 25-15s5 20 15 5c5-5 15-10 20-5c5 5-2 15 5 15c5 0 15-10 20-15" />
    <path d="M15 18c15 0 35 12 50 12" />
  </svg>
);

const DefaultSignatureSekretaris = () => (
  <svg viewBox="0 0 100 40" className="w-16 h-8 text-blue-700 opacity-80" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 15c5 15 15 20 25 10c10-10 5-20 15-5s10 15 20 5s10-15 15-5" />
    <path d="M10 22c15 2 30-5 45-2" />
  </svg>
);

const DefaultStempel = ({ idSuffix }: { idSuffix: string }) => (
  <svg viewBox="0 0 100 100" className="w-10 h-10 text-blue-600/85 font-black uppercase tracking-wider relative rotate-[-12deg]">
    <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" strokeWidth="0.75" />
    <g transform="translate(50,50) scale(0.65)">
      <circle cx="0" cy="0" r="10" fill="none" stroke="currentColor" strokeWidth="1" />
      {[...Array(12)].map((_, i) => (
        <path key={i} d="M0 -15 L3 -25 L0 -21 L-3 -25 Z" fill="currentColor" transform={`rotate(${i * 30})`} />
      ))}
    </g>
    <path id={`stamp-path-top-${idSuffix}`} d="M 12 50 A 38 38 0 1 1 88 50" fill="none" stroke="none" />
    <path id={`stamp-path-bottom-${idSuffix}`} d="M 88 50 A 38 38 0 1 1 12 50" fill="none" stroke="none" />
    <text className="text-[6.5px] fill-current font-bold" letterSpacing="1.2">
      <textPath href={`#stamp-path-top-${idSuffix}`} startOffset="50%" textAnchor="middle">KWARWIL JAWA TENGAH</textPath>
    </text>
    <text className="text-[6.5px] fill-current font-bold" letterSpacing="1.2">
      <textPath href={`#stamp-path-bottom-${idSuffix}`} startOffset="50%" textAnchor="middle">HIZBUL WATHAN</textPath>
    </text>
  </svg>
);

const truncateText = (text: string, maxLen: number): string => {
  if (!text) return '';
  return text.length > maxLen ? text.substring(0, maxLen - 3) + '...' : text;
};

export default function KTAPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const qrVerifyId = searchParams.get('id')?.trim() || '';
  const { user, isAuthenticated, updateUser } = useAuthStore();
  // Fast initial cached state lookup
  const getInitialMyApplication = () => {
    if (!isAuthenticated || !user) return null;
    try {
      let apps: any[] = [];
      const stored = localStorage.getItem('kta_applications');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          apps = parsed;
          const found = parsed.find((app: any) => {
            const userIdMatch = app.userId && user.id && String(app.userId) === String(user.id);
            const emailMatch = app.email && user.email && app.email.toLowerCase().trim() === user.email.toLowerCase().trim();
            const namaMatch = app.nama && user.namaLengkap && app.nama.toLowerCase().trim() === user.namaLengkap.toLowerCase().trim();
            return userIdMatch || emailMatch || (namaMatch && (app.asalDaerah === user.asalKwarda || app.noWa === user.noHp || !app.noWa));
          });
          if (found) return found;
        }
      }
      if (user.isVerified) {
        const existingKta = (user as any).ktaNumber || (user as any).nomorKTA;
        const generatedKta = existingKta || generateNextKtaForRegion(user.asalKwarda || '', user.qabilah || '', apps);
        return {
          id: `kta-sync-${user.id || 'verified'}`,
          userId: user.id || '',
          nama: user.namaLengkap || '',
          noWa: user.noHp || '',
          email: user.email || '',
          sosmed: user.sosmed || '',
          photo: user.photo || '',
          tingkatan: user.role && user.role.includes('jati') ? 'Pandu Dewasa' : 'Anggota',
          asalDaerah: user.asalKwarda || '',
          status: 'approved',
          tanggalAjuan: new Date().toISOString(),
          ktaNumber: generatedKta,
          remark: '',
          tempatLahir: (user as any).tempatLahir || '',
          tanggalLahir: (user as any).tanggalLahir || '',
          jenisKelamin: user.jenisKelamin === 'P' ? 'Perempuan' : 'Laki-laki',
          jenisKta: 'DIGITAL',
          qabilah: user.qabilah || '',
          alamat: user.alamat || '',
        };
      }
    } catch (e) {}
    return null;
  };

  const initialApp = getInitialMyApplication();
  const [applications, setApplications] = useState<any[]>([]);
  const [verifiedMembers, setVerifiedMembers] = useState<User[]>([]);
  const [myApplication, setMyApplication] = useState<any | null>(initialApp);
  const validationUrl = `${window.location.origin}/#/kta?id=${encodeURIComponent(myApplication?.ktaNumber || myApplication?.nomorKTA || myApplication?.id || '')}`;
  const [loading, setLoading] = useState(!initialApp);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [settings, setSettings] = useState<any>({
    ktaTemplateFront: DEFAULT_LOCAL_KTA_FRONT,
    ktaTemplateBack: DEFAULT_LOCAL_KTA_BACK,
    ktaKetuaNama: 'TAUFIQ',
    ktaKetuaNbm: 'NBM 1015096',
    ktaSekretarisNama: 'MUHAMMAD DZIKRON',
    ktaSekretarisNbm: 'NBM 1029863',
    ktaKotaPenerbit: 'Semarang',
    ktaTandaTanganKetua: '',
    ktaTandaTanganSekretaris: '',
    ktaStempelImage: ''
  });
  const ktaFrontBg = getSafeKtaFront(settings.ktaTemplateFront || settings.ktaFrontBg);
  const ktaBackBg = getSafeKtaBack(settings.ktaTemplateBack || settings.ktaBackBg);
  
  // Photo preview
  const [photoPreview, setPhotoPreview] = useState<string | null>(user?.photo || initialApp?.photo || null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Form State
  const [formData, setFormData] = useState({
    nama: user?.namaLengkap || initialApp?.nama || '',
    alamat: user?.alamat || initialApp?.alamat || '',
    tingkatan: user?.golongan || initialApp?.tingkatan || 'Dewasa',
    asalDaerah: user?.asalKwarda || initialApp?.asalDaerah || 'Kabupaten Banyumas',
    noWa: user?.noHp || initialApp?.noWa || '',
    email: user?.email || initialApp?.email || '',
    sosmed: user?.sosmed || initialApp?.sosmed || '',
    photo: user?.photo || initialApp?.photo || '',
    tempatLahir: user?.tempatLahir || initialApp?.tempatLahir || '',
    tanggalLahir: user?.tanggalLahir || initialApp?.tanggalLahir || '',
    jenisKelamin: (user?.jenisKelamin === 'P' || initialApp?.jenisKelamin === 'Perempuan') ? 'Perempuan' : 'Laki-laki',
    qabilah: user?.qabilah || initialApp?.qabilah || '',
    jenisKta: 'Digital'
  });

  const [isAgreed, setIsAgreed] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const syncProfileAndApplications = async (isBackground = false) => {
      try {
        if (isAuthenticated && user) {
          const members = await sheetsService.getMembers();
          if (!isMounted) return;
          const freshUser = members.find(
            (m) => m.id === user.id || m.email?.toLowerCase() === user.email?.toLowerCase()
          );
          if (freshUser) {
            const currentUser = useAuthStore.getState().user || user;
            const mergedUser = {
              ...freshUser,
              ...currentUser,
              namaLengkap: (currentUser.namaLengkap && currentUser.namaLengkap !== 'Tanpa Nama') ? currentUser.namaLengkap : (freshUser.namaLengkap || 'Anggota HW'),
              noHp: currentUser.noHp || freshUser.noHp || '',
              alamat: currentUser.alamat || freshUser.alamat || '',
              tempatLahir: currentUser.tempatLahir || freshUser.tempatLahir || '',
              tanggalLahir: currentUser.tanggalLahir || freshUser.tanggalLahir || '',
              asalKwarda: currentUser.asalKwarda || freshUser.asalKwarda || '',
              qabilah: currentUser.qabilah || freshUser.qabilah || '',
              sosmed: currentUser.sosmed || freshUser.sosmed || '',
              pendidikan: currentUser.pendidikan || freshUser.pendidikan || '',
              golongan: currentUser.golongan || freshUser.golongan || '',
              golonganPelatih: (currentUser as any).golonganPelatih || (freshUser as any).golonganPelatih || '',
              photo: currentUser.photo || freshUser.photo || ''
            };
            updateUser(mergedUser);
            // Pre-fill form fields with latest profile details if form is closed
            if (!showEditForm) {
              setFormData(prev => ({
                ...prev,
                nama: mergedUser.namaLengkap || prev.nama,
                alamat: mergedUser.alamat || prev.alamat,
                asalDaerah: mergedUser.asalKwarda || prev.asalDaerah,
                noWa: mergedUser.noHp || prev.noWa,
                email: mergedUser.email || prev.email,
                sosmed: mergedUser.sosmed || prev.sosmed,
                tempatLahir: mergedUser.tempatLahir || prev.tempatLahir || '',
                tanggalLahir: mergedUser.tanggalLahir || prev.tanggalLahir || '',
                jenisKelamin: mergedUser.jenisKelamin === 'P' ? 'Perempuan' : (mergedUser.jenisKelamin === 'L' ? 'Laki-laki' : prev.jenisKelamin),
                qabilah: mergedUser.qabilah || prev.qabilah || '',
                photo: mergedUser.photo || prev.photo || '',
              }));
            }
            if (mergedUser.photo) {
              setPhotoPreview(mergedUser.photo);
            }
          }
        }
      } catch (e) {
        console.error('Error synchronizing profile under KTA:', e);
      }
      if (isMounted) {
        await fetchApplications(isBackground || !!myApplication);
      }
    };

    syncProfileAndApplications(!!myApplication);

    const unsubMembers = sheetsService.subscribeToMembers(() => {
      syncProfileAndApplications(true);
    });

    const unsubSettings = sheetsService.subscribeToSettings((newSettings: any) => {
      if (newSettings && isMounted) {
        setSettings((prev: any) => ({ ...prev, ...newSettings }));
      }
    });

    return () => {
      isMounted = false;
      unsubMembers();
      unsubSettings();
    };
  }, [isAuthenticated, user?.id, user?.email]);

  const fetchApplications = async (isBackground = false) => {
    if (!isBackground && !myApplication) {
      setLoading(true);
    }
    try {
      try {
        const settingsData = await sheetsService.getSettings();
        if (settingsData) {
          setSettings((prev: any) => ({ ...prev, ...settingsData }));
        }
      } catch (err) {
        console.error("Gagal memuat pengaturan KTA:", err);
      }

      const [apps, members] = await Promise.all([
        sheetsService.getKTAApplications().catch(() => []),
        sheetsService.getMembers().catch(() => [])
      ]);
      setApplications(apps);
      setVerifiedMembers(members);
      
      // Determine my application
      if (isAuthenticated && user) {
        let isUserVerified = user.isVerified;
        let freshUser: any = null;
        try {
          freshUser = members.find(
            (m) => m.id === user.id || (m.email && user.email && m.email.toLowerCase().trim() === user.email.toLowerCase().trim())
          );
          if (freshUser) {
            isUserVerified = freshUser.isVerified;
          }
        } catch (e) {
          console.error("Error reading fresh verification status:", e);
        }

        let found = apps.find((app: any) => {
          const userIdMatch = app.userId && user.id && String(app.userId) === String(user.id);
          const emailMatch = app.email && user.email && app.email.toLowerCase().trim() === user.email.toLowerCase().trim();
          const namaMatch = app.nama && user.namaLengkap && app.nama.toLowerCase().trim() === user.namaLengkap.toLowerCase().trim();
          return userIdMatch || emailMatch || (namaMatch && (app.asalDaerah === user.asalKwarda || app.noWa === user.noHp || !app.noWa));
        });

        // Determine best photo from all centralized sources (Member Profile photo takes top priority)
        const bestPhoto = 
          freshUser?.photo || 
          freshUser?.foto || 
          user.photo || 
          (user as any).foto || 
          found?.photo || 
          members.find(m => m.email && (found?.email || user.email) && m.email.toLowerCase().trim() === (found?.email || user.email).toLowerCase().trim())?.photo || 
          '';

        if (!found && isUserVerified) {
          // If the user is verified, but has no KTA application entry, synthesize one so they can see and download their card
          const existingKta = (user as any).ktaNumber || (user as any).nomorKTA || freshUser?.ktaNumber || (freshUser as any)?.nomorKTA;
          const generatedKta = existingKta || generateNextKtaForRegion(
            user.asalKwarda || freshUser?.asalKwarda || '',
            user.qabilah || freshUser?.qabilah || '',
            [...apps, ...members]
          );
          
          found = {
            id: `kta-sync-${user.id || 'verified'}`,
            userId: user.id || '',
            nama: user.namaLengkap || freshUser?.namaLengkap || '',
            noWa: user.noHp || freshUser?.noHp || '',
            email: user.email || freshUser?.email || '',
            sosmed: user.sosmed || freshUser?.sosmed || '',
            photo: bestPhoto,
            tingkatan: user.role && user.role.includes('jati') ? 'Pandu Dewasa' : 'Anggota',
            asalDaerah: user.asalKwarda || freshUser?.asalKwarda || '',
            status: 'approved',
            tanggalAjuan: new Date().toISOString(),
            ktaNumber: generatedKta,
            remark: '',
            tempatLahir: (user as any).tempatLahir || freshUser?.tempatLahir || '',
            tanggalLahir: (user as any).tanggalLahir || freshUser?.tanggalLahir || '',
            jenisKelamin: user.jenisKelamin === 'P' ? 'Perempuan' : 'Laki-laki',
            jenisKta: 'DIGITAL',
            qabilah: user.qabilah || freshUser?.qabilah || '',
            alamat: user.alamat || freshUser?.alamat || '',
          };
        }

        if (found) {
          if (bestPhoto) {
            found.photo = bestPhoto;
            setPhotoPreview(bestPhoto);
            if (user.photo !== bestPhoto) {
              updateUser({ photo: bestPhoto });
            }
          }
          setMyApplication(found);

          // Pre-fill form fields with application data / fresh user data if edit form is not actively open
          if (!showEditForm) {
            setFormData(prev => ({
              ...prev,
              nama: found.nama || freshUser?.namaLengkap || prev.nama,
              alamat: found.alamat || freshUser?.alamat || prev.alamat,
              tingkatan: found.tingkatan || prev.tingkatan,
              asalDaerah: found.asalDaerah || freshUser?.asalKwarda || prev.asalDaerah,
              noWa: found.noWa || freshUser?.noHp || prev.noWa,
              email: found.email || freshUser?.email || prev.email,
              sosmed: found.sosmed || freshUser?.sosmed || prev.sosmed,
              tempatLahir: found.tempatLahir || freshUser?.tempatLahir || prev.tempatLahir,
              tanggalLahir: found.tanggalLahir || freshUser?.tanggalLahir || prev.tanggalLahir,
              jenisKelamin: (found.jenisKelamin === 'Perempuan' || found.jenisKelamin === 'P') ? 'Perempuan' : ((found.jenisKelamin === 'Laki-laki' || found.jenisKelamin === 'L') ? 'Laki-laki' : prev.jenisKelamin),
              qabilah: found.qabilah || freshUser?.qabilah || prev.qabilah,
              jenisKta: found.jenisKta || prev.jenisKta,
            }));
          }
        }
      }
    } catch (e) {
      console.error('Error fetching KTA apps:', e);
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setMessage({ type: 'error', text: 'Ukuran foto maksimal 10MB' });
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          // Downscale to max dimension 350px for fast loading & sheet compliance
          const maxDim = 350;
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7); // 70% quality JPEG is super small and sharp
            setPhotoPreview(compressedBase64);
            setFormData(prev => ({ ...prev, photo: compressedBase64 }));
          } else {
            const base64String = event.target?.result as string;
            setPhotoPreview(base64String);
            setFormData(prev => ({ ...prev, photo: base64String }));
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleOpenEditForm = () => {
    const latestUser = useAuthStore.getState().user || user;
    const app = myApplication;
    const initNama = app?.nama || latestUser?.namaLengkap || formData.nama || '';
    const initAlamat = app?.alamat || latestUser?.alamat || formData.alamat || '';
    const initTingkatan = app?.tingkatan || latestUser?.golongan || formData.tingkatan || 'Dewasa';
    const initAsalDaerah = app?.asalDaerah || latestUser?.asalKwarda || formData.asalDaerah || 'Banyumas';
    const initNoWa = app?.noWa || latestUser?.noHp || formData.noWa || '';
    const initEmail = app?.email || latestUser?.email || formData.email || '';
    const initSosmed = app?.sosmed || latestUser?.sosmed || formData.sosmed || '';
    const initTempatLahir = app?.tempatLahir || latestUser?.tempatLahir || formData.tempatLahir || '';
    const initTanggalLahir = app?.tanggalLahir || latestUser?.tanggalLahir || formData.tanggalLahir || '';
    const initJenisKelamin = (app?.jenisKelamin === 'Perempuan' || app?.jenisKelamin === 'P' || latestUser?.jenisKelamin === 'P') ? 'Perempuan' : 'Laki-laki';
    const initQabilah = app?.qabilah || latestUser?.qabilah || formData.qabilah || '';
    const initPhoto = photoPreview || app?.photo || latestUser?.photo || formData.photo || '';

    setFormData({
      nama: initNama,
      alamat: initAlamat,
      tingkatan: initTingkatan,
      asalDaerah: initAsalDaerah,
      noWa: initNoWa,
      email: initEmail,
      sosmed: initSosmed,
      photo: initPhoto,
      tempatLahir: initTempatLahir,
      tanggalLahir: initTanggalLahir,
      jenisKelamin: initJenisKelamin,
      qabilah: initQabilah,
      jenisKta: app?.jenisKta || 'Digital'
    });

    if (initPhoto) {
      setPhotoPreview(initPhoto);
    }
    setShowEditForm(true);
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nama || !formData.alamat || !formData.noWa || !formData.email) {
      setMessage({ type: 'error', text: 'Harap melengkapi semua data wajib.' });
      return;
    }

    if (!formData.tempatLahir || !formData.tanggalLahir) {
      setMessage({ type: 'error', text: 'Harap melengkapi Tempat Lahir dan Tanggal Lahir.' });
      return;
    }

    if (!isAgreed) {
      setMessage({ type: 'error', text: 'Anda harus memberikan tanda centang konfirmasi kebenaran data.' });
      return;
    }

    // Helper functions for normalization
    const normalizePhoneGlobal = (num: any) => {
      if (!num) return '';
      const str = String(num);
      const digits = str.replace(/\D/g, '');
      if (digits.startsWith('62')) {
        return '0' + digits.substring(2);
      }
      return digits;
    };

    const normalizedFormEmail = (formData.email || '').trim().toLowerCase();
    const normalizedFormPhone = normalizePhoneGlobal(formData.noWa);

    const isOwnApplication = (app: any) => {
      if (!app) return false;

      // 1. Compare with myApplication state if present
      if (myApplication) {
        const appIdStr = String(app.id || app.Id || '').trim();
        const myAppIdStr = String(myApplication.id || myApplication.Id || '').trim();
        if (appIdStr && myAppIdStr && (appIdStr === myAppIdStr || myAppIdStr.startsWith('kta-sync-'))) return true;

        const appUserIdStr = String(app.userId || '').trim();
        const myAppUserIdStr = String(myApplication.userId || '').trim();
        if (appUserIdStr && myAppUserIdStr && appUserIdStr === myAppUserIdStr) return true;

        const appEmailLower = (app.email || '').trim().toLowerCase();
        const myAppEmailLower = (myApplication.email || '').trim().toLowerCase();
        if (appEmailLower && myAppEmailLower && appEmailLower === myAppEmailLower) return true;

        const appPhone = normalizePhoneGlobal(app.noWa || app.noHp);
        const myAppPhone = normalizePhoneGlobal(myApplication.noWa || myApplication.noHp);
        if (appPhone && myAppPhone && appPhone === myAppPhone) return true;
      }

      // 2. Compare with logged-in user profile
      if (isAuthenticated && user) {
        const appUserIdStr = String(app.userId || '').trim();
        const currentUserIdStr = String(user.id || '').trim();
        if (appUserIdStr && currentUserIdStr && appUserIdStr === currentUserIdStr) return true;

        const appEmailLower = (app.email || '').trim().toLowerCase();
        const userEmailLower = (user.email || '').trim().toLowerCase();
        if (appEmailLower && userEmailLower && appEmailLower === userEmailLower) return true;

        const appPhone = normalizePhoneGlobal(app.noWa || app.noHp);
        const userPhone = normalizePhoneGlobal(user.noHp);
        if (appPhone && userPhone && appPhone === userPhone) return true;
      }

      // 3. If editing or logged in, check if form data matches app (same person)
      if (showEditForm || myApplication || isAuthenticated) {
        const appEmailLower = (app.email || '').trim().toLowerCase();
        if (normalizedFormEmail && appEmailLower && appEmailLower === normalizedFormEmail) return true;
      }

      return false;
    };

    const isDuplicate = applications.some((app: any) => {
      if (app.status === 'rejected') return false;
      
      // Exclude own application from duplicate checking when updating/editing!
      if (isOwnApplication(app)) {
        return false;
      }
      
      const appEmailNormalized = (app.email || '').trim().toLowerCase();
      const appPhoneNormalized = normalizePhoneGlobal(app.noWa || app.noHp);

      const isMatchEmail = normalizedFormEmail && appEmailNormalized === normalizedFormEmail;
      const isMatchPhone = normalizedFormPhone && appPhoneNormalized === normalizedFormPhone;

      return isMatchEmail || isMatchPhone;
    });

    if (isDuplicate) {
      setMessage({ 
        type: 'error', 
        text: 'Email atau nomor WhatsApp ini sudah terdaftar dalam sistem pengajuan KTA yang aktif atau sedang ditinjau. Anda tidak dapat melakukan pendaftaran ganda.' 
      });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    // Find if user already has an existing application in applications list
    const existingApp = applications.find((app: any) => isOwnApplication(app));
    const targetAppId = (myApplication?.id && !String(myApplication.id).startsWith('kta-sync-'))
      ? myApplication.id
      : (existingApp?.id || (user?.id ? `kta-${user.id}` : `kta-${Date.now()}`));

    const isEditingMode = showEditForm || !!myApplication || !!existingApp;

    const payload = {
      id: targetAppId,
      userId: user?.id || myApplication?.userId || existingApp?.userId || 'guest-' + Math.random().toString(36).substring(2, 9),
      nama: formData.nama,
      alamat: formData.alamat,
      tingkatan: formData.tingkatan,
      asalDaerah: formData.asalDaerah,
      noWa: formData.noWa,
      email: formData.email,
      sosmed: formData.sosmed,
      photo: photoPreview || myApplication?.photo || existingApp?.photo || user?.photo || '',
      tempatLahir: formData.tempatLahir,
      tanggalLahir: formData.tanggalLahir,
      jenisKelamin: formData.jenisKelamin,
      qabilah: formData.qabilah,
      jenisKta: formData.jenisKta,
      status: myApplication?.status || existingApp?.status || 'pending',
      ktaNumber: myApplication?.ktaNumber || existingApp?.ktaNumber || (user as any)?.ktaNumber || (user as any)?.nomorKTA || generateNextKtaForRegion(formData.asalDaerah, formData.qabilah),
      nomorKTA: myApplication?.nomorKTA || existingApp?.nomorKTA || myApplication?.ktaNumber || existingApp?.ktaNumber || (user as any)?.nomorKTA || (user as any)?.ktaNumber || generateNextKtaForRegion(formData.asalDaerah, formData.qabilah),
      tanggalAjuan: myApplication?.tanggalAjuan || existingApp?.tanggalAjuan || new Date().toISOString()
    };

    try {
      const res = await sheetsService.applyKTA(payload);
      if (res.success || res.application) {
        const createdApp = { ...payload, ...(res.application || {}) };
        setMyApplication(createdApp);

        // Update local cache kta_applications immediately
        try {
          const localAppsStr = localStorage.getItem('kta_applications') || '[]';
          const localApps = JSON.parse(localAppsStr);
          if (Array.isArray(localApps)) {
            const idx = localApps.findIndex((a: any) => String(a.id) === String(createdApp.id) || (a.email && createdApp.email && a.email.toLowerCase().trim() === createdApp.email.toLowerCase().trim()));
            if (idx >= 0) {
              localApps[idx] = { ...localApps[idx], ...createdApp };
            } else {
              localApps.unshift(createdApp);
            }
            safeStorageSet('kta_applications', localApps);
            window.dispatchEvent(new Event('kta_applications_updated'));
            window.dispatchEvent(new Event('notifications_read_updated'));
          }
        } catch (e) {}
        
        const successMsg = isEditingMode
          ? 'Data pengajuan KTA berhasil diperbarui.'
          : 'Pendaftaran KTA berhasil dikirim! Silahkan menyelesaikan pembayaran sesuai arahan di bawah.';

        setMessage({ 
          type: 'success', 
          text: successMsg
        });
        
        // Auto update local user status (if logged in, keep them updated)
        if (isAuthenticated && user) {
          const updatedUserObj: User = {
            ...user,
            namaLengkap: formData.nama,
            alamat: formData.alamat,
            noHp: formData.noWa,
            email: formData.email,
            asalKwarda: formData.asalDaerah,
            qabilah: formData.qabilah,
            sosmed: formData.sosmed,
            tempatLahir: formData.tempatLahir,
            tanggalLahir: formData.tanggalLahir,
            jenisKelamin: formData.jenisKelamin === 'Perempuan' ? 'P' : 'L',
            photo: photoPreview || user.photo || '',
            isVerified: createdApp.status === 'approved' ? true : user.isVerified
          };
          updateUser(updatedUserObj);

          // Update local cache mock_members immediately
          try {
            const mockStr = localStorage.getItem('mock_members') || '[]';
            const mockList = JSON.parse(mockStr);
            if (Array.isArray(mockList)) {
              const mIdx = mockList.findIndex((m: any) => m.id === user.id || (m.email && user.email && m.email.toLowerCase().trim() === user.email.toLowerCase().trim()));
              if (mIdx >= 0) {
                mockList[mIdx] = { ...mockList[mIdx], ...updatedUserObj };
              } else {
                mockList.push(updatedUserObj);
              }
              safeStorageSet('mock_members', mockList);
            }
          } catch (e) {}

          firestoreService.saveMember(updatedUserObj).catch(() => {});
          sheetsService.saveMember(updatedUserObj).catch(() => {});
        }
        
        setShowEditForm(false);
        fetchApplications(true);
      } else {
        throw new Error(res.message || 'Respons tidak valid dari server');
      }
    } catch (error: any) {
      console.error('Apply KTA Error:', error);
      setMessage({ 
        type: 'error', 
        text: 'Gagal mengirim pendaftaran. Coba lagi atau hubungi admin.' 
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAsPdf = async () => {
    try {
      setIsGeneratingPdf(true);
      await printKtaAsPdf({
        application: myApplication,
        settings
      });
      setMessage({
        type: 'success',
        text: 'Dialog Save As PDF / Cetak terbuka. Silakan pilih "Save as PDF" atau cetak langsung.'
      });
    } catch (err: any) {
      console.error('Error in Save As PDF:', err);
      // Fallback to direct PDF generator if print popup fails
      handleDownloadPdfDirect();
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadPdfDirect = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      await downloadKtaPdfBlob({
        application: myApplication,
        settings
      });
      setMessage({
        type: 'success',
        text: 'KTA Resmi Anda berhasil diunduh dalam format PDF!'
      });
    } catch (err: any) {
      console.error('Error generating PDF:', err);
      setMessage({
        type: 'error',
        text: 'Gagal mengunduh KTA PDF: ' + (err?.message || 'Silakan coba tombol Save As PDF.')
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (loading) return <LoadingPage />;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate('/')} 
            className="p-2 bg-white border border-gray-100 rounded-xl text-gray-400 hover:text-hw-green transition-colors"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h2 className="text-xl font-display font-bold text-gray-800">KTA HW Jateng</h2>
            <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Kartu Tanda Anggota Digital</p>
          </div>
        </div>
        <Link to="/contact" className="p-2 bg-white border border-gray-100 rounded-xl text-gray-400 hover:text-hw-green transition-colors">
          <HelpCircle size={18} />
        </Link>
      </div>

      {/* Hero Banner KTA */}
      <div className="relative rounded-[2.5rem] overflow-hidden bg-gradient-to-r from-emerald-600 via-teal-500 to-sky-500 p-6 text-white shadow-xl space-y-2">
        <div className="flex items-center gap-2">
          <CreditCard className="text-emerald-200" size={22} />
          <span className="text-[10px] font-black uppercase tracking-widest text-emerald-100 bg-white/10 px-2.5 py-0.5 rounded-full border border-white/20">
            Kwartir Wilayah HW Jateng
          </span>
        </div>
        <h1 className="text-xl sm:text-2xl font-black font-display text-white">
          Kartu Tanda Anggota (KTA) HW Digital
        </h1>
        <p className="text-xs text-emerald-100 font-medium leading-relaxed">
          Sistem Penerbitan & Registrasi KTA Resmi Pandu Hizbul Wathan Jawa Tengah. Dapatkan identitas anggota terverifikasi dan akses fitur lengkap.
        </p>
      </div>

      {qrVerifyId && (() => {
        const qNorm = qrVerifyId.toLowerCase();
        const matchedApp = applications.find((a: any) =>
          String(a.id || '').toLowerCase() === qNorm ||
          String(a.ktaNumber || '').toLowerCase() === qNorm ||
          String(a.nomorKTA || '').toLowerCase() === qNorm
        );
        const matchedMember = !matchedApp ? verifiedMembers.find((m: any) =>
          String(m.id || '').toLowerCase() === qNorm ||
          String(m.ktaNumber || '').toLowerCase() === qNorm ||
          String(m.nomorKTA || '').toLowerCase() === qNorm
        ) : null;
        const record: any = matchedApp || matchedMember;
        const isActiveRecord = Boolean(
          record && (
            record.status === 'approved' ||
            record.status === 'aktif' ||
            record.isVerified ||
            record.ktaNumber ||
            record.nomorKTA
          )
        );
        return (
          <div className={cn(
            "p-5 rounded-3xl border shadow-sm space-y-3",
            record && isActiveRecord ? "bg-emerald-50/70 border-emerald-200" : "bg-amber-50/70 border-amber-200"
          )}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {record && isActiveRecord ? (
                  <ShieldCheck size={18} className="text-emerald-600" />
                ) : (
                  <ShieldAlert size={18} className="text-amber-600" />
                )}
                <span className="text-xs font-black uppercase tracking-wider text-gray-800">
                  Verifikasi QR KTA Resmi
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  searchParams.delete('id');
                  setSearchParams(searchParams, { replace: true });
                }}
                className="text-[10px] font-bold text-gray-500 hover:text-gray-800 px-2 py-1 rounded-lg bg-white border border-gray-200 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            {record ? (
              <div className="bg-white rounded-2xl p-4 border border-emerald-100 space-y-1.5 text-xs">
                <p className="font-black text-gray-900 uppercase">{record.nama || record.namaLengkap}</p>
                <p className="font-mono font-bold text-emerald-700">{record.ktaNumber || record.nomorKTA || qrVerifyId}</p>
                <p className="text-[11px] text-gray-600">
                  Asal: <span className="font-semibold text-gray-800">{record.asalDaerah || record.asalKwarda || '-'}</span>
                  {record.qabilah ? ` • ${record.qabilah}` : ''}
                </p>
                <p className="text-[11px] text-gray-600">
                  Tingkatan: <span className="font-semibold text-gray-800">{record.tingkatan || record.golongan || 'Anggota HW'}</span>
                </p>
                <span className={cn(
                  "inline-block mt-1 text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full",
                  isActiveRecord ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"
                )}>
                  {isActiveRecord ? 'Terdaftar & Terverifikasi Kwarwil HW Jateng' : 'Dalam Proses Verifikasi'}
                </span>
              </div>
            ) : (
              <p className="text-xs text-amber-800 font-medium">
                Data KTA dengan kode <span className="font-mono font-bold">{qrVerifyId}</span> tidak ditemukan dalam sistem.
              </p>
            )}
          </div>
        );
      })()}

      {message && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "p-4 rounded-2xl border text-xs font-semibold flex items-start gap-2.5",
            message.type === 'success' 
              ? "bg-green-50 text-green-700 border-green-100" 
              : "bg-rose-50 text-rose-700 border-rose-100"
          )}
        >
          {message.type === 'success' ? <CheckCircle size={16} className="shrink-0 mt-0.5" /> : <ShieldAlert size={16} className="shrink-0 mt-0.5" />}
          <span>{message.text}</span>
        </motion.div>
      )}

      {/* RENDER KTA CARD IF REGISTERED */}
      {myApplication && !showEditForm ? (
        <div className="space-y-6">
          {/* Dynamic Instruction/Status header */}
          {myApplication.status === 'approved' || !!myApplication.ktaNumber ? (
            <div className="bg-hw-green/5 border border-hw-green/10 p-4 rounded-3xl space-y-1 text-center">
              <span className="inline-flex items-center gap-1 bg-hw-green text-white text-[10px] uppercase font-black tracking-widest px-2.5 py-0.5 rounded-full mb-1">
                <ShieldCheck size={10} fill="currentColor" /> AKTIF / TERVERIFIKASI
              </span>
              <h3 className="text-xs font-bold text-gray-800">KTA Digital Anda Telah Terbit!</h3>
              <p className="text-[10px] text-gray-500 leading-normal">
                Selamat, data keanggotaan Anda telah diverifikasi oleh Kwarwil HW Jateng. Anda kini memiliki akses penuh ke seluruh konten member area aplikasi ini.
              </p>
            </div>
          ) : myApplication.status === 'pending' ? (
            <div className="space-y-4 max-w-[380px] mx-auto bg-amber-50/40 border border-amber-200/50 p-5 rounded-[2rem] shadow-sm">
              <div className="text-center space-y-3">
                <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center text-amber-500 mx-auto animate-pulse">
                  <CreditCard size={24} />
                </div>
                
                <div className="space-y-1">
                  <span className="bg-amber-100 text-amber-800 text-[8.5px] uppercase font-black tracking-widest px-2.5 py-0.5 rounded-full">
                    MENUNGGU VERIFIKASI
                  </span>
                  <h3 className="text-xs font-black text-gray-800 pt-1">Pengajuan KTA Sedang Ditinjau</h3>
                  <p className="text-[10px] text-gray-500 leading-relaxed font-semibold">
                    Silahkan selesaikan pembayaran aktivasi agar admin dapat memverifikasi data Anda. Anda juga dapat memperbarui data pengajuan dengan menekan tombol ubah di bawah.
                  </p>
                </div>
              </div>

              {/* PAYMENT NOTIFICATION CARD */}
              <div className="bg-white border border-emerald-100 rounded-3xl p-4 text-left space-y-3">
                <div className="flex items-center gap-2 border-b border-emerald-100 pb-2">
                  <div className="p-1 px-1.5 bg-hw-green text-white rounded-lg text-[8px] font-black uppercase">
                    INFO PEMBAYARAN
                  </div>
                  <span className="text-[9px] font-bold text-emerald-800 font-sans">KTA HW Jawa Tengah</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="bg-gray-50 p-2.5 rounded-2xl border border-emerald-100/50 space-y-0.5">
                    <p className="text-[8px] uppercase tracking-wider text-gray-400 font-bold">Nominal Pembayaran</p>
                    <p className="text-sm font-black text-hw-green">
                      {myApplication.jenisKta === 'Fisik' ? 'Rp 50.000,-' : 'Rp 10.000,-'}
                    </p>
                    <p className="text-[8.5px] text-gray-500 font-medium">
                      Jenis KTA: <strong className="text-gray-700">{myApplication.jenisKta || 'Digital'}</strong> 
                      {myApplication.jenisKta === 'Fisik' ? ' (Sudah termasuk ongkos kirim)' : ''}
                    </p>
                  </div>

                  <div className="bg-gray-50 p-2.5 rounded-2xl border border-emerald-100/50 space-y-0.5">
                    <p className="text-[8px] uppercase tracking-wider text-gray-400 font-bold">Transfer ke Rekening</p>
                    <p className="text-[10px] font-bold text-emerald-800">BSI (Bank Syariah Indonesia)</p>
                    <div>
                      <CopyAccountButton accountNumber="7307427448" showNumber={true} />
                    </div>
                    <p className="text-[9px] text-gray-500 font-semibold uppercase">Atas Nama: Kwarwil HW Jateng</p>
                  </div>

                  <div className="text-[9px] text-emerald-800 leading-normal font-medium bg-emerald-50/50 p-2 rounded-xl border border-emerald-200 border-dashed">
                    Setelah transfer, konfirmasi bukti transfer via WhatsApp ke <strong>089688754000</strong>.
                  </div>
                </div>

                <a 
                  href={`https://wa.me/6289688754000?text=${encodeURIComponent("Assalamu'alaikum Medkom HW Jateng, saya ingin konfirmasi bukti transfer pembayaran KTA HW Jateng.\n\nNama: " + myApplication.nama + "\nJenis KTA: " + (myApplication.jenisKta || "Digital") + "\nKabupaten/Kota: " + (myApplication.asalDaerah || "-"))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-center text-[10px] font-bold leading-none flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                >
                  Kirim Bukti Transfer WhatsApp
                </a>
              </div>

              <div className="text-center">
                <button
                  onClick={handleOpenEditForm}
                  className="inline-flex items-center gap-1 text-[11px] font-black text-hw-green hover:underline cursor-pointer"
                >
                  <Edit size={12} /> Ubah Data Pengajuan
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 max-w-[380px] mx-auto bg-rose-50/50 border border-rose-200/50 p-5 rounded-[2rem] shadow-sm">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 mx-auto">
                  <ShieldAlert size={24} />
                </div>
                
                <div className="space-y-1">
                  <span className="bg-rose-100 text-rose-850 text-[8.5px] uppercase font-black tracking-widest px-2.5 py-0.5 rounded-full">
                    PENGAJUAN DITOLAK
                  </span>
                  <h3 className="text-xs font-black text-gray-800 pt-1">Verifikasi KTA Belum Berhasil</h3>
                  <p className="text-[10px] text-gray-500 leading-relaxed font-semibold">
                    Maaf, permohonan Kartu Tanda Anggota Anda ditolak oleh Admin. Silahkan sesuaikan data Anda dengan menekan tombol ubah di bawah ini agar dapat mengirim ulang pengajuan.
                  </p>
                </div>
              </div>

              {myApplication.remark && (
                <div className="bg-white rounded-2xl p-3 text-[10px] font-serif text-rose-800 border border-rose-100 text-center italic">
                  Alasan penolakan: "{myApplication.remark}"
                </div>
              )}

              <div className="text-center pt-2">
                <button
                  onClick={handleOpenEditForm}
                  className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-center text-[10px] font-bold leading-none flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Edit size={12} /> Ubah Data & Kirim Ulang
                </button>
              </div>
            </div>
          )}

          {/* HIDDEN CAPTURE CONTAINER FOR PDF GENERATION */}
          {myApplication && (
            <div 
              id="kta-print-capture" 
              className="fixed pointer-events-none" 
              style={{ position: 'fixed', left: '-9999px', top: '-9999px', opacity: 1, pointerEvents: 'none', zIndex: -9999 }}
            >
              <KTACard 
                id="kta-front-capture" 
                application={myApplication} 
                settings={settings} 
                side="front" 
                idSuffix="member-front-capture"
                photoOverride={photoPreview || myApplication.photo || user?.photo}
              />
              <KTACard 
                id="kta-back-capture" 
                application={myApplication} 
                settings={settings} 
                side="back" 
                idSuffix="member-back-capture"
              />
            </div>
          )}

          {/* Dark Container Preview Section (Matching Admin Dashboard) */}
          <div className="bg-stone-900 rounded-[2rem] p-5 sm:p-6 max-w-[850px] mx-auto w-full border border-white/10 shadow-2xl relative text-white space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <Printer size={18} className="text-hw-green" />
                <h3 className="text-sm font-black uppercase tracking-wider font-display text-white">PREVIEW & CETAK KTA HW</h3>
              </div>
              <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9.5px] uppercase font-black tracking-wider px-3 py-1 rounded-full">
                <ShieldCheck size={12} /> TERVERIFIKASI
              </span>
            </div>

            {/* Stacked Cards Display: Front on top, Back underneath */}
            <div className="flex flex-col items-center gap-6 w-full print-area">
              {/* FRONT CARD */}
              <div className="flex flex-col items-center gap-2 w-full">
                <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest font-mono print:hidden self-start px-2 py-0.5 bg-emerald-500/20 border border-emerald-500/30 rounded-full">
                  TAMPILAN DEPAN (FRONT)
                </span>
                <div className="w-full flex justify-center overflow-x-auto py-1">
                  <KTACard 
                    id="kta-front-card-view"
                    application={myApplication} 
                    settings={settings} 
                    side="front" 
                    idSuffix="member-interactive-front"
                    photoOverride={photoPreview || myApplication.photo || user?.photo}
                  />
                </div>
              </div>

              {/* Divider */}
              <div className="w-full border-t border-white/10"></div>

              {/* BACK CARD */}
              <div className="flex flex-col items-center gap-2 w-full">
                <span className="text-[10px] font-bold text-purple-400 uppercase tracking-widest font-mono print:hidden self-start px-2 py-0.5 bg-purple-500/20 border border-purple-500/30 rounded-full">
                  TAMPILAN BELAKANG (BACK)
                </span>
                <div className="w-full flex justify-center overflow-x-auto py-1">
                  <KTACard 
                    id="kta-back-card-view"
                    application={myApplication} 
                    settings={settings} 
                    side="back" 
                    idSuffix="member-interactive-back"
                  />
                </div>
              </div>
            </div>

            {/* Actions Bar */}
            <div className="border-t border-white/10 pt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button 
                  onClick={handleOpenEditForm}
                  className="px-4 py-3 bg-white/10 hover:bg-white/15 text-stone-200 border border-white/10 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
                >
                  <Edit size={14} />
                  <span>Ubah Data & Foto</span>
                </button>
                <button 
                  type="button"
                  onClick={handleDownloadPdfDirect}
                  disabled={isGeneratingPdf}
                  className="px-4 py-3 bg-white/10 hover:bg-white/15 text-stone-200 border border-white/10 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
                  title="Unduh Berkas PDF langsung"
                >
                  <Download size={14} />
                  <span>Unduh File PDF</span>
                </button>
              </div>

              <button 
                type="button"
                onClick={handleSaveAsPdf}
                disabled={isGeneratingPdf}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 bg-hw-green hover:bg-emerald-600 text-white rounded-2xl disabled:bg-emerald-900/50 transition-all shadow-lg shadow-emerald-900/30 text-xs font-black uppercase tracking-wider cursor-pointer active:scale-95"
              >
                {isGeneratingPdf ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    <span>Menyiapkan PDF...</span>
                  </>
                ) : (
                  <>
                    <Printer size={16} />
                    <span>Save As PDF (Cetak A4 Skala 1:1)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="p-3 bg-blue-50 border border-blue-100/50 rounded-2xl flex items-start gap-2.5 max-w-[850px] mx-auto">
            <Info size={14} className="text-blue-500 shrink-0 mt-0.5" />
            <p className="text-[10px] text-blue-700 leading-normal flex-1 font-medium">
              💡 <strong>Rekomendasi Simpan:</strong> Klik tombol <strong>Save As PDF (Cetak A4 Skala 1:1)</strong> lalu pilih opsi tujuan <em>"Save as PDF" / "Simpan sebagai PDF"</em> pada jendela cetak browser untuk hasil kartu paling tajam dan presisi tanpa kendala download.
            </p>
          </div>
        </div>
      ) : (
        /* RENDER APPLICATION FORM if not applied or not approved yet */
        <div className="space-y-6">
          {/* Status alerts/instructions if pending or rejected */}
          {myApplication && myApplication.status === 'pending' && (
            <div className="space-y-4 max-w-[380px] mx-auto bg-amber-50/40 border border-amber-200/50 p-5 rounded-[2rem] shadow-sm">
              <div className="text-center space-y-3">
                <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center text-amber-500 mx-auto animate-pulse">
                  <CreditCard size={24} />
                </div>
                
                <div className="space-y-1">
                  <span className="bg-amber-100 text-amber-800 text-[8.5px] uppercase font-black tracking-widest px-2.5 py-0.5 rounded-full">
                    MENUNGGU VERIFIKASI
                  </span>
                  <h3 className="text-xs font-black text-gray-800 pt-1">Pengajuan KTA Sedang Ditinjau</h3>
                  <p className="text-[10px] text-gray-500 leading-relaxed font-semibold">
                    Silahkan selesaikan pembayaran aktivasi agar admin dapat memverifikasi data Anda. Anda juga dapat memperbarui data pengajuan di bawah ini.
                  </p>
                </div>
              </div>

              {/* PAYMENT NOTIFICATION CARD */}
              <div className="bg-white border border-emerald-100 rounded-3xl p-4 text-left space-y-3">
                <div className="flex items-center gap-2 border-b border-emerald-100 pb-2">
                  <div className="p-1 px-1.5 bg-hw-green text-white rounded-lg text-[8px] font-black uppercase">
                    INFO PEMBAYARAN
                  </div>
                  <span className="text-[9px] font-bold text-emerald-800 font-sans">KTA HW Jawa Tengah</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="bg-gray-50 p-2.5 rounded-2xl border border-emerald-100/50 space-y-0.5">
                    <p className="text-[8px] uppercase tracking-wider text-gray-400 font-bold">Nominal Pembayaran</p>
                    <p className="text-sm font-black text-hw-green">
                      {myApplication.jenisKta === 'Fisik' ? 'Rp 50.000,-' : 'Rp 10.000,-'}
                    </p>
                    <p className="text-[8.5px] text-gray-500 font-medium">
                      Jenis KTA: <strong className="text-gray-700">{myApplication.jenisKta || 'Digital'}</strong> 
                      {myApplication.jenisKta === 'Fisik' ? ' (Sudah termasuk ongkos kirim)' : ''}
                    </p>
                  </div>

                  <div className="bg-gray-50 p-2.5 rounded-2xl border border-emerald-100/50 space-y-0.5">
                    <p className="text-[8px] uppercase tracking-wider text-gray-400 font-bold">Transfer ke Rekening</p>
                    <p className="text-[10px] font-bold text-emerald-800">BSI (Bank Syariah Indonesia)</p>
                    <div>
                      <CopyAccountButton accountNumber="7307427448" showNumber={true} />
                    </div>
                    <p className="text-[9px] text-gray-500 font-semibold uppercase">Atas Nama: Kwarwil HW Jateng</p>
                  </div>

                  <div className="text-[9px] text-emerald-800 leading-normal font-medium bg-emerald-50/50 p-2 rounded-xl border border-emerald-200 border-dashed">
                    Setelah transfer, konfirmasi bukti transfer via WhatsApp ke <strong>089688754000</strong>.
                  </div>
                </div>

                <a 
                  href={`https://wa.me/6289688754000?text=${encodeURIComponent(`Assalamu'alaikum Medkom HW Jateng, saya ingin konfirmasi bukti transfer pembayaran KTA HW Jateng.\n\nNama: ${myApplication.nama}\nJenis KTA: ${myApplication.jenisKta || 'Digital'}\nKabupaten/Kota: ${myApplication.asalDaerah || '-'}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-center text-[10px] font-bold leading-none flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                >
                  Kirim Bukti Transfer WhatsApp
                </a>
              </div>
            </div>
          )}

          {myApplication && myApplication.status === 'rejected' && (
            <div className="space-y-3 max-w-[380px] mx-auto bg-rose-50/50 border border-rose-200/50 p-5 rounded-[2rem] shadow-sm">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 mx-auto">
                  <ShieldAlert size={24} />
                </div>
                
                <div className="space-y-1">
                  <span className="bg-rose-100 text-rose-850 text-[8.5px] uppercase font-black tracking-widest px-2.5 py-0.5 rounded-full">
                    PENGAJUAN DITOLAK
                  </span>
                  <h3 className="text-xs font-black text-gray-800 pt-1">Verifikasi KTA Belum Berhasil</h3>
                  <p className="text-[10px] text-gray-500 leading-relaxed font-semibold">
                    Maaf, permohonan Kartu Tanda Anggota Anda ditolak oleh Admin. Silahkan sesuaikan kembali data Anda pada formulir di bawah ini lalu kirim ulang.
                  </p>
                </div>
              </div>

              {myApplication.remark && (
                <div className="bg-white rounded-2xl p-3 text-[10px] font-serif text-rose-800 border border-rose-100 text-center italic">
                  Alasan penolakan: "{myApplication.remark}"
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-gray-800">
                {showEditForm ? 'Ubah Data Pengajuan KTA' : 'Pendaftaran KTA HW Jateng'}
              </h3>
              {showEditForm ? (
                <button 
                  type="button"
                  onClick={() => setShowEditForm(false)}
                  className="px-3 py-1 bg-gray-150 hover:bg-gray-200 text-gray-700 text-[10px] font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Batal Ubah
                </button>
              ) : (
                <button 
                  type="button"
                  onClick={() => navigate('/')}
                  className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-extrabold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft size={12} /> Kembali ke Beranda
                </button>
              )}
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              {showEditForm 
                ? 'Perbarui data diri Anda secara lengkap dan benar untuk dikirimkan kembali ke admin.' 
                : 'Silahkan isi data diri Anda secara lengkap dan benar untuk memohon Kartu Tanda Anggota (KTA) resmi Gerakan Kepanduan Hizbul Wathan Jawa Tengah.'}
            </p>
          </div>

          <form onSubmit={handleApply} className="bg-white border border-gray-100 rounded-[2rem] p-5 space-y-5 shadow-sm">
            
            {/* Foto Upload Slot */}
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Foto Profil KTA (Wajib)</label>
              <div className="flex items-center gap-4">
                <div className="w-16 h-20 rounded-xl bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center overflow-hidden shrink-0 relative">
                  {photoPreview ? (
                    <img src={photoPreview} alt="Foto Profil" className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon size={24} className="text-gray-300" />
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={handlePhotoChange}
                    ref={fileInputRef}
                    className="hidden"
                  />
                  <button 
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-4 py-2 bg-gray-50 border border-gray-200 hover:bg-gray-100 transition-colors rounded-xl text-xs font-bold text-gray-600"
                  >
                    <Upload size={14} /> Pilih Foto Kepala
                  </button>
                  <p className="text-[9px] text-gray-400 leading-normal">Format JPG/PNG, Berseragam HW Lengkap, Maksimal Ukuran File 2 MB (Rasio Portrait 3:4) dengan background warna putih</p>
                </div>
              </div>
            </div>

            {/* Nama Lengkap */}
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Nama Lengkap (Sesuai KTP/Ijazah)</label>
              <input 
                type="text"
                required
                value={formData.nama || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, nama: e.target.value }))}
                placeholder="Masukkan nama lengkap Anda"
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
              />
            </div>

            {/* Tempat & Tanggal Lahir Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Tempat Lahir</label>
                <input 
                  type="text"
                  required
                  value={formData.tempatLahir || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, tempatLahir: e.target.value }))}
                  placeholder="Contoh: Banyumas"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Tanggal Lahir</label>
                <input 
                  type="date"
                  required
                  value={formData.tanggalLahir || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, tanggalLahir: e.target.value }))}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                />
              </div>
            </div>

            {/* Jenis Kelamin & Jenis KTA Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Jenis Kelamin</label>
                <select 
                  value={formData.jenisKelamin || 'Laki-laki'}
                  onChange={(e) => setFormData(prev => ({ ...prev, jenisKelamin: e.target.value }))}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Jenis KTA</label>
                <select 
                  value={formData.jenisKta || 'Digital'}
                  onChange={(e) => setFormData(prev => ({ ...prev, jenisKta: e.target.value }))}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-bold text-hw-green"
                >
                  <option value="Digital">Digital (Rp 10.000)</option>
                  <option value="Fisik">Fisik (Rp 50.000 - Kirim Rumah)</option>
                </select>
              </div>
            </div>

            {/* Tingkatan & Daerah Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Tingkatan HW</label>
                <select 
                  value={formData.tingkatan || 'Pengenal'}
                  onChange={(e) => setFormData(prev => ({ ...prev, tingkatan: e.target.value }))}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                >
                  {TINGKATAN_LIST.map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Asal Kwarda atau Qabilah PTMA</label>
                <select 
                  value={formData.asalDaerah || 'Kabupaten Banyumas'}
                  onChange={(e) => setFormData(prev => ({ ...prev, asalDaerah: e.target.value }))}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                >
                  <optgroup label="1. Kwarda (Kabupaten / Kota)">
                    {KWARDA_QABILAH_JATENG.slice(0, 35).map((item) => (
                      <option key={item.code} value={item.name}>
                        {parseInt(item.code, 10)}. {item.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="2. Qabilah PTMA (Perguruan Tinggi Muhammadiyah 'Aisyiyah)">
                    {KWARDA_QABILAH_JATENG.slice(35).map((item) => (
                      <option key={item.code} value={item.name}>
                        {parseInt(item.code, 10)}. {item.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {/* Qabilah (sekolah/ pangkalan kegiatan) */}
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                {formData.asalDaerah?.includes('Universitas') || formData.asalDaerah?.includes('Institut') || formData.asalDaerah?.includes('Politeknik') || formData.asalDaerah?.includes('Sekolah Tinggi') || formData.asalDaerah?.includes('STIKES') || formData.asalDaerah?.includes('ITS')
                  ? 'Kafilah / Fakultas / Unit Kegiatan PTMA (Opsional)'
                  : 'Asal Qabilah (Sekolah / Pangkalan Kegiatan) (Opsional)'}
              </label>
              <input 
                type="text"
                value={formData.qabilah || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, qabilah: e.target.value }))}
                placeholder={formData.asalDaerah?.includes('Universitas') || formData.asalDaerah?.includes('Institut') || formData.asalDaerah?.includes('Politeknik') ? 'Contoh: Kafilah Penuntun / Fakultas Kedokteran' : 'Contoh: SD Muhammadiyah 1 / SMA HW Solo'}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
              />
            </div>

            {/* Alamat Lengkap */}
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Alamat Lengkap Rumah</label>
              <textarea 
                required
                rows={2}
                value={formData.alamat || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, alamat: e.target.value }))}
                placeholder="Dusun, RT/RW, Kelurahan, Kecamatan, Kode Pos"
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold resize-none"
              />
            </div>

            {/* Contact Details Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Nomor WhatsApp Aktif</label>
                <input 
                  type="text"
                  required
                  placeholder="Contoh: 081234567890"
                  value={formData.noWa || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, noWa: e.target.value }))}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Alamat Email Aktif</label>
                <input 
                  type="email"
                  required
                  placeholder="nama@email.com"
                  value={formData.email || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                />
              </div>
            </div>

            {/* Sosmed */}
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Media Sosial (Instagram/FB/X)</label>
              <input 
                type="text"
                placeholder="Contoh: @username"
                value={formData.sosmed || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, sosmed: e.target.value }))}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
              />
            </div>

            {/* Biaya Admin Hub (Hanya muncul saat Pengajuan KTA Baru) */}
            {!showEditForm && !myApplication && (
              <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-3xl space-y-3">
                <div>
                  <p className="text-[10px] font-bold text-emerald-800">Rincian Biaya Penerbitan & Aktivasi:</p>
                  <p className="text-xs text-emerald-700 leading-normal font-medium mt-1">
                    - KTA Digital: <strong>Rp 10.000,-</strong> <br />
                    - KTA Fisik: <strong>Rp 50.000,-</strong> (sudah termasuk ongkir ke alamat Anda)
                  </p>
                </div>
                <div className="bg-white/80 p-3 rounded-2xl border border-emerald-100/50 text-[10px] text-emerald-900 space-y-1">
                  <p className="font-semibold text-gray-500 text-[8px] uppercase tracking-wider">Transfer Pembayaran ke:</p>
                  <p className="font-bold text-emerald-800 text-[10px]">Bank Syariah Indonesia (BSI)</p>
                  <div>
                    <CopyAccountButton accountNumber="7307427448" showNumber={true} />
                  </div>
                  <p className="text-[9px] text-gray-500 font-semibold uppercase">an. Kwarwil HW Jateng</p>
                  <div className="pt-1.5 border-t border-emerald-100/50 mt-1 text-[9px] text-gray-600 leading-relaxed font-medium">
                    Konfirmasi Bukti Transfer WhatsApp ke <strong>Medkom HW Jateng 089688754000</strong> setelah mengirimkan pendaftaran.
                  </div>
                </div>
              </div>
            )}

            {/* Centang cek konfirmasi ketaatan data */}
            <div className="flex items-start gap-2.5 pt-1.5 pb-2">
              <input 
                type="checkbox"
                required
                id="conf-check"
                checked={isAgreed}
                onChange={(e) => setIsAgreed(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-hw-green focus:ring-hw-green border-gray-300 rounded"
              />
              <label htmlFor="conf-check" className="text-[11px] text-gray-500 font-medium select-none cursor-pointer leading-tight">
                Saya menyatakan bahwa semua data yang saya isi di atas adalah benar, asli, dan siap dipertanggungjawabkan keabsahannya.
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button 
                type="button"
                onClick={() => navigate('/')}
                className="flex-1 py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl transition-all text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={14} /> Kembali
              </button>
              <button 
                type="submit"
                disabled={submitting}
                className="flex-[2] py-3.5 gradient-bg text-white hover:opacity-90 rounded-2xl shadow-lg transition-all text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="animate-spin" size={16} /> Mengirim...
                  </>
                ) : (
                  <>
                    <CreditCard size={16} /> {(myApplication || showEditForm) ? 'UPDATE DATA KTA' : 'DAFTAR KTA SEKARANG'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QR MODAL PREVIEW FOR LIVE ACTIVE SCAN DEMO */}
      <AnimatePresence>
        {showQrModal && myApplication && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setShowQrModal(false)}
            />
            
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[2rem] p-6 max-w-[320px] w-full text-center space-y-4 z-10 p-6 border border-gray-55 shadow-2xl relative"
            >
              <h3 className="text-xs font-black uppercase text-gray-400 tracking-widest leading-none">Verifikasi Keanggotaan</h3>
              <div className="w-40 h-40 bg-zinc-100 rounded-3xl p-3 flex items-center justify-center border-4 border-hw-green mx-auto relative group">
                <QrCode size={120} className="text-emerald-950" />
                <div className="absolute -inset-1 border-2 border-dashed border-amber-400 rounded-[1.8rem] animate-ping opacity-30 pointer-events-none"></div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-gray-800 uppercase leading-tight">{myApplication.nama}</h4>
                <p className="text-[10px] text-gray-400 font-mono font-medium tracking-wider">{myApplication.ktaNumber}</p>
                <span className="inline-block mt-2 bg-green-50 text-green-700 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border border-green-100">
                  Resmi Terverifikasi
                </span>
              </div>

              <p className="text-[9px] text-gray-400 italic">
                QR Code ini berisi token otentikasi resmi untuk divalidasi oleh petugas lapangan Kwarwil HW Jateng.
              </p>

              <button 
                onClick={() => setShowQrModal(false)}
                className="w-full py-2.5 bg-gray-50 border border-gray-100 font-bold text-xs text-gray-600 rounded-xl"
              >
                Tutup
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
