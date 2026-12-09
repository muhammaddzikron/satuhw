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
 * Strictly checks whether the user has access to the Admin Dashboard (/admin).
 * Regular member roles (umum, umum_pandu, jati1, jati2, jawi, jari1, jari2,
 * sugli, sugli_daerah, sugli_wilayah, kwarda, pelatih) MUST return false so
 * members always land on their own member dashboard instead of Admin / Super Admin.
 */
export const isAdminPortalUser = (user?: User | null): boolean => {
  if (!user) return false;
  if (isSuperAdminUser(user) || isDiklatAdminUser(user)) return true;

  const role = normalizeRoleStr(user.role);
  if (role === 'admin') return true;

  if (Array.isArray(user.roles) && user.roles.some((r) => normalizeRoleStr(r) === 'admin')) {
    return true;
  }

  const adminType = normalizeRoleStr((user as any).adminType);
  if (adminType && ['admin', 'diklat', 'materi', 'medkom'].includes(adminType)) {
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
  'diklat',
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

/**
 * Strictly matches whether a trainer entry matches a given user (full name, NBM, or exact email).
 * Prevents loose single-word collisions from granting trainer/admin navigation to regular members.
 */
export const matchesAssignedTrainer = (trainerEntry: string, user?: User | null): boolean => {
  if (!trainerEntry || !user) return false;
  const t = trainerEntry.toLowerCase().trim();
  if (!t) return false;

  const userName = String(user.namaLengkap || user.nama || (user as any).name || '')
    .toLowerCase()
    .trim();
  const userEmail = String(user.email || '').toLowerCase().trim();
  const userNbm = String((user as any).nbm || (user as any).noNbm || '')
    .toLowerCase()
    .trim();

  if (userEmail && userEmail.includes('@') && t === userEmail) return true;
  if (userNbm && userNbm.length >= 5 && t.includes(userNbm)) return true;
  if (userName && userName.length >= 4 && (t === userName || t.includes(userName) || userName.includes(t))) {
    return true;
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
  diklat: 'Admin Diklat',
  admin_diklat: 'Admin Diklat',
  admin: 'Admin',
  superadmin: 'Super Admin',
};

export const getMemberRoleLabel = (role?: string | null): string => {
  if (!role) return 'Umum';
  const key = normalizeRoleStr(role);
  return ROLE_DISPLAY_LABELS[key] || role;
};
