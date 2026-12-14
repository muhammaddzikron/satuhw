import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  User as UserIcon, 
  Phone, 
  Mail, 
  Lock, 
  MapPin, 
  School, 
  GraduationCap, 
  ChevronRight, 
  ChevronLeft, 
  Loader2, 
  CheckCircle2, 
  ArrowLeft,
  Calendar,
  Layers,
  Award,
  AlertCircle,
  Check,
  Sparkles,
  ShieldCheck,
  MessageCircle
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { CopyAccountButton } from '../components/CopyAccountButton';
import { sheetsService } from '../services/sheetsService';
import { isOnlyTrainingActivity } from '../utils/activityUtils';
import { DEFAULT_TRAINING_TYPES, isLegacySoloOrPlainJayaMelati1Activity } from '../utils/trainingUtils';
import { DEFAULT_JENJANG_CONFIGS, resolveJenjangKey } from '../data/trainingData';

export default function DaftarPelatihanPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, setAuth } = useAuthStore();
  
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  const [allMembers, setAllMembers] = useState<any[]>([]);
  const [showLookup, setShowLookup] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const [selectedMember, setSelectedMember] = useState<any | null>(null);

  const [settings, setSettings] = useState<any>({
    trainingLocations: [],
    trainingDates: [],
    trainingActivities: []
  });

  const location = useLocation();
  const activityFromState = (location.state as any)?.activity;

  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(activityFromState?.id || null);

  const [formData, setFormData] = useState(() => ({
    namaLengkap: (isAuthenticated && user?.namaLengkap) ? user.namaLengkap : '',
    noKta: (isAuthenticated && user) ? (user.noKta || user.nomorKta || user.nbm || '') : '',
    jenisKelamin: (isAuthenticated && user?.jenisKelamin) ? user.jenisKelamin : 'L',
    tempatLahir: (isAuthenticated && user?.tempatLahir) ? user.tempatLahir : '',
    tanggalLahir: (isAuthenticated && user?.tanggalLahir) ? user.tanggalLahir : '',
    golongan: (isAuthenticated && user?.golongan) ? (user.golongan === 'Pelatih' ? 'Dewasa' : user.golongan) : 'Pengenal',
    pelatihGolongan: (isAuthenticated && ((user as any)?.pelatihGolongan || user?.golonganPelatih)) || 'Tunas Athfal',
    pelatihanAkanDiikuti: activityFromState?.namaKegiatan || activityFromState?.jenisPelatihan || 'Jaya Melati 1',
    lokasiPelatihan: activityFromState?.lokasiPelatihan || '',
    tanggalPelatihan: activityFromState?.tanggalPelatihan || '',
    biayaPelatihan: activityFromState?.biayaPelatihan || 'Rp 50.000',
    rekeningPembiayaan: activityFromState?.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    noWhatsappPanitia: activityFromState?.noWhatsappPanitia || '089688754000',
    pendidikan: (isAuthenticated && user?.pendidikan) ? user.pendidikan : 'SMA/SMK/MA',
    asalKwarda: (isAuthenticated && user?.asalKwarda) ? user.asalKwarda : '',
    qabilah: (isAuthenticated && (user?.qabilah || user?.asalQabilah)) ? (user.qabilah || user.asalQabilah || '') : '',
    alamat: (isAuthenticated && user?.alamat) ? user.alamat : '',
    noHp: (isAuthenticated && user?.noHp) ? user.noHp : '',
    sosmed: (isAuthenticated && user?.sosmed) ? user.sosmed : '',
    email: (isAuthenticated && user?.email) ? user.email : '',
    password: '12345',
    agreeChecked: Boolean(isAuthenticated && user)
  }));

  // Load existing members for lookup, settings & profile pre-population
  useEffect(() => {
    let unsubSettings: (() => void) | null = null;
    let unsubActivities: (() => void) | null = null;

    const fetchData = async () => {
      try {
        const [list, s, generalActs] = await Promise.all([
          sheetsService.getMembers().catch(() => []),
          sheetsService.getSettings().catch(() => ({} as any)),
          sheetsService.getActivities().catch(() => [])
        ]);
        setAllMembers(list || []);

        let locations: string[] = [];
        let dates: string[] = [];
        let activities: any[] = [];
        let types: string[] = [];

        if (s) {
          locations = Array.isArray(s.trainingLocations) ? [...s.trainingLocations] : [];
          dates = Array.isArray(s.trainingDates) ? [...s.trainingDates] : [];
          activities = (Array.isArray(s.trainingActivities)
            ? s.trainingActivities
            : typeof s.trainingActivities === 'string'
              ? JSON.parse(s.trainingActivities || '[]')
              : []).filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a));
          types = Array.isArray(s.trainingTypes)
            ? s.trainingTypes
            : typeof s.trainingTypes === 'string'
              ? JSON.parse(s.trainingTypes || '[]')
              : [];
        }

        const map = new Map<string, any>();
        activities.forEach(a => { if (a && a.id) map.set(a.id, a); });
        if (Array.isArray(generalActs)) {
          generalActs
            .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
            .forEach(a => {
              if (a && a.id) {
                if (map.has(a.id)) {
                  map.set(a.id, { ...map.get(a.id), ...a });
                } else {
                  map.set(a.id, a);
                }
              }
            });
        }
        const mergedActivities = Array.from(map.values()).filter(
          (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
        );
        mergedActivities.forEach((a: any) => {
          const loc = a.lokasiPelatihan || a.lokasi || a.location;
          if (loc && !locations.includes(loc)) locations.push(loc);
          const dt = a.tanggalPelatihan || a.tanggal || a.startDate;
          if (dt && !dates.includes(dt)) dates.push(dt);
        });

        const defaultTypes = DEFAULT_TRAINING_TYPES;
        const jenjangList = Array.isArray(s?.trainingJenjangs) && s.trainingJenjangs.length > 0 ? s.trainingJenjangs : DEFAULT_JENJANG_CONFIGS;
        const jenjangNames = jenjangList.filter((j: any) => j.active !== false).map((j: any) => j.name || j.code);
        const activityTypes = mergedActivities.map((a: any) => a.jenisPelatihan).filter(Boolean);
        const mergedTypes = Array.from(new Set([...types, ...jenjangNames, ...activityTypes, ...defaultTypes])).filter(Boolean);

        const resolvedSettings = {
          ...s,
          trainingLocations: locations,
          trainingDates: dates,
          trainingActivities: mergedActivities,
          trainingTypes: mergedTypes,
          trainingJenjangs: jenjangList
        };
        setSettings(resolvedSettings);

        unsubSettings = sheetsService.subscribeToSettings((newSettings: any) => {
          if (!newSettings) return;
          const acts = (Array.isArray(newSettings.trainingActivities)
            ? newSettings.trainingActivities
            : typeof newSettings.trainingActivities === 'string'
              ? JSON.parse(newSettings.trainingActivities || '[]')
              : []).filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a));
          setSettings(prev => {
            const m = new Map<string, any>();
            (prev.trainingActivities || [])
              .filter((a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a))
              .forEach((a: any) => { if (a && a.id) m.set(a.id, a); });
            acts.forEach((a: any) => {
              if (a && a.id) {
                if (m.has(a.id)) {
                  m.set(a.id, { ...m.get(a.id), ...a });
                } else {
                  m.set(a.id, a);
                }
              }
            });
            const allActs = Array.from(m.values()).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            );
            return {
              ...prev,
              ...newSettings,
              trainingActivities: allActs
            };
          });
        });

        unsubActivities = sheetsService.subscribeToActivities((acts: any[]) => {
          if (!acts || acts.length === 0) return;
          setSettings(prev => {
            const currentActs = (Array.isArray(prev.trainingActivities) ? [...prev.trainingActivities] : []).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            );
            const m = new Map<string, any>();
            currentActs.forEach(a => { if (a && a.id) m.set(a.id, a); });
            acts.forEach(a => {
              if (a && a.id && isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)) {
                if (m.has(a.id)) {
                  const prevAct = m.get(a.id) || {};
                  const merged = { ...prevAct, ...a };
                  const finalLoc = a.lokasi || a.lokasiPelatihan || a.location || prevAct.lokasi || prevAct.lokasiPelatihan || '';
                  const finalDate = a.tanggal || a.tanggalPelatihan || a.startDate || prevAct.tanggal || prevAct.tanggalPelatihan || '';
                  m.set(a.id, {
                    ...merged,
                    lokasi: finalLoc,
                    location: finalLoc,
                    lokasiPelatihan: finalLoc,
                    tanggal: finalDate,
                    startDate: finalDate,
                    tanggalPelatihan: finalDate
                  });
                } else {
                  m.set(a.id, a);
                }
              }
            });
            const allActs = Array.from(m.values()).filter(
              (a: any) => isOnlyTrainingActivity(a) && !isLegacySoloOrPlainJayaMelati1Activity(a)
            );
            const locs = Array.isArray(prev.trainingLocations) ? [...prev.trainingLocations] : [];
            const dts = Array.isArray(prev.trainingDates) ? [...prev.trainingDates] : [];
            allActs.forEach((a: any) => {
              const loc = a.lokasiPelatihan || a.lokasi || a.location;
              if (loc && !locs.includes(loc)) locs.push(loc);
              const dt = a.tanggalPelatihan || a.tanggal || a.startDate;
              if (dt && !dts.includes(dt)) dts.push(dt);
            });
            return {
              ...prev,
              trainingActivities: allActs,
              trainingLocations: locs,
              trainingDates: dts
            };
          });
        });

        const getPayCfg = (act: any, jenjangLbl: string) => {
          const payMap = s?.trainingPaymentConfigs && typeof s.trainingPaymentConfigs === 'object' ? s.trainingPaymentConfigs : {};
          const byId = act?.id ? payMap[act.id] : null;
          const jKey = resolveJenjangKey(jenjangLbl);
          const byJenjang = payMap[jKey];
          const jMeta = jenjangList.find((j: any) => (j.id || j.key) === jKey);
          return {
            biaya: byId?.fee || act?.biayaPelatihan || byJenjang?.fee || jMeta?.defaultFee || 'Rp 50.000',
            rekening: byId?.accountInfo || act?.rekeningPembiayaan || byJenjang?.accountInfo || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
            wa: byId?.whatsappPanitia || act?.noWhatsappPanitia || byJenjang?.whatsappPanitia || '089688754000'
          };
        };

        let prefillLocation = activityFromState?.lokasiPelatihan || locations[0] || '';
        let prefillDate = activityFromState?.tanggalPelatihan || dates[0] || '';
        let prefillTraining = activityFromState?.namaKegiatan || activityFromState?.jenisPelatihan || mergedTypes[0] || 'Jaya Melati 1';
        const initialPay = getPayCfg(activityFromState, activityFromState?.jenisPelatihan || prefillTraining);
        let prefillBiaya = initialPay.biaya;
        let prefillRekening = initialPay.rekening;
        let prefillWa = initialPay.wa;

        const urlParams = new URLSearchParams(location.search || '');
        const queryActivityId = (urlParams.get('id') || '').trim();
        const matchedFromQuery = queryActivityId
          ? mergedActivities.find((a: any) => String(a.id || '').trim() === queryActivityId)
          : null;

        if (activityFromState?.id) {
          setSelectedActivityId(activityFromState.id);
        } else if (matchedFromQuery) {
          setSelectedActivityId(matchedFromQuery.id);
          prefillLocation = matchedFromQuery.lokasiPelatihan || prefillLocation;
          prefillDate = matchedFromQuery.tanggalPelatihan || prefillDate;
          prefillTraining = matchedFromQuery.namaKegiatan || matchedFromQuery.jenisPelatihan || prefillTraining;
          const actPay = getPayCfg(matchedFromQuery, matchedFromQuery.jenisPelatihan || prefillTraining);
          prefillBiaya = actPay.biaya;
          prefillRekening = actPay.rekening;
          prefillWa = actPay.wa;
        } else if (mergedActivities.length > 0) {
          const firstOpen = mergedActivities.find((a: any) => a.status !== 'Tutup') || mergedActivities[0];
          if (firstOpen) {
            setSelectedActivityId(firstOpen.id);
            prefillLocation = firstOpen.lokasiPelatihan || prefillLocation;
            prefillDate = firstOpen.tanggalPelatihan || prefillDate;
            prefillTraining = firstOpen.namaKegiatan || firstOpen.jenisPelatihan || prefillTraining;
            const actPay = getPayCfg(firstOpen, firstOpen.jenisPelatihan || prefillTraining);
            prefillBiaya = actPay.biaya;
            prefillRekening = actPay.rekening;
            prefillWa = actPay.wa;
          }
        }

        if (isAuthenticated && user) {
          const freshMember = (list || []).find((m: any) => m.id === user.id || (m.email && user.email && m.email.toLowerCase().trim() === user.email.toLowerCase().trim()));

          setFormData(prev => ({
            ...prev,
            namaLengkap: freshMember?.namaLengkap || user.namaLengkap || prev.namaLengkap,
            noKta: freshMember?.noKta || freshMember?.nomorKta || freshMember?.nbm || user.noKta || user.nomorKta || user.nbm || prev.noKta,
            jenisKelamin: freshMember?.jenisKelamin || user.jenisKelamin || prev.jenisKelamin,
            tempatLahir: freshMember?.tempatLahir || (user as any).tempatLahir || prev.tempatLahir,
            tanggalLahir: freshMember?.tanggalLahir || (user as any).tanggalLahir || prev.tanggalLahir,
            golongan: ((freshMember?.golongan || user.golongan) === 'Pelatih' ? 'Dewasa' : (freshMember?.golongan || user.golongan)) || prev.golongan,
            pelatihGolongan: (freshMember as any)?.pelatihGolongan || (user as any).pelatihGolongan || user.golonganPelatih || prev.pelatihGolongan,
            pendidikan: freshMember?.pendidikan || user.pendidikan || prev.pendidikan,
            asalKwarda: freshMember?.asalKwarda || user.asalKwarda || prev.asalKwarda,
            qabilah: freshMember?.qabilah || user.qabilah || user.asalQabilah || prev.qabilah,
            alamat: freshMember?.alamat || user.alamat || prev.alamat,
            noHp: freshMember?.noHp || user.noHp || prev.noHp,
            email: freshMember?.email || user.email || prev.email,
            sosmed: freshMember?.sosmed || user.sosmed || prev.sosmed,
            pelatihanAkanDiikuti: prefillTraining,
            lokasiPelatihan: prefillLocation,
            tanggalPelatihan: prefillDate,
            biayaPelatihan: prefillBiaya,
            rekeningPembiayaan: prefillRekening,
            noWhatsappPanitia: prefillWa,
            agreeChecked: true // Auto-check for convenience for logged in user
          }));
        } else {
          setFormData(prev => ({
            ...prev,
            pelatihanAkanDiikuti: prefillTraining,
            lokasiPelatihan: prefillLocation,
            tanggalPelatihan: prefillDate,
            biayaPelatihan: prefillBiaya,
            rekeningPembiayaan: prefillRekening,
            noWhatsappPanitia: prefillWa
          }));
        }
      } catch (err) {
        console.error('Failed to load registered members and settings:', err);
      }
    };
    let isMounted = true;
    fetchData().then(() => {
      if (!isMounted) {
        if (unsubSettings) unsubSettings();
        if (unsubActivities) unsubActivities();
      }
    });
    return () => {
      isMounted = false;
      if (unsubSettings) unsubSettings();
      if (unsubActivities) unsubActivities();
    };
  }, [isAuthenticated, user?.id]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const resolvePaymentForTarget = (act: any, jenisLabel: string) => {
    const payMap = settings?.trainingPaymentConfigs && typeof settings.trainingPaymentConfigs === 'object' ? settings.trainingPaymentConfigs : {};
    const jList = Array.isArray(settings?.trainingJenjangs) && settings.trainingJenjangs.length > 0 ? settings.trainingJenjangs : DEFAULT_JENJANG_CONFIGS;
    const jKey = resolveJenjangKey(jenisLabel);
    const byId = act?.id ? payMap[act.id] : null;
    const byJenjang = payMap[jKey];
    const jMeta = jList.find((j: any) => (j.id || j.key) === jKey);
    return {
      biayaPelatihan: byId?.fee || act?.biayaPelatihan || byJenjang?.fee || jMeta?.defaultFee || 'Rp 50.000',
      rekeningPembiayaan: byId?.accountInfo || act?.rekeningPembiayaan || byJenjang?.accountInfo || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
      noWhatsappPanitia: byId?.whatsappPanitia || act?.noWhatsappPanitia || byJenjang?.whatsappPanitia || '089688754000'
    };
  };

  const handleSelectActivity = (act: any) => {
    const programLabel = act.namaKegiatan || act.jenisPelatihan || formData.pelatihanAkanDiikuti;
    const pay = resolvePaymentForTarget(act, act.jenisPelatihan || programLabel);
    setSelectedActivityId(act.id);
    setFormData(prev => ({
      ...prev,
      pelatihanAkanDiikuti: programLabel,
      lokasiPelatihan: act.lokasiPelatihan || prev.lokasiPelatihan,
      tanggalPelatihan: act.tanggalPelatihan || prev.tanggalPelatihan,
      ...pay
    }));
  };

  const handleSelectJenisPelatihan = (jenis: string) => {
    const matchingAct = (settings.trainingActivities || []).find(
      (a: any) => (a.jenisPelatihan || '').toLowerCase().trim() === jenis.toLowerCase().trim() && a.status !== 'Tutup'
    ) || (settings.trainingActivities || []).find(
      (a: any) => (a.jenisPelatihan || '').toLowerCase().trim() === jenis.toLowerCase().trim()
    );
    const pay = resolvePaymentForTarget(matchingAct, jenis);

    if (matchingAct) {
      setSelectedActivityId(matchingAct.id);
      setFormData(prev => ({
        ...prev,
        pelatihanAkanDiikuti: jenis,
        lokasiPelatihan: matchingAct.lokasiPelatihan || prev.lokasiPelatihan,
        tanggalPelatihan: matchingAct.tanggalPelatihan || prev.tanggalPelatihan,
        ...pay
      }));
    } else {
      setSelectedActivityId(null);
      setFormData(prev => ({
        ...prev,
        pelatihanAkanDiikuti: jenis,
        ...pay
      }));
    }
  };

  const handleSelectTraining = (lvl: string) => {
    handleSelectJenisPelatihan(lvl);
  };

  const availableLocations = React.useMemo(() => {
    const fromActivities = (settings.trainingActivities || [])
      .map((a: any) => a.lokasiPelatihan)
      .filter(Boolean);
    const fromSettings = settings.trainingLocations || [];
    const list = Array.from(new Set([...fromActivities, ...fromSettings])).filter(Boolean);
    if (formData.lokasiPelatihan && !list.includes(formData.lokasiPelatihan)) {
      list.push(formData.lokasiPelatihan);
    }
    return list;
  }, [settings, formData.lokasiPelatihan]);

  const availableDates = React.useMemo(() => {
    const fromActivities = (settings.trainingActivities || [])
      .map((a: any) => a.tanggalPelatihan)
      .filter(Boolean);
    const fromSettings = settings.trainingDates || [];
    const list = Array.from(new Set([...fromActivities, ...fromSettings])).filter(Boolean);
    if (formData.tanggalPelatihan && !list.includes(formData.tanggalPelatihan)) {
      list.push(formData.tanggalPelatihan);
    }
    return list;
  }, [settings, formData.tanggalPelatihan]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.agreeChecked) {
      setErrorMsg('Anda harus mencentang persetujuan bahwa semua data sudah benar.');
      return;
    }
    setErrorMsg('');
    setIsLoading(true);

    try {
      let currentUserId = user?.id || selectedMember?.id;

      // 1. If not authenticated and no selectedMember, create user account first
      if (!isAuthenticated && !selectedMember) {
        const regRes = await sheetsService.register({
          namaLengkap: formData.namaLengkap,
          jenisKelamin: formData.jenisKelamin,
          golongan: formData.golongan,
          pelatihan: [], // Empty initially
          pendidikan: formData.pendidikan,
          asalKwarda: formData.asalKwarda,
          qabilah: formData.qabilah,
          alamat: formData.alamat,
          noHp: formData.noHp,
          sosmed: formData.sosmed,
          email: formData.email,
          password: formData.password
        });
        
        if (regRes && regRes.user) {
          currentUserId = regRes.user.id;
          // Log them in
          setAuth(regRes.user, regRes.token || 'mock-token');
        } else {
          throw new Error('Gagal mendaftarkan akun.');
        }
      }

      // 2. Submit training registration
      const trainingPayload = {
        userId: currentUserId || 'guest-' + Date.now(),
        activityId: selectedActivityId || '',
        noKta: formData.noKta || '',
        nomorKta: formData.noKta || '',
        nama: formData.namaLengkap,
        noWa: formData.noHp,
        email: formData.email,
        sosmed: formData.sosmed,
        tingkatan: formData.golongan,
        pelatihGolongan: formData.pelatihGolongan,
        asalDaerah: formData.asalKwarda,
        pelatihanAkanDiikuti: formData.pelatihanAkanDiikuti,
        lokasiPelatihan: formData.lokasiPelatihan || (Array.isArray(settings.trainingLocations) && settings.trainingLocations[0]) || '',
        tanggalPelatihan: formData.tanggalPelatihan || (Array.isArray(settings.trainingDates) && settings.trainingDates[0]) || '',
        biayaPelatihan: formData.biayaPelatihan || 'Rp 50.000',
        rekeningPembiayaan: formData.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
        noWhatsappPanitia: formData.noWhatsappPanitia || '089688754000',
        tempatLahir: formData.tempatLahir,
        tanggalLahir: formData.tanggalLahir,
        jenisKelamin: formData.jenisKelamin,
        qabilah: formData.qabilah,
        photo: user?.photo || ''
      };

      await sheetsService.applyTraining(trainingPayload);
      setIsSuccess(true);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err?.message || 'Pendaftaran pelatihan gagal. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    const waClean = (formData.noWhatsappPanitia || '089688754000').replace(/[^0-9]/g, '').replace(/^0/, '62');
    const waMessage = encodeURIComponent(`Assalamu'alaikum Panitia, saya ${formData.namaLengkap} telah melakukan pendaftaran pelatihan ${formData.pelatihanAkanDiikuti} (${formData.lokasiPelatihan}). Berikut saya lampirkan bukti transfer pembayaran (${formData.biayaPelatihan}). Mohon konfirmasinya. Terima kasih.`);
    const waLink = `https://wa.me/${waClean}?text=${waMessage}`;

    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }} 
        animate={{ opacity: 1, scale: 1 }} 
        className="flex flex-col items-center justify-center min-h-[70vh] text-center p-4 space-y-6"
      >
        <div className="w-20 h-20 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center border border-emerald-500/20">
          <CheckCircle2 size={40} />
        </div>
        
        <div className="space-y-3 max-w-2xl w-full">
          <h2 className="text-2xl font-display font-bold text-slate-800">Pendaftaran Pelatihan Berhasil!</h2>
          <div className="bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm space-y-4 text-xs text-gray-600 leading-relaxed text-left">
            <p className="text-gray-700">
              Terima kasih <span className="font-bold text-hw-dark">{formData.namaLengkap}</span>, pendaftaran Anda untuk mengikuti pelatihan <span className="font-bold text-hw-green">{formData.pelatihanAkanDiikuti}</span> telah diterima oleh sistem dan sedang dalam proses verifikasi admin.
            </p>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 space-y-1">
              <p className="text-[10px] uppercase font-black tracking-wider text-gray-400">Rincian Kegiatan:</p>
              <p className="font-bold text-gray-800 text-xs">📍 {formData.lokasiPelatihan}</p>
              <p className="font-medium text-gray-600 text-xs">📅 {formData.tanggalPelatihan}</p>
              <p className="font-extrabold text-emerald-700 text-xs">💰 Biaya: {formData.biayaPelatihan}</p>
            </div>

            <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-800 space-y-3">
              <p className="font-bold text-emerald-900 text-xs">Tagihan & Instruksi Pembayaran:</p>
              <p className="text-[11px] leading-normal">
                Silahkan lakukan pembayaran pendaftaran sebesar <span className="font-extrabold text-emerald-950">{formData.biayaPelatihan}</span> ke rekening resmi berikut:
              </p>
              <div className="bg-white p-3 rounded-xl border border-emerald-100 text-center font-mono">
                <span className="block text-[10px] font-bold text-gray-700 font-sans mb-1">{formData.rekeningPembiayaan}</span>
              </div>
              <p className="text-[11px] leading-normal pt-1">
                Setelah transfer, kirimkan konfirmasi bukti pembayaran melalui WhatsApp ke Panitia:
                <a 
                  href={waLink} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="mt-2 flex items-center justify-center gap-2 w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs transition-all cursor-pointer"
                >
                  <MessageCircle size={15} />
                  <span>Konfirmasi Transfer WA Panitia ({formData.noWhatsappPanitia || '089688754000'})</span>
                </a>
              </p>
            </div>

            {!isAuthenticated && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-center">
                <p className="font-semibold text-gray-700 text-[10px] uppercase tracking-wider mb-1">Akses Akun Baru Anda</p>
                <p className="text-[10px]">Email: <span className="font-bold text-hw-green">{formData.email}</span></p>
                <p className="text-[10px]">Password default: <span className="font-mono font-bold text-hw-dark">12345</span></p>
              </div>
            )}

            <p className="text-[11px] italic text-gray-400 text-center mt-2">
              Hak akses ke materi pelatihan {formData.pelatihanAkanDiikuti} akan otomatis terbuka begitu pembayaran dikonfirmasi dan status disetujui.
            </p>
          </div>
        </div>

        <button 
          onClick={() => navigate('/pelatihan')}
          className="w-full max-w-xs py-3.5 rounded-2xl bg-hw-dark text-white font-bold text-xs shadow-lg flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
        >
          Kembali ke Portal Pelatihan
        </button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Horizontal Header Banner */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-600 text-white p-6 rounded-3xl shadow-lg shadow-teal-600/15">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button 
              onClick={() => navigate('/pelatihan')} 
              className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white">Formulir Pendaftaran Pelatihan</h2>
              <p className="text-emerald-50/90 text-xs">Pelatihan Jaya Melati &amp; Kepelatihan Resmi HW Jawa Tengah</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold bg-white/15 px-4 py-2 rounded-xl border border-white/20 self-start md:self-center">
            <Calendar size={14} />
            <span>{formData.pelatihanAkanDiikuti || 'Jaya Melati 1'}</span>
          </div>
        </div>
      </div>

      {/* Horizontal 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Agenda Kegiatan */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
          {Array.isArray(settings.trainingActivities) && settings.trainingActivities.length > 0 ? (
            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <Calendar className="text-teal-600" size={18} />
                  <h3 className="font-display font-bold text-slate-800 text-xs uppercase tracking-wider">Pilih Agenda Kegiatan Pelatihan</h3>
                </div>
                <span className="text-[9px] font-black bg-emerald-50 text-teal-700 px-2.5 py-0.5 rounded-full uppercase">
                  Resmi HW Jateng
                </span>
              </div>

              <div className="space-y-2.5">
                {settings.trainingActivities.map((act: any) => {
                  const isSelected = selectedActivityId === act.id || (
                    formData.lokasiPelatihan === act.lokasiPelatihan && formData.tanggalPelatihan === act.tanggalPelatihan
                  );

                  return (
                    <div
                      key={act.id}
                      onClick={() => act.status !== 'Tutup' && handleSelectActivity(act)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        act.status === 'Tutup' 
                          ? 'bg-gray-50 border-gray-200 opacity-60 cursor-not-allowed'
                          : isSelected
                            ? 'bg-emerald-50/80 border-teal-600 ring-2 ring-teal-500/20 shadow-xs'
                            : 'bg-slate-50/70 hover:bg-slate-100/80 border-slate-200/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                              {act.jenisPelatihan || 'Jaya Melati'}
                            </span>
                            {isSelected && (
                              <span className="text-[9px] font-bold text-teal-700 flex items-center gap-1">
                                <Check size={12} /> Terpilih
                              </span>
                            )}
                          </div>
                          <h4 className="font-display font-bold text-gray-800 text-xs mt-1">{act.namaKegiatan}</h4>
                        </div>
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          act.status === 'Tutup' ? 'bg-red-100 text-red-600' : 'bg-emerald-500 text-white'
                        }`}>
                          {act.status === 'Tutup' ? 'Tutup' : 'Buka'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-gray-600 font-medium mt-2 pt-2 border-t border-gray-200/50">
                        <div className="flex items-start gap-1">
                          <MapPin size={12} className="text-teal-600 shrink-0 mt-0.5" />
                          <span className="break-words leading-tight">{act.lokasiPelatihan || '-'}</span>
                        </div>
                        <div className="flex items-start gap-1">
                          <Calendar size={12} className="text-teal-600 shrink-0 mt-0.5" />
                          <span className="break-words leading-tight">{act.tanggalPelatihan || '-'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
              <h3 className="font-display font-bold text-slate-800 text-xs uppercase tracking-wider">Pilih Jenjang Pelatihan</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Pilih jenjang pelatihan yang ingin Anda ikuti lalu lengkapi formulir pendaftaran di samping.
              </p>
              <div className="space-y-1.5">
                {(Array.isArray(settings.trainingTypes) && settings.trainingTypes.length > 0
                  ? settings.trainingTypes
                  : DEFAULT_JENJANG_CONFIGS.map(j => j.name)
                ).map((jenjangName: string) => {
                  const isActiveJenis = resolveJenjangKey(formData.pelatihanAkanDiikuti) === resolveJenjangKey(jenjangName);
                  return (
                    <button
                      key={jenjangName}
                      type="button"
                      onClick={() => handleSelectTraining(jenjangName)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-2xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${
                        isActiveJenis
                          ? 'bg-emerald-50 border-teal-600 text-teal-900 shadow-xs'
                          : 'bg-slate-50/70 border-slate-200/70 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>{jenjangName}</span>
                      {isActiveJenis && <Check size={14} className="text-teal-700" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Main Form Card */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* LOGGED IN MEMBER AUTO-PREFILLED CARD */}
        {(isAuthenticated && user) || selectedMember ? (
          <div className="p-6 space-y-5">
            <div className="p-4 bg-emerald-50 border border-emerald-200/70 rounded-2xl flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-hw-green text-white flex items-center justify-center shrink-0 shadow-sm">
                <CheckCircle2 size={22} />
              </div>
              <div className="space-y-1 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-200/60 px-2.5 py-0.5 rounded-md">
                    ✓ Data Akun Terekam Otomatis
                  </span>
                  {selectedMember && (
                    <button 
                      type="button"
                      onClick={() => setSelectedMember(null)}
                      className="text-[10px] text-rose-600 font-bold underline cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                </div>
                <p className="text-xs text-emerald-950 font-semibold leading-relaxed">
                  Data diri Anda telah terisi otomatis dari akun login. Periksa kembali kelengkapan data di bawah ini, lalu klik <strong>Daftar</strong>.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Nama Lengkap</label>
                  <input
                    type="text"
                    name="namaLengkap"
                    required
                    value={formData.namaLengkap}
                    onChange={handleChange}
                    placeholder="Nama Lengkap"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none text-xs font-semibold text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Nomor KTA HW Jateng</label>
                  <input
                    type="text"
                    name="noKta"
                    value={formData.noKta}
                    onChange={handleChange}
                    placeholder="Contoh: 11.33.0001"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none text-xs font-semibold text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Email</label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="email@example.com"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none text-xs font-semibold text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">No WhatsApp</label>
                  <input
                    type="text"
                    name="noHp"
                    required
                    value={formData.noHp}
                    onChange={handleChange}
                    placeholder="0812..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none text-xs font-semibold text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Asal Kwarda</label>
                  <input
                    type="text"
                    name="asalKwarda"
                    value={formData.asalKwarda}
                    onChange={handleChange}
                    placeholder="Contoh: Kwarda Kota Semarang"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none text-xs font-semibold text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Qabilah / Instansi</label>
                  <input
                    type="text"
                    name="qabilah"
                    value={formData.qabilah}
                    onChange={handleChange}
                    placeholder="Nama Qabilah / Sekolah / PTMA"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none text-xs font-semibold text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Program Pelatihan</label>
                  <input
                    type="text"
                    readOnly
                    value={formData.pelatihanAkanDiikuti || 'Jaya Melati 1'}
                    className="w-full px-3.5 py-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl outline-none text-xs font-bold text-emerald-950 cursor-default"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Golongan Pelatih</label>
                  <select 
                    name="pelatihGolongan" 
                    value={formData.pelatihGolongan || 'Tunas Athfal'} 
                    onChange={handleChange} 
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-hw-green focus:ring-2 focus:ring-hw-green/15 outline-none text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun'].map(g => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Rincian Agenda Pelatihan Terpilih */}
              <div className="bg-emerald-50/80 border border-emerald-200/80 p-4 rounded-2xl space-y-2 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">
                    Rincian Jadwal &amp; Pembiayaan
                  </span>
                  <span className="text-[9px] font-bold bg-emerald-600 text-white px-2.5 py-0.5 rounded-full uppercase shadow-xs truncate max-w-[60%]">
                    {formData.pelatihanAkanDiikuti || 'Jaya Melati 1'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-semibold text-gray-800 pt-1 border-t border-emerald-200/50">
                  <div className="flex items-center gap-1.5 text-emerald-900">
                    <MapPin size={14} className="text-hw-green shrink-0" />
                    <span>{formData.lokasiPelatihan || 'Pusdiklat HW Jateng'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-900">
                    <Calendar size={14} className="text-hw-green shrink-0" />
                    <span>{formData.tanggalPelatihan || 'Jadwal Reguler Kwarwil HW'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-900">
                    <span className="text-[11px]">💰 Biaya:</span>
                    <span className="font-extrabold text-emerald-950">{formData.biayaPelatihan || 'Rp 50.000'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-900">
                    <span className="text-[11px]">🏦 Rekening:</span>
                    <span className="truncate text-[11px] font-mono">{formData.rekeningPembiayaan || 'Bank BSI 7307427448'}</span>
                  </div>
                </div>
              </div>

              {/* Statement Checklist */}
              <div className="p-4 bg-gray-50 rounded-2xl border border-slate-200 flex items-start gap-3">
                <input 
                  type="checkbox" 
                  id="agreeCheckedSelected"
                  name="agreeChecked"
                  checked={formData.agreeChecked}
                  onChange={(e) => setFormData(prev => ({ ...prev, agreeChecked: e.target.checked }))}
                  className="mt-0.5 rounded border-gray-300 text-hw-green focus:ring-hw-green shrink-0 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="agreeCheckedSelected" className="text-[11px] text-gray-600 leading-normal select-none cursor-pointer font-medium">
                  Saya menyatakan data profil saya sudah sesuai dan saya siap mendaftar pada kegiatan pelatihan yang dipilih.
                </label>
              </div>

              <button 
                type="submit" 
                disabled={isLoading}
                className="w-full bg-hw-green hover:bg-emerald-700 text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-hw-green/20 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 transition-all text-xs cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="animate-spin" size={18} /> Memproses pendaftaran...
                  </>
                ) : (
                  <>
                    Daftar Pelatihan Sekarang <ChevronRight size={18} />
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          /* GUEST FORM (3 STEPS) */
          <div className="p-6 space-y-6">
            {/* Progress bar for guests */}
            <div className="flex gap-1.5 h-1.5">
              {[1, 2, 3].map(i => (
                <div 
                  key={`step-${i}`} 
                  className={`flex-1 rounded-full transition-all duration-300 ${step >= i ? 'bg-hw-green' : 'bg-gray-100'}`} 
                />
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Guest Lookup Option */}
              {!selectedMember && (
                <div className="bg-hw-green/5 border border-hw-green/10 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-extrabold text-hw-dark">Sudah Terdaftar di Aplikasi?</h4>
                      <p className="text-[10px] text-gray-500">Cari data Anda agar tidak perlu mengisi formulir dari awal.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLookup(!showLookup)}
                      className="px-3 py-1.5 bg-hw-green text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all hover:bg-emerald-700 cursor-pointer"
                    >
                      {showLookup ? 'Batal' : 'Cari Data'}
                    </button>
                  </div>

                  {showLookup && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Ketik Nama, Email, atau No. WhatsApp Anda..."
                          value={lookupQuery || ''}
                          onChange={(e) => setLookupQuery(e.target.value)}
                          className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                        />
                      </div>
                      
                      {/* Results list */}
                      {lookupQuery.trim().length >= 2 && (
                        <div className="bg-white border border-gray-100 rounded-xl divide-y divide-gray-50 max-h-40 overflow-y-auto shadow-sm">
                          {allMembers.filter(m => 
                            m.namaLengkap?.toLowerCase().includes(lookupQuery.toLowerCase()) ||
                            m.email?.toLowerCase().includes(lookupQuery.toLowerCase()) ||
                            String(m.noKta || m.nomorKta || m.nbm || '').toLowerCase().includes(lookupQuery.toLowerCase()) ||
                            String(m.noHp || '').includes(lookupQuery)
                          ).length === 0 ? (
                            <p className="p-3 text-[11px] text-gray-400 font-bold text-center">Data anggota tidak ditemukan</p>
                          ) : (
                            allMembers.filter(m => 
                              m.namaLengkap?.toLowerCase().includes(lookupQuery.toLowerCase()) ||
                              m.email?.toLowerCase().includes(lookupQuery.toLowerCase()) ||
                              String(m.noKta || m.nomorKta || m.nbm || '').toLowerCase().includes(lookupQuery.toLowerCase()) ||
                              String(m.noHp || '').includes(lookupQuery)
                            ).map(m => (
                              <div key={m.id} className="p-3 flex items-center justify-between hover:bg-gray-50/50">
                                <div>
                                  <p className="text-xs font-extrabold text-gray-700">{m.namaLengkap}</p>
                                  <p className="text-[10px] text-gray-400 font-medium">{m.noKta || m.nomorKta || m.email} | {m.noHp || '-'}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMember(m);
                                    setFormData(prev => ({
                                      ...prev,
                                      namaLengkap: m.namaLengkap || '',
                                      noKta: m.noKta || m.nomorKta || m.nbm || '',
                                      jenisKelamin: m.jenisKelamin || 'L',
                                      tempatLahir: m.tempatLahir || '',
                                      tanggalLahir: m.tanggalLahir || '',
                                      golongan: m.golongan === 'Pelatih' ? 'Dewasa' : (m.golongan || 'Pengenal'),
                                      pelatihGolongan: (m as any).pelatihGolongan || m.golonganPelatih || 'Tunas Athfal',
                                      pendidikan: m.pendidikan || 'SMA/SMK/MA',
                                      asalKwarda: m.asalKwarda || '',
                                      qabilah: m.qabilah || m.asalQabilah || '',
                                      alamat: m.alamat || '',
                                      noHp: m.noHp || '',
                                      email: m.email || '',
                                      sosmed: m.sosmed || '',
                                      agreeChecked: true
                                    }));
                                    setShowLookup(false);
                                    setLookupQuery('');
                                  }}
                                  className="px-2.5 py-1 bg-hw-green text-white rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer"
                                >
                                  Pilih
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Guest User Step 1 */}
              {step === 1 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                  <div className="border-b border-gray-100 pb-2 mb-2 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-hw-green text-white text-[9px] flex items-center justify-center font-bold">1</span>
                    <h3 className="font-bold text-sm text-gray-700">Biodata Anggota</h3>
                  </div>

                  {/* Nama Lengkap */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Nama Lengkap</label>
                    <input 
                      type="text" 
                      name="namaLengkap" 
                      required 
                      placeholder="Nama sesuai KTP/Ijazah"
                      value={formData.namaLengkap || ''} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                    />
                  </div>

                  {/* Tempat & Tanggal Lahir */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Tempat Lahir</label>
                      <input 
                        type="text" 
                        name="tempatLahir" 
                        required 
                        placeholder="Contoh: Banyumas"
                        value={formData.tempatLahir || ''} 
                        onChange={handleChange} 
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Tanggal Lahir</label>
                      <input 
                        type="date" 
                        name="tanggalLahir" 
                        required 
                        value={formData.tanggalLahir || ''} 
                        onChange={handleChange} 
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                      />
                    </div>
                  </div>

                  {/* Jenis Kelamin & Golongan */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Jenis Kelamin</label>
                      <select 
                        name="jenisKelamin" 
                        value={formData.jenisKelamin || 'L'} 
                        onChange={handleChange} 
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                      >
                        <option value="L">Laki-laki</option>
                        <option value="P">Perempuan</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Golongan Anggota</label>
                      <select 
                        name="golongan" 
                        value={formData.golongan || 'Pengenal'} 
                        onChange={handleChange} 
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                      >
                        {['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun', 'Dewasa'].map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Pelatih Golongan Field */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Pelatih Golongan</label>
                    <select 
                      name="pelatihGolongan" 
                      value={formData.pelatihGolongan || 'Tunas Athfal'} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                    >
                      {['Tunas Athfal', 'Athfal', 'Pengenal', 'Penghela', 'Penuntun'].map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>

                  {/* Rincian Agenda Pelatihan Terpilih */}
                  <div className="bg-emerald-50/80 border border-emerald-200/80 p-4 rounded-2xl space-y-2 text-left">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">
                        Agenda Pelatihan Terpilih
                      </span>
                      <span className="text-[9px] font-bold bg-emerald-600 text-white px-2.5 py-0.5 rounded-full uppercase shadow-xs">
                        {formData.pelatihanAkanDiikuti || 'Jaya Melati 1'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-semibold text-gray-800 pt-1 border-t border-emerald-200/50">
                      <div className="flex items-center gap-1.5 text-emerald-900">
                        <MapPin size={14} className="text-hw-green shrink-0" />
                        <span>{formData.lokasiPelatihan || 'Pusdiklat HW Jateng'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-900">
                        <Calendar size={14} className="text-hw-green shrink-0" />
                        <span>{formData.tanggalPelatihan || 'Jadwal Reguler Kwarwil HW'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-900">
                        <span className="text-[11px]">💰 Biaya:</span>
                        <span className="font-extrabold text-emerald-950">{formData.biayaPelatihan || 'Rp 50.000'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-900">
                        <span className="text-[11px]">🏦 Rekening:</span>
                        <span className="truncate text-[11px] font-mono">{formData.rekeningPembiayaan || 'Bank BSI 7307427448'}</span>
                      </div>
                    </div>
                  </div>

                  <button 
                    type="button" 
                    onClick={() => setStep(2)} 
                    className="w-full mt-4 bg-hw-dark text-white font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.01] active:scale-[0.99] transition-transform text-xs cursor-pointer"
                  >
                    Lanjut ke Alamat <ChevronRight size={16} />
                  </button>
                </motion.div>
              )}

              {/* Guest User Step 2 */}
              {step === 2 && (
                <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                  <div className="border-b border-gray-100 pb-2 mb-2 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-hw-green text-white text-[9px] flex items-center justify-center font-bold">2</span>
                    <h3 className="font-bold text-sm text-gray-700">Instansi & Alamat Rumah</h3>
                  </div>

                  {/* Pendidikan Terakhir */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Pendidikan Terakhir</label>
                    <select 
                      name="pendidikan" 
                      value={formData.pendidikan || 'SMA/SMK/MA'} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold"
                    >
                      {['SD', 'SMP/MTs', 'SMA/SMK/MA', 'D1/D2/D3', 'S1', 'S2', 'S3'].map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>

                  {/* Asal Kwarda (Kabupaten/Daerah) */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Asal Kabupaten / Kwarda</label>
                    <input 
                      type="text" 
                      name="asalKwarda" 
                      required 
                      placeholder="Contoh: Banyumas"
                      value={formData.asalKwarda || ''} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                    />
                  </div>

                  {/* Asal Qabilah (Sekolah / Pangkalan) */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Asal Qabilah (Sekolah / Pangkalan Kegiatan) (Opsional)</label>
                    <input 
                      type="text" 
                      name="qabilah" 
                      placeholder="Contoh: SD Muhammadiyah 1 / SMA HW Solo"
                      value={formData.qabilah || ''} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                    />
                  </div>

                  {/* Alamat Lengkap */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Alamat Lengkap Rumah</label>
                    <textarea 
                      name="alamat" 
                      required 
                      rows={3} 
                      placeholder="Dusun, RT/RW, Kelurahan, Kecamatan, Kabupaten, Kode Pos"
                      value={formData.alamat || ''} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold resize-none" 
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button 
                      type="button" 
                      onClick={() => setStep(1)} 
                      className="w-full bg-gray-100 text-gray-600 font-bold py-3 rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                    >
                      <ChevronLeft size={16} /> Kembali
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setStep(3)} 
                      className="w-full bg-hw-dark text-white font-bold py-3 rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                    >
                      Lanjut <ChevronRight size={16} />
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Guest User Step 3 */}
              {step === 3 && (
                <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                  <div className="border-b border-gray-100 pb-2 mb-2 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-hw-green text-white text-[9px] flex items-center justify-center font-bold">3</span>
                    <h3 className="font-bold text-sm text-gray-700">Kontak & Akun Anggota</h3>
                  </div>

                  {/* Whatsapp */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Nomor WhatsApp Aktif</label>
                    <input 
                      type="text" 
                      name="noHp" 
                      required 
                      placeholder="Contoh: 08123456789"
                      value={formData.noHp || ''} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Alamat Email</label>
                    <input 
                      type="email" 
                      name="email" 
                      required 
                      placeholder="nama@email.com"
                      value={formData.email || ''} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                    />
                  </div>

                  {/* Sosmed */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Media Sosial (Instagram/FB/X)</label>
                    <input 
                      type="text" 
                      name="sosmed" 
                      placeholder="Contoh: @username"
                      value={formData.sosmed || ''} 
                      onChange={handleChange} 
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200/50 rounded-xl focus:ring-2 focus:ring-hw-green/20 outline-none text-xs font-semibold" 
                    />
                  </div>

                  {/* Password info */}
                  <div className="p-3 bg-hw-green/5 border border-hw-green/10 rounded-xl text-[11px] text-gray-600 leading-normal">
                    <span className="font-bold text-hw-green">Catatan Pembuatan Akun:</span> Pendaftaran pelatihan ini sekaligus mendaftarkan Anda sebagai anggota resmi HW. Password masuk default Anda adalah <span className="font-mono font-bold text-hw-dark bg-white px-1 py-0.5 rounded border border-gray-100">12345</span>.
                  </div>

                  {/* Statement Checklist */}
                  <div className="p-4 bg-gray-50 rounded-2xl border border-slate-200 flex items-start gap-3">
                    <input 
                      type="checkbox" 
                      id="agreeCheckedGuest"
                      name="agreeChecked"
                      checked={formData.agreeChecked}
                      onChange={(e) => setFormData(prev => ({ ...prev, agreeChecked: e.target.checked }))}
                      className="mt-0.5 rounded border-gray-300 text-hw-green focus:ring-hw-green shrink-0 w-4 h-4 cursor-pointer"
                    />
                    <label htmlFor="agreeCheckedGuest" className="text-[11px] text-gray-600 leading-normal select-none cursor-pointer font-medium">
                      Saya menyatakan bahwa semua data pendaftaran diatas adalah benar, asli, dan dapat dipertanggungjawabkan keabsahannya.
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button 
                      type="button" 
                      onClick={() => setStep(2)} 
                      disabled={isLoading}
                      className="w-full bg-gray-100 text-gray-600 font-bold py-3 rounded-xl flex items-center justify-center gap-1.5 text-xs disabled:opacity-50 cursor-pointer"
                    >
                      <ChevronLeft size={16} /> Kembali
                    </button>
                    <button 
                      type="submit" 
                      disabled={isLoading}
                      className="w-full bg-hw-green hover:bg-emerald-700 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-1.5 text-xs shadow-md shadow-hw-green/10 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
                    >
                      {isLoading ? (
                        <Loader2 className="animate-spin" size={16} />
                      ) : (
                        <>Daftar Pelatihan Sekarang</>
                      )}
                    </button>
                  </div>
                </motion.div>
              )}
            </form>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
