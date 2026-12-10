import { User, UserRole } from '../types';
import { INITIAL_SPREADSHEET_DATA } from './initialSpreadsheetData';
import { toProperName, resolveMemberDisplayName } from '../utils/nameUtils';
import { parseRolesField } from '../utils/memberUtils';
import { syncRolesAndPelatihan } from '../utils/trainingUtils';
import trainingData from './initialData/training.json';

let cachedMasterList: User[] | null = null;

export const invalidateMasterMembersCache = () => {
  cachedMasterList = null;
};

export const getMasterMembersList = (): User[] => {
  if (cachedMasterList && cachedMasterList.length > 0) {
    return cachedMasterList;
  }

  const rawCandidates: User[] = [];

  // 1. Training data participants (retained without KTA fields)
  if (Array.isArray(trainingData)) {
    (trainingData as any[]).forEach((t, idx) => {
      if (!t) return;
      const tName = toProperName(t.namaLengkap || t.nama) || '';
      if (!tName || tName === '-' || tName === 'Tanpa Nama') return;
      const tEmail = (t.email || '').trim().toLowerCase();
      const tNbm = (t.nbm || '').trim();
      const initialPelatihan = t.pelatihanAkanDiikuti ? [t.pelatihanAkanDiikuti] : (t.namaKegiatan ? [t.namaKegiatan] : []);
      const synced = syncRolesAndPelatihan(
        [t.tingkatan, t.jenisPelatihan, t.pelatihanAkanDiikuti, t.namaKegiatan, 'umum'],
        initialPelatihan
      );
      const isVerified = t.status ? t.status === 'approved' : true;

      rawCandidates.push({
        id: t.id ? String(t.id) : `user-train-${idx}`,
        email: tEmail || `participant_${idx}@hw.or.id`,
        password: '12345hw',
        namaLengkap: tName,
        jenisKelamin: (t.jenisKelamin === 'P' || t.jenisKelamin === 'Perempuan') ? 'P' : 'L',
        tempatLahir: t.tempatLahir || '',
        tanggalLahir: t.tanggalLahir || '',
        alamat: t.alamat || '',
        noHp: t.noWa || t.noHp || '',
        asalKwarda: t.asalDaerah || t.asalKwarda || '',
        qabilah: t.qabilah || '',
        pendidikan: t.pendidikanTerakhir || t.pendidikan || '',
        sosmed: '',
        pelatihan: synced.pelatihan,
        golongan: t.tingkatan || (synced.primaryRole !== 'umum' ? 'Pelatih' : 'Dewasa'),
        nbm: tNbm,
        isVerified,
        role: synced.primaryRole as UserRole,
        roles: synced.roles as UserRole[],
        activeRole: synced.primaryRole as UserRole,
        status: isVerified ? 'approved' : 'pending',
        statusAktivasi: isVerified ? 'Aktif' : 'Belum Aktif',
        statusPembayaran: isVerified ? 'Lunas' : 'Belum Bayar',
        tanggalAjuan: t.tanggalPendaftaran || t.createdAt || new Date().toISOString()
      });
    });
  }

  // 2. Initial core spreadsheet users
  (INITIAL_SPREADSHEET_DATA.users || []).forEach((u: any, idx: number) => {
    if (!u) return;
    const rawRoles = parseRolesField(u.roles, u.role);
    const synced = syncRolesAndPelatihan(rawRoles, u.pelatihan || []);
    const emailNorm = (u.email || '').toString().toLowerCase().trim();
    const isSysAdmin = emailNorm === 'admin@hwjateng.com' || emailNorm === 'medkom@hwjateng.com' || emailNorm === 'diklat@hwjateng.com' || emailNorm === 'aldaputri@gmail.com' || emailNorm === 'materihw@gmail.com';

    rawCandidates.push({
      ...u,
      id: String(u.id || `user-init-${idx}`),
      namaLengkap: resolveMemberDisplayName(u.namaLengkap || u.nama, emailNorm),
      role: (synced.primaryRole || 'umum') as UserRole,
      roles: (synced.roles && synced.roles.length > 0 ? synced.roles : ['umum']) as UserRole[],
      pelatihan: synced.pelatihan,
      isVerified: isSysAdmin ? true : Boolean(u.isVerified),
      status: isSysAdmin ? 'approved' : (u.status || (u.isVerified ? 'approved' : 'pending')),
      statusPembayaran: isSysAdmin ? 'Lunas' : (u.statusPembayaran || (u.isVerified ? 'Lunas' : 'Belum Bayar')),
      statusAktivasi: isSysAdmin ? 'Aktif' : (u.statusAktivasi || (u.isVerified ? 'Aktif' : 'Belum Aktif')),
      tanggalAjuan: u.createdAt || u.tanggalDaftar || u.tanggal || new Date().toISOString()
    });
  });

  // 3. Ensure Bayu Ghifari Javalino
  rawCandidates.push({
    id: 'user-bayu-ghifari',
    email: 'bayughifari@gmail.com',
    password: '12345hw',
    namaLengkap: 'Bayu Ghifari Javalino',
    role: 'umum',
    roles: ['umum'],
    jenisKelamin: 'L',
    golongan: 'Dewasa',
    pendidikan: 'S1',
    pelatihan: [],
    asalKwarda: 'Kabupaten Banyumas',
    qabilah: 'Sudirman',
    alamat: 'Purwokerto, Banyumas',
    isVerified: true,
    sosmed: '@bayughifari',
    noHp: '081234567890',
    upgradeRequests: []
  });

  // 4. Ensure Admin Diklat
  rawCandidates.push({
    id: 'admin-diklat-1',
    email: 'diklat@hwjateng.com',
    password: 'didiklatjtg',
    namaLengkap: 'Admin Diklat HW',
    role: 'admin',
    roles: ['admin', 'diklat'],
    activeRole: 'admin',
    adminType: 'diklat',
    jenisKelamin: 'L',
    golongan: 'Pembina',
    pendidikan: 'S1',
    pelatihan: ['Jati 3'],
    asalKwarda: 'Pusdiklat',
    qabilah: 'Diklat HW Jateng',
    alamat: 'Pusdiklat HW Jateng',
    isVerified: true,
    sosmed: '@diklathwjateng',
    noHp: '081234567890',
    upgradeRequests: []
  });

  // 5. Ensure Core Trainers & Leaders with their verified roles and training qualifications
  rawCandidates.push({
    id: 'trainer-muhammad-dzikron',
    email: 'muhammaddzikron@gmail.com',
    password: '12345hw',
    namaLengkap: 'Muhammad Dzikron',
    role: 'superadmin',
    roles: ['superadmin', 'admin', 'kwarda', 'sugli', 'jari1', 'jari2', 'jati1', 'jati2', 'pelatih', 'umum'],
    activeRole: 'superadmin',
    jenisKelamin: 'L',
    golongan: 'Pelatih',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Jari 2', 'Jawi', 'Dewan Sugli', 'Kwarda'],
    asalKwarda: 'Kabupaten Klaten',
    qabilah: 'Qabilah SMK Muhammadiyah 1 Magelang',
    alamat: 'Jl. Ahmad Dahlan No. 24, Magelang, Jawa Tengah',
    nbm: '11.14.0001',
    isVerified: true,
    status: 'approved',
    statusAktivasi: 'Aktif',
    statusPembayaran: 'Lunas',
    sosmed: '',
    noHp: '081226854000',
    upgradeRequests: []
  });

  rawCandidates.push({
    id: 'trainer-eni-winarti',
    email: 'eniwinarti1620@gmail.com',
    password: '12345hw',
    namaLengkap: 'Eni Winarti',
    role: 'jari2',
    roles: ['kwarda', 'sugli', 'jari1', 'jari2', 'jati1', 'jati2', 'pelatih', 'umum'],
    activeRole: 'jari2',
    jenisKelamin: 'P',
    golongan: 'Pelatih',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Jari 2', 'Kwarda'],
    asalKwarda: 'Kabupaten Pati',
    qabilah: 'Qabilah SMA Muhammadiyah 1 Pati',
    alamat: 'Jl. Ahmad Dahlan No. 27, Pati, Jawa Tengah',
    isVerified: true,
    status: 'approved',
    statusAktivasi: 'Aktif',
    statusPembayaran: 'Lunas',
    sosmed: '',
    noHp: '',
    upgradeRequests: []
  });

  rawCandidates.push({
    id: 'trainer-dwi-suparwanto',
    email: 'dwisuparwanto1@gmail.com',
    password: '12345hw',
    namaLengkap: 'Dwi Suparwanto',
    role: 'jari2',
    roles: ['kwarda', 'sugli', 'jari1', 'jari2', 'jati1', 'jati2', 'pelatih', 'umum'],
    activeRole: 'jari2',
    jenisKelamin: 'L',
    golongan: 'Pelatih',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Jari 2', 'Kwarda'],
    asalKwarda: 'Kabupaten Blora',
    qabilah: 'Qabilah MTs Muhammadiyah 1 Blora',
    alamat: 'Jl. Ahmad Dahlan No. 14, Blora, Jawa Tengah',
    isVerified: true,
    status: 'approved',
    statusAktivasi: 'Aktif',
    statusPembayaran: 'Lunas',
    sosmed: '',
    noHp: '',
    upgradeRequests: []
  });

  rawCandidates.push({
    id: 'trainer-agus-dwi-setiawan',
    email: 'setiawan559@gmail.com',
    password: '12345hw',
    namaLengkap: 'Agus Dwi Setiawan',
    role: 'jari1',
    roles: ['kwarda', 'sugli', 'jari1', 'jari2', 'jati1', 'jati2', 'pelatih', 'umum'],
    activeRole: 'jari1',
    jenisKelamin: 'L',
    golongan: 'Pelatih',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Kwarda'],
    asalKwarda: 'Kota Surakarta',
    qabilah: 'Qabilah Surakarta',
    alamat: 'Jl. Gambir Anom No.4 Kemlayan, Serengan Surakarta',
    nbm: '11.34.0001',
    isVerified: true,
    status: 'approved',
    statusAktivasi: 'Aktif',
    statusPembayaran: 'Lunas',
    sosmed: '',
    noHp: '089673125334',
    upgradeRequests: []
  });

  rawCandidates.push({
    id: 'trainer-puryadi',
    email: 'mr.adi19@gmail.com',
    password: '12345hw',
    namaLengkap: 'Puryadi',
    role: 'jari1',
    roles: ['kwarda', 'sugli', 'jari1', 'jari2', 'jati1', 'jati2', 'pelatih', 'umum'],
    activeRole: 'jari1',
    jenisKelamin: 'L',
    golongan: 'Pelatih',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Kwarda'],
    asalKwarda: 'Kabupaten Kendal',
    qabilah: 'Qabilah SD Muhammadiyah 1 Kendal',
    alamat: 'Jl. Ahmad Dahlan No. 23, Kendal, Jawa Tengah',
    isVerified: true,
    status: 'approved',
    statusAktivasi: 'Aktif',
    statusPembayaran: 'Lunas',
    sosmed: '',
    noHp: '',
    upgradeRequests: []
  });

  rawCandidates.push({
    id: 'trainer-retiana-maharani',
    email: 'retianamaharani00@gmail.com',
    password: '12345hw',
    namaLengkap: 'Retiana Maharani',
    role: 'jati2',
    roles: ['kwarda', 'sugli', 'jati1', 'jati2', 'pelatih', 'umum'],
    activeRole: 'jati2',
    jenisKelamin: 'P',
    golongan: 'Pelatih',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Kwarda'],
    asalKwarda: 'Kabupaten Kebumen',
    qabilah: 'Qabilah Kebumen',
    alamat: 'DK. Kepudang Kec. Sempor Kab. Kebumen',
    nbm: '11.12.0001',
    isVerified: true,
    status: 'approved',
    statusAktivasi: 'Aktif',
    statusPembayaran: 'Lunas',
    sosmed: '@retianamaharani',
    noHp: '085163020105',
    upgradeRequests: []
  });

  rawCandidates.push({
    id: 'trainer-wahyu-dewayanto',
    email: 'dewafki3@gmail.com',
    password: '12345hw',
    namaLengkap: 'M Wahyu Dewayanto',
    role: 'jari1',
    roles: ['kwarda', 'sugli', 'jati1', 'jati2', 'jari1', 'pelatih', 'umum'],
    activeRole: 'jari1',
    jenisKelamin: 'L',
    golongan: 'Pelatih',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Jawi'],
    asalKwarda: 'Kabupaten Klaten',
    qabilah: 'Klaten',
    alamat: 'Klaten, Jawa Tengah',
    nbm: '11.24.0001',
    isVerified: true,
    status: 'approved',
    statusAktivasi: 'Aktif',
    statusPembayaran: 'Lunas',
    sosmed: '',
    noHp: '081234567890',
    upgradeRequests: []
  });

  const mergedMap = new Map<string, User>();
  const emailToKey = new Map<string, string>();
  const idToKey = new Map<string, string>();
  const nameKwardaToKey = new Map<string, string>();
  const namePhoneToKey = new Map<string, string>();

  rawCandidates.forEach((item, index) => {
    const email = (item.email || '').trim().toLowerCase();
    const isRealEmail = email && !email.startsWith('member_') && !email.startsWith('user_') && email.includes('@');
    const normName = (item.namaLengkap || '').trim().toLowerCase();
    const isRealName = normName && normName.length >= 3 && normName !== 'anggota hw' && normName !== 'tanpa nama';
    const kwarda = (item.asalKwarda || '').trim().toLowerCase();
    const phone = item.noHp ? String(item.noHp).replace(/[^0-9]/g, '') : '';
    const rawId = item.id ? String(item.id).trim() : '';
    const isRealId = rawId && !rawId.startsWith('user-cand-') && !rawId.startsWith('user-init-') && !rawId.startsWith('user-csv-');

    let matchKey: string | undefined;
    if (isRealId && idToKey.has(rawId)) {
      matchKey = idToKey.get(rawId);
    } else if (isRealEmail && emailToKey.has(email)) {
      matchKey = emailToKey.get(email);
    } else if (isRealName) {
      if (phone && phone.length >= 8 && namePhoneToKey.has(`${normName}:::${phone}`)) {
        matchKey = namePhoneToKey.get(`${normName}:::${phone}`);
      } else if (kwarda && kwarda !== '-' && nameKwardaToKey.has(`${normName}:::${kwarda}`)) {
        matchKey = nameKwardaToKey.get(`${normName}:::${kwarda}`);
      }
    }

    if (matchKey && mergedMap.has(matchKey)) {
      const ex = mergedMap.get(matchKey)!;
      const isVerified = ex.isVerified === true || item.isVerified === true;
      const status = isVerified ? 'approved' : 'pending';

      const combinedRoles = parseRolesField(
        [...(Array.isArray(ex.roles) ? ex.roles : [ex.role]), ...(Array.isArray(item.roles) ? item.roles : [item.role])],
        ex.role || item.role
      );
      const combinedPelatihan = [
        ...(Array.isArray(ex.pelatihan) ? ex.pelatihan : []),
        ...(Array.isArray(item.pelatihan) ? item.pelatihan : [])
      ];
      const synced = syncRolesAndPelatihan(combinedRoles, combinedPelatihan);

      const merged: User = {
        ...item,
        ...ex,
        id: ex.id || item.id,
        role: synced.primaryRole as UserRole,
        roles: synced.roles as UserRole[],
        activeRole: synced.primaryRole as UserRole,
        pelatihan: synced.pelatihan,
        golongan: (ex.golongan && ex.golongan !== 'Dewasa') ? ex.golongan : (item.golongan || (synced.primaryRole !== 'umum' ? 'Pelatih' : 'Dewasa')),
        nbm: ex.nbm || item.nbm || '',
        noHp: ex.noHp || item.noHp,
        alamat: ex.alamat || item.alamat,
        asalKwarda: ex.asalKwarda || item.asalKwarda,
        qabilah: ex.qabilah || item.qabilah,
        tempatLahir: ex.tempatLahir || item.tempatLahir,
        tanggalLahir: ex.tanggalLahir || item.tanggalLahir,
        email: (ex.email && !ex.email.startsWith('member_') && !ex.email.startsWith('user_')) ? ex.email : item.email,
        isVerified,
        status: status as any,
        statusAktivasi: isVerified ? 'Aktif' : 'Belum Aktif',
        statusPembayaran: isVerified ? 'Lunas' : (ex.statusPembayaran || item.statusPembayaran || 'Belum Bayar')
      };
      mergedMap.set(matchKey, merged);
    } else {
      const newKey = item.id || `user-cand-${index}`;
      mergedMap.set(newKey, { ...item });
      if (isRealId) idToKey.set(rawId, newKey);
      if (isRealEmail) emailToKey.set(email, newKey);
      if (isRealName) {
        if (phone && phone.length >= 8) namePhoneToKey.set(`${normName}:::${phone}`, newKey);
        if (kwarda && kwarda !== '-') nameKwardaToKey.set(`${normName}:::${kwarda}`, newKey);
      }
    }
  });

  const mergedList = Array.from(mergedMap.values());

  // Apply administrative overrides if present in localStorage
  try {
    if (typeof localStorage !== 'undefined') {
      const overridesRaw = localStorage.getItem('member_custom_edits');
      if (overridesRaw) {
        const overrides = JSON.parse(overridesRaw);
        mergedList.forEach(m => {
          const idStr = String(m.id || '').trim();
          const idClean = idStr.replace(/^user-/, '');
          const nameClean = (m.namaLengkap || m.nama || '').toString().toLowerCase().trim();
          const edit = (idStr && overrides[idStr]) ||
                       (idClean && overrides[idClean]) ||
                       (idClean && overrides[`user-${idClean}`]) ||
                       (m.email && overrides[m.email.toLowerCase().trim()]) ||
                       (nameClean && overrides[nameClean]);
          if (edit) {
            Object.assign(m, edit);
            if (edit.roles) m.roles = edit.roles;
            if (edit.role) m.role = edit.role;
            if (edit.pelatihan) m.pelatihan = edit.pelatihan;
            if (edit.activeRole) m.activeRole = edit.activeRole;
          }
        });
      }
    }
  } catch (e) {}

  cachedMasterList = mergedList;
  return cachedMasterList;
};
