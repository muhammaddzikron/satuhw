import { User } from '../types';

const normalizeRoleStr = (role?: unknown): string =>
  String(role || '')
    .trim()
    .toLowerCase();

/**
 * Strictly checks whether the user is a Super Admin.
 */
export const isSuperAdminUser = (user?: User | null): boolean => {
  if (!user) return false;
  if (normalizeRoleStr(user.role) === 'superadmin') return true;
  if (Array.isArray(user.roles) && user.roles.some((r) => normalizeRoleStr(r) === 'superadmin')) {
    return true;
  }
  return false;
};

/**
 * Strictly checks whether the user is an Admin Diklat.
 */
export const isDiklatAdminUser = (user?: User | null): boolean => {
  if (!user) return false;
  const role = normalizeRoleStr(user.role);
  const adminType = normalizeRoleStr((user as any).adminType);
  const email = normalizeRoleStr(user.email);
  return (
    role === 'diklat' ||
    role === 'admin_diklat' ||
    adminType === 'diklat' ||
    email === 'diklat' ||
    email === 'diklat@hwjateng.com'
  );
};

/**
 * Strictly checks whether the user is an Admin Pandu (Kegiatan, Pelatihan, Konten, Akun Saya).
 * Users holding higher staff roles (superadmin or admin) do not downgrade to Admin Pandu.
 */
export const isPanduAdminUser = (user?: User | null): boolean => {
  if (!user) return false;
  if (isSuperAdminUser(user)) return false;
  const role = normalizeRoleStr(user.role);
  const rolesArr = Array.isArray(user.roles) ? user.roles.map(normalizeRoleStr) : [];
  if (role === 'admin' || rolesArr.includes('admin')) return false;
  const adminType = normalizeRoleStr((user as any).adminType);
  return (
    role === 'admin_pandu' ||
    rolesArr.includes('admin_pandu') ||
    adminType === 'pandu' ||
    adminType === 'admin_pandu'
  );
};

/**
 * Strictly checks whether the user is an Admin Bendahara (Kwarda / PTMA Keuangan & Akun Saya only).
 * Users holding higher staff roles (superadmin or admin) do not downgrade to Admin Bendahara.
 */
export const isBendaharaAdminUser = (user?: User | null): boolean => {
  if (!user) return false;
  if (isSuperAdminUser(user)) return false;
  const role = normalizeRoleStr(user.role);
  const rolesArr = Array.isArray(user.roles) ? user.roles.map(normalizeRoleStr) : [];
  if (role === 'admin' || rolesArr.includes('admin')) return false;
  const adminType = normalizeRoleStr((user as any).adminType);
  return (
    role === 'admin_bendahara' ||
    rolesArr.includes('admin_bendahara') ||
    adminType === 'bendahara' ||
    adminType === 'admin_bendahara'
  );
};

/**
 * Strictly checks whether the user has access to the Admin Dashboard (/admin).
 * Regular member roles (umum, umum_pandu, jati1, jati2, jawi, jari1, jari2,
 * sugli, sugli_daerah, sugli_wilayah, kwarda, pelatih) MUST return false so
 * members always land on their own member dashboard instead of Admin / Super Admin.
 */
export const isAdminPortalUser = (user?: User | null): boolean => {
  if (!user) return false;
  if (isSuperAdminUser(user) || isDiklatAdminUser(user) || isPanduAdminUser(user) || isBendaharaAdminUser(user)) return true;

  const role = normalizeRoleStr(user.role);
  if (role === 'admin' || role === 'admin_pandu' || role === 'admin_bendahara') return true;

  if (Array.isArray(user.roles) && user.roles.some((r) => {
    const nr = normalizeRoleStr(r);
    return nr === 'admin' || nr === 'admin_pandu' || nr === 'admin_bendahara';
  })) {
    return true;
  }

  const adminType = normalizeRoleStr((user as any).adminType);
  if (adminType && ['admin', 'diklat', 'materi', 'medkom', 'pandu', 'admin_pandu', 'bendahara', 'admin_bendahara'].includes(adminType)) {
    return true;
  }

  return false;
};

/**
 * Canonical allowlist of valid SATU HW member/staff role keys.
 * Prevents corrupted training/event slugs (e.g. "pelatihanjayamelati1solo") from ever becoming roles.
 */
export const VALID_MEMBER_ROLES = new Set<string>([
  'umum',
  'umum_pandu',
  'jati1',
  'jati2',
  'jari1',
  'jari2',
  'jawi',
  'sugli',
  'kwarda',
  'ptma',
  'pelatih',
  'pelatih_qabilah',
  'diklat',
  'admin_pandu',
  'admin_bendahara',
  'admin',
  'superadmin',
]);

/**
 * Member roles that regular members are allowed to REQUEST (activation strictly by Admin / Super Admin).
 */
export const REQUESTABLE_MEMBER_ROLES = new Set<string>([
  'jati1',
  'jati2',
  'jari1',
  'jari2',
  'jawi',
  'sugli',
  'kwarda',
  'ptma',
]);

export const isValidMemberRole = (role?: unknown): boolean => {
  const key = normalizeRoleStr(role);
  return Boolean(key && VALID_MEMBER_ROLES.has(key));
};

/**
 * Strictly checks whether a user is allowed to modify member roles, approve/reject role requests,
 * or activate/deactivate member accounts. Only Admin & Super Admin are permitted.
 */
export const canManageMemberRoles = (user?: User | null): boolean => {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;

  const role = normalizeRoleStr(user.role);
  if (role === 'admin' || role === 'diklat' || role === 'admin_diklat') return true;

  if (Array.isArray(user.roles) && user.roles.some((r) => {
    const nr = normalizeRoleStr(r);
    return nr === 'admin' || nr === 'superadmin';
  })) {
    return true;
  }

  const adminType = normalizeRoleStr((user as any).adminType);
  if (adminType && ['admin', 'diklat', 'materi', 'medkom'].includes(adminType)) {
    return true;
  }

  return false;
};

const normalizeTrainerPersonName = (val: unknown): string =>
  String(val || '')
    .toLowerCase()
    .replace(/[.,'`’]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Strictly matches whether a trainer entry matches a given user (full name, NBM/KTA, or exact email).
 * Prevents loose single-word collisions from granting trainer navigation to regular members.
 */
export const matchesAssignedTrainer = (trainerEntry: string, user?: User | null): boolean => {
  if (!trainerEntry || !user) return false;
  const t = trainerEntry.toLowerCase().trim();
  if (!t) return false;

  const userEmail = String(user.email || '').toLowerCase().trim();
  const userNbm = String((user as any).nbm || (user as any).noNbm || (user as any).noKta || (user as any).nomorKta || '')
    .toLowerCase()
    .trim();

  if (userEmail && userEmail.includes('@') && t === userEmail) return true;
  if (userNbm && userNbm.length >= 5 && t.includes(userNbm)) return true;

  const normT = normalizeTrainerPersonName(t);
  const normUser = normalizeTrainerPersonName(user.namaLengkap || user.nama || (user as any).name || '');
  if (!normT || !normUser || normUser.length < 4 || normT.length < 4) return false;

  if (normT === normUser || normT.includes(normUser) || normUser.includes(normT)) {
    return true;
  }

  const tokensT = normT.split(' ').filter((w) => w.length >= 3);
  const tokensU = normUser.split(' ').filter((w) => w.length >= 3);
  if (tokensT.length >= 2 && tokensU.length >= 2) {
    const shorter = tokensT.length <= tokensU.length ? tokensT : tokensU;
    const longerSet = new Set(tokensT.length <= tokensU.length ? tokensU : tokensT);
    const matched = shorter.filter((w) => longerSet.has(w));
    if (matched.length >= 2 && matched.length === shorter.length) {
      return true;
    }
  }

  return false;
};

export const ROLE_DISPLAY_LABELS: Record<string, string> = {
  umum: 'Umum',
  umum_pandu: 'Umum Pandu',
  jati1: 'Jaya Melati 1',
  jayamelati1: 'Jaya Melati 1',
  jati2: 'Jaya Melati 2',
  jayamelati2: 'Jaya Melati 2',
  jawi: 'Jaya Pertiwi',
  jayapertiwi: 'Jaya Pertiwi',
  jari1: 'Jaya Matahari 1',
  jayamatahari1: 'Jaya Matahari 1',
  jari2: 'Jaya Matahari 2',
  jayamatahari2: 'Jaya Matahari 2',
  sugli: 'Dewan Sugli',
  sugli_daerah: 'Dewan Sugli',
  sugli_wilayah: 'Dewan Sugli',
  kwarda: 'Kwarda / PTMA',
  admin_kwarda: 'Kwarda / PTMA',
  pelatih: 'Pelatih',
  pelatih_qabilah: 'Pelatih Qabilah',
  diklat: 'Admin Diklat',
  admin_diklat: 'Admin Diklat',
  admin_pandu: 'Admin Pandu',
  admin_bendahara: 'Admin Bendahara',
  admin: 'Admin',
  superadmin: 'Super Admin',
};

export const getMemberRoleLabel = (role?: string | null): string => {
  if (!role) return 'Umum';
  const key = normalizeRoleStr(role);
  return ROLE_DISPLAY_LABELS[key] || role;
};

/**
 * Checks whether the user is allowed to manage Kwarda / PTMA finance
 * (Jenis Iuran, Input Pembayaran, Rekapitulasi Keuangan).
 * Restricted strictly to Super Admin, Admin Petugas, and Admin Bendahara.
 */
export const canManageKwardaFinance = (user?: User | null): boolean => {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;
  if (isBendaharaAdminUser(user)) return true;
  if (isPanduAdminUser(user)) return false;

  const role = normalizeRoleStr(user.role);
  if (role === 'admin' || role === 'admin_bendahara') return true;

  if (Array.isArray(user.roles) && user.roles.some((r) => {
    const nr = normalizeRoleStr(r);
    return nr === 'admin' || nr === 'admin_bendahara' || nr === 'superadmin';
  })) {
    return true;
  }

  return false;
};

/**
 * Checks whether the user is allowed to configure the Bendahara Wilayah contact.
 * Restricted strictly to Super Admin, Admin Petugas, or Admin Bendahara.
 */
export const canManageBendaharaContact = (user?: User | null): boolean => {
  return canManageKwardaFinance(user);
};

/**
 * Checks whether the user holds the Pelatih Qabilah role (via user.role/roles/activeRole
 * or active assignment in SKT_PELATIH list).
 */
export const isPelatihQabilahUser = (
  user?: User | null,
  pelatihList?: Array<{ memberId?: string; email?: string; status?: string }>
): boolean => {
  if (!user) return false;
  const allRoles = [
    ...(Array.isArray(user.roles) ? user.roles : []),
    user.role,
    user.activeRole,
  ].map(normalizeRoleStr);

  if (allRoles.includes('pelatih_qabilah')) return true;

  if (Array.isArray(pelatihList) && pelatihList.length > 0) {
    const uid = String(user.id || user.uid || '').trim().toLowerCase();
    const email = normalizeRoleStr(user.email);
    return pelatihList.some((p) => {
      if (String(p.status || 'aktif').toLowerCase() !== 'aktif') return false;
      const pId = String(p.memberId || '').trim().toLowerCase();
      const pEmail = normalizeRoleStr(p.email);
      return Boolean((uid && pId && uid === pId) || (email && pEmail && email === pEmail));
    });
  }
  return false;
};

/**
 * Checks whether the user is an Admin allowed to manage SKT HW (Bank Soal, Pelatih Qabilah, Monitoring).
 * Granted to Super Admin, Admin Petugas, Admin Pandu, and Admin Diklat.
 * Explicitly denied to Admin Bendahara (finance-only) and regular members.
 */
export const canManageSktAdmin = (user?: User | null): boolean => {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;
  if (isBendaharaAdminUser(user)) return false;
  if (isPanduAdminUser(user) || isDiklatAdminUser(user)) return true;

  const role = normalizeRoleStr(user.role);
  if (role === 'admin') return true;
  if (Array.isArray(user.roles) && user.roles.some((r) => normalizeRoleStr(r) === 'admin')) {
    return true;
  }
  return false;
};

const KWARDA_PTMA_ROLE_KEYS = new Set<string>([
  'kwarda',
  'admin_kwarda',
  'ptma',
  'qabilah',
  'qabilah_ptma',
]);

/**
 * Checks whether the user holds the Kwarda / PTMA role (via role, activeRole, or multi-role roles array).
 */
export const isKwardaPtmaRoleUser = (user?: User | null): boolean => {
  if (!user) return false;
  const allRoles = [
    ...(Array.isArray(user.roles) ? user.roles : []),
    user.role,
    user.activeRole,
  ].map(normalizeRoleStr);

  return allRoles.some((r) => KWARDA_PTMA_ROLE_KEYS.has(r));
};

const normalizeIdentityStr = (val: unknown): string =>
  String(val ?? '')
    .trim()
    .toLowerCase();

/**
 * Strictly verifies whether the logged-in user is the creator/owner of a specific activity.
 * Returns false if the activity has no creator metadata (e.g., legacy admin-created activities).
 */
export const isActivityCreator = (user?: User | null, activity?: any | null): boolean => {
  if (!user || !activity || typeof activity !== 'object') return false;

  const userIds = [user.id, (user as any).uid]
    .map(normalizeIdentityStr)
    .filter((v) => Boolean(v) && v.length >= 2);
  const userEmail = normalizeIdentityStr(user.email);

  const actCreatorIds = [
    activity.createdById,
    activity.createdbyid,
    activity.ownerId,
    activity.ownerid,
  ]
    .map(normalizeIdentityStr)
    .filter(Boolean);

  const actCreatorEmails = [
    activity.createdByEmail,
    activity.createdbyemail,
    activity.ownerEmail,
    activity.owneremail,
    activity.createdBy,
    activity.createdby,
  ]
    .map(normalizeIdentityStr)
    .filter(Boolean);

  if (actCreatorIds.length === 0 && actCreatorEmails.length === 0) {
    return false;
  }

  if (userIds.length > 0) {
    for (const uid of userIds) {
      if (actCreatorIds.includes(uid) || actCreatorEmails.includes(uid)) {
        return true;
      }
    }
  }

  if (userEmail && userEmail.includes('@')) {
    if (actCreatorEmails.includes(userEmail)) {
      return true;
    }
  }

  return false;
};

/**
 * Checks whether the user is allowed to create new activities in the Kegiatan module.
 * Allowed for Admin portal users (except finance-only Admin Bendahara) and Kwarda/PTMA members.
 */
export const canCreateActivity = (user?: User | null): boolean => {
  if (!user) return false;
  if (isAdminPortalUser(user) && !isBendaharaAdminUser(user)) return true;
  if (isKwardaPtmaRoleUser(user)) return true;
  return false;
};

/**
 * Checks whether the user is allowed to manage (edit, participant management, Rekap WA,
 * Presensi recap, Scan Presensi QR) a specific activity.
 * - Admins (except Bendahara) can manage all activities.
 * - Kwarda/PTMA members can ONLY manage activities that they created themselves.
 */
export const canManageActivity = (user?: User | null, activity?: any | null): boolean => {
  if (!user || !activity) return false;
  if (isAdminPortalUser(user) && !isBendaharaAdminUser(user)) return true;
  if (isKwardaPtmaRoleUser(user) && isActivityCreator(user, activity)) return true;
  return false;
};

/**
 * Checks whether the user is allowed to delete a specific activity.
 * - Super Admin / Admin / Admin Diklat: allowed.
 * - Admin Pandu / Admin Bendahara: denied.
 * - Kwarda/PTMA members: allowed ONLY for activities that they created themselves.
 */
export const canDeleteSpecificActivity = (user?: User | null, activity?: any | null): boolean => {
  if (!user || !activity) return false;
  if (isAdminPortalUser(user)) {
    return !isPanduAdminUser(user) && !isBendaharaAdminUser(user);
  }
  if (isKwardaPtmaRoleUser(user) && isActivityCreator(user, activity)) {
    return true;
  }
  return false;
};
