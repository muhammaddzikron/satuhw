import { safeStorageSet } from '../utils/safeStorage';
import { User, Materi, Content, UserRole } from '../types';
import { INITIAL_SPREADSHEET_DATA } from './initialSpreadsheetData';
import { getMasterMembersList, invalidateMasterMembersCache } from './masterMembersService';
import { updateRegisteredApplicantStatus } from './registeredApplicants';
import {
  getKwardaCode,
  ensureUniqueKtaNumbers,
  isValidKtaNumberFormat,
  parseKtaNumber,
  generateNextKtaForRegion
} from '../utils/ktaUtils';
import { toProperName, sanitizeMemberList } from '../utils/nameUtils';
import { pickValidImageUrl, normalizeDateForInput } from '../lib/utils';
import { DEFAULT_LOCAL_KTA_FRONT, DEFAULT_LOCAL_KTA_BACK, getSafeKtaFront, getSafeKtaBack } from '../assets/ktaTemplates';
import {
  DEFAULT_TRAINING_TYPES,
  DEFAULT_UPGRADE_FEES,
  normalizeTrainingKey,
  syncRolesAndPelatihan,
  consolidateTrainingApplications,
  DEFAULT_JM1_SOLO_ACTIVITY,
  migrateParticipantToJayaMelati1Solo,
  isSameTrainingParticipant,
  normalizeParticipantName
} from '../utils/trainingUtils';
import {
  isOnlyTrainingActivity,
  sortActivityAppsByDate,
  sortActivitiesNewestFirst,
  extractYoutubeId,
  resolveVideoMetadata
} from '../utils/activityUtils';
import {
  parseTestScheduleSettings,
  DEFAULT_PRE_TEST_SETTINGS,
  DEFAULT_POST_TEST_SETTINGS,
  DEFAULT_50_QUESTIONS
} from '../data/trainingQuestions';
import {
  API_URL,
  IS_API_VALID,
  updateApiUrlFromStorage,
  fetchSheetsApi,
  postSheetsApi
} from '../utils/sheetsClient';
import {
  cleanData,
  parseRolesField,
  invalidateMemberOverridesCache,
  applyMemberOverrides,
  applyMemberListOverrides,
  isActivityDeleted,
  isSameActivity,
  isValidMemberName,
  sessionAllocatedKtaNumbers
} from '../utils/memberUtils';

export { API_URL, IS_API_VALID, updateApiUrlFromStorage, fetchSheetsApi };
export { parseRolesField, applyMemberOverrides, applyMemberListOverrides, invalidateMemberOverridesCache };

export const DEFAULT_KTA_TEMPLATE_FRONT = DEFAULT_LOCAL_KTA_FRONT;
export const DEFAULT_KTA_TEMPLATE_BACK = DEFAULT_LOCAL_KTA_BACK;

interface CacheItem<T> {
  data: T;
  timestamp: number;
}
const MEMORY_CACHE = new Map<string, CacheItem<any>>();
const IN_FLIGHT_PROMISES = new Map<string, Promise<any>>();
const DEFAULT_CACHE_TTL = 20000;

export const clearSheetsCache = (keyPrefix?: string) => {
  if (!keyPrefix) {
    MEMORY_CACHE.clear();
  } else {
    for (const key of MEMORY_CACHE.keys()) {
      if (key.startsWith(keyPrefix) || key.includes(keyPrefix)) {
        MEMORY_CACHE.delete(key);
      }
    }
  }
};

const cachedFetch = async <T>(
  cacheKey: string,
  fetchFn: () => Promise<T>,
  ttl: number = DEFAULT_CACHE_TTL
): Promise<T> => {
  const cached = MEMORY_CACHE.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.timestamp < ttl) {
    return cached.data;
  }

  const inFlight = IN_FLIGHT_PROMISES.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async () => {
    try {
      const data = await fetchFn();
      MEMORY_CACHE.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    } finally {
      IN_FLIGHT_PROMISES.delete(cacheKey);
    }
  })();

  IN_FLIGHT_PROMISES.set(cacheKey, promise);
  return promise;
};

const emitEvent = (eventName: string, detail?: any) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(detail !== undefined ? new CustomEvent(eventName, { detail }) : new Event(eventName));
  }
};

const EXTRA_DEFAULT_MATERI: Materi[] = [
  {
    id: 'mat-jati2-modul-1',
    judul: 'Kurikulum Lanjutan Jaya Melati 2: Dinamika Kelompok & Manajemen Konflik',
    konten: 'Modul pendalaman kepemimpinan pembina lanjutan, supervisi qabilah, fasilitasi dinamika kelompok, dan teknik resolusi konflik.',
    kategori: 'jati2',
    tanggal: '2025-01-15T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jati2-modul-2',
    judul: 'Kurikulum Jaya Melati 2: Desain Instruksional & Praktik Micro-Teaching',
    konten: 'Penyusunan kurikulum pelatihan kepanduan, silabus pembinaan satuan, dan teknik pengajaran kepanduan interaktif.',
    kategori: 'jati2',
    tanggal: '2025-01-16T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jari1-modul-1',
    judul: 'Buku Panduan Jaya Matahari 1: Kepemimpinan Dewan Pasukan & Regu Kerja',
    konten: 'Kajian metode kepanduan bagi remaja penuntun, dinamika regu kerja, etika kepemimpinan Pratama dan Pinru.',
    kategori: 'jari1',
    tanggal: '2025-01-18T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU'
  },
  {
    id: 'mat-jari1-modul-2',
    judul: 'Buku Panduan Jaya Matahari 1: Survival Lapangan, Peta Kompas & PPGD',
    konten: 'Navigasi darat, membaca peta pita, teknik survival alam terbuka, serta pertolongan pertama gawat darurat (PPGD).',
    kategori: 'jari1',
    tanggal: '2025-01-19T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1Yuu5YSPNrjn3_T9mOwdXjZlEWu2vJvYU'
  },
  {
    id: 'mat-jari2-modul-1',
    judul: 'Kurikulum Jaya Matahari 2: Kepelatihan Kader Utama & Penggerak Qabilah',
    konten: 'Pembekalan kader instruktur muda Hizbul Wathan untuk penguatan qabilah berbasis sekolah dan pesantren Muhammadiyah.',
    kategori: 'jari2',
    tanggal: '2025-01-20T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-jawi-modul-1',
    judul: 'Kurikulum Jaya Pertiwi: Pembinaan Khusus Kepanduan Putri Hizbul Wathan',
    konten: 'Panduan pembinaan kepanduan putri, etika keislaman, tata boga kepanduan, dan kepemimpinan kader putri Aisyiyah/HW.',
    kategori: 'jawi',
    tanggal: '2025-01-20T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  },
  {
    id: 'mat-sugli-modul-1',
    judul: 'Petunjuk Teknis Dewan Sugli: Tata Kerja & Manajemen Kafilah Penuntun HW',
    konten: 'Pedoman penyelenggaraan dewan kerja penuntun (Dewan Sugli) tingkat Kwarda dan Kwarwil se-Jawa Tengah.',
    kategori: 'sugli',
    tanggal: '2025-01-20T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1bAvtgUjiSSbq5YYN9UYHQvW_JZZ6N78J'
  },
  {
    id: 'mat-kwarda-modul-1',
    judul: 'Pedoman Standarisasi Administrasi & Keorganisasian Kwarda HW se-Jawa Tengah',
    konten: 'Buku pedoman baku persuratan, pengarsipan berkas KTA, akreditasi qabilah, dan koordinasi program kerja Kwartir Wilayah.',
    kategori: 'kwarda',
    tanggal: '2025-01-22T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1mR0e9iYJb0pT9_O1Qk8lq9f_SAMPLE'
  },
  {
    id: 'mat-ptma-modul-1',
    judul: 'Diktat Pembinaan Kepanduan HW di Perguruan Tinggi Muhammadiyah & Aisyiyah',
    konten: 'Panduan tata kelola Kafilah Penuntun di PTMA, integrasi Al-Islam Kemuhammadiyahan dan pengabdian masyarakat Pandu HW.',
    kategori: 'ptma',
    tanggal: '2025-01-25T00:00:00.000Z',
    coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
    driveUrl: 'https://drive.google.com/drive/folders/1_UKrjfEemjoxDZsiz0WqKRVVVfRWZEXX'
  }
];

const DEFAULT_ACTIVITIES = [
  {
    id: 'keg-silaturahmi-pelatih',
    namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
    title: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
    kategori: 'Silaturahmi',
    category: 'Silaturahmi',
    tanggal: '29-30 Agustus 2026',
    startDate: '2026-08-29',
    endDate: '2026-08-30',
    lokasi: 'Unimugo Kebumen',
    location: 'Unimugo Kebumen',
    biaya: 'Rp 100.000 / Kwarda/Qabilah PTMA',
    biayaPelatihan: 'Rp 100.000 / Kwarda/Qabilah PTMA',
    status: 'Buka',
    kuota: '200 Orang',
    deskripsi: 'Pertemuan silaturahmi Pelatih Nasional, Pandu Senior HW Jateng, dan Alumni Jaya Melati 2 HW Jateng (di Klaten) - di Universitas Muhammadiyah Gombong (UNIMUGO) untuk penguatan silaturahmi, perkaderan, dan konsolidasi kepanduan Hizbul Wathan.',
    description: 'Pertemuan silaturahmi Pelatih Nasional, Pandu Senior HW Jateng, dan Alumni Jaya Melati 2 HW Jateng (di Klaten) - di Universitas Muhammadiyah Gombong (UNIMUGO) untuk penguatan silaturahmi, perkaderan, dan konsolidasi kepanduan Hizbul Wathan.',
    gambarUrl: 'https://s3.ap-southeast-1.amazonaws.com/cdn.e-ujian.com/lembaga-header-portal/header_14134_14134.jpeg',
    imageUrl: 'https://s3.ap-southeast-1.amazonaws.com/cdn.e-ujian.com/lembaga-header-portal/header_14134_14134.jpeg',
    themeSongUrl: 'https://hwjateng.com/pelatnas.mp3',
    themeSongTitle: 'Pelatih Nasional HW',
    youtubeUrl: '',
    videoUrl: '',
    proposalUrl: 'https://drive.google.com/file/d/1glD4rL-ZxA_g1Kpe9hQKFDS',
    proposal: 'https://drive.google.com/file/d/1glD4rL-ZxA_g1Kpe9hQKFDS',
    linkProposal: 'https://drive.google.com/file/d/1glD4rL-ZxA_g1Kpe9hQKFDS',
    rekeningPembiayaan: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    rekeningPembayaran: 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
    noWhatsappPanitia: '089688754000',
    konfirmasiPembayaran: '089688754000',
    penyelenggara: 'Kwartir Wilayah HW Jawa Tengah',
    createdBy: 'muhammaddzikron@gmail.com',
    creatorName: 'Muhammad Dzikron',
    isPublished: true,
    isPelatihan: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z'
  }
];

export const initMockData = () => {
  if (typeof window === 'undefined') return;
  updateApiUrlFromStorage();

  try {
    const masterMembers = getMasterMembersList();
    const existingStored = localStorage.getItem('mock_members');
    let currentList: any[] = [];

    if (existingStored) {
      try {
        currentList = JSON.parse(existingStored);
      } catch {}
    }

    if (Array.isArray(currentList) && currentList.length > 0) {
      masterMembers.forEach(mm => {
        if (!mm) return;
        const mmId = mm.id ? String(mm.id) : '';
        const mmEmail = mm.email ? mm.email.toLowerCase().trim() : '';
        const mmKta = (mm.ktaNumber || mm.nomorKTA || '').trim().toLowerCase();
        const mmPhone = mm.noHp ? String(mm.noHp).replace(/[^0-9]/g, '') : '';

        const exists = currentList.some(cm => {
          if (!cm) return false;
          const cmId = cm.id ? String(cm.id) : '';
          const cmEmail = cm.email ? cm.email.toLowerCase().trim() : '';
          const cmKta = (cm.ktaNumber || cm.nomorKTA || '').trim().toLowerCase();
          const cmPhone = cm.noHp ? String(cm.noHp).replace(/[^0-9]/g, '') : '';

          return (
            (mmId && cmId && mmId === cmId) ||
            (mmEmail && cmEmail && mmEmail === cmEmail) ||
            (mmKta && cmKta && mmKta === cmKta) ||
            (mmPhone && cmPhone && mmPhone.length > 6 && mmPhone === cmPhone)
          );
        });

        if (!exists) currentList.push(mm);
      });
      safeStorageSet('mock_members', currentList);
    } else {
      safeStorageSet('mock_members', masterMembers);
    }
    safeStorageSet('mock_members_initialized', 'true');
  } catch (e) {
    console.error('initMockData error:', e);
  }

  if (!localStorage.getItem('materi_initialized') || !localStorage.getItem('materi')) {
    const parsedMateri = INITIAL_SPREADSHEET_DATA.materi.map((m: any, idx: number) => ({
      id: m.id || `materi-${1000 + idx}`,
      judul: m.judul || '',
      konten: m.konten || '',
      kategori: m.kategori || 'umum',
      tanggal: m.tanggal || new Date().toISOString(),
      coverImage: m.coverImage || m.coverimage || 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
      driveUrl: m.driveUrl || m.driveurl || '',
      linkExternal: m.linkExternal || m.linkexternal || ''
    }));
    safeStorageSet('materi', parsedMateri);
    safeStorageSet('materi_initialized', 'true');
  }

  if (!localStorage.getItem('contents_initialized') || !localStorage.getItem('contents')) {
    safeStorageSet('contents', INITIAL_SPREADSHEET_DATA.contents || []);
    safeStorageSet('contents_initialized', 'true');
  }

  if (!localStorage.getItem('kta_applications_initialized') || !localStorage.getItem('kta_applications')) {
    safeStorageSet('kta_applications', []);
    safeStorageSet('kta_applications_initialized', 'true');
  }

  if (!localStorage.getItem('training_applications_initialized') || !localStorage.getItem('training_applications')) {
    const initialTrainings = Array.isArray((INITIAL_SPREADSHEET_DATA as any).training)
      ? (INITIAL_SPREADSHEET_DATA as any).training
      : [];
    safeStorageSet('training_applications', initialTrainings);
    safeStorageSet('training_applications_initialized', 'true');
  }
};

initMockData();

export const sheetsService = {
  updateApiUrlFromStorage() {
    updateApiUrlFromStorage();
    return IS_API_VALID;
  },

  async fetch(action: string, params: Record<string, any> = {}, timeoutMs: number = 10000): Promise<any> {
    return fetchSheetsApi(action, params, timeoutMs);
  },

  async post(data: any): Promise<any> {
    return postSheetsApi(data);
  },

  isMock: () => !IS_API_VALID,

  isMockEnabled() {
    return !IS_API_VALID;
  },

  allocateKtaNumberLocal(asalDaerah?: string, qabilah?: string, requestedKta?: string): {
    nomorKTA: string;
    ktaNumber: string;
    kodeProvinsi: string;
    kodeKwarda: string;
    nomorUrut: number;
  } {
    if (requestedKta && isValidKtaNumberFormat(requestedKta)) {
      const parsed = parseKtaNumber(requestedKta);
      if (parsed) {
        sessionAllocatedKtaNumbers.add(requestedKta);
        return {
          nomorKTA: requestedKta,
          ktaNumber: requestedKta,
          kodeProvinsi: parsed.kodeProvinsi,
          kodeKwarda: parsed.kodeKwarda,
          nomorUrut: parsed.nomorUrut
        };
      }
    }

    const existingRecords: any[] = [];
    try {
      const kStored = localStorage.getItem('kta_applications');
      if (kStored) existingRecords.push(...JSON.parse(kStored));
    } catch {}
    try {
      const mStored = localStorage.getItem('mock_members');
      if (mStored) existingRecords.push(...JSON.parse(mStored));
    } catch {}
    sessionAllocatedKtaNumbers.forEach(kta => existingRecords.push({ ktaNumber: kta, nomorKTA: kta }));

    const nextKtaStr = generateNextKtaForRegion(asalDaerah, qabilah, existingRecords);
    const parsedKta = parseKtaNumber(nextKtaStr);
    sessionAllocatedKtaNumbers.add(nextKtaStr);
    return {
      nomorKTA: nextKtaStr,
      ktaNumber: nextKtaStr,
      kodeProvinsi: parsedKta?.kodeProvinsi || '11',
      kodeKwarda: parsedKta?.kodeKwarda || getKwardaCode(asalDaerah, qabilah),
      nomorUrut: parsedKta ? parsedKta.nomorUrut : 1
    };
  },

  // --- AUTH ---
  async login(email: string, password: string): Promise<{ user: User; token: string }> {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();

    if (
      (cleanEmail === 'medkom' || cleanEmail === 'medkom@hwjateng.com' || cleanEmail === 'user medkom') &&
      (cleanPass === '12345hwhw' || cleanPass === '12345hw' || cleanPass === 'medkom@hwjateng.com100%')
    ) {
      const medkomUser: User = {
        id: '1777209184010',
        email: 'medkom@hwjateng.com',
        namaLengkap: 'User medkom',
        role: 'admin',
        roles: ['admin'],
        activeRole: 'admin',
        jenisKelamin: 'P',
        golongan: 'Pengenal',
        pelatihan: ['Jati 1', 'Jati 2'],
        pendidikan: 'S1',
        asalKwarda: 'Kebumen',
        qabilah: 'Medkom',
        alamat: 'Kebumen',
        noHp: '081286854000',
        sosmed: '@medkomhwjateng',
        isVerified: true,
        password: '12345hwhw'
      };
      return { token: 'medkom-admin-token', user: medkomUser };
    }

    if (
      (cleanEmail === 'diklat' || cleanEmail === 'diklat@hwjateng.com' || cleanEmail === 'admin diklat') &&
      cleanPass === 'didiklatjtg'
    ) {
      const diklatUser: User = {
        id: 'admin-diklat-1',
        email: 'diklat@hwjateng.com',
        namaLengkap: 'Admin Diklat HW',
        role: 'admin',
        roles: ['admin', 'diklat'],
        activeRole: 'admin',
        adminType: 'diklat',
        jenisKelamin: 'L',
        golongan: 'Pembina',
        pelatihan: ['Jati 3'],
        pendidikan: 'S1',
        asalKwarda: 'Pusdiklat',
        qabilah: 'Diklat HW Jateng',
        alamat: 'Pusdiklat HW Jateng',
        noHp: '081234567890',
        sosmed: '@diklathwjateng',
        isVerified: true,
        password: 'didiklatjtg'
      };
      return { token: 'diklat-admin-token', user: diklatUser };
    }

    if ((cleanEmail === 'admin' || cleanEmail === 'admin@hw.org') && (cleanPass === 'adnimku' || cleanPass === 'admin')) {
      const adminUser: User = {
        id: 'super-admin',
        email: 'admin@hw.org',
        namaLengkap: 'Super Admin HW',
        role: 'superadmin',
        roles: ['superadmin', 'admin', 'kwarda', 'sugli', 'umum'],
        activeRole: 'superadmin',
        jenisKelamin: 'L',
        golongan: 'Pembina',
        pelatihan: ['Jati 3'],
        pendidikan: 'S1',
        asalKwarda: 'Pusat',
        qabilah: 'Pusat',
        alamat: 'Jakarta',
        noHp: '08000000000',
        sosmed: '@hw_pusat',
        isVerified: true
      };
      return { token: 'super-admin-token', user: adminUser };
    }

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const res: any = await Promise.race([
          this.post({ action: 'login', email: cleanEmail, password: cleanPass }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('API Timeout')), 6000))
        ]);
        if (res && res.user) {
          let finalUser = applyMemberOverrides(this.mapUser(res.user));
          try {
            const stored = localStorage.getItem('mock_members');
            let parsed = stored ? JSON.parse(stored) : [];
            if (!Array.isArray(parsed)) parsed = [];
            const idx = parsed.findIndex(
              (m: any) =>
                (finalUser.id && m.id === finalUser.id) ||
                (finalUser.email && m.email?.toLowerCase() === finalUser.email.toLowerCase())
            );
            if (idx >= 0) {
              finalUser = { ...parsed[idx], ...finalUser };
              parsed[idx] = finalUser;
            } else {
              parsed.push(finalUser);
            }
            safeStorageSet('mock_members', parsed);
          } catch {}
          return { token: res.token || `sheets-token-${finalUser.id}`, user: finalUser };
        }
      } catch (err: any) {
        console.warn('Google Sheets login fallback to local cache:', err?.message || err);
      }
    }

    return this.mockLogin(cleanEmail, cleanPass);
  },

  mapUser(data: any): User {
    if (!data) return {} as User;
    const getVal = (keys: string[]): string => {
      for (const k of keys) {
        if (data[k] !== undefined && data[k] !== null && String(data[k]).trim() !== '') {
          return String(data[k]).trim();
        }
      }
      const rawKeys = Object.keys(data);
      for (const target of keys) {
        const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, '');
        const matchedKey = rawKeys.find(rk => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanTarget);
        if (matchedKey && data[matchedKey] !== undefined && data[matchedKey] !== null && String(data[matchedKey]).trim() !== '') {
          return String(data[matchedKey]).trim();
        }
      }
      return '';
    };

    const parseArrayField = (val: any): any[] => {
      if (!val) return [];
      if (Array.isArray(val)) return val;
      if (typeof val !== 'string') return [val];
      const trimmed = val.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          return JSON.parse(trimmed);
        } catch {}
      }
      return trimmed.split(',').map(s => s.trim()).filter(Boolean);
    };

    const idValue = getVal(['id', 'Id', 'userId', 'userid']);
    const emailValue = getVal(['email', 'Email', 'EMAIL', 'alamatEmail', 'alamat_email', 'Alamat Email', 'E-mail']);
    const namaValue = getVal(['namaLengkap', 'namalengkap', 'nama', 'Nama', 'nama_lengkap', 'Nama Lengkap', 'FullName', 'Nama Peserta']);
    const ktaValue = getVal(['ktaNumber', 'ktanumber', 'noKta', 'nokta', 'nomorKTA', 'nbm', 'Nomor KTA', 'No KTA', 'No. KTA', 'NBM', 'KTA']);
    const phoneValue = getVal(['noHp', 'nohp', 'noWa', 'nowa', 'phone', 'Phone', 'telepon', 'whatsapp', 'No HP', 'No WA', 'No WhatsApp']);
    const kwardaValue = getVal(['asalKwarda', 'asalkwarda', 'kwarda', 'Kwarda', 'asalDaerah', 'asaldaerah', 'daerah', 'Asal Daerah', 'Asal Kwarda']);
    const qabilahValue = getVal(['qabilah', 'Qabilah', 'pangkalan', 'Pangkalan', 'gudep', 'Gudep']);
    const alamatValue = getVal(['alamat', 'Alamat', 'domisili', 'Domisili', 'Alamat Lengkap']);
    const tempatLahirValue = getVal(['tempatLahir', 'tempatlahir', 'tempat_lahir', 'Tempat Lahir']);
    const tanggalLahirValue = getVal(['tanggalLahir', 'tanggallahir', 'tanggal_lahir', 'Tanggal Lahir']);
    const genderValue = getVal(['jenisKelamin', 'jeniskelamin', 'gender', 'Gender', 'jk', 'JK', 'Jenis Kelamin']);
    const golonganValue = getVal(['golongan', 'Golongan', 'tingkatan', 'Tingkatan', 'jenjang']);
    const golonganPelatihValue = getVal(['golonganPelatih', 'golonganpelatih', 'Golongan Pelatih', 'Pelatih Golongan']);
    const pendidikanValue = getVal(['pendidikan', 'Pendidikan', 'Pendidikan Terakhir']);
    const sosmedValue = getVal(['sosmed', 'Sosmed', 'instagram', 'Instagram', 'Media Sosial']);
    const photoValue = getVal(['photo', 'foto', 'Photo', 'Foto', 'photoUrl', 'image', 'Image', 'Foto Profil']);

    const stableId = idValue
      ? String(idValue)
      : emailValue
      ? `user-${emailValue.toLowerCase().replace(/[^a-zA-Z0-9]/g, '_')}`
      : phoneValue
      ? `user-${phoneValue.replace(/[^0-9]/g, '')}`
      : `user-${Date.now()}`;

    const rawVerified = data.isVerified !== undefined ? data.isVerified : data.isverified;
    const isVerified = rawVerified === true || rawVerified === 'true' || rawVerified === 1 || rawVerified === '1';

    const properName = toProperName(namaValue);
    const user: User = {
      id: stableId,
      email: emailValue,
      namaLengkap: properName || 'Anggota HW',
      jenisKelamin: genderValue.toUpperCase().startsWith('P') || genderValue.toLowerCase() === 'perempuan' ? 'P' : 'L',
      golongan: golonganValue || 'Dewasa',
      golonganPelatih: golonganPelatihValue,
      pelatihan: parseArrayField(getVal(['pelatihan', 'Pelatihan', 'pelatihanAkanDiikuti', 'tingkatPelatihan'])),
      pendidikan: pendidikanValue,
      asalKwarda: kwardaValue,
      qabilah: qabilahValue,
      alamat: alamatValue,
      tempatLahir: tempatLahirValue,
      tanggalLahir: normalizeDateForInput(tanggalLahirValue),
      noHp: phoneValue,
      sosmed: sosmedValue,
      role: 'umum' as UserRole,
      roles: [] as UserRole[],
      activeRole: 'umum' as UserRole,
      isVerified,
      ktaNumber: ktaValue,
      nomorKTA: ktaValue,
      upgradeRequests: parseArrayField(getVal(['upgradeRequests', 'upgraderequests'])),
      photo: photoValue,
      password: data.password || ''
    };

    const rawRoleFromHeaders = getVal(['roles', 'Roles', 'role', 'Role', 'hakAkses', 'Hak Akses']);
    const rolesArr = parseRolesField(data.roles || rawRoleFromHeaders, data.role || rawRoleFromHeaders);
    const synced = syncRolesAndPelatihan(rolesArr, user.pelatihan);

    user.roles = (synced.roles && synced.roles.length > 0 ? synced.roles : ['umum']) as UserRole[];
    user.role = (synced.primaryRole || 'umum') as UserRole;
    user.pelatihan = synced.pelatihan;
    user.activeRole = (data.activeRole || synced.primaryRole || 'umum') as UserRole;

    const rawStatus = (getVal(['status', 'Status']) || (isVerified ? 'approved' : 'pending')).toLowerCase().trim();
    user.status =
      rawStatus === 'approved' || rawStatus === 'aktif' || rawStatus === 'disetujui' || isVerified
        ? 'approved'
        : rawStatus === 'rejected' || rawStatus === 'ditolak'
        ? 'rejected'
        : 'pending';

    return user;
  },

  mockLogin(emailOrId: string, password: string): { user: User; token: string } {
    const cleanInput = (emailOrId || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '');

    if ((cleanInput === 'diklat' || cleanInput === 'diklat@hwjateng.com' || cleanInput === 'admin diklat') && cleanPass === 'didiklatjtg') {
      return {
        token: 'diklat-admin-token',
        user: {
          id: 'admin-diklat-1',
          email: 'diklat@hwjateng.com',
          namaLengkap: 'Admin Diklat HW',
          role: 'admin',
          roles: ['admin', 'diklat'],
          activeRole: 'admin',
          adminType: 'diklat',
          jenisKelamin: 'L',
          golongan: 'Pembina',
          pelatihan: ['Jati 3'],
          pendidikan: 'S1',
          asalKwarda: 'Pusdiklat',
          qabilah: 'Diklat HW Jateng',
          alamat: 'Pusdiklat HW Jateng',
          noHp: '081234567890',
          sosmed: '@diklathwjateng',
          isVerified: true,
          password: 'didiklatjtg'
        }
      };
    }

    let members: any[] = [];
    try {
      const stored = localStorage.getItem('mock_members');
      if (stored) members = JSON.parse(stored);
      if (!Array.isArray(members)) members = [];
    } catch {}

    try {
      const masterList = getMasterMembersList();
      masterList.forEach((mm: any) => {
        if (!mm) return;
        const mmEmail = mm.email ? mm.email.trim().toLowerCase() : '';
        const mmKta = (mm.ktaNumber || mm.nomorKTA || '').trim();
        const mmId = mm.id ? String(mm.id) : '';
        const existingIdx = members.findIndex((m: any) => {
          if (!m) return false;
          const mEmail = m.email ? m.email.trim().toLowerCase() : '';
          const mKta = (m.ktaNumber || m.nomorKTA || '').trim();
          const mId = m.id ? String(m.id) : '';
          return (mmEmail && mEmail === mmEmail) || (mmKta && mKta === mmKta) || (mmId && mId === mmId);
        });
        if (existingIdx === -1) members.push(mm);
        else {
          const ex = members[existingIdx];
          members[existingIdx] = {
            ...mm,
            ...ex,
            ktaNumber: ex.ktaNumber || mm.ktaNumber || ex.nomorKTA || mm.nomorKTA,
            nomorKTA: ex.nomorKTA || mm.nomorKTA || ex.ktaNumber || mm.ktaNumber
          };
        }
      });
    } catch {}

    try {
      const ktaStored = localStorage.getItem('kta_applications');
      if (ktaStored) {
        const ktas = JSON.parse(ktaStored);
        if (Array.isArray(ktas)) {
          ktas.forEach((k: any) => {
            if (k.email && !members.some((m: any) => m.email?.trim().toLowerCase() === k.email.trim().toLowerCase())) {
              members.push({
                id: k.userId || k.id || `user-${k.email.replace(/[^a-zA-Z0-9]/g, '_')}`,
                email: k.email.trim().toLowerCase(),
                namaLengkap: k.nama || k.namaLengkap || 'Anggota HW',
                role: 'umum',
                roles: ['umum'],
                password: '12345hw',
                photo: k.photo || '',
                isVerified: k.status === 'approved'
              });
            }
          });
        }
      }
    } catch {}

    const found = members.find((m: any) => {
      if (!m) return false;
      const mEmail = (m.email || '').trim().toLowerCase();
      const mHp = String(m.noHp || m.nohp || m.noWa || '').replace(/[^0-9]/g, '');
      const mId = String(m.id || '').trim().toLowerCase();
      return (mEmail && mEmail === cleanInput) || (mId && mId === cleanInput) || (mHp && cleanDigits && mHp.length > 5 && mHp === cleanDigits);
    });

    if (!cleanPass) throw new Error('Password tidak boleh kosong.');

    if (found) {
      const roles = Array.isArray(found.roles) ? found.roles : found.role ? [found.role] : ['umum'];
      const isAdmin =
        found.role === 'superadmin' ||
        found.role === 'admin' ||
        roles.includes('superadmin') ||
        roles.includes('admin') ||
        cleanInput === 'admin@hw.org' ||
        cleanInput === 'admin@hw.or.id';
      const isMedkom = (found.email && found.email.toLowerCase() === 'medkom@hwjateng.com') || found.id === '1777209184010';
      const storedPass = (found as any).password ? String((found as any).password).trim() : '';

      let isValid = false;
      if (isMedkom) {
        isValid = storedPass && storedPass !== 'adnimku' && storedPass !== '12345hw'
          ? cleanPass === storedPass || cleanPass === '12345hwhw'
          : cleanPass === '12345hwhw' || cleanPass === '12345hw' || cleanPass === 'adnimku';
      } else if (isAdmin) {
        isValid = storedPass && storedPass !== 'adnimku' && storedPass !== 'admin'
          ? cleanPass === storedPass || cleanPass === '12345hw' || cleanPass === 'adnimku' || cleanPass === 'admin'
          : cleanPass === '12345hw' || cleanPass === 'adnimku' || cleanPass === 'admin';
      } else {
        isValid = storedPass && storedPass !== 'adnimku' && storedPass !== 'admin'
          ? cleanPass === storedPass || cleanPass === '12345hw' || cleanPass === '12345' || (found.email && cleanPass === found.email)
          : cleanPass === '12345hw' || cleanPass === '12345' || (found.email && cleanPass === found.email);
      }

      if (isValid) {
        const mapped = applyMemberOverrides(this.mapUser(found));
        return { token: `sheets-local-${mapped.email || mapped.id}`, user: mapped };
      }
      throw new Error('Password yang Anda masukkan salah.');
    }

    if ((cleanInput === 'admin@hw.org' || cleanInput === 'admin') && (cleanPass === 'admin' || cleanPass === 'adnimku')) {
      return {
        token: 'mock-token-admin',
        user: {
          id: '1',
          email: 'admin@hw.org',
          namaLengkap: 'Ramanda Admin',
          role: 'superadmin',
          roles: ['superadmin', 'admin', 'kwarda', 'sugli', 'umum'],
          activeRole: 'superadmin',
          jenisKelamin: 'L',
          golongan: 'Pembina',
          pelatihan: ['Jati 3'],
          pendidikan: 'S1',
          asalKwarda: 'Banyumas',
          qabilah: 'Sudirman',
          alamat: 'Purwokerto',
          noHp: '08123456789',
          sosmed: '@admin_hw',
          isVerified: true
        }
      };
    }

    if (cleanPass === '12345hw') {
      return {
        token: `mock-token-${cleanInput}`,
        user: {
          id: `user-${cleanInput.replace(/[^a-zA-Z0-9]/g, '_')}`,
          email: cleanInput,
          namaLengkap: cleanInput.split('@')[0].toUpperCase(),
          role: 'umum',
          roles: ['umum'],
          activeRole: 'umum',
          jenisKelamin: 'L',
          golongan: 'Dewasa',
          pelatihan: [],
          pendidikan: 'S1',
          asalKwarda: 'Banyumas',
          qabilah: 'HW Jateng',
          alamat: 'Jawa Tengah',
          noHp: '081234567890',
          sosmed: '@anggota_hw',
          isVerified: true
        }
      };
    }

    throw new Error('Email/ID atau password salah.');
  },

  async register(userData: any): Promise<any> {
    const cleanEmail = (userData.email || '').trim().toLowerCase();
    const cleanPass = (userData.password || '').trim() || '12345hw';
    const newMember: User = {
      id: userData.id || `user-${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
      email: cleanEmail,
      namaLengkap: userData.namaLengkap || '',
      tempatLahir: userData.tempatLahir || '',
      tanggalLahir: userData.tanggalLahir || '',
      jenisKelamin: userData.jenisKelamin || 'L',
      golongan: userData.golongan || 'Pengenal',
      asalKwarda: userData.asalKwarda || '',
      qabilah: userData.qabilah || '',
      alamat: userData.alamat || '',
      noHp: userData.noHp || '',
      sosmed: userData.sosmed || '',
      statusPembayaran: userData.statusPembayaran || 'Belum Bayar',
      statusAktivasi: userData.statusAktivasi || 'Belum Aktif',
      isVerified: false,
      role: 'umum',
      roles: ['umum'],
      activeRole: 'umum',
      photo: userData.photo || '',
      pelatihan: userData.pelatihan || [],
      pendidikan: userData.pendidikan || ''
    };
    (newMember as any).password = cleanPass;

    await this.saveMember(newMember);

    if (!IS_API_VALID) {
      return { success: true, message: 'Registrasi berhasil disimpan di cache lokal.' };
    }

    try {
      return await this.post({ action: 'register', ...userData, id: newMember.id, email: cleanEmail });
    } catch (err: any) {
      console.warn('Google Sheets register warning:', err);
      return { success: true, message: 'Registrasi berhasil tersimpan.' };
    }
  },

  async registerMemberWithAllocation(formData: any): Promise<{ user: User; ktaApp: any; ktaNumber: string }> {
    const cleanEmail = (formData.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Alamat email tidak valid.');
    if (!formData.namaLengkap || formData.namaLengkap.trim().length < 3) throw new Error('Nama lengkap wajib diisi minimal 3 karakter.');
    if (!formData.password || formData.password.length < 5) throw new Error('Password minimal terdiri dari 5 karakter.');
    if (!formData.noHp || formData.noHp.trim().length < 8) throw new Error('Nomor WhatsApp wajib diisi.');

    const existingMembers = await this.getMembers();
    const isDuplicate = existingMembers.some(m => m.email && m.email.trim().toLowerCase() === cleanEmail);
    if (isDuplicate) {
      throw new Error(`Email "${cleanEmail}" sudah terdaftar sebagai anggota. Silakan login atau gunakan email lain.`);
    }

    const uid = `user-${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`;
    const ktaInfo = this.allocateKtaNumberLocal(formData.asalKwarda || formData.qabilah);
    const nowIso = new Date().toISOString();

    const userPayload: any = cleanData({
      id: uid,
      uid,
      namaLengkap: formData.namaLengkap.trim(),
      nama: formData.namaLengkap.trim(),
      tempatLahir: formData.tempatLahir || '',
      tanggalLahir: formData.tanggalLahir || '',
      jenisKelamin: formData.jenisKelamin || 'L',
      golongan: formData.golongan || 'Penghela',
      pendidikan: formData.pendidikan || 'SMA/SMK',
      asalKwarda: formData.asalKwarda || 'Semarang',
      qabilah: formData.qabilah || '',
      asalQabilah: formData.qabilah || '',
      alamat: formData.alamat || '',
      noHp: formData.noHp.trim(),
      sosmed: formData.sosmed || '',
      email: cleanEmail,
      password: formData.password,
      photo: formData.photo || '',
      pelatihan: Array.isArray(formData.pelatihan) ? formData.pelatihan : [],
      jenisKta: formData.jenisKta || 'Fisik',
      statusPembayaran: 'Belum Bayar',
      statusAktivasi: 'Belum Aktif',
      isVerified: false,
      status: 'pending',
      role: 'umum',
      roles: ['umum'],
      activeRole: 'umum',
      nomorKTA: ktaInfo.nomorKTA,
      ktaNumber: ktaInfo.ktaNumber,
      kodeProvinsi: ktaInfo.kodeProvinsi,
      kodeKwarda: ktaInfo.kodeKwarda,
      nomorUrut: ktaInfo.nomorUrut,
      tanggalDaftar: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    const ktaId = `kta-${uid}`;
    const ktaPayload: any = cleanData({
      id: ktaId,
      userId: uid,
      nama: formData.namaLengkap.trim(),
      alamat: formData.alamat || '',
      tingkatan: formData.golongan || 'Penghela',
      asalDaerah: formData.asalKwarda || 'Semarang',
      qabilah: formData.qabilah || '',
      noWa: formData.noHp.trim(),
      email: cleanEmail,
      sosmed: formData.sosmed || '',
      photo: formData.photo || '',
      tempatLahir: formData.tempatLahir || '',
      tanggalLahir: formData.tanggalLahir || '',
      jenisKelamin: formData.jenisKelamin || 'L',
      jenisKta: formData.jenisKta || 'Fisik',
      pelatihan: Array.isArray(formData.pelatihan) ? formData.pelatihan : [],
      statusPembayaran: 'Belum Bayar',
      status: 'pending',
      nomorKTA: ktaInfo.nomorKTA,
      ktaNumber: ktaInfo.ktaNumber,
      kodeProvinsi: ktaInfo.kodeProvinsi,
      kodeKwarda: ktaInfo.kodeKwarda,
      nomorUrut: ktaInfo.nomorUrut,
      tanggalAjuan: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    await this.saveMember(userPayload);
    await this.saveKTAApplication(ktaPayload);

    if (IS_API_VALID) {
      await Promise.allSettled([
        this.post({ action: 'register', ...userPayload }),
        this.post({ action: 'applyKTA', ...ktaPayload })
      ]);
    }

    return { user: userPayload as User, ktaApp: ktaPayload, ktaNumber: ktaInfo.ktaNumber };
  },

  async forgotPassword(email: string): Promise<any> {
    if (!IS_API_VALID) {
      return { success: true, message: 'Instruksi reset password telah dicatat (Mode Lokal).' };
    }
    return this.post({ action: 'forgotPassword', email });
  },

  // --- MATERI ---
  mapMateri(data: any): Materi {
    if (!data || typeof data !== 'object') {
      return { id: String(Date.now()), judul: '', konten: '', kategori: 'umum', tanggal: '' };
    }
    return {
      id: String(data.id || data.ID || data._id || Math.random()),
      judul: String(data.judul || data.Judul || data.title || data.nama || ''),
      konten: String(data.konten || data.Konten || data.description || data.deskripsi || ''),
      kategori: String(data.kategori || data.Kategori || data.category || 'umum').toLowerCase(),
      tanggal: String(data.tanggal || data.Tanggal || data.date || ''),
      coverImage: String(data.coverImage || data.coverimage || data.CoverImage || data.image || ''),
      linkExternal: String(data.linkExternal || data.linkexternal || data.LinkExternal || ''),
      driveUrl: String(data.driveUrl || data.driveurl || data.DriveUrl || ''),
      pemateri: data.pemateri || data.Pemateri,
      orgCode: data.orgCode || data.orgcode,
      kategoriMateri: data.kategoriMateri || data.kategorimateri,
      source: data.source
    };
  },

  getMockMateri(): Materi[] {
    return [
      {
        id: 'materi-1',
        judul: 'Sejarah Hizbul Wathan',
        konten: 'Hizbul Wathan didirikan oleh KH Ahmad Dahlan pada tahun 1918 di Yogyakarta. Organisasi ini berfokus pada pembentukan karakter pemuda muslim melalui kegiatan kepanduan.',
        kategori: 'umum',
        tanggal: new Date().toISOString(),
        coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'
      },
      {
        id: 'materi-2',
        judul: 'Undang-Undang Pandu HW',
        konten: '1. Pandu HW itu dapat dipercaya. 2. Pandu HW itu setia dan teguh hati. 3. Pandu HW itu siap menolong dan berjasa.',
        kategori: 'umum',
        tanggal: new Date().toISOString(),
        coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'
      },
      {
        id: 'materi-3',
        judul: 'Materi Jati 1: Dasar Kepemimpinan',
        konten: 'Karakter pemimpin dalam HW harus memiliki sifat Siddiq, Amanah, Tabligh, dan Fathonah.',
        kategori: 'jati1',
        tanggal: new Date().toISOString(),
        coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png'
      }
    ];
  },

  async getMateri(role?: string): Promise<Materi[]> {
    const roleKey = role || 'semua';
    return cachedFetch(`materi_${roleKey}`, async () => {
      let deletedIds: string[] = [];
      try {
        const dStr = localStorage.getItem('hw_deleted_materi_ids');
        if (dStr) deletedIds = JSON.parse(dStr).map(String);
      } catch {}

      const map = new Map<string, Materi>();

      // 1. Seed defaults
      const baseDefaults = Array.isArray(INITIAL_SPREADSHEET_DATA.materi) ? INITIAL_SPREADSHEET_DATA.materi : [];
      [...baseDefaults, ...EXTRA_DEFAULT_MATERI].forEach((m: any) => {
        const mapped = this.mapMateri(m);
        if (!deletedIds.includes(String(mapped.id))) {
          map.set(String(mapped.id), mapped);
        }
      });

      // 2. LocalStorage materi
      try {
        const stored = localStorage.getItem('materi');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            parsed.forEach((m: any) => {
              const mapped = this.mapMateri(m);
              if (mapped.judul && !deletedIds.includes(String(mapped.id))) {
                map.set(String(mapped.id), mapped);
              }
            });
          }
        }
      } catch {}

      // 3. Merge Kwarda/PTMA materi cache
      try {
        const oStr = localStorage.getItem('hw_kwarda_ptma_materi');
        if (oStr) {
          const parsedO = JSON.parse(oStr);
          if (Array.isArray(parsedO)) {
            parsedO.forEach((om: any) => {
              if (!om || !om.namaMateri) return;
              const id = String(om.id);
              if (deletedIds.includes(id)) return;
              map.set(id, {
                id,
                judul: om.namaMateri,
                konten: om.keterangan || `Materi ${om.kategoriMateri || ''}`,
                kategori: om.orgCode && Number(om.orgCode) >= 36 ? 'ptma' : 'kwarda',
                tanggal: om.createdAt || new Date().toISOString(),
                coverImage: 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
                driveUrl: om.linkDrive || '',
                pemateri: om.pemateri,
                orgCode: om.orgCode,
                kategoriMateri: om.kategoriMateri,
                source: 'kwarda_ptma'
              });
            });
          }
        }
      } catch {}

      // 4. Fetch from Google Spreadsheet if active
      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        const remote = await fetchSheetsApi('getMateri', { role: 'semua' }, 8000);
        let listData: any[] = [];
        if (Array.isArray(remote)) listData = remote;
        else if (remote && Array.isArray(remote.data)) listData = remote.data;
        else if (remote && Array.isArray(remote.materi)) listData = remote.materi;

        if (listData.length > 0) {
          listData.forEach(item => {
            const mapped = this.mapMateri(item);
            if (mapped.judul && !deletedIds.includes(String(mapped.id))) {
              map.set(String(mapped.id), mapped);
            }
          });
        }
      }

      const fullList = Array.from(map.values());
      safeStorageSet('materi', fullList);

      return fullList.filter(m => {
        if (!role || role === 'semua' || role === 'admin' || role === 'superadmin' || role === 'all') return true;
        const k = String(m.kategori || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const r = String(role).toLowerCase().trim().replace(/[\s_-]+/g, '');
        return k === r || k.includes(r) || r.includes(k);
      });
    }, 20000);
  },

  async restoreDefaultMateri(): Promise<Materi[]> {
    clearSheetsCache('materi');
    try {
      localStorage.removeItem('hw_deleted_materi_ids');
    } catch {}

    const baseDefaults = Array.isArray(INITIAL_SPREADSHEET_DATA.materi) ? INITIAL_SPREADSHEET_DATA.materi : [];
    const restored: Materi[] = [];
    [...baseDefaults, ...EXTRA_DEFAULT_MATERI].forEach((m: any, idx: number) => {
      if (!m || !m.judul) return;
      const mapped = this.mapMateri({ ...m, id: m.id || `materi-default-${idx}` });
      if (!restored.some(r => r.id === mapped.id || r.judul === mapped.judul)) {
        restored.push(mapped);
      }
    });

    safeStorageSet('materi', restored);

    if (IS_API_VALID) {
      Promise.allSettled(restored.slice(0, 30).map(item => this.post({ action: 'saveMateri', ...item }))).catch(() => {});
    }

    emitEvent('materi_updated', restored);
    return restored;
  },

  async detectAllStoredMateri(): Promise<{
    allMateri: Materi[];
    total: number;
    categories: Record<string, number>;
    sources: Record<string, number>;
    timestamp: string;
  }> {
    clearSheetsCache('materi');
    const all = await this.getMateri('semua');
    const categories: Record<string, number> = {};
    const sources: Record<string, number> = {
      'Spreadsheet Materi': 0,
      'Kwarda & PTMA': 0,
      'Kurikulum Standar HW': 0,
      'Konten Web / Lainnya': 0
    };

    all.forEach(m => {
      const kat = m.kategori || 'umum';
      categories[kat] = (categories[kat] || 0) + 1;
      if (m.source === 'kwarda_ptma' || m.orgCode) {
        sources['Kwarda & PTMA']++;
      } else if (String(m.id).startsWith('materi-default-') || String(m.id).startsWith('mat-')) {
        sources['Kurikulum Standar HW']++;
      } else {
        sources['Spreadsheet Materi']++;
      }
    });

    return {
      allMateri: all,
      total: all.length,
      categories,
      sources,
      timestamp: new Date().toISOString()
    };
  },

  subscribeToMateri(callback: (materi: Materi[]) => void): () => void {
    this.getMateri('semua').then(callback).catch(() => callback([]));
    const handler = () => {
      try {
        const stored = localStorage.getItem('materi');
        if (stored) callback(JSON.parse(stored).map((m: any) => this.mapMateri(m)));
      } catch {}
    };
    if (typeof window !== 'undefined') window.addEventListener('materi_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('materi_updated', handler);
    };
  },

  async saveMateri(materi: any): Promise<any> {
    clearSheetsCache('materi');
    const rawId = materi.id ? String(materi.id) : `materi-${Date.now()}`;
    const normKat = normalizeTrainingKey(materi.kategori) || (materi.kategori || 'umum').toLowerCase().trim();
    const itemData = cleanData({
      ...materi,
      id: rawId,
      kategori: normKat,
      driveUrl: materi.driveUrl || materi.driveurl || '',
      coverImage: materi.coverImage || materi.coverimage || 'https://upload.wikimedia.org/wikipedia/id/b/ba/Logo_Hizbul_Wathan.png',
      linkExternal: materi.linkExternal || materi.linkexternal || ''
    });

    try {
      const dStr = localStorage.getItem('hw_deleted_materi_ids');
      if (dStr) {
        const filtered = JSON.parse(dStr).filter((id: string) => id !== rawId);
        safeStorageSet('hw_deleted_materi_ids', filtered);
      }
    } catch {}

    try {
      const stored = localStorage.getItem('materi') || '[]';
      let list: Materi[] = JSON.parse(stored);
      if (!Array.isArray(list)) list = [];
      const idx = list.findIndex(m => String(m.id) === rawId);
      if (idx >= 0) list[idx] = { ...list[idx], ...itemData } as Materi;
      else list.unshift(itemData as Materi);
      safeStorageSet('materi', list);
    } catch {}

    emitEvent('materi_updated');

    if (IS_API_VALID) {
      try {
        const res = await this.post({
          action: 'saveMateri',
          ...itemData,
          driveurl: itemData.driveUrl,
          coverimage: itemData.coverImage,
          linkexternal: itemData.linkExternal
        });
        return { success: true, data: itemData, ...res };
      } catch (err) {
        console.warn('Sheets saveMateri warning:', err);
      }
    }

    return { success: true, data: itemData };
  },

  async deleteMateri(id: string): Promise<any> {
    clearSheetsCache('materi');
    const strId = String(id);
    try {
      const dStr = localStorage.getItem('hw_deleted_materi_ids');
      const deletedIds = dStr ? JSON.parse(dStr) : [];
      if (!deletedIds.includes(strId)) {
        deletedIds.push(strId);
        safeStorageSet('hw_deleted_materi_ids', deletedIds);
      }
    } catch {}

    try {
      const stored = localStorage.getItem('materi') || '[]';
      const list = JSON.parse(stored);
      if (Array.isArray(list)) {
        safeStorageSet('materi', list.filter((m: any) => String(m.id) !== strId));
      }
    } catch {}

    emitEvent('materi_updated');

    if (IS_API_VALID) {
      try {
        await this.post({ action: 'deleteMateri', id: strId });
      } catch (err) {
        console.warn('Sheets deleteMateri warning:', err);
      }
    }
    return { success: true };
  },

  // --- MEMBERS ---
  async getMembers(forceRefresh = false): Promise<User[]> {
    const fetcher = async () => {
      let deletedMemberIds: string[] = [];
      try {
        const dStr = localStorage.getItem('hw_deleted_member_ids');
        if (dStr) deletedMemberIds = JSON.parse(dStr).map(String);
      } catch {}

      const memberMap = new Map<string, any>();
      const addMemberToMap = (m: any) => {
        if (!m) return;
        const name = (m.namaLengkap || m.nama || '').trim();
        if (!isValidMemberName(name)) return;
        const idStr = m.id ? String(m.id).trim() : '';
        if (idStr && deletedMemberIds.includes(idStr)) return;
        const emailKey = m.email ? m.email.toLowerCase().trim() : '';
        const key = idStr || (emailKey ? `email:${emailKey}` : `name:${name.toLowerCase()}`);
        const prev = memberMap.get(key) || {};
        memberMap.set(key, { ...prev, ...m });
      };

      // 1. Seed master members
      getMasterMembersList().forEach(addMemberToMap);

      // 2. LocalStorage mock_members
      try {
        const stored = localStorage.getItem('mock_members');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) parsed.forEach(addMemberToMap);
        }
      } catch {}

      // 3. Google Spreadsheet getMembers
      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        const remote = await fetchSheetsApi('getMembers', {}, 12000);
        let remoteList: any[] = [];
        if (Array.isArray(remote)) remoteList = remote;
        else if (remote && Array.isArray(remote.data)) remoteList = remote.data;
        else if (remote && Array.isArray(remote.members)) remoteList = remote.members;

        if (remoteList.length > 0) {
          remoteList.forEach(raw => {
            const mapped = this.mapUser(raw);
            if (!deletedMemberIds.includes(String(mapped.id))) {
              addMemberToMap(mapped);
            }
          });
        }
      }

      const finalResult = sanitizeMemberList(
        ensureUniqueKtaNumbers(applyMemberListOverrides(Array.from(memberMap.values()).map(m => this.mapUser(m))))
      );
      safeStorageSet('mock_members', finalResult);
      return finalResult;
    };

    if (forceRefresh) {
      clearSheetsCache('members');
      return fetcher();
    }
    return cachedFetch('members', fetcher, 25000);
  },

  async saveMember(userData: any): Promise<any> {
    clearSheetsCache('members');
    invalidateMemberOverridesCache();
    invalidateMasterMembersCache();

    const rawRoles = parseRolesField(userData.roles, userData.role);
    const synced = syncRolesAndPelatihan(rawRoles, userData.pelatihan, userData.role, true);
    const primaryRole = synced.primaryRole;
    const properName = toProperName(userData.namaLengkap || userData.nama);
    const rawId =
      userData.id !== undefined && userData.id !== null && String(userData.id).trim() !== ''
        ? String(userData.id).trim()
        : userData.email
        ? `user-${userData.email.toLowerCase().replace(/[^a-zA-Z0-9]/g, '_')}`
        : `user-${Date.now()}`;

    const cleanUserData: User = {
      ...userData,
      id: rawId,
      namaLengkap: properName || userData.namaLengkap || 'Anggota HW',
      tanggalLahir: normalizeDateForInput(userData.tanggalLahir || (userData as any)?.tanggallahir || ''),
      role: primaryRole,
      roles: synced.roles,
      pelatihan: synced.pelatihan,
      activeRole: userData.activeRole || primaryRole
    };

    // Persist override & mock_members cache
    try {
      const storedOverrides = localStorage.getItem('member_custom_edits');
      const overrides = storedOverrides ? JSON.parse(storedOverrides) : {};
      const idStr = String(cleanUserData.id).trim();
      const idClean = idStr.replace(/^user-/, '');
      if (idStr) overrides[idStr] = cleanUserData;
      if (idClean) overrides[idClean] = cleanUserData;
      if (idClean) overrides[`user-${idClean}`] = cleanUserData;
      if (cleanUserData.email && !cleanUserData.email.startsWith('member_') && !cleanUserData.email.startsWith('user_')) {
        overrides[cleanUserData.email.toLowerCase().trim()] = cleanUserData;
      }
      if (cleanUserData.ktaNumber) overrides[cleanUserData.ktaNumber.trim()] = cleanUserData;
      if (cleanUserData.nomorKTA) overrides[cleanUserData.nomorKTA.trim()] = cleanUserData;
      safeStorageSet('member_custom_edits', overrides);
    } catch {}

    try {
      const stored = localStorage.getItem('mock_members');
      let members: any[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(members)) members = [];
      const cleanId = String(cleanUserData.id || '');
      const cleanEmail =
        cleanUserData.email && !cleanUserData.email.startsWith('member_') && !cleanUserData.email.startsWith('user_')
          ? cleanUserData.email.toLowerCase().trim()
          : '';
      const cleanKta = cleanUserData.ktaNumber ? cleanUserData.ktaNumber.trim() : '';

      const idx = members.findIndex((m: any) => {
        if (!m) return false;
        const mId = m.id ? String(m.id) : '';
        const mEmail =
          m.email && !m.email.startsWith('member_') && !m.email.startsWith('user_') ? m.email.toLowerCase().trim() : '';
        const mKta = (m.ktaNumber || m.nomorKTA || '').trim();
        return (cleanId && mId === cleanId) || (cleanEmail && mEmail === cleanEmail) || (cleanKta && mKta === cleanKta);
      });

      if (idx >= 0) members[idx] = { ...members[idx], ...cleanUserData };
      else members.push(cleanUserData);

      safeStorageSet('mock_members', sanitizeMemberList(ensureUniqueKtaNumbers(applyMemberListOverrides(members))));

      // Sync linked KTA cache
      const ktaStored = localStorage.getItem('kta_applications');
      if (ktaStored) {
        const ktas: any[] = JSON.parse(ktaStored);
        if (Array.isArray(ktas)) {
          ktas.forEach((k: any) => {
            if ((cleanId && k.userId && String(k.userId) === cleanId) || (cleanEmail && k.email && String(k.email).toLowerCase().trim() === cleanEmail)) {
              if (cleanUserData.namaLengkap) k.nama = cleanUserData.namaLengkap;
              if (cleanUserData.photo) k.photo = cleanUserData.photo;
              if (cleanUserData.noHp) k.noWa = cleanUserData.noHp;
              if (cleanUserData.asalKwarda) k.asalDaerah = cleanUserData.asalKwarda;
              if (cleanUserData.qabilah) k.qabilah = cleanUserData.qabilah;
              if (cleanUserData.alamat) k.alamat = cleanUserData.alamat;
              if (cleanUserData.tempatLahir) k.tempatLahir = cleanUserData.tempatLahir;
              if (cleanUserData.tanggalLahir) k.tanggalLahir = cleanUserData.tanggalLahir;
              if (cleanUserData.jenisKelamin) k.jenisKelamin = cleanUserData.jenisKelamin;
              if (cleanUserData.ktaNumber) k.ktaNumber = cleanUserData.ktaNumber;
            }
          });
          safeStorageSet('kta_applications', ktas);
        }
      }
    } catch (e) {
      console.warn('Error updating local mock_members in saveMember:', e);
    }

    emitEvent('member_updated', cleanUserData);

    if (IS_API_VALID) {
      const rolesJoin = (cleanUserData.roles && cleanUserData.roles.length > 0 ? cleanUserData.roles : [cleanUserData.role]).join(', ');
      const payload = {
        ...cleanUserData,
        nama: cleanUserData.namaLengkap,
        noWa: cleanUserData.noHp,
        asalDaerah: cleanUserData.asalKwarda,
        foto: cleanUserData.photo,
        nomorKTA: cleanUserData.ktaNumber,
        role: rolesJoin,
        roles: rolesJoin,
        hakAkses: rolesJoin,
        roleJson: JSON.stringify(cleanUserData.roles || [cleanUserData.role]),
        rolesJson: JSON.stringify(cleanUserData.roles || [cleanUserData.role]),
        pelatihan: Array.isArray(cleanUserData.pelatihan) ? cleanUserData.pelatihan.join(', ') : cleanUserData.pelatihan || '',
        pelatihanJson: Array.isArray(cleanUserData.pelatihan) ? JSON.stringify(cleanUserData.pelatihan) : cleanUserData.pelatihan,
        upgradeRequests: Array.isArray(cleanUserData.upgradeRequests)
          ? JSON.stringify(cleanUserData.upgradeRequests)
          : cleanUserData.upgradeRequests
      };
      try {
        const res = await this.post({ action: 'saveMember', ...payload });
        return { success: true, message: 'Member tersimpan ke Google Spreadsheet', member: cleanUserData, ...res };
      } catch (err: any) {
        console.warn('Google Sheets saveMember warning:', err);
        return { success: true, message: 'Member tersimpan di cache lokal', member: cleanUserData };
      }
    }

    return { success: true, message: 'Tersimpan di cache lokal', member: cleanUserData };
  },

  async updateMember(idOrUser: string | Partial<User>, maybeUpdates?: Partial<User>): Promise<any> {
    clearSheetsCache('members');
    const mergedData: any =
      typeof idOrUser === 'string'
        ? { id: idOrUser, ...(maybeUpdates || {}) }
        : { ...(idOrUser || {}), ...(maybeUpdates || {}) };

    // Merge with existing member record so fields aren't wiped
    try {
      const stored = localStorage.getItem('mock_members');
      if (stored) {
        const list = JSON.parse(stored);
        if (Array.isArray(list)) {
          const existing = list.find(
            (m: any) =>
              (mergedData.id && String(m.id) === String(mergedData.id)) ||
              (mergedData.email && m.email && m.email.toLowerCase() === mergedData.email.toLowerCase())
          );
          if (existing) {
            return this.saveMember({ ...existing, ...mergedData });
          }
        }
      }
    } catch {}
    return this.saveMember(mergedData);
  },

  async deleteMember(id: string): Promise<any> {
    clearSheetsCache('members');
    const cleanId = String(id || '').trim();
    try {
      const dStr = localStorage.getItem('hw_deleted_member_ids');
      const deleted = dStr ? JSON.parse(dStr) : [];
      if (!deleted.includes(cleanId)) {
        deleted.push(cleanId);
        safeStorageSet('hw_deleted_member_ids', deleted);
      }
      const stored = localStorage.getItem('mock_members');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          safeStorageSet('mock_members', parsed.filter((m: any) => String(m.id) !== cleanId));
        }
      }
    } catch {}
    emitEvent('member_updated');

    if (IS_API_VALID) {
      try {
        return await this.post({ action: 'deleteMember', id: cleanId });
      } catch {}
    }
    return { success: true };
  },

  subscribeToMembers(callback: (members: User[]) => void): () => void {
    try {
      const cached = localStorage.getItem('mock_members');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          callback(sanitizeMemberList(ensureUniqueKtaNumbers(applyMemberListOverrides(parsed))));
        }
      }
    } catch {}

    this.getMembers(false).then(fresh => {
      if (fresh && fresh.length > 0) callback(fresh);
    }).catch(() => {});

    const handler = () => {
      try {
        const cached = localStorage.getItem('mock_members');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            callback(sanitizeMemberList(ensureUniqueKtaNumbers(applyMemberListOverrides(parsed))));
          }
        }
      } catch {}
    };

    if (typeof window !== 'undefined') window.addEventListener('member_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('member_updated', handler);
    };
  },

  subscribeToMember(memberId: string, callback: (member: User | null) => void): () => void {
    const cleanId = String(memberId || '').trim();
    const resolveFromCache = () => {
      try {
        const stored = localStorage.getItem('mock_members');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const match = parsed.find((m: any) => String(m.id) === cleanId || String(m.uid) === cleanId);
            if (match) {
              callback(applyMemberOverrides(match));
              return true;
            }
          }
        }
      } catch {}
      return false;
    };

    if (!resolveFromCache()) {
      this.getMembers(false)
        .then(list => {
          const match = list.find(m => String(m.id) === cleanId || String(m.uid) === cleanId);
          callback(match || null);
        })
        .catch(() => callback(null));
    }

    const handler = () => {
      resolveFromCache();
    };
    if (typeof window !== 'undefined') window.addEventListener('member_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('member_updated', handler);
    };
  },

  async requestUpgrade(userId: string, category: string, userObj?: any): Promise<any> {
    try {
      const members = await this.getMembers();
      let memberToUpdate: any = members.find(
        (m: any) =>
          (m.id && String(m.id) === String(userId)) ||
          (userObj?.email && m.email && String(m.email).trim().toLowerCase() === String(userObj.email).trim().toLowerCase())
      );

      if (!memberToUpdate && userObj) {
        memberToUpdate = { ...userObj, id: userId };
      }

      if (memberToUpdate) {
        const currentRequests = Array.isArray(memberToUpdate.upgradeRequests) ? [...memberToUpdate.upgradeRequests] : [];
        if (!currentRequests.includes(category)) {
          currentRequests.push(category);
        }
        await this.saveMember({
          ...memberToUpdate,
          ...(userObj || {}),
          id: memberToUpdate.id || userId,
          upgradeRequests: currentRequests
        });
      }

      if (IS_API_VALID) {
        await this.post({ action: 'requestUpgrade', userId, category }).catch(e => console.error('requestUpgrade API error:', e));
      }
      return { success: true, message: 'Permintaan upgrade berhasil dikirim!' };
    } catch (e: any) {
      console.error('requestUpgrade error:', e);
      return { success: false, message: e.message || 'Gagal mengajukan upgrade' };
    }
  },

  // --- KTA APPLICATIONS ---
  async getKTAApplications(forceRefresh = false): Promise<any[]> {
    const fetcher = async () => {
      let deletedKtaIds: string[] = [];
      try {
        const dStr = localStorage.getItem('hw_deleted_kta_ids');
        if (dStr) deletedKtaIds = JSON.parse(dStr).map(String);
      } catch {}

      const appMap = new Map<string, any>();

      const addKta = (k: any) => {
        if (!k) return;
        const name = (k.nama || k.namaLengkap || '').trim();
        if (!isValidMemberName(name)) return;
        const id = String(k.id || '').trim();
        if (id && deletedKtaIds.includes(id)) return;
        const key = id || (k.email ? `email:${String(k.email).toLowerCase().trim()}` : `name:${name.toLowerCase()}`);
        const prev = appMap.get(key) || {};
        appMap.set(key, { ...prev, ...k });
      };

      // 1. Local cache
      try {
        const stored = localStorage.getItem('kta_applications');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) parsed.forEach(addKta);
        }
      } catch {}

      // 2. Remote Spreadsheet
      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        const remote = await fetchSheetsApi('getKTAApplications', {}, 10000);
        let remoteList: any[] = [];
        if (Array.isArray(remote)) remoteList = remote;
        else if (remote && Array.isArray(remote.data)) remoteList = remote.data;
        else if (remote && Array.isArray(remote.applications)) remoteList = remote.applications;
        remoteList.forEach(addKta);
      }

      const apps = Array.from(appMap.values());

      // Ensure master & local members are represented
      let allMembers: User[] = [];
      try {
        const masterList = getMasterMembersList();
        const storedMembers = localStorage.getItem('mock_members');
        const localMembers = storedMembers ? JSON.parse(storedMembers) : [];
        const memberMap = new Map<string, User>();
        [...masterList, ...(Array.isArray(localMembers) ? localMembers : [])].forEach((m: any) => {
          if (!m) return;
          const key = (m.id || m.uid || m.email || '').toString().toLowerCase().trim();
          if (key) memberMap.set(key, m);
          else if (m.namaLengkap || m.nama) {
            memberMap.set(`${(m.namaLengkap || m.nama).toLowerCase().trim()}:::${(m.asalKwarda || m.asalDaerah || '').toLowerCase().trim()}`, m);
          }
        });
        allMembers = Array.from(memberMap.values());
      } catch {}

      const existingAppKeys = new Set<string>();
      apps.forEach((a: any) => {
        if (a.id) existingAppKeys.add(`id:${String(a.id).toLowerCase().trim()}`);
        if (a.userId) existingAppKeys.add(`id:${String(a.userId).toLowerCase().trim()}`);
        if (a.email && !a.email.startsWith('member_') && !a.email.startsWith('user_')) existingAppKeys.add(`email:${a.email.toLowerCase().trim()}`);
        if (a.ktaNumber && a.ktaNumber !== 'KTA-HW.JT.XXXX') existingAppKeys.add(`kta:${a.ktaNumber.trim()}`);
        if (a.nomorKTA && a.nomorKTA !== 'KTA-HW.JT.XXXX') existingAppKeys.add(`kta:${a.nomorKTA.trim()}`);
        const aName = (a.nama || a.namaLengkap || '').toLowerCase().trim();
        const aRegion = (a.asalDaerah || a.qabilah || '').toLowerCase().trim();
        if (aName && aRegion) existingAppKeys.add(`name_region:${aName}:::${aRegion}`);
      });

      allMembers.forEach((m: any) => {
        if (!m) return;
        const mName = (m.namaLengkap || m.nama || '').trim();
        if (!isValidMemberName(mName) || mName.toLowerCase() === 'anggota hw') return;
        const mId = m.id ? String(m.id).toLowerCase().trim() : '';
        const mEmail = m.email ? String(m.email).toLowerCase().trim() : '';
        const mKta = (m.ktaNumber || m.nomorKTA || '').trim();
        const mRegion = (m.asalKwarda || m.asalDaerah || m.qabilah || '').toLowerCase().trim();

        const isPresent =
          (mId && existingAppKeys.has(`id:${mId}`)) ||
          (mEmail && !mEmail.startsWith('member_') && !mEmail.startsWith('user_') && existingAppKeys.has(`email:${mEmail}`)) ||
          (mKta && mKta !== 'KTA-HW.JT.XXXX' && existingAppKeys.has(`kta:${mKta}`)) ||
          (mName && mRegion && existingAppKeys.has(`name_region:${mName.toLowerCase()}:::${mRegion}`));

        if (!isPresent) {
          const ktaId = m.id ? `kta-${m.id}` : `kta-user-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          if (deletedKtaIds.includes(ktaId)) return;
          const rawStatus = (m.status || '').toString().toLowerCase().trim();
          const rawKtaStatus = (m.statusKta || '').toString().toLowerCase().trim();
          const isPending = m.isVerified === false || rawStatus === 'pending' || rawStatus === 'menunggu' || rawKtaStatus === 'pending';
          const isRejected = rawStatus === 'rejected' || rawStatus === 'ditolak' || rawKtaStatus === 'rejected';
          const isApproved = !isPending && !isRejected && (m.isVerified === true || rawStatus === 'approved' || rawStatus === 'aktif');
          apps.push({
            id: ktaId,
            userId: m.id || ktaId,
            nama: mName,
            namaLengkap: mName,
            email: m.email || '',
            noWa: m.noHp || m.noWa || '',
            asalDaerah: m.asalKwarda || m.asalDaerah || '',
            qabilah: m.qabilah || '',
            tingkatan: m.golongan || m.tingkatan || 'Dewasa',
            tempatLahir: m.tempatLahir || '',
            tanggalLahir: m.tanggalLahir || '',
            jenisKelamin: m.jenisKelamin || 'L',
            alamat: m.alamat || '',
            nbm: m.nbm || '',
            photo: m.photo || '',
            status: isPending ? 'pending' : isRejected ? 'rejected' : 'approved',
            statusPembayaran: m.statusPembayaran || (isApproved ? 'Lunas' : 'Belum Bayar'),
            statusAktivasi: m.statusAktivasi || (isApproved ? 'Aktif' : 'Belum Aktif'),
            ktaNumber: mKta || '',
            nomorKTA: mKta || '',
            jenisKta: m.jenisKta || 'Digital',
            createdAt: m.createdAt || new Date().toISOString()
          });
        }
      });

      const normalizedApps = apps.map((a: any) => {
        const rawStatus = (a.status || '').toString().trim().toLowerCase();
        let normStatus: 'pending' | 'approved' | 'rejected' = 'pending';
        if (['approved', 'aktif', 'disetujui', 'sukses', 'terbit', 'active'].includes(rawStatus)) {
          normStatus = 'approved';
        } else if (['rejected', 'ditolak'].includes(rawStatus)) {
          normStatus = 'rejected';
        }
        return { ...a, status: normStatus };
      });

      const finalApps = ensureUniqueKtaNumbers(normalizedApps);
      safeStorageSet('kta_applications', finalApps);
      return finalApps;
    };

    if (forceRefresh) {
      clearSheetsCache('ktaApplications');
      return fetcher();
    }
    return cachedFetch('ktaApplications', fetcher, 20000);
  },

  subscribeToKTAApplications(callback: (apps: any[]) => void): () => void {
    try {
      const cached = localStorage.getItem('kta_applications');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          callback(ensureUniqueKtaNumbers(parsed));
        }
      }
    } catch {}

    this.getKTAApplications(false).then(fresh => {
      if (fresh && fresh.length > 0) callback(fresh);
    }).catch(() => {});

    const handler = () => {
      try {
        const cached = localStorage.getItem('kta_applications');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) callback(ensureUniqueKtaNumbers(parsed));
        }
      } catch {}
    };

    if (typeof window !== 'undefined') window.addEventListener('kta_applications_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('kta_applications_updated', handler);
    };
  },

  async saveKTAApplication(appData: any): Promise<any> {
    clearSheetsCache('kta');
    let ktaNum = appData.nomorKTA || appData.ktaNumber;
    let ktaInfo: any = null;
    if (ktaNum && isValidKtaNumberFormat(ktaNum)) {
      const parsed = parseKtaNumber(ktaNum);
      ktaInfo = {
        nomorKTA: ktaNum,
        ktaNumber: ktaNum,
        kodeProvinsi: parsed?.kodeProvinsi || '11',
        kodeKwarda: parsed?.kodeKwarda || getKwardaCode(appData.asalDaerah || appData.asalKwarda, appData.qabilah || appData.qabilahPtma),
        nomorUrut: parsed?.nomorUrut || 0
      };
    } else {
      ktaInfo = this.allocateKtaNumberLocal(appData.asalDaerah || appData.asalKwarda, appData.qabilah || appData.qabilahPtma, ktaNum);
    }

    const rawStatus = (appData.status || '').toString().toLowerCase().trim();
    const normalizedStatus: 'pending' | 'approved' | 'rejected' =
      rawStatus === 'approved' || rawStatus === 'aktif' || rawStatus === 'disetujui'
        ? 'approved'
        : rawStatus === 'rejected' || rawStatus === 'ditolak'
        ? 'rejected'
        : 'pending';

    const newApp = cleanData({
      ...appData,
      id: appData.id || `kta-${Date.now()}`,
      status: normalizedStatus,
      tanggalAjuan: appData.tanggalAjuan || new Date().toISOString(),
      ...(ktaInfo
        ? {
            nomorKTA: ktaInfo.nomorKTA,
            ktaNumber: ktaInfo.ktaNumber,
            kodeProvinsi: ktaInfo.kodeProvinsi,
            kodeKwarda: ktaInfo.kodeKwarda,
            nomorUrut: ktaInfo.nomorUrut
          }
        : {})
    });

    try {
      const list = JSON.parse(localStorage.getItem('kta_applications') || '[]');
      const arr = Array.isArray(list) ? list : [];
      const idx = arr.findIndex((x: any) => String(x.id) === String(newApp.id));
      if (idx >= 0) arr[idx] = { ...arr[idx], ...newApp };
      else arr.unshift(newApp);
      safeStorageSet('kta_applications', ensureUniqueKtaNumbers(arr));
    } catch {}

    emitEvent('kta_applications_updated');

    if (IS_API_VALID) {
      try {
        await this.post({ action: 'saveKTAApplication', ...newApp });
      } catch (e) {
        console.warn('Sheets saveKTAApplication warning:', e);
      }
    }

    return { success: true, application: newApp };
  },

  async applyKTA(ktaData: any): Promise<any> {
    clearSheetsCache('kta');
    const saved = await this.saveKTAApplication(ktaData);
    if (IS_API_VALID) {
      try {
        await this.post({ action: 'applyKTA', ...(saved.application || ktaData) });
      } catch (e) {
        console.warn('Sheets applyKTA warning:', e);
      }
    }
    return saved;
  },

  async resequenceAndSaveAllKTAs(): Promise<any[]> {
    try {
      const ktas = await this.getKTAApplications(true);
      const resequenced = ensureUniqueKtaNumbers(ktas);
      safeStorageSet('kta_applications', resequenced);

      try {
        const membersStored = localStorage.getItem('mock_members');
        if (membersStored) {
          const members = JSON.parse(membersStored);
          let memberUpdated = false;
          members.forEach((m: any) => {
            const matchedKta = resequenced.find(
              (k: any) =>
                (k.email && m.email && String(k.email).trim().toLowerCase() === String(m.email).trim().toLowerCase()) ||
                (k.userId && m.id && String(k.userId) === String(m.id))
            );
            if (matchedKta) {
              m.ktaNumber = matchedKta.ktaNumber;
              m.nomorKTA = matchedKta.nomorKTA;
              memberUpdated = true;
            }
          });
          if (memberUpdated) {
            safeStorageSet('mock_members', members);
            emitEvent('member_updated');
          }
        }
      } catch {}

      if (IS_API_VALID && resequenced.length > 0) {
        for (const k of resequenced.slice(0, 100)) {
          await this.post({ action: 'saveKTAApplication', ...k }).catch(() => {});
        }
      }

      emitEvent('kta_applications_updated');
      return resequenced;
    } catch (e) {
      console.warn('Error resequencing KTAs:', e);
      return [];
    }
  },

  async updateKTAStatus(
    id: string,
    status: 'approved' | 'rejected' | 'pending',
    param3?: string,
    param4?: string,
    appData?: any
  ): Promise<any> {
    clearSheetsCache('kta');
    clearSheetsCache('members');

    let remark = param4;
    let ktaNumber = param3;

    if (status === 'rejected') {
      remark = param3 || param4 || 'Pengajuan KTA ditolak';
      ktaNumber = undefined;
    } else if (status === 'approved') {
      const isKtaFormat =
        param3 &&
        (isValidKtaNumberFormat(param3) ||
          /^\d{2}\.\d{2}\.\d{4}$/.test(param3) ||
          param3.startsWith('KTA-') ||
          (typeof param3 === 'string' && param3.includes('.') && param3.split('.').length === 3));
      if (isKtaFormat) {
        ktaNumber = param3;
        remark = param4;
      } else if (param3 && !param4) {
        remark = param3;
        ktaNumber = undefined;
      }
    }

    const list = await this.getKTAApplications();
    const idx = list.findIndex((x: any) => String(x.id) === String(id));
    let targetApp = idx >= 0 ? { ...list[idx] } : appData ? { ...appData, id } : { id };

    if (status === 'approved' && (!ktaNumber || !isValidKtaNumberFormat(ktaNumber))) {
      const existingKta = targetApp.ktaNumber || targetApp.nomorKTA;
      if (existingKta && isValidKtaNumberFormat(existingKta)) {
        ktaNumber = existingKta;
      } else {
        const allocated = this.allocateKtaNumberLocal(
          targetApp.asalDaerah || targetApp.asalKwarda,
          targetApp.qabilah || targetApp.qabilahPtma
        );
        ktaNumber = allocated.ktaNumber;
      }
    }

    targetApp = {
      ...targetApp,
      status,
      ...(remark !== undefined ? { remark } : {}),
      ...(ktaNumber ? { ktaNumber, nomorKTA: ktaNumber } : {}),
      verifiedAt: status === 'approved' ? new Date().toISOString() : targetApp.verifiedAt,
      statusPembayaran: status === 'approved' ? 'Lunas' : targetApp.statusPembayaran,
      statusAktivasi: status === 'approved' ? 'Aktif' : targetApp.statusAktivasi,
      isVerified: status === 'approved'
    };

    if (idx >= 0) list[idx] = targetApp;
    else list.unshift(targetApp);
    safeStorageSet('kta_applications', ensureUniqueKtaNumbers(list));
    emitEvent('kta_applications_updated');

    // Sync member status in local cache & Sheets
    if (targetApp.userId || targetApp.email) {
      updateRegisteredApplicantStatus(targetApp.email || targetApp.userId, status, ktaNumber);
      const members = await this.getMembers();
      const matched = members.find(
        m =>
          (targetApp.userId && String(m.id) === String(targetApp.userId)) ||
          (targetApp.email && m.email && m.email.toLowerCase().trim() === String(targetApp.email).toLowerCase().trim())
      );
      if (matched) {
        await this.updateMember(matched.id, {
          isVerified: status === 'approved',
          status,
          statusPembayaran: status === 'approved' ? 'Lunas' : matched.statusPembayaran,
          statusAktivasi: status === 'approved' ? 'Aktif' : matched.statusAktivasi,
          ...(ktaNumber ? { ktaNumber, nomorKTA: ktaNumber } : {})
        });
      }
    }

    if (IS_API_VALID) {
      this.post({ action: 'updateKTAStatus', id, status, ktaNumber, remark }).catch(e =>
        console.warn('Background updateKTAStatus warning:', e)
      );
    }

    return { success: true, application: targetApp };
  },

  async bulkApproveKTA(applications: any[]): Promise<any> {
    clearSheetsCache('kta');
    clearSheetsCache('members');
    let approvedCount = 0;
    for (const app of applications || []) {
      await this.updateKTAStatus(app.id, 'approved', app.ktaNumber || app.nomorKTA, 'Disetujui massal oleh Admin', app);
      approvedCount++;
    }
    return { success: true, approvedCount };
  },

  async deleteKTAApplication(id: string): Promise<any> {
    clearSheetsCache('kta');
    const cleanId = String(id || '').trim();
    try {
      const dStr = localStorage.getItem('hw_deleted_kta_ids');
      const deleted = dStr ? JSON.parse(dStr) : [];
      if (!deleted.includes(cleanId)) {
        deleted.push(cleanId);
        safeStorageSet('hw_deleted_kta_ids', deleted);
      }
      const list = JSON.parse(localStorage.getItem('kta_applications') || '[]');
      if (Array.isArray(list)) {
        safeStorageSet('kta_applications', list.filter((x: any) => String(x.id) !== cleanId));
      }
    } catch {}
    emitEvent('kta_applications_updated');

    if (IS_API_VALID) {
      try {
        await this.post({ action: 'deleteKTAApplication', id: cleanId });
      } catch {}
    }
    return { success: true };
  },

  async deletePendingKtaApplications(): Promise<{ success: boolean; deletedCount: number }> {
    clearSheetsCache('kta');
    const list = await this.getKTAApplications();
    const pending = list.filter((k: any) => k.status === 'pending');
    for (const p of pending) {
      await this.deleteKTAApplication(p.id);
    }
    return { success: true, deletedCount: pending.length };
  },

  async syncApprovedKtasToMembers(): Promise<{
    success: boolean;
    addedCount: number;
    updatedCount: number;
    deletedPendingCount: number;
    message?: string;
    error?: string;
  }> {
    clearSheetsCache('kta');
    clearSheetsCache('members');
    const ktas = await this.getKTAApplications(true);
    const members = await this.getMembers(true);
    let addedCount = 0;
    let updatedCount = 0;

    for (const k of ktas) {
      if (k.status !== 'approved') continue;
      const m = members.find(
        x =>
          (k.userId && String(x.id) === String(k.userId)) ||
          (k.email && x.email && x.email.toLowerCase().trim() === String(k.email).toLowerCase().trim())
      );
      if (!m) {
        await this.saveMember({
          id: k.userId || `user-${k.id || Date.now()}`,
          namaLengkap: k.nama || 'Anggota HW',
          email: k.email || '',
          noHp: k.noWa || '',
          asalKwarda: k.asalDaerah || 'Jawa Tengah',
          qabilah: k.qabilah || '',
          tingkatan: k.tingkatan || 'Dewasa',
          golongan: k.tingkatan || 'Dewasa',
          role: k.role || 'anggota',
          roles: parseRolesField(k.roles, k.role || 'anggota'),
          ktaNumber: k.ktaNumber || k.nomorKTA || '',
          nomorKTA: k.ktaNumber || k.nomorKTA || '',
          photo: k.photo || '',
          isVerified: true,
          status: 'approved',
          statusPembayaran: 'Lunas',
          statusAktivasi: 'Aktif'
        });
        addedCount++;
      } else if (!m.isVerified || (k.ktaNumber && m.ktaNumber !== k.ktaNumber)) {
        await this.updateMember(m.id, {
          isVerified: true,
          status: 'approved',
          statusPembayaran: 'Lunas',
          statusAktivasi: 'Aktif',
          ktaNumber: k.ktaNumber || k.nomorKTA || m.ktaNumber,
          nomorKTA: k.ktaNumber || k.nomorKTA || m.nomorKTA
        });
        updatedCount++;
      }
    }

    if (IS_API_VALID) {
      this.post({ action: 'syncApprovedKtasToMembers' }).catch(() => {});
    }
    return { success: true, addedCount, updatedCount, deletedPendingCount: 0 };
  },

  // --- TRAINING APPLICATIONS ---
  async getTrainingApplications(forceRefresh = false): Promise<any[]> {
    const fetcher = async () => {
      let deletedIds: string[] = [];
      try {
        const dStr = localStorage.getItem('hw_deleted_training_ids');
        if (dStr) deletedIds = JSON.parse(dStr).map(String);
      } catch {}

      let localStored: any[] = [];
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) localStored = JSON.parse(stored);
        if (!Array.isArray(localStored)) localStored = [];
      } catch {
        localStored = [];
      }

      let combined: any[] = [...localStored];

      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        const remote = await fetchSheetsApi('getTrainingApplications', {}, 10000);
        let remoteList: any[] = [];
        if (Array.isArray(remote)) remoteList = remote;
        else if (remote && Array.isArray(remote.data)) remoteList = remote.data;
        else if (remote && Array.isArray(remote.applications)) remoteList = remote.applications;
        if (remoteList.length > 0) {
          combined = [...remoteList, ...localStored];
        }
      }

      if (combined.length === 0 && Array.isArray((INITIAL_SPREADSHEET_DATA as any).training) && (INITIAL_SPREADSHEET_DATA as any).training.length > 0) {
        combined = [...(INITIAL_SPREADSHEET_DATA as any).training];
      }

      combined = combined.filter(t => t && !deletedIds.includes(String(t.id)));
      const cleanTrainings = consolidateTrainingApplications(combined);
      safeStorageSet('training_applications', cleanTrainings);
      return cleanTrainings;
    };

    if (forceRefresh) {
      clearSheetsCache('trainingApplications');
      return fetcher();
    }
    return cachedFetch('trainingApplications', fetcher, 20000);
  },

  subscribeToTrainingApplications(callback: (apps: any[]) => void): () => void {
    try {
      const stored = localStorage.getItem('training_applications');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          callback(consolidateTrainingApplications(parsed));
        }
      }
    } catch {}

    this.getTrainingApplications(false).then(fresh => {
      if (fresh) callback(fresh);
    }).catch(() => {});

    const handler = () => {
      try {
        const stored = localStorage.getItem('training_applications');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) callback(consolidateTrainingApplications(parsed));
        }
      } catch {}
    };

    if (typeof window !== 'undefined') window.addEventListener('training_applications_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('training_applications_updated', handler);
    };
  },

  async createTrainingApplication(appData: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    let existingList: any[] = [];
    try {
      const stored = localStorage.getItem('training_applications') || '[]';
      existingList = JSON.parse(stored);
      if (!Array.isArray(existingList)) existingList = [];
    } catch {}

    const targetId = appData.id || `training-${Date.now()}`;
    const existingApp = existingList.find(
      x =>
        x &&
        (String(x.id) === String(targetId) ||
          (x.email &&
            appData.email &&
            x.email.toLowerCase() === appData.email.toLowerCase() &&
            normalizeTrainingKey(x.pelatihanAkanDiikuti) === normalizeTrainingKey(appData.pelatihanAkanDiikuti)))
    );

    const newApp = cleanData({
      ...existingApp,
      ...appData,
      id: targetId,
      status: (appData.status || existingApp?.status || 'pending').toString().toLowerCase().trim(),
      tanggalAjuan: appData.tanggalAjuan || existingApp?.tanggalAjuan || new Date().toISOString(),
      preTestScore: appData.preTestScore !== undefined ? appData.preTestScore : existingApp?.preTestScore,
      preTestData: appData.preTestData || existingApp?.preTestData || '',
      preTestSubmittedAt: appData.preTestSubmittedAt || existingApp?.preTestSubmittedAt || '',
      postTestScore: appData.postTestScore !== undefined ? appData.postTestScore : existingApp?.postTestScore,
      postTestData: appData.postTestData || existingApp?.postTestData || '',
      postTestSubmittedAt: appData.postTestSubmittedAt || existingApp?.postTestSubmittedAt || ''
    });

    const filtered = existingList.filter(x => x && String(x.id) !== String(newApp.id));
    filtered.unshift(newApp);
    safeStorageSet('training_applications', consolidateTrainingApplications(filtered));
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      this.post({ action: 'saveTrainingApplication', ...newApp }).catch(e =>
        console.warn('Sheets saveTrainingApplication warning:', e)
      );
    }

    return newApp;
  },

  async saveTrainingApplicationAndSyncMember(appData: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    const savedApp = await this.createTrainingApplication(appData);

    const userId = appData.userId;
    const email = appData.email;
    if (userId || email || appData.nama) {
      try {
        const members = await this.getMembers();
        const m = members.find(
          (x: any) =>
            (userId && String(x.id) === String(userId)) ||
            (email && String(x.email).toLowerCase().trim() === String(email).toLowerCase().trim()) ||
            (appData.nama && String(x.namaLengkap || (x as any).nama || '').toLowerCase().trim() === String(appData.nama).toLowerCase().trim())
        );

        const isApprovedOrLunas = appData.status === 'approved' || appData.statusPembayaran === 'Lunas';

        if (m) {
          const pelatihanList: string[] = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
          if (appData.pelatihanAkanDiikuti && !pelatihanList.includes(appData.pelatihanAkanDiikuti)) {
            pelatihanList.push(appData.pelatihanAkanDiikuti);
          }
          await this.saveMember({
            ...m,
            namaLengkap: appData.nama || m.namaLengkap,
            email: appData.email || m.email,
            noHp: appData.noWa || appData.noHp || m.noHp,
            nbm: appData.nbm || (m as any).nbm || m.ktaNumber || '',
            tempatLahir: appData.tempatLahir || (m as any).tempatLahir,
            tanggalLahir: appData.tanggalLahir || (m as any).tanggalLahir,
            jenisKelamin: appData.jenisKelamin || m.jenisKelamin,
            qabilah: appData.qabilah || m.qabilah,
            asalKwarda: appData.asalDaerah || m.asalKwarda,
            golongan: appData.golonganAnggota || m.golongan,
            pelatihan: pelatihanList,
            statusPembayaran: appData.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : m.statusPembayaran || 'Belum Bayar'),
            statusAktivasi: isApprovedOrLunas ? 'Aktif' : m.statusAktivasi || 'Belum Aktif',
            isVerified: isApprovedOrLunas ? true : m.isVerified
          });
        } else if (appData.nama && appData.nama.trim()) {
          await this.saveMember({
            id: userId || `user-manual-${Date.now()}`,
            namaLengkap: appData.nama.trim(),
            email: appData.email || '',
            noHp: appData.noWa || appData.noHp || '',
            nbm: appData.nbm || '',
            tempatLahir: appData.tempatLahir || '',
            tanggalLahir: appData.tanggalLahir || '',
            jenisKelamin: appData.jenisKelamin || 'L',
            qabilah: appData.qabilah || '',
            asalKwarda: appData.asalDaerah || '',
            golongan: appData.golonganAnggota || 'Pengenal',
            pelatihan: appData.pelatihanAkanDiikuti ? [appData.pelatihanAkanDiikuti] : [],
            statusPembayaran: appData.statusPembayaran || (isApprovedOrLunas ? 'Lunas' : 'Belum Bayar'),
            statusAktivasi: isApprovedOrLunas ? 'Aktif' : 'Belum Aktif',
            isVerified: isApprovedOrLunas,
            statusKTA: 'Diproses',
            createdAt: new Date().toISOString()
          });
        }
      } catch (err) {
        console.error('Error syncing member in saveTrainingApplicationAndSyncMember:', err);
      }
    }
    return { success: true, application: savedApp };
  },

  async applyTraining(trainingData: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    const existingApps = await this.getTrainingApplications();
    const duplicate = existingApps.find((item: any) => {
      if (item.status === 'rejected' || item.status === 'deleted') return false;
      const samePelatihan =
        item.pelatihanAkanDiikuti &&
        String(item.pelatihanAkanDiikuti).toLowerCase().trim() === String(trainingData.pelatihanAkanDiikuti || '').toLowerCase().trim();
      if (!samePelatihan) return false;

      const itemUserId = String(item.userId || '');
      const dataUserId = String(trainingData.userId || '');
      const isUserMatch =
        dataUserId && itemUserId && dataUserId === itemUserId && !dataUserId.startsWith('guest-') && !itemUserId.startsWith('guest-');

      const itemEmail = String(item.email || '').trim().toLowerCase();
      const dataEmail = String(trainingData.email || '').trim().toLowerCase();
      const isEmailMatch = dataEmail && itemEmail && dataEmail !== '-' && itemEmail !== '-' && dataEmail === itemEmail;

      const itemWa = String(item.noWa || item.noHp || '').trim();
      const dataWa = String(trainingData.noWa || trainingData.noHp || '').trim();
      const isWaMatch = dataWa && itemWa && dataWa !== '-' && itemWa !== '-' && dataWa === itemWa;

      return !!(isUserMatch || isEmailMatch || isWaMatch);
    });

    if (duplicate) {
      throw new Error('Anda sudah mendaftar di pelatihan ini dan statusnya masih aktif/proses.');
    }

    const savedApp = await this.createTrainingApplication(trainingData);
    if (IS_API_VALID) {
      this.post({ action: 'applyTraining', ...savedApp }).catch(e => console.warn('applyTraining API warning:', e));
    }
    return { success: true, application: savedApp };
  },

  async deleteTrainingApplication(id: string): Promise<boolean> {
    clearSheetsCache('trainingApplications');
    const cleanId = String(id || '').trim();
    try {
      const dStr = localStorage.getItem('hw_deleted_training_ids');
      const deleted = dStr ? JSON.parse(dStr) : [];
      if (!deleted.includes(cleanId)) {
        deleted.push(cleanId);
        safeStorageSet('hw_deleted_training_ids', deleted);
      }
      const list = JSON.parse(localStorage.getItem('training_applications') || '[]');
      if (Array.isArray(list)) {
        safeStorageSet('training_applications', list.filter((t: any) => String(t.id) !== cleanId));
      }
    } catch {}
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      this.post({ action: 'deleteTrainingApplication', id: cleanId }).catch(() => {});
    }
    return true;
  },

  async updateTrainingStatus(
    id: string,
    status: 'approved' | 'rejected' | 'pending' | 'deleted',
    param3?: string,
    param4?: string
  ): Promise<any> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    const remark = param3 || param4;

    if (status === 'deleted') {
      await this.deleteTrainingApplication(id);
      return { success: true };
    }

    const list = await this.getTrainingApplications();
    const idx = list.findIndex((t: any) => String(t.id) === String(id));
    let updated: any = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], status, ...(remark !== undefined ? { remark } : {}) };
      updated = list[idx];
      safeStorageSet('training_applications', list);
    }
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      this.post({ action: 'updateTrainingStatus', id, status, remark }).catch(e =>
        console.warn('Background updateTrainingStatus warning:', e)
      );
    }

    if (status === 'approved' && updated) {
      try {
        const members = await this.getMembers();
        const m = members.find(
          (x: any) =>
            (updated.userId && String(x.id) === String(updated.userId)) ||
            (updated.email && String(x.email).toLowerCase().trim() === String(updated.email).toLowerCase().trim()) ||
            (updated.nama && String(x.namaLengkap || x.nama || '').toLowerCase().trim() === String(updated.nama).toLowerCase().trim())
        );
        if (m) {
          const pelatihanList: string[] = Array.isArray(m.pelatihan) ? [...m.pelatihan] : [];
          if (updated.pelatihanAkanDiikuti && !pelatihanList.includes(updated.pelatihanAkanDiikuti)) {
            pelatihanList.push(updated.pelatihanAkanDiikuti);
          }
          const roleName = updated.pelatihanAkanDiikuti ? updated.pelatihanAkanDiikuti.toLowerCase().replace(/\s+/g, '') : '';
          const roles: string[] = Array.isArray(m.roles) ? [...m.roles] : [m.role || 'umum'];
          if (roleName && !roles.includes(roleName)) roles.push(roleName);

          await this.saveMember({
            ...m,
            isVerified: true,
            statusAktivasi: 'Aktif',
            statusPembayaran: 'Lunas',
            roles,
            pelatihan: pelatihanList
          });
        }
      } catch (err) {
        console.error('Error updating member on training approval:', err);
      }
    }

    return { success: true, application: updated };
  },

  async bulkSetAllTrainingParticipantsToActivity(activityData?: any): Promise<{ success: boolean; count: number }> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    const list = await this.getTrainingApplications();
    const updatedList = list.map(app => {
      const migrated = migrateParticipantToJayaMelati1Solo(app);
      if (activityData) {
        return {
          ...migrated,
          pelatihanAkanDiikuti: activityData.namaKegiatan || activityData.jenisPelatihan || migrated.pelatihanAkanDiikuti,
          lokasiPelatihan: activityData.lokasi || activityData.lokasiPelatihan || migrated.lokasiPelatihan,
          tanggalPelatihan: activityData.tanggal || activityData.tanggalPelatihan || migrated.tanggalPelatihan
        };
      }
      return migrated;
    });
    safeStorageSet('training_applications', consolidateTrainingApplications(updatedList));
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      Promise.allSettled(updatedList.slice(0, 80).map(item => this.post({ action: 'saveTrainingApplication', ...item }))).catch(() => {});
    }
    return { success: true, count: updatedList.length };
  },

  async bulkSetAllTrainingParticipantsToJayaMelati1Solo(): Promise<{ success: boolean; count: number }> {
    return this.bulkSetAllTrainingParticipantsToActivity();
  },

  async restoreSolo70TrainingParticipants(): Promise<{ success: boolean; count: number }> {
    clearSheetsCache('trainingApplications');
    clearSheetsCache('members');
    try {
      localStorage.removeItem('hw_deleted_training_ids');
    } catch {}
    const solo70 = ((INITIAL_SPREADSHEET_DATA as any).training || []).map((t: any, idx: number) => ({
      ...t,
      id: t.id || `train-jm1-solo-${idx + 1}`
    }));
    safeStorageSet('training_applications', solo70);
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      Promise.allSettled(solo70.slice(0, 80).map((item: any) => this.post({ action: 'saveTrainingApplication', ...item }))).catch(() => {});
    }
    return { success: true, count: solo70.length };
  },

  async clearPostTestScoresForTraining(targetActivityId: string = 'all'): Promise<{ success: boolean; count: number }> {
    clearSheetsCache('trainingApplications');
    let localStored: any[] = [];
    try {
      localStored = JSON.parse(localStorage.getItem('training_applications') || '[]');
      if (!Array.isArray(localStored)) localStored = [];
    } catch {}

    let modifiedCount = 0;
    const updatedList = localStored.map((app: any) => {
      if (!app) return app;
      const appActId = app.activityId || '';
      const appKegiatan = (app.namaKegiatan || app.pelatihanAkanDiikuti || '').toLowerCase();
      const isTarget =
        targetActivityId === 'all' ||
        !targetActivityId ||
        appActId === targetActivityId ||
        appKegiatan.includes('solo') ||
        appKegiatan.includes('jaya melati 1 solo') ||
        String(app.id || '').startsWith('train-jm1-solo') ||
        app.postTestScore !== undefined ||
        app.postTestData;

      if (isTarget) {
        modifiedCount++;
        const copy = { ...app };
        delete copy.postTestScore;
        delete copy.postTestData;
        delete copy.postTestSubmittedAt;
        delete copy.posttestscore;
        delete copy.posttestdata;
        delete copy.posttestsubmittedat;
        delete copy.post_test_score;
        delete copy.post_test_data;
        delete copy.post_test_submitted_at;
        copy.statusKelulusan = 'Proses Pelatihan';
        copy.nilai = '';
        copy.remark = 'Sedang mengikuti proses pelatihan Jaya Melati 1 Kwarda HW Solo.';
        return copy;
      }
      return app;
    });

    safeStorageSet('training_applications', consolidateTrainingApplications(updatedList));
    try {
      localStorage.removeItem('offline_post_test_submissions');
      localStorage.removeItem('post_test_submissions');
    } catch {}
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      Promise.allSettled(
        updatedList.filter(a => a && a.id).slice(0, 80).map(item => this.post({ action: 'saveTrainingApplication', ...item }))
      ).catch(() => {});
    }

    return { success: true, count: modifiedCount || updatedList.length };
  },

  async updateAttendance(id: string | number, kehadiranStr: string, extraAppInfo?: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    const appId = String(id || '').trim();
    const list = await this.getTrainingApplications();

    let foundIdx = list.findIndex(t => String(t.id) === appId);
    if (foundIdx === -1 && extraAppInfo) {
      foundIdx = list.findIndex(t => isSameTrainingParticipant(t, extraAppInfo));
    }

    let updated: any = null;
    if (foundIdx >= 0) {
      list[foundIdx] = { ...list[foundIdx], kehadiran: kehadiranStr };
      updated = list[foundIdx];
    } else if (extraAppInfo) {
      updated = cleanData({ ...extraAppInfo, id: appId || `training-${Date.now()}`, kehadiran: kehadiranStr });
      list.unshift(updated);
    }

    safeStorageSet('training_applications', consolidateTrainingApplications(list));
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      this.post({ action: 'updateAttendance', id: updated?.id || appId, kehadiran: kehadiranStr }).catch(() => {});
    }

    return { success: true, application: updated };
  },

  async updateAssignmentGrade(
    id: string | number,
    tugasStr?: string,
    nilaiStr?: string,
    remarkStr?: string,
    statusKelulusanStr?: string
  ): Promise<any> {
    clearSheetsCache('trainingApplications');
    const appId = String(id || '').trim();
    const updates: any = {};
    if (tugasStr !== undefined) updates.tugas = tugasStr;
    if (nilaiStr !== undefined) updates.nilai = nilaiStr;
    if (remarkStr !== undefined) updates.remark = remarkStr;
    if (statusKelulusanStr !== undefined) updates.statusKelulusan = statusKelulusanStr;

    const list = await this.getTrainingApplications();
    const idx = list.findIndex(t => String(t.id) === appId);
    let updated: any = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updates };
      updated = list[idx];
      safeStorageSet('training_applications', list);
    }
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      this.post({
        action: 'updateAssignmentGrade',
        id: appId,
        tugas: tugasStr,
        nilai: nilaiStr,
        remark: remarkStr,
        statusKelulusan: statusKelulusanStr
      }).catch(() => {});
    }

    return { success: true, application: updated };
  },

  async submitAssignment(id: string, tugas: string): Promise<any> {
    return this.updateAssignmentGrade(id, tugas, undefined);
  },

  async submitTestSubmission(id: string, submission: any, extraParticipantInfo?: any): Promise<any> {
    clearSheetsCache('trainingApplications');
    const appId = String(id || '').trim();
    const testType = submission?.testType === 'posttest' ? 'posttest' : 'pretest';
    const score = Number(submission?.score ?? 0);
    const serializedData = typeof submission === 'string' ? submission : JSON.stringify(submission);
    const submittedAt = submission?.submittedAt || new Date().toISOString();

    const list = await this.getTrainingApplications();
    let idx = list.findIndex(t => String(t.id) === appId);
    if (idx === -1 && extraParticipantInfo) {
      idx = list.findIndex(t => isSameTrainingParticipant(t, extraParticipantInfo));
    }

    const testFields =
      testType === 'pretest'
        ? { preTestScore: score, preTestData: serializedData, preTestSubmittedAt: submittedAt }
        : { postTestScore: score, postTestData: serializedData, postTestSubmittedAt: submittedAt };

    let updated: any = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...testFields };
      updated = list[idx];
    } else {
      updated = cleanData({
        ...(extraParticipantInfo || {}),
        id: appId || `training-${Date.now()}`,
        nama: extraParticipantInfo?.nama || 'Peserta Pelatihan',
        email: extraParticipantInfo?.email || '',
        status: extraParticipantInfo?.status || 'approved',
        ...testFields
      });
      list.unshift(updated);
    }

    safeStorageSet('training_applications', consolidateTrainingApplications(list));
    emitEvent('training_applications_updated');

    if (IS_API_VALID) {
      this.post({
        action: 'submitTestSubmission',
        id: updated.id,
        testType,
        score,
        data: serializedData,
        submittedAt
      }).catch(() => {});
    }

    return { success: true, application: updated };
  },

  async updateGrade(
    id: string,
    nilaiOrObj: any,
    statusKelulusanArg?: string,
    remarkArg?: string
  ): Promise<any> {
    const isObj = nilaiOrObj && typeof nilaiOrObj === 'object';
    const gradeStr = isObj ? nilaiOrObj.grade ?? nilaiOrObj.nilai ?? '' : String(nilaiOrObj ?? '');
    const remarkStr = isObj ? nilaiOrObj.remark : remarkArg;
    const statusKelulusanStr = isObj ? nilaiOrObj.statusKelulusan : statusKelulusanArg;

    if (IS_API_VALID) {
      this.post({
        action: 'updateGrade',
        id,
        nilai: gradeStr,
        remark: remarkStr,
        statusKelulusan: statusKelulusanStr
      }).catch(() => {});
    }

    return this.updateAssignmentGrade(id, undefined, gradeStr, remarkStr, statusKelulusanStr);
  },

  async updateTrainingSchedule(
    id: string,
    lokasiPelatihan: string,
    tanggalPelatihan: string,
    pelatihanAkanDiikuti?: string
  ): Promise<any> {
    if (IS_API_VALID) {
      this.post({ action: 'updateTrainingSchedule', id, lokasiPelatihan, tanggalPelatihan, pelatihanAkanDiikuti }).catch(() => {});
    }
    const payload: any = { id, lokasiPelatihan, tanggalPelatihan };
    if (pelatihanAkanDiikuti) payload.pelatihanAkanDiikuti = pelatihanAkanDiikuti;
    await this.createTrainingApplication(payload);
    return { success: true };
  },

  // --- CONTENTS / PLAYLIST / GALERI ---
  subscribeToContents(callback: (contents: Content[]) => void): () => void {
    this.getContents().then(callback).catch(() => callback([]));
    const handler = () => {
      try {
        const stored = localStorage.getItem('contents');
        if (stored) callback(JSON.parse(stored));
      } catch {}
    };
    if (typeof window !== 'undefined') window.addEventListener('contents_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('contents_updated', handler);
    };
  },

  async getContents(section?: string): Promise<Content[]> {
    const isSectionMatch = (cSec: string | undefined, targetSec: string) => {
      const c = (cSec || '').trim().toLowerCase();
      const t = (targetSec || '').trim().toLowerCase();
      if (t === 'galeri' || t === 'video' || t === 'gallery') {
        return ['galeri', 'video', 'videos', 'galeri_video', 'galeri-video', 'gallery', 'youtube', 'media'].includes(c);
      }
      if (t === 'playlist' || t === 'lagu' || t === 'musik' || t === 'audio') {
        return ['playlist', 'lagu', 'musik', 'audio', 'songs', 'mars', 'song', 'music'].includes(c);
      }
      return c === t;
    };

    let deletedIds: string[] = [];
    try {
      const rawSettings = localStorage.getItem('hw_settings');
      if (rawSettings) {
        const p = JSON.parse(rawSettings);
        if (Array.isArray(p.deletedContentIds)) {
          deletedIds = p.deletedContentIds.map((x: any) => String(x));
        }
      }
    } catch {}

    const contentMap = new Map<string, Content>();
    const mockContents = this.getMockContents();
    mockContents.forEach((m: any) => {
      if (!m || m.section === 'playlist') return;
      if (m.id && deletedIds.includes(String(m.id))) return;
      const key = (m.id || `${m.section}-${m.field2 || m.judul || m.field1 || ''}`).toString().trim().toLowerCase();
      if (key) contentMap.set(key, m);
    });

    const mergeList = (arr: any[], defaultSection?: string) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((c: any) => {
        if (!c) return;
        if (c.id && deletedIds.includes(String(c.id))) return;
        const item = defaultSection ? { ...c, section: c.section || defaultSection } : c;
        const titleKey = (item.field2 || item.judul || item.title || '').toString().trim().toLowerCase();
        const idKey = (item.id || '').toString().trim().toLowerCase();
        let existingKey = '';
        if (idKey && contentMap.has(idKey)) existingKey = idKey;
        else {
          for (const [k, v] of contentMap.entries()) {
            const vTitle = (v.field2 || (v as any).judul || (v as any).title || '').toString().trim().toLowerCase();
            if (item.section === v.section && titleKey && titleKey === vTitle) {
              existingKey = k;
              break;
            }
          }
        }
        if (existingKey) contentMap.set(existingKey, { ...contentMap.get(existingKey), ...item });
        else contentMap.set(idKey || `content-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, item);
      });
    };

    // Local caches
    try {
      mergeList(JSON.parse(localStorage.getItem('contents') || '[]'));
    } catch {}
    try {
      mergeList(JSON.parse(localStorage.getItem('hw_playlist') || localStorage.getItem('playlist') || '[]'), 'playlist');
    } catch {}
    try {
      mergeList(JSON.parse(localStorage.getItem('hw_galeri') || localStorage.getItem('galeri') || '[]'), 'galeri');
    } catch {}

    // Remote Google Spreadsheet
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const [remoteContents, remotePlaylist] = await Promise.all([
        fetchSheetsApi('getContents', section ? { section } : {}, 8000),
        !section || section === 'playlist' ? fetchSheetsApi('getPlaylist', {}, 8000) : Promise.resolve(null)
      ]);
      const apiContents: Content[] = Array.isArray(remoteContents)
        ? remoteContents
        : remoteContents?.contents || [];
      mergeList(apiContents);
      if (Array.isArray(remotePlaylist)) {
        mergeList(remotePlaylist, 'playlist');
      }
    }

    let contents = Array.from(contentMap.values());
    if (deletedIds.length > 0) {
      contents = contents.filter(c => c && c.id && !deletedIds.includes(String(c.id)));
    }
    safeStorageSet('contents', contents);

    return section ? contents.filter((c: any) => isSectionMatch(c.section, section)) : contents;
  },

  async getGalleryVideos(): Promise<any[]> {
    const isVideoSection = (s: string | undefined) => {
      const clean = (s || '').trim().toLowerCase();
      return ['galeri', 'video', 'videos', 'galeri_video', 'galeri-video', 'gallery', 'youtube', 'media'].includes(clean);
    };

    const videoMap = new Map<string, any>();

    try {
      const allContents = await this.getContents();
      allContents.forEach((c: any) => {
        if (!c) return;
        const meta = resolveVideoMetadata(c);
        if (isVideoSection(c.section) || meta.videoId || (meta.url && (meta.url.includes('youtube.com') || meta.url.includes('youtu.be')))) {
          const key = meta.videoId || meta.url || c.id;
          if (key) {
            videoMap.set(key, {
              id: c.id || (meta.videoId ? `video-${meta.videoId}` : `video-${key}`),
              section: 'galeri',
              field1: meta.url,
              field2: meta.title,
              field3: meta.category,
              field4: meta.date || '',
              field5: meta.description || '',
              videoId: meta.videoId,
              title: meta.title,
              url: meta.url,
              category: meta.category,
              description: meta.description,
              date: meta.date || '',
              source: 'galeri'
            });
          }
        }
      });
    } catch {}

    try {
      const galStored = localStorage.getItem('hw_galeri') || localStorage.getItem('galeri');
      if (galStored) {
        const parsedGal = JSON.parse(galStored);
        if (Array.isArray(parsedGal)) {
          parsedGal.forEach((c: any) => {
            if (!c) return;
            const meta = resolveVideoMetadata(c);
            const key = meta.videoId || meta.url || c.id;
            if (key) {
              videoMap.set(key, {
                id: c.id || (meta.videoId ? `video-${meta.videoId}` : `video-${key}`),
                section: 'galeri',
                field1: meta.url,
                field2: meta.title,
                field3: meta.category,
                field4: meta.date || '',
                field5: meta.description || '',
                videoId: meta.videoId,
                title: meta.title,
                url: meta.url,
                category: meta.category,
                description: meta.description,
                date: meta.date || '',
                source: 'galeri'
              });
            }
          });
        }
      }
    } catch {}

    try {
      const activities = await this.getActivities();
      activities.forEach((act: any) => {
        if (!act) return;
        const meta = resolveVideoMetadata(act);
        if (meta.videoId && !videoMap.has(meta.videoId)) {
          videoMap.set(meta.videoId, {
            id: `act-vid-${act.id || meta.videoId}`,
            section: 'galeri',
            field1: meta.url,
            field2: act.namaKegiatan || act.judul || act.nama || meta.title || 'Dokumentasi Kegiatan HW',
            field3: act.kategori || meta.category || 'Kegiatan HW',
            field4: act.tanggal || meta.date || '',
            field5: act.deskripsi || meta.description || '',
            videoId: meta.videoId,
            title: act.namaKegiatan || act.judul || act.nama || meta.title || 'Dokumentasi Kegiatan HW',
            url: meta.url,
            category: act.kategori || meta.category || 'Kegiatan HW',
            description: act.deskripsi || meta.description || '',
            date: act.tanggal || meta.date || '',
            source: 'kegiatan'
          });
        }
      });
    } catch {}

    let deletedIds: string[] = [];
    try {
      const rawSettings = localStorage.getItem('hw_settings');
      if (rawSettings) {
        const p = JSON.parse(rawSettings);
        if (Array.isArray(p.deletedContentIds)) deletedIds = p.deletedContentIds.map((x: any) => String(x));
      }
    } catch {}

    return Array.from(videoMap.values()).filter(v => {
      const vId = (v.videoId || '').trim();
      const id = String(v.id || '').trim();
      if (deletedIds.includes(id) || (vId && deletedIds.includes(`video-${vId}`))) return false;
      return Boolean(vId || v.url);
    });
  },

  async saveContent(content: any): Promise<any> {
    clearSheetsCache('contents');
    clearSheetsCache('playlist');
    clearSheetsCache('galeri');
    updateApiUrlFromStorage();

    const sec = (content.section || '').trim().toLowerCase();
    const isPlaylist = ['playlist', 'lagu', 'musik', 'audio', 'songs', 'mars', 'song', 'music'].includes(sec);
    const isGallery = ['galeri', 'video', 'videos', 'gallery', 'youtube', 'media'].includes(sec);

    let f1 = (content.field1 || content.audioUrl || content.videoUrl || content.url || '').toString().trim();
    let f2 = (content.field2 || content.judul || content.title || content.nama || '').toString().trim();
    const f3 = (content.field3 || content.pencipta || content.creator || content.category || content.kategori || '').toString().trim();
    const f4 = (content.field4 || content.date || content.tanggal || '').toString().trim();
    const f5 = (content.field5 || content.lyrics || content.lirik || content.description || content.deskripsi || '').toString().trim();

    const isUrl1 = f1.startsWith('http') || f1.includes('youtube.com') || f1.includes('youtu.be') || f1.endsWith('.mp3');
    const isUrl2 = f2.startsWith('http') || f2.includes('youtube.com') || f2.includes('youtu.be') || f2.endsWith('.mp3');
    if (!isUrl1 && isUrl2) {
      const temp = f1;
      f1 = f2;
      f2 = temp;
    }

    const normalized: any = cleanData({
      ...content,
      id: content.id || (isPlaylist ? `playlist-${Date.now()}` : isGallery ? `galeri-${Date.now()}` : `content-${Date.now()}`),
      section: content.section || (isPlaylist ? 'playlist' : isGallery ? 'galeri' : 'konten'),
      field1: f1,
      field2: f2,
      field3: f3,
      field4: f4,
      field5: f5,
      judul: f2,
      title: f2
    });

    if (isPlaylist) {
      const vokalisVal = (content as any).vokalis || (content as any).vocalist || (content as any).penyanyi || f4 || 'Paduan Suara HW';
      normalized.field4 = vokalisVal;
      normalized.vokalis = vokalisVal;
      normalized.vocalist = vokalisVal;
      normalized.audioUrl = f1;
      normalized.audiourl = f1;
      normalized.pencipta = f3 || 'Pandu Hizbul Wathan';
      normalized.creator = f3 || 'Pandu Hizbul Wathan';
      normalized.lirik = f5;
      normalized.lyrics = f5;

      try {
        let parsedPl = JSON.parse(localStorage.getItem('hw_playlist') || '[]');
        if (!Array.isArray(parsedPl)) parsedPl = [];
        const pIdx = parsedPl.findIndex(
          (c: any) =>
            String(c.id) === String(normalized.id) ||
            (c.field2 || c.judul || '').trim().toLowerCase() === normalized.field2.toLowerCase()
        );
        if (pIdx >= 0) parsedPl[pIdx] = { ...parsedPl[pIdx], ...normalized };
        else parsedPl.unshift(normalized);
        safeStorageSet('hw_playlist', parsedPl);
        safeStorageSet('playlist', parsedPl);
      } catch {}
    }

    if (isGallery) {
      normalized.videoUrl = f1;
      normalized.url = f1;
      normalized.category = f3 || 'Galeri HW';
      normalized.kategori = f3 || 'Galeri HW';
      normalized.description = f5;
      normalized.deskripsi = f5;
      const vId = extractYoutubeId(f1) || extractYoutubeId(f2);
      if (vId) normalized.videoId = vId;

      try {
        let parsedGal = JSON.parse(localStorage.getItem('hw_galeri') || '[]');
        if (!Array.isArray(parsedGal)) parsedGal = [];
        const gIdx = parsedGal.findIndex(
          (c: any) =>
            String(c.id) === String(normalized.id) ||
            (c.field1 || c.url || '').trim().toLowerCase() === (normalized.field1 || normalized.url || '').trim().toLowerCase()
        );
        if (gIdx >= 0) parsedGal[gIdx] = { ...parsedGal[gIdx], ...normalized };
        else parsedGal.unshift(normalized);
        safeStorageSet('hw_galeri', parsedGal);
        safeStorageSet('galeri', parsedGal);
      } catch {}
    }

    try {
      const rawSettings = localStorage.getItem('hw_settings');
      if (rawSettings) {
        const p = JSON.parse(rawSettings);
        if (Array.isArray(p.deletedContentIds) && p.deletedContentIds.includes(String(normalized.id))) {
          p.deletedContentIds = p.deletedContentIds.filter((x: any) => String(x) !== String(normalized.id));
          safeStorageSet('hw_settings', p);
        }
      }
    } catch {}

    try {
      let parsed = JSON.parse(localStorage.getItem('contents') || '[]');
      if (!Array.isArray(parsed)) parsed = [];
      const idx = parsed.findIndex(
        (c: any) =>
          c.id === normalized.id ||
          (c.section === normalized.section && (c.field2 || c.judul || '').trim().toLowerCase() === normalized.field2.toLowerCase())
      );
      if (idx >= 0) parsed[idx] = { ...parsed[idx], ...normalized };
      else parsed.push(normalized);
      safeStorageSet('contents', parsed);
    } catch {}

    emitEvent('contents_updated');

    let spreadsheetSynced = false;
    if (IS_API_VALID) {
      try {
        const promises: Promise<any>[] = [this.post({ action: 'saveContent', ...normalized })];
        if (isPlaylist) promises.push(this.post({ action: 'savePlaylistItem', ...normalized }));
        if (isGallery) promises.push(this.post({ action: 'saveGaleriItem', ...normalized }));
        const results = await Promise.allSettled(promises);
        spreadsheetSynced = results.some(r => r.status === 'fulfilled');
      } catch (err) {
        console.warn('[SHEETS] saveContent warning:', err);
      }
    }

    return { success: true, content: normalized, spreadsheetSynced };
  },

  async savePlaylistItem(item: any): Promise<any> {
    return this.saveContent({ ...item, section: 'playlist', type: 'list' });
  },

  async saveGaleriItem(item: any): Promise<any> {
    return this.saveContent({ ...item, section: 'galeri', type: 'list' });
  },

  async deletePlaylistItem(id: string): Promise<any> {
    return this.deleteContent(id);
  },

  async deleteGaleriItem(id: string): Promise<any> {
    return this.deleteContent(id);
  },

  async deleteContent(id: string): Promise<any> {
    clearSheetsCache('contents');
    clearSheetsCache('playlist');
    clearSheetsCache('galeri');
    const cleanId = String(id || '').trim();

    ['hw_playlist', 'playlist', 'hw_galeri', 'galeri', 'contents'].forEach(key => {
      try {
        const stored = localStorage.getItem(key);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            safeStorageSet(key, parsed.filter((x: any) => String(x.id) !== cleanId));
          }
        }
      } catch {}
    });

    try {
      const rawSettings = localStorage.getItem('hw_settings');
      const p = rawSettings ? JSON.parse(rawSettings) : {};
      const deleted = Array.isArray(p.deletedContentIds) ? p.deletedContentIds : [];
      if (!deleted.includes(cleanId)) {
        deleted.push(cleanId);
        p.deletedContentIds = deleted;
        safeStorageSet('hw_settings', p);
      }
    } catch {}

    emitEvent('contents_updated');

    if (IS_API_VALID) {
      Promise.allSettled([
        this.post({ action: 'deletePlaylistItem', id: cleanId }),
        this.post({ action: 'deleteGaleriItem', id: cleanId }),
        this.post({ action: 'deleteContent', id: cleanId })
      ]).catch(() => {});
    }

    return { success: true };
  },

  // --- SETTINGS ---
  async getSettings(): Promise<any> {
    const safeParse = (val: any, fallback: any) => {
      if (!val) return fallback;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
          try {
            return JSON.parse(trimmed);
          } catch {}
        }
        if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
          try {
            return JSON.parse(trimmed);
          } catch {}
        }
        if (trimmed.includes(',')) return trimmed.split(',').map((x: string) => x.trim()).filter(Boolean);
        if (trimmed === '') return fallback;
        return [trimmed];
      }
      if (Array.isArray(val) || typeof val === 'object') return val;
      return fallback;
    };

    let localParsed: any = null;
    try {
      const localSettle = localStorage.getItem('hw_settings');
      if (localSettle) localParsed = JSON.parse(localSettle);
    } catch {}

    let remoteSettings: any = null;
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const apiRes = await fetchSheetsApi('getSettings', {}, 8000);
      if (apiRes && typeof apiRes === 'object') {
        remoteSettings = apiRes;
      }
    }

    const parsed = {
      appName: 'HW App',
      orgName: 'HW Org',
      waConfirmation: '628',
      lastBackup: '-',
      ktaTemplateFront: DEFAULT_LOCAL_KTA_FRONT,
      ktaTemplateBack: DEFAULT_LOCAL_KTA_BACK,
      ktaKetuaNama: 'TAUFIQ',
      ktaKetuaNbm: 'NBM 1015096',
      ktaSekretarisNama: 'MUHAMMAD DZIKRON',
      ktaSekretarisNbm: 'NBM 1029863',
      ktaKotaPenerbit: 'Semarang',
      ktaTandaTanganKetua: '',
      ktaTandaTanganSekretaris: '',
      ktaStempelImage: '',
      trainingTypes: DEFAULT_TRAINING_TYPES,
      trainingActivities: [DEFAULT_JM1_SOLO_ACTIVITY],
      trainingLocations: ['Gedung Dakwah Muhammadiyah Jateng', 'Kwarda Banyumas', 'Pusdiklat HW Jateng'],
      trainingDates: ['12-14 Juli 2026', '1-3 Agustus 2026', '15-17 September 2026'],
      upgradeFees: DEFAULT_UPGRADE_FEES,
      ...(localParsed || {}),
      ...(remoteSettings || {})
    };

    const result = {
      ...parsed,
      ktaTemplateFront: getSafeKtaFront(parsed.ktaTemplateFront || parsed.ktaFrontBg),
      ktaTemplateBack: getSafeKtaBack(parsed.ktaTemplateBack || parsed.ktaBackBg),
      ktaFrontBg: getSafeKtaFront(parsed.ktaTemplateFront || parsed.ktaFrontBg),
      ktaBackBg: getSafeKtaBack(parsed.ktaTemplateBack || parsed.ktaBackBg),
      ktaKetuaNama: parsed.ktaKetuaNama || 'TAUFIQ',
      ktaKetuaNbm: parsed.ktaKetuaNbm || 'NBM 1015096',
      ktaSekretarisNama: parsed.ktaSekretarisNama || 'MUHAMMAD DZIKRON',
      ktaSekretarisNbm: parsed.ktaSekretarisNbm || 'NBM 1029863',
      ktaKotaPenerbit: parsed.ktaKotaPenerbit || 'Semarang',
      ktaTandaTanganKetua: parsed.ktaTandaTanganKetua || '',
      ktaTandaTanganSekretaris: parsed.ktaTandaTanganSekretaris || '',
      ktaStempelImage: parsed.ktaStempelImage || '',
      trainingTypes: safeParse(parsed.trainingTypes, DEFAULT_TRAINING_TYPES),
      trainingActivities: safeParse(parsed.trainingActivities, [DEFAULT_JM1_SOLO_ACTIVITY]),
      trainingLocations: safeParse(parsed.trainingLocations, ['Gedung Dakwah Muhammadiyah Jateng', 'Kwarda Banyumas', 'Pusdiklat HW Jateng']),
      trainingDates: safeParse(parsed.trainingDates, ['12-14 Juli 2026', '1-3 Agustus 2026', '15-17 September 2026']),
      upgradeFees: safeParse(parsed.upgradeFees, DEFAULT_UPGRADE_FEES),
      preTestSettings: parseTestScheduleSettings(parsed.preTestSettings, DEFAULT_PRE_TEST_SETTINGS),
      postTestSettings: parseTestScheduleSettings(parsed.postTestSettings, DEFAULT_POST_TEST_SETTINGS),
      trainingQuestions: safeParse(parsed.trainingQuestions, DEFAULT_50_QUESTIONS),
      assignedTasks: safeParse(parsed.assignedTasks, [])
    };

    safeStorageSet('hw_settings', result);
    return result;
  },

  subscribeToSettings(callback: (settings: any) => void): () => void {
    this.getSettings().then(callback).catch(() => {});
    const handler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail) {
        callback(detail);
        return;
      }
      try {
        const stored = localStorage.getItem('hw_settings');
        if (stored) callback(JSON.parse(stored));
      } catch {}
    };
    if (typeof window !== 'undefined') window.addEventListener('hw_settings_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('hw_settings_updated', handler);
    };
  },

  async saveSettings(settings: any): Promise<any> {
    if (settings?.gSheetApiUrl && typeof localStorage !== 'undefined') {
      localStorage.setItem('VITE_GSHEET_API_URL', String(settings.gSheetApiUrl).trim());
      updateApiUrlFromStorage();
    }

    const normalizedSettings = {
      ...settings,
      preTestSettings: parseTestScheduleSettings(settings.preTestSettings, DEFAULT_PRE_TEST_SETTINGS),
      postTestSettings: parseTestScheduleSettings(settings.postTestSettings, DEFAULT_POST_TEST_SETTINGS)
    };
    safeStorageSet('hw_settings', normalizedSettings);
    emitEvent('hw_settings_updated', normalizedSettings);

    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      return { success: true };
    }

    const serializedSettings: any = {};
    for (const key in normalizedSettings) {
      if (Array.isArray(normalizedSettings[key]) || (typeof normalizedSettings[key] === 'object' && normalizedSettings[key] !== null)) {
        serializedSettings[key] = JSON.stringify(normalizedSettings[key]);
      } else {
        serializedSettings[key] = normalizedSettings[key];
      }
    }

    try {
      return await this.post({ action: 'saveSettings', settings: serializedSettings });
    } catch (e) {
      console.warn('saveSettings Sheets API error:', e);
      return { success: true };
    }
  },

  // --- SPREADSHEET SYNC & BACKUP ---
  async syncDatabase(): Promise<any> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const actApps = await this.getActivityApplications();
        if (actApps && actApps.length > 0) {
          for (const a of actApps.slice(0, 50)) {
            await this.post({ action: 'registerActivity', ...a }).catch(() => {});
          }
        }
        await this.post({ action: 'syncDatabase' }).catch(e => console.warn('syncDatabase GAS warning:', e));
      } catch (e) {
        console.warn('syncDatabase error:', e);
      }
    }

    await Promise.allSettled([
      this.getMembers(true),
      this.getKTAApplications(true),
      this.getTrainingApplications(true),
      this.getMateri('semua'),
      this.getContents(),
      this.getActivities(),
      this.getSettings()
    ]);

    return { success: true, message: IS_API_VALID ? 'Database Google Spreadsheet berhasil disinkronkan.' : 'Database lokal berhasil disegarkan.' };
  },

  async initAndSyncWithSpreadsheet(): Promise<{ success: boolean; message: string }> {
    const res = await this.syncDatabase();
    return { success: !!res?.success, message: res?.message || 'Sinkronisasi Spreadsheet selesai.' };
  },

  async backupNow(): Promise<any> {
    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const actApps = await this.getActivityApplications();
        if (actApps && actApps.length > 0) {
          actApps.slice(0, 50).forEach(a => {
            this.post({ action: 'registerActivity', ...a }).catch(() => {});
          });
        }
        const res = await this.post({ action: 'backupNow' });
        if (res && res.success) return res;
      } catch (e) {
        console.warn('Sheets backupNow warning:', e);
      }
    }
    return this.syncDatabase();
  },

  async uploadAllToSpreadsheet(): Promise<{ success: boolean; message: string; uploaded: number }> {
    updateApiUrlFromStorage();
    if (!IS_API_VALID) {
      return {
        success: false,
        uploaded: 0,
        message: 'URL Google Spreadsheet (VITE_GSHEET_API_URL) belum diatur. Silakan isi URL Web App Apps Script pada Pengaturan.'
      };
    }

    let uploaded = 0;
    try {
      await this.post({ action: 'syncDatabase' }).catch(() => {});

      const settings = await this.getSettings();
      await this.saveSettings(settings).catch(() => {});
      uploaded++;

      const activities = await this.getActivities();
      for (const act of activities) {
        await this.post({ action: 'saveActivity', ...act }).catch(() => {});
        uploaded++;
      }

      const actApps = await this.getActivityApplications();
      for (const app of actApps) {
        await this.post({ action: 'registerActivity', ...app }).catch(() => {});
        uploaded++;
      }

      const ktas = JSON.parse(localStorage.getItem('kta_applications') || '[]');
      if (Array.isArray(ktas)) {
        for (const k of ktas.slice(0, 100)) {
          await this.post({ action: 'saveKTAApplication', ...k }).catch(() => {});
          uploaded++;
        }
      }

      const trainings = JSON.parse(localStorage.getItem('training_applications') || '[]');
      if (Array.isArray(trainings)) {
        for (const t of trainings.slice(0, 100)) {
          await this.post({ action: 'saveTrainingApplication', ...t }).catch(() => {});
          uploaded++;
        }
      }

      return { success: true, uploaded, message: `Berhasil mengunggah ${uploaded} entri ke Google Spreadsheet.` };
    } catch (err: any) {
      return { success: false, uploaded, message: err?.message || 'Gagal mengunggah ke Google Spreadsheet.' };
    }
  },

  // --- ACTIVITY CATEGORIES ---
  async getActivityCategories(): Promise<string[]> {
    const defaults = ['Silaturahmi', 'Baitul Arqam', 'Latihan', 'Rapat', 'Lainnya'];
    let localCats: string[] = [];
    try {
      const stored = localStorage.getItem('hw_activity_categories');
      if (stored) localCats = JSON.parse(stored);
    } catch {}

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      const response = await fetchSheetsApi('getActivityCategories', {}, 8000);
      if (Array.isArray(response) && response.length > 0) {
        const merged = Array.from(new Set([...response, ...localCats]));
        safeStorageSet('hw_activity_categories', merged);
        return merged;
      }
    }

    const result = localCats.length > 0 ? localCats : defaults;
    safeStorageSet('hw_activity_categories', result);
    return result;
  },

  async saveActivityCategory(categoryName: string): Promise<string[]> {
    const clean = (categoryName || '').trim();
    if (!clean) return this.getActivityCategories();
    const current = await this.getActivityCategories();
    if (!current.includes(clean)) {
      current.push(clean);
      safeStorageSet('hw_activity_categories', current);
      emitEvent('hw_activity_categories_updated', current);
    }
    if (IS_API_VALID) {
      this.post({ action: 'saveActivityCategory', name: clean, categoryName: clean }).catch(() => {});
    }
    return current;
  },

  async deleteActivityCategory(categoryName: string): Promise<string[]> {
    const clean = (categoryName || '').trim().toLowerCase();
    const current = await this.getActivityCategories();
    const filtered = current.filter(c => c.toLowerCase() !== clean);
    safeStorageSet('hw_activity_categories', filtered);
    emitEvent('hw_activity_categories_updated', filtered);
    if (IS_API_VALID) {
      this.post({ action: 'deleteActivityCategory', name: categoryName, categoryName }).catch(() => {});
    }
    return filtered;
  },

  subscribeToActivityCategories(callback: (categories: string[]) => void): () => void {
    this.getActivityCategories().then(callback).catch(() => {});
    const handler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        callback(detail);
        return;
      }
      try {
        const stored = localStorage.getItem('hw_activity_categories');
        if (stored) callback(JSON.parse(stored));
      } catch {}
    };
    if (typeof window !== 'undefined') window.addEventListener('hw_activity_categories_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('hw_activity_categories_updated', handler);
    };
  },

  // --- ACTIVITIES ---
  subscribeToActivities(callback: (activities: any[]) => void): () => void {
    this.getActivities().then(callback).catch(() => callback(DEFAULT_ACTIVITIES));
    const handler = () => {
      try {
        const stored = localStorage.getItem('hw_activities');
        if (stored) callback(sortActivitiesNewestFirst(JSON.parse(stored)));
      } catch {}
    };
    if (typeof window !== 'undefined') window.addEventListener('hw_activities_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('hw_activities_updated', handler);
    };
  },

  async getActivities(forceRefresh = false): Promise<any[]> {
    if (forceRefresh) clearSheetsCache('activities');
    return cachedFetch('activities', async () => {
      let deletedIds: string[] = [];
      let deletedTitles: string[] = [];
      try {
        deletedIds = JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]');
        deletedTitles = JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]');
      } catch {}

      let localActs: any[] = [];
      try {
        localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
        if (!Array.isArray(localActs)) localActs = [];
      } catch {}

      const map = new Map<string, any>();
      if (localActs.length === 0) {
        DEFAULT_ACTIVITIES.forEach(a => {
          if (!isActivityDeleted(a, deletedIds, deletedTitles)) map.set(a.id, a);
        });
      }
      localActs.forEach(a => {
        if (a && a.id && !isActivityDeleted(a, deletedIds, deletedTitles)) map.set(a.id, a);
      });

      updateApiUrlFromStorage();
      if (IS_API_VALID) {
        const sheetData = await fetchSheetsApi('getActivities', {}, 9000);
        if (Array.isArray(sheetData) && sheetData.length > 0) {
          sheetData.forEach((sheetAct: any, idx: number) => {
            if (!sheetAct) return;
            const sheetTitle = sheetAct.namakegiatan || sheetAct.namaKegiatan || sheetAct.title || sheetAct.jenispelatihan || sheetAct.jenisPelatihan || sheetAct.judul || '';
            const sheetLoc = sheetAct.lokasipelatihan || sheetAct.lokasiPelatihan || sheetAct.lokasi || sheetAct.location || '';
            const sheetDate = sheetAct.tanggalpelatihan || sheetAct.tanggalPelatihan || sheetAct.tanggal || sheetAct.startDate || '';
            const sheetBiaya = sheetAct.biayapelatihan || sheetAct.biayaPelatihan || sheetAct.biaya || 'Gratis';
            const sheetDesc = sheetAct.deskripsi || sheetAct.description || '';
            const sheetCat = sheetAct.kategori || sheetAct.category || 'Silaturahmi';
            const sheetImg = sheetAct.gambarurl || sheetAct.gambarUrl || sheetAct.imageurl || sheetAct.imageUrl || sheetAct.gambar || sheetAct.posterurl || sheetAct.posterUrl || sheetAct.coverimage || sheetAct.coverImage || sheetAct.banner || '';
            const sheetSongUrl = sheetAct.themesongurl || sheetAct.themeSongUrl || sheetAct.themesong || sheetAct.themeSong || '';
            const sheetSongTitle = sheetAct.themesongtitle || sheetAct.themeSongTitle || sheetAct.themesongname || sheetAct.themeSongName || '';
            const sheetProposal = sheetAct.proposalurl || sheetAct.proposalUrl || sheetAct.proposal || sheetAct.linkproposal || sheetAct.linkProposal || '';
            const sheetRekening = sheetAct.rekeningpembayaran || sheetAct.rekeningPembayaran || sheetAct.rekeningpembiayaan || sheetAct.rekeningPembiayaan || sheetAct.nomorrekening || sheetAct.nomorRekening || sheetAct.rekening || '';
            const sheetKonfirmasi = sheetAct.nowhatsapppanitia || sheetAct.noWhatsappPanitia || sheetAct.konfirmasipembayaran || sheetAct.konfirmasiPembayaran || sheetAct.nowakonfirmasi || sheetAct.noWaKonfirmasi || sheetAct.nowa || '';
            const sheetYoutube = sheetAct.youtubeurl || sheetAct.youtubeUrl || sheetAct.videourl || sheetAct.videoUrl || sheetAct.youtube || sheetAct.linkyoutube || sheetAct.linkYoutube || sheetAct.video || '';
            const sheetKuota = sheetAct.kuota || sheetAct.quota || sheetAct.kapasitas || 'Terbuka';
            const sheetPenyelenggara = sheetAct.penyelenggara || sheetAct.panitia || 'Kwartir Wilayah HW Jawa Tengah';

            const rawSheetRegType = (sheetAct.registrationtype || sheetAct.registrationType || sheetAct.jenispendaftaran || sheetAct.jenisPendaftaran || '').toString().toLowerCase().trim();
            const rawSheetExtLinks = sheetAct.externallinks || sheetAct.externalLinks || sheetAct.linkeksternal || sheetAct.linkEksternal || sheetAct.externalurl || sheetAct.externalUrl || sheetAct.linkpendaftaran || sheetAct.linkPendaftaran || '';

            let parsedSheetLinks: any[] = [];
            if (Array.isArray(rawSheetExtLinks)) {
              parsedSheetLinks = rawSheetExtLinks;
            } else if (typeof rawSheetExtLinks === 'string' && rawSheetExtLinks.trim()) {
              try {
                const p = JSON.parse(rawSheetExtLinks);
                if (Array.isArray(p)) parsedSheetLinks = p;
                else if (rawSheetExtLinks.startsWith('http')) parsedSheetLinks = [{ id: '1', label: 'Formulir Pendaftaran', url: rawSheetExtLinks.trim() }];
              } catch {
                if (rawSheetExtLinks.startsWith('http')) parsedSheetLinks = [{ id: '1', label: 'Formulir Pendaftaran', url: rawSheetExtLinks.trim() }];
              }
            }

            if (!sheetTitle && !sheetLoc && !sheetDate) return;

            const actId = (sheetAct.id || sheetAct.Id || sheetAct.activityId || `keg-sheet-${idx}`).toString().trim();
            const localAct = map.get(actId);
            const rawReg =
              rawSheetRegType === 'external' || rawSheetRegType === 'eksternal'
                ? 'external'
                : rawSheetRegType === 'internal'
                ? 'internal'
                : parsedSheetLinks.length > 0
                ? 'external'
                : localAct?.registrationType || 'internal';
            const extL = rawReg === 'external' ? (parsedSheetLinks.length > 0 ? parsedSheetLinks : localAct?.externalLinks || []) : [];

            const normalizedSheetAct = {
              ...(localAct || {}),
              ...sheetAct,
              id: actId,
              namaKegiatan: sheetTitle || localAct?.namaKegiatan || '',
              title: sheetTitle || localAct?.title || '',
              lokasi: sheetLoc || localAct?.lokasi || '',
              location: sheetLoc || localAct?.location || '',
              lokasiPelatihan: sheetLoc || localAct?.lokasiPelatihan || '',
              tanggal: sheetDate || localAct?.tanggal || '',
              startDate: sheetDate || localAct?.startDate || '',
              tanggalPelatihan: sheetDate || localAct?.tanggalPelatihan || '',
              biaya: sheetBiaya || localAct?.biaya || 'Gratis',
              biayaPelatihan: sheetBiaya || localAct?.biayaPelatihan || 'Gratis',
              kuota: sheetKuota,
              penyelenggara: sheetPenyelenggara,
              deskripsi: sheetDesc || localAct?.deskripsi || '',
              description: sheetDesc || localAct?.description || '',
              kategori: sheetCat || localAct?.kategori || 'Silaturahmi',
              category: sheetCat || localAct?.category || 'Silaturahmi',
              gambarUrl: pickValidImageUrl(sheetImg, localAct?.gambarUrl),
              imageUrl: pickValidImageUrl(sheetImg, localAct?.imageUrl),
              youtubeUrl: sheetYoutube || localAct?.youtubeUrl || '',
              videoUrl: sheetYoutube || localAct?.videoUrl || '',
              themeSongUrl: sheetSongUrl || localAct?.themeSongUrl || '',
              themeSongTitle: sheetSongTitle || localAct?.themeSongTitle || '',
              proposalUrl: sheetProposal || localAct?.proposalUrl || '',
              rekeningPembayaran: sheetRekening || localAct?.rekeningPembayaran || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
              rekeningPembiayaan: sheetRekening || localAct?.rekeningPembiayaan || 'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng',
              noWhatsappPanitia: sheetKonfirmasi || localAct?.noWhatsappPanitia || '089688754000',
              konfirmasiPembayaran: sheetKonfirmasi || localAct?.konfirmasiPembayaran || '089688754000',
              registrationType: rawReg,
              jenisPendaftaran: rawReg === 'external' ? 'eksternal' : 'internal',
              externalLinks: extL,
              linkEksternal: extL,
              externalUrl: extL[0]?.url || '',
              linkPendaftaran: extL[0]?.url || '',
              status: sheetAct.status || localAct?.status || 'Buka'
            };

            if (!isActivityDeleted(normalizedSheetAct, deletedIds, deletedTitles)) {
              map.set(actId, normalizedSheetAct);
            }
          });
        }
      }

      const deduped: any[] = [];
      for (const item of Array.from(map.values())) {
        const existingIdx = deduped.findIndex(e => isSameActivity(e, item));
        if (existingIdx >= 0) {
          const itemTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
          const exTime = new Date(deduped[existingIdx].updatedAt || deduped[existingIdx].createdAt || 0).getTime();
          deduped[existingIdx] = itemTime >= exTime ? { ...deduped[existingIdx], ...item } : { ...item, ...deduped[existingIdx] };
        } else {
          deduped.push(item);
        }
      }

      safeStorageSet('hw_activities', deduped);
      return sortActivitiesNewestFirst(deduped);
    }, 20000);
  },

  async saveActivity(activityData: any): Promise<any> {
    clearSheetsCache('activities');
    const actId = activityData.id || `keg-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const titleVal = activityData.namaKegiatan || activityData.title || activityData.jenisPelatihan || '';
    const descVal = activityData.deskripsi || activityData.description || '';
    const locVal = activityData.lokasi || activityData.lokasiPelatihan || activityData.location || '';
    const dateVal = activityData.tanggal || activityData.tanggalPelatihan || activityData.startDate || '';
    const biayaVal = activityData.biaya || activityData.biayaPelatihan || 'Gratis';
    const catVal = activityData.kategori || activityData.category || 'Silaturahmi';
    const kuotaVal = activityData.kuota || 'Terbuka';
    const imgVal =
      activityData.gambarUrl ||
      activityData.imageUrl ||
      'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&q=80&w=800';
    const youtubeUrlVal = activityData.youtubeUrl || activityData.videoUrl || activityData.youtube || activityData.linkYoutube || '';
    const songUrlVal = activityData.themeSongUrl || activityData.themeSong || '';
    const songTitleVal = activityData.themeSongTitle || activityData.themeSongName || '';
    const proposalVal = activityData.proposalUrl || activityData.proposal || activityData.linkProposal || '';
    const rekeningVal =
      activityData.rekeningPembayaran ||
      activityData.rekeningPembiayaan ||
      'Bank Syariah Indonesia (BSI) 7307427448 a.n. Kwarwil HW Jateng';
    const konfirmasiVal = activityData.noWhatsappPanitia || activityData.konfirmasiPembayaran || '089688754000';

    const regTypeInput = (activityData.registrationType || activityData.jenisPendaftaran || '').toString().toLowerCase().trim();
    const finalRegType = regTypeInput === 'external' || regTypeInput === 'eksternal' ? 'external' : 'internal';
    const cleanedLinks =
      finalRegType === 'external'
        ? Array.isArray(activityData.externalLinks)
          ? activityData.externalLinks.filter((l: any) => l && (l.url?.trim() || l.label?.trim()))
          : Array.isArray(activityData.linkEksternal)
          ? activityData.linkEksternal.filter((l: any) => l && (l.url?.trim() || l.label?.trim()))
          : activityData.externalUrl || activityData.linkPendaftaran
          ? [{ id: '1', label: 'Formulir Pendaftaran', url: (activityData.externalUrl || activityData.linkPendaftaran).trim() }]
          : []
        : [];

    const isPel =
      activityData.isPelatihan === true ||
      (activityData.isPelatihan !== false &&
        isOnlyTrainingActivity({
          kategori: catVal,
          category: catVal,
          namaKegiatan: titleVal,
          title: titleVal,
          jenisPelatihan: activityData.jenisPelatihan
        }));

    const normalizedPayload = cleanData({
      ...activityData,
      id: actId,
      namaKegiatan: titleVal,
      title: titleVal,
      deskripsi: descVal,
      description: descVal,
      lokasi: locVal,
      location: locVal,
      lokasiPelatihan: locVal,
      tanggal: dateVal,
      startDate: dateVal,
      tanggalPelatihan: dateVal,
      isPelatihan: isPel,
      biaya: biayaVal,
      biayaPelatihan: biayaVal,
      kuota: kuotaVal,
      kategori: catVal,
      category: catVal,
      gambarUrl: imgVal,
      imageUrl: imgVal,
      youtubeUrl: youtubeUrlVal,
      videoUrl: youtubeUrlVal,
      themeSongUrl: songUrlVal,
      themeSong: songUrlVal,
      themeSongTitle: songTitleVal,
      themeSongName: songTitleVal,
      proposalUrl: proposalVal,
      proposal: proposalVal,
      linkProposal: proposalVal,
      rekeningPembayaran: rekeningVal,
      rekeningPembiayaan: rekeningVal,
      noWhatsappPanitia: konfirmasiVal,
      konfirmasiPembayaran: konfirmasiVal,
      registrationType: finalRegType,
      jenisPendaftaran: finalRegType === 'external' ? 'eksternal' : 'internal',
      externalLinks: cleanedLinks,
      linkEksternal: cleanedLinks,
      externalUrl: cleanedLinks[0]?.url || '',
      linkPendaftaran: cleanedLinks[0]?.url || '',
      status: activityData.status || 'Buka',
      updatedAt: nowIso
    });

    try {
      const delIds = JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]').filter((dId: string) => dId !== actId);
      safeStorageSet('hw_deleted_activities', delIds);
      if (titleVal) {
        const delTitles = JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]').filter(
          (dT: string) => dT.toLowerCase() !== titleVal.toLowerCase()
        );
        safeStorageSet('hw_deleted_activity_titles', delTitles);
      }
      const localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
      const arr = Array.isArray(localActs) ? localActs : [];
      const idx = arr.findIndex((a: any) => a && a.id === actId);
      if (idx >= 0) arr[idx] = { ...arr[idx], ...normalizedPayload };
      else arr.unshift(normalizedPayload);
      safeStorageSet('hw_activities', arr);
    } catch {}

    emitEvent('hw_activities_updated');

    if (IS_API_VALID) {
      const sheetPayload = {
        ...normalizedPayload,
        externalLinks: JSON.stringify(cleanedLinks),
        linkEksternal: JSON.stringify(cleanedLinks)
      };
      this.post({ action: 'saveActivity', ...sheetPayload }).catch(e => console.warn('saveActivity Sheets warning:', e));
    }

    return normalizedPayload;
  },

  async deleteActivity(id: string, title?: string): Promise<boolean> {
    clearSheetsCache('activities');
    const cleanId = String(id || '').trim();
    try {
      const delIds = JSON.parse(localStorage.getItem('hw_deleted_activities') || '[]');
      if (!delIds.includes(cleanId)) {
        delIds.push(cleanId);
        safeStorageSet('hw_deleted_activities', delIds);
      }
      if (title) {
        const delTitles = JSON.parse(localStorage.getItem('hw_deleted_activity_titles') || '[]');
        if (!delTitles.includes(title)) {
          delTitles.push(title);
          safeStorageSet('hw_deleted_activity_titles', delTitles);
        }
      }
      const localActs = JSON.parse(localStorage.getItem('hw_activities') || '[]');
      if (Array.isArray(localActs)) {
        safeStorageSet('hw_activities', localActs.filter((a: any) => String(a.id) !== cleanId));
      }
    } catch {}

    emitEvent('hw_activities_updated');

    if (IS_API_VALID) {
      this.post({ action: 'deleteActivity', id: cleanId }).catch(e => console.warn('deleteActivity Sheets warning:', e));
    }
    return true;
  },

  // --- ACTIVITY APPLICATIONS ---
  getDefaultActivityApplications(): any[] {
    return [
      {
        id: 'actreg-dzikron',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-dzikron',
        namaLengkap: 'Muhammad Dzikron',
        unsur: 'Kwarwil HW Jateng',
        utusan: 'Kwarwil HW Jateng',
        jabatan: 'Sekretaris',
        kategoriUndangan: 'Pelatih Nasional HW Jateng',
        noHp: '081226854000',
        status: 'approved',
        tanggalDaftar: '2026-08-01T08:00:00.000Z'
      },
      {
        id: 'actreg-burhan',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-burhan',
        namaLengkap: 'BURHAN UTAMSI',
        unsur: 'Kwarda HW',
        utusan: 'Kwarda HW Kabupaten Purworejo',
        asalKwarda: 'Kabupaten Purworejo',
        jabatan: 'Ketua',
        kategoriUndangan: 'Alumni Jati 2 HW Jateng di Klaten',
        noHp: '08562737944',
        status: 'approved',
        tanggalDaftar: '2026-08-02T08:00:00.000Z'
      },
      {
        id: 'actreg-jalu',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-jalu',
        namaLengkap: 'JALU SURONO',
        unsur: 'Kwarda HW',
        utusan: 'Kwarda HW Kabupaten Klaten',
        asalKwarda: 'Kabupaten Klaten',
        jabatan: 'Anggota',
        kategoriUndangan: 'Alumni Jati 2 HW Jateng di Klaten',
        noHp: '081548754225',
        status: 'approved',
        tanggalDaftar: '2026-08-03T08:00:00.000Z'
      },
      {
        id: 'actreg-retiana',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-retiana',
        namaLengkap: 'Retiana Maharani',
        unsur: 'Kwarda HW',
        utusan: 'Kwarda HW Kabupaten Kebumen',
        asalKwarda: 'Kabupaten Kebumen',
        jabatan: 'Anggota',
        kategoriUndangan: 'Pelatih Nasional HW Jateng',
        noHp: '085799354000',
        status: 'approved',
        tanggalDaftar: '2026-08-04T08:00:00.000Z'
      },
      {
        id: 'actreg-taufiq',
        activityId: 'keg-silaturahmi-pelatih',
        namaKegiatan: 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2',
        userId: 'user-taufiq',
        namaLengkap: 'TAUFIQ',
        unsur: 'Kwarwil HW Jateng',
        utusan: 'Kwarwil HW Jateng',
        jabatan: 'Ketua Kwarwil',
        kategoriUndangan: 'Pelatih Nasional HW Jateng',
        noHp: '081234567890',
        status: 'approved',
        tanggalDaftar: '2026-08-06T08:00:00.000Z'
      }
    ];
  },

  deduplicateActivityApps(rawApps: any[], deletedAppIds: string[] = []): any[] {
    if (!Array.isArray(rawApps)) return [];

    let deletedIds: string[] = [...deletedAppIds];
    try {
      const localDel = JSON.parse(localStorage.getItem('deleted_activity_app_ids') || '[]');
      if (Array.isArray(localDel)) {
        localDel.forEach((d: string) => {
          if (d && !deletedIds.includes(String(d))) deletedIds.push(String(d));
        });
      }
    } catch {}

    const validApps = rawApps.filter(a => a && a.id && !deletedIds.includes(String(a.id)));
    const normPhone = (p: any) => {
      if (!p) return '';
      let str = String(p).replace(/\D/g, '');
      if (str.startsWith('0')) str = str.substring(1);
      else if (str.startsWith('62')) str = str.substring(2);
      return str;
    };

    const deduped: any[] = [];
    const byId = new Map<string, number>();
    const byActPhone = new Map<string, number>();
    const byActName = new Map<string, number>();

    for (const rawItem of validApps) {
      let actId = rawItem.activityId || rawItem.activity_id || rawItem.kegiatanId || rawItem.idKegiatan || '';
      if (actId === 'keg-1') actId = 'keg-silaturahmi-pelatih';
      const itemNama = (rawItem.namaLengkap || rawItem.nama || 'Anggota HW').trim();
      const actTitle =
        rawItem.namaKegiatan ||
        rawItem.activityTitle ||
        rawItem.title ||
        (actId === 'keg-silaturahmi-pelatih'
          ? 'Pertemuan Silaturahmi Pelatih Nasional, Pandu Senior HW Jateng dan Alumni Jaya Melati 2'
          : 'Kegiatan HW Jateng');

      if (!actId) {
        actId =
          actTitle.toLowerCase().includes('silaturahmi') || actTitle.toLowerCase().includes('pelatih nasional')
            ? 'keg-silaturahmi-pelatih'
            : `keg-${actTitle.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
      }

      const normalizedItem = {
        ...rawItem,
        id: String(rawItem.id),
        activityId: actId,
        namaKegiatan: actTitle,
        namaLengkap: itemNama,
        email: (rawItem.email || '').trim().toLowerCase(),
        noHp: rawItem.noHp || rawItem.noWa || '',
        noWa: rawItem.noWa || rawItem.noHp || '',
        unsur: rawItem.unsur || '',
        utusan: rawItem.utusan || '',
        qabilahPtma: rawItem.qabilahPtma || rawItem.qabilah || '',
        qabilah: rawItem.qabilah || rawItem.qabilahPtma || '',
        asalKwarda: rawItem.asalKwarda || rawItem.utusan || '',
        jabatan: rawItem.jabatan || 'Peserta',
        kategoriUndangan: rawItem.kategoriUndangan || 'Tidak Ada / Umum',
        status: rawItem.status || 'approved',
        tanggalDaftar: rawItem.tanggalDaftar || new Date().toISOString()
      };

      const itemPhone = normPhone(normalizedItem.noHp || normalizedItem.noWa);
      const itemNameClean = normalizeParticipantName(normalizedItem.namaLengkap);

      let existingIdx = -1;
      if (byId.has(normalizedItem.id)) existingIdx = byId.get(normalizedItem.id)!;
      else if (itemPhone && itemPhone.length >= 7 && byActPhone.has(`${actId}:${itemPhone}`)) {
        existingIdx = byActPhone.get(`${actId}:${itemPhone}`)!;
      } else if (itemNameClean && itemNameClean.length >= 3 && byActName.has(`${actId}:${itemNameClean}`)) {
        existingIdx = byActName.get(`${actId}:${itemNameClean}`)!;
      }

      if (existingIdx >= 0) {
        deduped[existingIdx] = { ...deduped[existingIdx], ...normalizedItem };
      } else {
        const newIdx = deduped.length;
        deduped.push(normalizedItem);
        byId.set(normalizedItem.id, newIdx);
        if (itemPhone && itemPhone.length >= 7) byActPhone.set(`${actId}:${itemPhone}`, newIdx);
        if (itemNameClean && itemNameClean.length >= 3) byActName.set(`${actId}:${itemNameClean}`, newIdx);
      }
    }

    return sortActivityAppsByDate(deduped, true);
  },

  subscribeToActivityApplications(callback: (apps: any[]) => void): () => void {
    const emitCurrent = () => {
      try {
        const defaultApps = this.getDefaultActivityApplications();
        const localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
        callback(this.deduplicateActivityApps([...defaultApps, ...(Array.isArray(localApps) ? localApps : [])]));
      } catch {}
    };

    emitCurrent();
    this.getActivityApplications().then(callback).catch(() => {});

    const handler = () => emitCurrent();
    if (typeof window !== 'undefined') window.addEventListener('activity_applications_updated', handler);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('activity_applications_updated', handler);
    };
  },

  async getActivityApplications(): Promise<any[]> {
    return cachedFetch('activityApplications', async () => {
      updateApiUrlFromStorage();
      const defaultApps = this.getDefaultActivityApplications();
      let localApps: any[] = [];
      try {
        localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
        if (!Array.isArray(localApps)) localApps = [];
      } catch {}

      let apiApps: any[] = [];
      if (IS_API_VALID) {
        const responseData = await fetchSheetsApi('getActivityApplications', {}, 15000);
        if (Array.isArray(responseData) && responseData.length > 0) {
          apiApps = responseData
            .map((item: any, idx: number) => ({
              id: item.id || item.Id || `actreg-api-${idx}`,
              activityId: item.activityId || item.activityid || item.kegiatanId || 'keg-silaturahmi-pelatih',
              namaKegiatan: item.namaKegiatan || item.namakegiatan || item.title || '',
              userId: item.userId || item.userid || '',
              namaLengkap: item.namaLengkap || item.namalengkap || item.nama || '',
              email: item.email || item.Email || '',
              unsur: item.unsur || item.Unsur || '',
              utusan: item.utusan || item.Utusan || '',
              qabilahPtma: item.qabilahPtma || item.qabilahptma || '',
              jabatan: item.jabatan || item.Jabatan || '',
              kategoriUndangan: item.kategoriUndangan || item.kategoriundangan || '',
              noHp: item.noHp || item.nohp || item.noWa || item.nowa || '',
              asalKwarda: item.asalKwarda || item.asalkwarda || '',
              qabilah: item.qabilah || item.Qabilah || '',
              status: item.status || 'approved',
              tanggalDaftar: item.tanggalDaftar || item.tanggaldaftar || new Date().toISOString()
            }))
            .filter((item: any) => {
              const name = (item.namaLengkap || item.nama || '').trim();
              return name && name !== '-' && name.toLowerCase() !== 'tanpa nama' && item.status !== 'deleted';
            });
        }
      }

      const merged = this.deduplicateActivityApps([...defaultApps, ...localApps, ...apiApps]);
      safeStorageSet('activity_applications', merged);
      return merged;
    }, 15000);
  },

  async registerActivity(appData: any): Promise<any> {
    clearSheetsCache('activityApplications');
    const actId = appData.activityId === 'keg-1' ? 'keg-silaturahmi-pelatih' : appData.activityId || 'keg-silaturahmi-pelatih';
    const newApp = cleanData({
      ...appData,
      id: appData.id || `actreg-${Date.now()}`,
      activityId: actId,
      namaLengkap: appData.namaLengkap || appData.nama || 'Peserta Kegiatan',
      status: appData.status || 'approved',
      tanggalDaftar: appData.tanggalDaftar || new Date().toISOString()
    });

    try {
      const localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
      const merged = this.deduplicateActivityApps([newApp, ...(Array.isArray(localApps) ? localApps : [])]);
      safeStorageSet('activity_applications', merged);
    } catch {}

    emitEvent('activity_applications_updated');

    if (IS_API_VALID) {
      this.post({ action: 'registerActivity', ...newApp }).catch(e => console.warn('registerActivity Sheets error:', e));
    }
    return newApp;
  },

  async deleteActivityApplication(id: string): Promise<boolean> {
    clearSheetsCache('activityApplications');
    const cleanId = String(id || '').trim();
    try {
      const delIds = JSON.parse(localStorage.getItem('deleted_activity_app_ids') || '[]');
      if (!delIds.includes(cleanId)) {
        delIds.push(cleanId);
        safeStorageSet('deleted_activity_app_ids', delIds);
      }
      const localApps = JSON.parse(localStorage.getItem('activity_applications') || '[]');
      if (Array.isArray(localApps)) {
        safeStorageSet('activity_applications', localApps.filter((a: any) => String(a.id) !== cleanId));
      }
    } catch {}

    emitEvent('activity_applications_updated');

    if (IS_API_VALID) {
      this.post({ action: 'deleteActivityApplication', id: cleanId }).catch(e =>
        console.warn('deleteActivityApplication Sheets error:', e)
      );
    }
    return true;
  },

  getMockContents(): Content[] {
    return [
      {
        id: 'content-profil-1',
        section: 'profil',
        field1: 'https://images.unsplash.com/photo-1544027993-37dbfe43562a?w=800',
        field2:
          'Gerakan Kepanduan Hizbul Wathan (HW) merupakan organisasi otonom Muhammadiyah yang bergerak di bidang pendidikan kepanduan. Hizbul Wathan didirikan untuk membina anak, remaja, dan pemuda agar memiliki akidah yang kuat, berakhlak mulia, berjiwa kepemimpinan, mandiri, disiplin, serta siap menjadi kader persyarikatan, umat, dan bangsa.\n\nNama “Hizbul Wathan” berasal dari bahasa Arab yang berarti “Pembela Tanah Air” atau “Golongan Pecinta Tanah Air”. Organisasi ini berakar dari gerakan kepanduan yang dirintis oleh KH Ahmad Dahlan pada tahun 1918. Awalnya bernama Padvinder Muhammadiyah, kemudian pada 30 Januari 1920 resmi menggunakan nama Hizbul Wathan.'
      },
      {
        id: 'sosmed-1',
        section: 'sosmed',
        field1: '@hw_pusat',
        field2: '@hw_pusat',
        field3: 'UCHW-TV',
        field4: 'https://chat.whatsapp.com/L7r0U0u0U0u0U0u0U0u0'
      },
      {
        id: 'doa-1',
        section: 'doa',
        field1: 'رَبِّ زِدْنِي عِلْمًا وَارْزُقْنِي فَهْمًا',
        field2: 'Doa Sebelum Belajar',
        field3: 'Rabbi zidni ‘ilman warzuqni fahman.',
        field4: 'Ya Allah, tambahkanlah kepadaku ilmu dan berikanlah aku pemahaman yang baik.'
      }
    ];
  }
};
