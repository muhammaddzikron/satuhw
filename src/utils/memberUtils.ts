import { User, UserRole } from '../types';
import { normalizeTrainingKey, syncRolesAndPelatihan } from './trainingUtils';
import { isValidMemberRole } from './authRoles';
import { resolveMemberDisplayName } from './nameUtils';
import { normalizeDateForInput } from '../lib/utils';

export function isActivityDeleted(act: any, deletedIds: string[] = [], deletedTitles: string[] = []): boolean {
  if (!act) return true;
  if (act.id && deletedIds.includes(String(act.id))) return true;

  const title = (act.namaKegiatan || act.title || act.jenisPelatihan || '').trim().toLowerCase();
  if (title) {
    for (const dt of deletedTitles) {
      if (!dt) continue;
      const dtNorm = dt.trim().toLowerCase();
      if (dtNorm && title === dtNorm) {
        return true;
      }
    }
  }
  return false;
}

export function isSameActivity(a: any, b: any): boolean {
  if (!a || !b) return false;
  const idA = String(a.id || '').trim().toLowerCase();
  const idB = String(b.id || '').trim().toLowerCase();
  if (idA && idB && idA === idB) return true;

  if (
    (idA === 'keg-1' || idA === 'keg-silaturahmi-pelatih') &&
    (idB === 'keg-1' || idB === 'keg-silaturahmi-pelatih')
  ) {
    return true;
  }

  return false;
}

export const cleanData = <T extends Record<string, any>>(obj: T): T => {
  if (!obj || typeof obj !== 'object') return obj;
  const result: any = Array.isArray(obj) ? [] : {};
  for (const key in obj) {
    if (obj[key] !== undefined && typeof obj[key] !== 'function') {
      if ((key === 'id' || key === 'uid' || key === 'userId' || key === 'Id') && obj[key] !== null && obj[key] !== undefined) {
        result[key] = String(obj[key]);
      } else if (typeof obj[key] === 'object' && obj[key] !== null && !((obj[key] as any) instanceof Date)) {
        result[key] = cleanData(obj[key]);
      } else {
        result[key] = obj[key];
      }
    }
  }
  return result;
};

export function parseRolesField(rolesVal: any, roleVal: any): UserRole[] {
  const result: UserRole[] = [];

  const addRole = (r: any) => {
    if (!r) return;
    const norm = normalizeTrainingKey(r);
    if (norm && isValidMemberRole(norm) && !result.includes(norm as UserRole)) {
      result.push(norm as UserRole);
    }
  };

  const parseVal = (v: any) => {
    if (!v) return;
    if (Array.isArray(v)) {
      v.forEach(parseVal);
    } else if (typeof v === 'string') {
      const trimmed = v.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            parsed.forEach(parseVal);
            return;
          }
        } catch {}
      }
      trimmed.split(',').forEach(addRole);
    } else {
      addRole(v);
    }
  };

  parseVal(rolesVal);
  parseVal(roleVal);

  if (result.length === 0) {
    result.push('umum');
  }
  return result;
}

let _cachedMemberOverrides: Record<string, any> | null = null;
let _cachedMemberOverridesTime = 0;

export function invalidateMemberOverridesCache() {
  _cachedMemberOverrides = null;
  _cachedMemberOverridesTime = 0;
}

export function getMemberCustomOverrides(): Record<string, any> {
  const now = Date.now();
  if (_cachedMemberOverrides && now - _cachedMemberOverridesTime < 10000) {
    return _cachedMemberOverrides;
  }
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('member_custom_edits');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') {
          _cachedMemberOverrides = parsed;
          _cachedMemberOverridesTime = now;
          return parsed;
        }
      }
    }
  } catch {}
  _cachedMemberOverrides = {};
  _cachedMemberOverridesTime = now;
  return _cachedMemberOverrides;
}

export function applyMemberOverrides(member: any, customOverridesParam?: Record<string, any>): any {
  if (!member) return member;
  const customOverrides = customOverridesParam || getMemberCustomOverrides();

  const mId = member.id ? String(member.id).trim() : '';
  const mIdClean = mId.replace(/^user-/, '');
  const mEmail =
    member.email && !member.email.startsWith('member_') && !member.email.startsWith('user_')
      ? String(member.email).toLowerCase().trim()
      : '';

  const ov =
    (mId && customOverrides[mId]) ||
    (mIdClean && customOverrides[mIdClean]) ||
    (mIdClean && customOverrides[`user-${mIdClean}`]) ||
    (mEmail && customOverrides[mEmail]);

  const parseTs = (val: any): number => {
    if (!val) return 0;
    const t = Date.parse(String(val));
    return Number.isFinite(t) ? t : 0;
  };
  const memberTs = parseTs(member.updatedAt || member.updatedat);
  const ovTs = ov ? parseTs(ov.updatedAt || ov.updatedat) : 0;
  // Local override acts ONLY as a short-lived optimistic write buffer (max 2 minutes)
  // and ONLY if strictly newer than remote Spreadsheet timestamp.
  const isFreshOptimisticBuffer = ovTs > 0 && (Date.now() - ovTs) < 120_000;
  const shouldUseOverride = Boolean(ov && isFreshOptimisticBuffer && ovTs > memberTs);

  const base = shouldUseOverride ? { ...member, ...ov } : member;
  const rawRoles = parseRolesField(base.roles, base.role);
  const synced = syncRolesAndPelatihan(rawRoles, base.pelatihan || [], base.role, true);
  const resolvedName = resolveMemberDisplayName(base.namaLengkap || base.nama, base.email);
  const resolvedActiveRole =
    base.activeRole && synced.roles.includes(base.activeRole)
      ? base.activeRole
      : synced.primaryRole;

  return {
    ...base,
    namaLengkap: resolvedName,
    tanggalLahir: normalizeDateForInput(base.tanggalLahir || (base as any)?.tanggallahir || ''),
    roles: synced.roles,
    role: synced.primaryRole,
    pelatihan: synced.pelatihan,
    activeRole: resolvedActiveRole,
  };
}

export function applyMemberListOverrides(members: User[]): User[] {
  if (!Array.isArray(members)) return [];
  const overrides = getMemberCustomOverrides();
  return members.map(m => applyMemberOverrides(m, overrides));
}

export const isValidMemberName = (n?: string): boolean => {
  if (!n) return false;
  const lower = n.trim().toLowerCase();
  return lower !== '' && lower !== 'tanpa nama' && lower !== '-' && lower !== 'null' && lower !== 'undefined';
};

export function deduplicateMembers<T extends Record<string, any>>(list: T[]): T[] {
  if (!Array.isArray(list)) return [];
  const map = new Map<string, T>();

  const scoreRecord = (m: Record<string, any>) => {
    let s = 0;
    if (m.photo || m.foto) s += 3;
    if (m.nbm) s += 2;
    if (m.noHp || m.noWa) s += 2;
    if (m.asalKwarda || m.asalDaerah) s += 1;
    if (m.golongan) s += 1;
    if (Array.isArray(m.pelatihan) && m.pelatihan.length > 0) s += 2;
    if (m.status === 'active' || m.status === 'approved') s += 2;
    return s;
  };

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const email = item.email ? String(item.email).toLowerCase().trim() : '';
    const isSyntheticEmail = email.startsWith('member_') || email.startsWith('user_') || email.endsWith('@hwjateng.id');
    const id = item.id ? String(item.id).trim() : '';
    const nameKey = (item.namaLengkap || item.nama || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const kwardaKey = (item.asalKwarda || item.asalDaerah || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const key = (email && !isSyntheticEmail)
      ? `email:${email}`
      : (nameKey ? `name:${nameKey}|${kwardaKey}` : (id ? `id:${id}` : `idx:${map.size}`));

    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
    } else if (scoreRecord(item) >= scoreRecord(existing)) {
      map.set(key, { ...existing, ...item });
    }
  }

  return Array.from(map.values());
}

