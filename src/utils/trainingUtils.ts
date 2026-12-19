import { normalizeDateForInput } from '../lib/utils';
import { DEFAULT_50_QUESTIONS, TestQuestion, TestSubmission, calculateTestResult } from '../data/trainingQuestions';
import { isValidMemberRole, matchesAssignedTrainer } from './authRoles';
import { isOnlyTrainingActivity } from './activityUtils';

/**
 * Utility functions and constants for Training Levels (Tingkatan Pelatihan & Parameter Pelatih HW).
 *
 * Sesuai standarisasi parameter:
 * - Jaya Melati 1  = jayamelati1 atau jati1 (pilih salah satu / interoperable)
 * - Jaya Melati 2  = jayamelati2 atau jati2 (pilih salah satu / interoperable)
 * - Jaya Matahari 1 = jayamatahari1 atau jari1 (pilih salah satu / interoperable)
 * - Jaya Matahari 2 = jayamatahari2 atau jari2 (pilih salah satu / interoperable)
 * - Jaya Pertiwi    = jawi
 */

export type TrainingLevelKey = 'jati1' | 'jati2' | 'jari1' | 'jari2' | 'jawi';

export interface TrainingLevelConfig {
  id: TrainingLevelKey;
  aliases: string[];
  fullName: string;
  shortName: string;
  defaultFee: string;
  defaultNote?: string;
  description: string;
}

export const TRAINING_LEVELS: Record<TrainingLevelKey, TrainingLevelConfig> = {
  jati1: {
    id: 'jati1',
    aliases: ['jati1', 'jayamelati1', 'jati 1', 'jayamelati 1', 'jaya melati 1', 'jaya_melati_1', 'jm1', 'jm 1'],
    fullName: 'Jaya Melati 1',
    shortName: 'Jati 1',
    defaultFee: 'Rp 50.000',
    defaultNote: 'Konfirmasi Bayar',
    description: 'Pelatihan kepemimpinan tingkat dasar bagi calon Pembina Gerakan Kepanduan Hizbul Wathan.'
  },
  jati2: {
    id: 'jati2',
    aliases: ['jati2', 'jayamelati2', 'jati 2', 'jayamelati 2', 'jaya melati 2', 'jaya_melati_2', 'jm2', 'jm 2'],
    fullName: 'Jaya Melati 2',
    shortName: 'Jati 2',
    defaultFee: 'Rp 50.000',
    defaultNote: 'Konfirmasi Bayar',
    description: 'Pelatihan kepemimpinan tingkat lanjutan untuk memperdalam strategi pembinaan dan manajemen kwartir.'
  },
  jari1: {
    id: 'jari1',
    aliases: ['jari1', 'jayamatahari1', 'jari 1', 'jayamatahari 1', 'jaya matahari 1', 'jaya_matahari_1', 'jaya rintisan 1'],
    fullName: 'Jaya Matahari 1',
    shortName: 'Jari 1',
    defaultFee: 'Rp 50.000',
    defaultNote: 'Konfirmasi Bayar',
    description: 'Pelatihan bagi kader remaja/muda Hizbul Wathan untuk membekali kemampuan teknis memimpin regu & navigasi.'
  },
  jari2: {
    id: 'jari2',
    aliases: ['jari2', 'jayamatahari2', 'jari 2', 'jayamatahari 2', 'jaya matahari 2', 'jaya_matahari_2', 'jaya rintisan 2'],
    fullName: 'Jaya Matahari 2',
    shortName: 'Jari 2',
    defaultFee: 'Rp 50.000',
    defaultNote: 'Konfirmasi Bayar',
    description: 'Pelatihan tingkat lanjut bagi instruktur muda & pemimpin kepanduan remaja Hizbul Wathan.'
  },
  jawi: {
    id: 'jawi',
    aliases: ['jawi', 'jayapertiwi', 'jaya pertiwi', 'jaya_pertiwi', 'pertiwi'],
    fullName: 'Jaya Pertiwi',
    shortName: 'Jawi',
    defaultFee: 'Rp 50.000',
    defaultNote: 'Konfirmasi Bayar',
    description: 'Pelatihan kepanduan tingkat pembina putri & kepanduan Hizbul Wathan (Jaya Pertiwi).'
  }
};

/**
 * Normalizes any training string, parameter, or role slug into standard TrainingLevelKey or standard role.
 * e.g. "jayamelati1" -> "jati1", "jayamatahari1" -> "jari1", "jaya pertiwi" -> "jawi"
 */
export const normalizeTrainingKey = (str?: string): string => {
  if (!str) return '';
  // Clean brackets, quotes, slashes, and leading/trailing whitespace
  const rawClean = String(str).trim().replace(/^['"\[\]\\]+|['"\[\]\\]+$/g, '').trim();
  const clean = rawClean.toLowerCase().replace(/['"\[\]\\]/g, '').replace(/[\s_-]+/g, '');

  if (clean === 'jayamelati1' || clean === 'jati1' || clean === 'jm1') return 'jati1';
  if (clean === 'jayamelati2' || clean === 'jati2' || clean === 'jm2') return 'jati2';
  if (clean === 'jayamatahari1' || clean === 'jari1') return 'jari1';
  if (clean === 'jayamatahari2' || clean === 'jari2') return 'jari2';
  if (clean === 'jayapertiwi' || clean === 'jawi' || clean === 'pertiwi') return 'jawi';

  // Broader contains check if not exact
  const raw = rawClean.toLowerCase();
  if (raw.includes('jaya melati 1') || raw.includes('jati 1') || raw.includes('jayamelati 1')) return 'jati1';
  if (raw.includes('jaya melati 2') || raw.includes('jati 2') || raw.includes('jayamelati 2')) return 'jati2';
  if (raw.includes('jaya matahari 1') || raw.includes('jari 1') || raw.includes('jayamatahari 1') || raw.includes('jaya rintisan 1')) return 'jari1';
  if (raw.includes('jaya matahari 2') || raw.includes('jari 2') || raw.includes('jayamatahari 2') || raw.includes('jaya rintisan 2')) return 'jari2';
  if (raw.includes('jaya pertiwi') || raw.includes('jayapertiwi') || raw.includes('jawi')) return 'jawi';

  if (raw.includes('dewan sugli') || raw.includes('sugli_daerah') || raw.includes('sugli_wilayah') || clean === 'sugli') return 'sugli';
  if (raw.includes('admin_kwarda') || clean === 'kwarda' || raw.includes('kwarda / ptma') || raw.includes('kwarda/ptma')) return 'kwarda';
  if (clean === 'ptma' || clean === 'qabilahptma' || raw.includes('qabilah ptma')) return 'ptma';
  if (raw.includes('super_admin') || clean === 'superadmin') return 'superadmin';
  if (raw.includes('admin_pandu') || clean === 'adminpandu' || clean === 'panduadmin') return 'admin_pandu';
  if (raw.includes('admin_bendahara') || clean === 'adminbendahara' || clean === 'bendaharaadmin') return 'admin_bendahara';
  if (raw.includes('admin_petugas') || clean === 'admin') return 'admin';
  if (raw.includes('admin_diklat') || clean === 'diklat') return 'diklat';
  if (raw.includes('pelatih qabilah') || raw.includes('pelatih_qabilah') || clean === 'pelatihqabilah') return 'pelatih_qabilah';
  if (clean === 'umumpandu' || raw.includes('umum pandu')) return 'umum_pandu';
  if (clean === 'umum') return 'umum';

  return clean;
};

/**
 * Returns the human-readable display title for any training or role key/param.
 */
export const getTrainingDisplayName = (key?: string): string => {
  if (!key) return '';
  const norm = normalizeTrainingKey(key);
  switch (norm) {
    case 'jati1': return 'Jaya Melati 1';
    case 'jati2': return 'Jaya Melati 2';
    case 'jari1': return 'Jaya Matahari 1';
    case 'jari2': return 'Jaya Matahari 2';
    case 'jawi': return 'Jaya Pertiwi';
    case 'sugli': return 'Dewan Sugli';
    case 'kwarda': return 'Kwarda';
    case 'umum_pandu': return 'Umum Pandu';
    case 'umum': return 'Umum';
    case 'admin_pandu': return 'Admin Pandu';
    case 'admin_bendahara': return 'Admin Bendahara';
    case 'admin': return 'Admin';
    case 'superadmin': return 'Super Admin';
    case 'diklat': return 'Admin Diklat';
    case 'pelatih_qabilah': return 'Pelatih Qabilah';
    default:
      return key.charAt(0).toUpperCase() + key.slice(1);
  }
};

/**
 * Checks if a member has Jaya Matahari qualification / role (Jari 1, Jari 2, Pelatih Nasional, Pelatih)
 */
export const isJayaMatahariMember = (m: any): boolean => {
  if (!m) return false;

  const exactCodes = [
    'jari1', 'jari2',
    'jayamatahari1', 'jayamatahari2',
    'jaya_matahari_1', 'jaya_matahari_2'
  ];
  const targets = [
    'jaya matahari 1', 'jaya matahari 2',
    'jaya_matahari_1', 'jaya_matahari_2',
    'jari 1', 'jari 2',
    'jaya matahari',
    'pelatih nasional'
  ];

  const checkValue = (val: any): boolean => {
    if (!val) return false;
    if (Array.isArray(val)) {
      return val.some(v => checkValue(v));
    }
    if (typeof val === 'string') {
      const lower = val.toLowerCase().trim();
      if (lower.startsWith('[') && lower.endsWith(']')) {
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) return parsed.some(v => checkValue(v));
        } catch (e) {}
      }
      if (exactCodes.includes(lower)) return true;
      return targets.some(t => lower.includes(t));
    }
    return false;
  };

  return (
    checkValue(m.role) ||
    checkValue(m.roles) ||
    checkValue(m.activeRole) ||
    checkValue(m.golongan) ||
    checkValue(m.golonganPelatih) ||
    checkValue(m.pelatihan) ||
    checkValue(m.tingkat) ||
    checkValue(m.tingkatan)
  );
};

/**
 * Extracts raw role tokens strictly from member role / access fields
 * (roles, role, activeRole, hakAkses) — never from pelatihan history or golongan.
 */
const extractMemberRoleTokens = (m: any): string[] => {
  if (!m) return [];
  const sources = [m.roles, m.role, m.activeRole, m.hakAkses];
  const tokens: string[] = [];

  const pushVal = (val: any) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(pushVal);
      return;
    }
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            parsed.forEach(pushVal);
            return;
          }
        } catch {}
      }
      trimmed.split(/[,;|/]+/).forEach((part) => {
        const clean = part.trim().toLowerCase();
        if (clean) tokens.push(clean);
      });
      return;
    }
    const str = String(val).trim().toLowerCase();
    if (str) tokens.push(str);
  };

  sources.forEach(pushVal);
  return tokens;
};

/**
 * Checks if a member has Jaya Matahari 1 role (Jari 1, jaya_matahari_1)
 * strictly from role/hakAkses fields (excludes Jari 2 / pelatihan history).
 */
export const isJayaMatahari1Member = (m: any): boolean => {
  if (!m) return false;
  const tokens = extractMemberRoleTokens(m);
  return tokens.some((tok) => {
    const cleanSpace = tok.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const compact = cleanSpace.replace(/\s+/g, '');
    if (
      compact === 'jari1' ||
      compact === 'jayamatahari1' ||
      compact === 'jayarintisan1'
    ) {
      return true;
    }
    if (/\b(?:jaya\s*matahari|jari|jaya\s*rintisan)\s*(?:1|i)\b/i.test(cleanSpace)) {
      return true;
    }
    return normalizeTrainingKey(tok) === 'jari1';
  });
};

/**
 * Checks if a member has Jaya Melati 1 qualification / role
 */
export const isJayaMelati1Member = (m: any): boolean => {
  if (!m) return false;
  const checkValue = (val: any): boolean => {
    if (!val) return false;
    if (Array.isArray(val)) return val.some(v => checkValue(v));
    if (typeof val === 'string') {
      const lower = val.toLowerCase().trim();
      if (lower.startsWith('[') && lower.endsWith(']')) {
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) return parsed.some(v => checkValue(v));
        } catch (e) {}
      }
      return lower.includes('jati1') || lower.includes('jati 1') || lower.includes('melati 1') || lower.includes('jayamelati 1') || lower.includes('jayamelati1');
    }
    return false;
  };
  return checkValue(m.role) || checkValue(m.roles) || checkValue(m.activeRole) || checkValue(m.golonganPelatih) || checkValue(m.pelatihan) || checkValue(m.golongan);
};

/**
 * Checks if a member has Jaya Melati 2 role (Jati 2, jaya_melati_2)
 * strictly from role/hakAkses fields (never from pelatihan/golongan).
 */
export const isJayaMelati2Member = (m: any): boolean => {
  if (!m) return false;
  const tokens = extractMemberRoleTokens(m);
  return tokens.some((tok) => {
    const cleanSpace = tok.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const compact = cleanSpace.replace(/\s+/g, '');
    if (
      compact === 'jati2' ||
      compact === 'jayamelati2' ||
      compact === 'jm2'
    ) {
      return true;
    }
    if (/\b(?:jaya\s*melati|jati|jm)\s*(?:2|ii)\b/i.test(cleanSpace)) {
      return true;
    }
    return normalizeTrainingKey(tok) === 'jati2';
  });
};

/**
 * Checks if two training keys / strings refer to the same training level.
 * e.g. isSameTrainingLevel('jayamelati1', 'jati1') => true
 *      isSameTrainingLevel('jaya pertiwi', 'jawi') => true
 */
export const isSameTrainingLevel = (valA?: string, valB?: string): boolean => {
  if (!valA || !valB) return false;
  const normA = normalizeTrainingKey(valA);
  const normB = normalizeTrainingKey(valB);
  return normA !== '' && normA === normB;
};

/**
 * Standard list of training level options for dropdowns, filters, and settings.
 */
export const STANDARD_TRAINING_OPTIONS = [
  { id: 'jati1', paramAlt: 'jayamelati1', title: 'Jaya Melati 1', short: 'Jati 1', fee: 'Rp 50.000' },
  { id: 'jati2', paramAlt: 'jayamelati2', title: 'Jaya Melati 2', short: 'Jati 2', fee: 'Rp 50.000' },
  { id: 'jari1', paramAlt: 'jayamatahari1', title: 'Jaya Matahari 1', short: 'Jari 1', fee: 'Rp 50.000' },
  { id: 'jari2', paramAlt: 'jayamatahari2', title: 'Jaya Matahari 2', short: 'Jari 2', fee: 'Rp 50.000' },
  { id: 'jawi',  paramAlt: 'jayapertiwi',   title: 'Jaya Pertiwi',   short: 'Jawi',   fee: 'Rp 50.000' },
];

/**
 * Default training types list for form selection
 */
export const DEFAULT_TRAINING_TYPES = [
  'Jaya Melati 1',
  'Jaya Melati 2',
  'Jaya Matahari 1',
  'Jaya Matahari 2',
  'Jaya Pertiwi'
];

/**
 * Default upgrade fees configuration
 */
export const DEFAULT_UPGRADE_FEES = [
  { id: 'sugli', label: 'Dewan Sugli', value: 'Rp 0', note: 'Ajuan + SK via WhatsApp' },
  { id: 'kwarda', label: 'Kwarda', value: 'Rp 0', note: 'Ajuan + SK via WhatsApp' },
  { id: 'jati1', label: 'Jaya Melati 1', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
  { id: 'jati2', label: 'Jaya Melati 2', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
  { id: 'jari1', label: 'Jaya Matahari 1', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
  { id: 'jari2', label: 'Jaya Matahari 2', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
  { id: 'jawi', label: 'Jaya Pertiwi', value: 'Rp 50.000', note: 'Konfirmasi Bayar' },
];

/**
 * Standard training options in Pelatihan Diikuti UI
 */
export const PELATIHAN_OPTIONS = [
  { key: 'Jati 1', label: 'Jaya Melati 1 (Jati 1)', roleKey: 'jati1' },
  { key: 'Jati 2', label: 'Jaya Melati 2 (Jati 2)', roleKey: 'jati2' },
  { key: 'Jari 1', label: 'Jaya Matahari 1 (Jari 1)', roleKey: 'jari1' },
  { key: 'Jari 2', label: 'Jaya Matahari 2 (Jari 2)', roleKey: 'jari2' },
  { key: 'Jawi',   label: 'Jaya Pertiwi (Jawi)',   roleKey: 'jawi'  }
];

/**
 * Checks if a specific training item is selected in a member's pelatihan array.
 */
export const isPelatihanSelected = (pelatihanList: string[] = [], key: string): boolean => {
  if (!Array.isArray(pelatihanList) || pelatihanList.length === 0) return false;
  const cleanKey = key.toLowerCase().trim();
  return pelatihanList.some((p: string) => {
    const cleanP = String(p).toLowerCase().trim();
    if (cleanP === cleanKey) return true;
    if (cleanKey === 'jati 1' && (cleanP.includes('jati 1') || cleanP.includes('jati1') || cleanP.includes('melati 1') || cleanP.includes('melati1'))) return true;
    if (cleanKey === 'jati 2' && (cleanP.includes('jati 2') || cleanP.includes('jati2') || cleanP.includes('melati 2') || cleanP.includes('melati2'))) return true;
    if (cleanKey === 'jari 1' && (cleanP.includes('jari 1') || cleanP.includes('jari1') || cleanP.includes('matahari 1') || cleanP.includes('matahari1'))) return true;
    if (cleanKey === 'jari 2' && (cleanP.includes('jari 2') || cleanP.includes('jari2') || cleanP.includes('matahari 2') || cleanP.includes('matahari2'))) return true;
    if (cleanKey === 'jawi' && (cleanP.includes('jawi') || cleanP.includes('pertiwi') || cleanP.includes('wisata'))) return true;
    return false;
  });
};

/**
 * Normalizes roles and pelatihan arrays cleanly while keeping Hak Akses (Role) strictly authoritative:
 * - Member roles MUST NEVER be auto-added or escalated from `pelatihan` history strings.
 * - Only canonical SATU HW role keys (`isValidMemberRole`) are allowed in `roles`.
 * - Training history (`pelatihan`) is preserved cleanly without mutating access roles.
 */
export const syncRolesAndPelatihan = (
  rawRoles: any,
  rawPelatihan: any,
  explicitPrimaryRole?: string,
  _rolesAuthoritative: boolean = true
): { roles: string[]; pelatihan: string[]; primaryRole: string } => {
  const rolesSet = new Set<string>();

  const addRole = (r: any) => {
    if (!r) return;
    if (Array.isArray(r)) {
      r.forEach(addRole);
    } else if (typeof r === 'string') {
      const trimmed = r.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            parsed.forEach(addRole);
            return;
          }
        } catch (e) {}
      }
      trimmed.split(',').forEach(s => {
        const norm = normalizeTrainingKey(s);
        if (norm && isValidMemberRole(norm)) rolesSet.add(norm);
      });
    } else {
      const norm = normalizeTrainingKey(String(r));
      if (norm && isValidMemberRole(norm)) rolesSet.add(norm);
    }
  };
  addRole(rawRoles);
  if (explicitPrimaryRole) {
    addRole(explicitPrimaryRole);
  }

  const pelatihanSet = new Set<string>();
  const addPelatihan = (p: any) => {
    if (!p) return;
    if (Array.isArray(p)) {
      p.forEach(addPelatihan);
    } else if (typeof p === 'string') {
      const trimmed = p.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            parsed.forEach(addPelatihan);
            return;
          }
        } catch (e) {}
      }
      trimmed.split(',').forEach(s => {
        const clean = s.trim().replace(/^['"\[\]\\]+|['"\[\]\\]+$/g, '').trim();
        if (clean) pelatihanSet.add(clean);
      });
    } else {
      const clean = String(p).trim();
      if (clean) pelatihanSet.add(clean);
    }
  };
  addPelatihan(rawPelatihan);

  // One-way only (approved role -> ensure corresponding training badge exists in pelatihan).
  // NEVER infer or auto-add roles from pelatihan history!
  const trainingRolesMapping = [
    { roleKey: 'jati1', trainingName: 'Jati 1', pattern: /(jati\s*1|melati\s*1)/i },
    { roleKey: 'jati2', trainingName: 'Jati 2', pattern: /(jati\s*2|melati\s*2)/i },
    { roleKey: 'jari1', trainingName: 'Jari 1', pattern: /(jari\s*1|matahari\s*1)/i },
    { roleKey: 'jari2', trainingName: 'Jari 2', pattern: /(jari\s*2|matahari\s*2)/i },
    { roleKey: 'jawi', trainingName: 'Jawi', pattern: /(jawi|pertiwi)/i }
  ];

  trainingRolesMapping.forEach(({ roleKey, trainingName, pattern }) => {
    if (rolesSet.has(roleKey)) {
      if (!Array.from(pelatihanSet).some(p => pattern.test(p))) {
        pelatihanSet.add(trainingName);
      }
    }
  });

  if (rolesSet.size === 0) rolesSet.add('umum');

  const finalRoles = Array.from(rolesSet);
  let primaryRole = 'umum';

  const normExplicit = explicitPrimaryRole ? normalizeTrainingKey(explicitPrimaryRole) : '';
  if (normExplicit && isValidMemberRole(normExplicit) && finalRoles.includes(normExplicit)) {
    primaryRole = normExplicit;
  } else {
    const rolePriority = ['superadmin', 'admin', 'admin_bendahara', 'admin_pandu', 'diklat', 'admin_diklat', 'kwarda', 'admin_kwarda', 'pelatih_qabilah', 'sugli', 'dewan_sugli', 'jari2', 'jari1', 'jati2', 'jati1', 'jawi', 'umum'];
    for (const pr of rolePriority) {
      if (finalRoles.includes(pr)) {
        primaryRole = pr;
        break;
      }
    }
  }

  return {
    roles: finalRoles,
    pelatihan: Array.from(pelatihanSet),
    primaryRole
  };
};

/**
 * Normalizes participant name for deduplication & matching.
 * Strips punctuation (such as apostrophes like "Nida'"), whitespace, and lowercases.
 */
export const normalizeParticipantName = (name?: string): string => {
  if (!name) return '';
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

const normalizePhoneForMatch = (raw: any): string => {
  let digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0062')) digits = '62' + digits.slice(4);
  else if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('8')) digits = '62' + digits;
  return digits.length >= 9 ? digits : '';
};

const isSyntheticUserId = (uid: string): boolean => {
  const low = uid.toLowerCase();
  return (
    !low ||
    low.startsWith('manual-') ||
    low.startsWith('user-manual-') ||
    low.startsWith('guest-') ||
    low.startsWith('local-') ||
    low.startsWith('app-') ||
    low.startsWith('training-') ||
    low.startsWith('peserta-')
  );
};

const normalizeKtaForMatch = (raw: any): string => {
  return String(raw || '').replace(/[^a-z0-9]/gi, '').toLowerCase().trim();
};

/**
 * Checks if two training application objects belong to the exact same person and training program.
 */
export const isSameTrainingParticipant = (a: any, b: any): boolean => {
  if (!a || !b) return false;

  // 1. Direct ID match
  if (a.id && b.id && String(a.id).trim() === String(b.id).trim()) return true;

  // 2. Program / activity check
  const actIdA = String(a.activityId || a.kegiatanId || '').trim();
  const actIdB = String(b.activityId || b.kegiatanId || '').trim();
  if (actIdA && actIdB && actIdA !== actIdB) {
    return false;
  }
  if (!(actIdA && actIdB && actIdA === actIdB)) {
    const progA = normalizeTrainingKey(a.pelatihanAkanDiikuti || a.jenisPelatihan || a.tingkatan || 'jati1');
    const progB = normalizeTrainingKey(b.pelatihanAkanDiikuti || b.jenisPelatihan || b.tingkatan || 'jati1');
    if (progA && progB && progA !== progB) {
      return false;
    }
  }

  const uidA = String(a.userId || '').trim();
  const uidB = String(b.userId || '').trim();
  const emailA = String(a.email || '').toLowerCase().trim();
  const emailB = String(b.email || '').toLowerCase().trim();
  const ktaA = normalizeKtaForMatch(a.noKta || a.nomorKta || a.kta || a.nbm);
  const ktaB = normalizeKtaForMatch(b.noKta || b.nomorKta || b.kta || b.nbm);
  const phoneA = normalizePhoneForMatch(a.noWa || a.noHp || a.whatsapp || a.phone);
  const phoneB = normalizePhoneForMatch(b.noWa || b.noHp || b.whatsapp || b.phone);

  // 3. Strong positive matches BEFORE rejecting on mismatched synthetic IDs or unnormalized fields
  const hasRealEmailA = emailA.includes('@');
  const hasRealEmailB = emailB.includes('@');
  if (hasRealEmailA && hasRealEmailB && emailA === emailB) return true;
  if (ktaA && ktaB && ktaA.length >= 4 && ktaA === ktaB) return true;
  if (uidA && uidB && !isSyntheticUserId(uidA) && !isSyntheticUserId(uidB) && uidA === uidB) return true;

  // 4. Explicit distinct checks when strong identifiers conflict
  if (uidA && uidB && !isSyntheticUserId(uidA) && !isSyntheticUserId(uidB) && uidA !== uidB) {
    return false;
  }
  if (hasRealEmailA && hasRealEmailB && emailA !== emailB) {
    return false;
  }
  if (ktaA && ktaB && ktaA.length >= 4 && ktaB.length >= 4 && ktaA !== ktaB) {
    return false;
  }
  if (phoneA && phoneB && phoneA !== phoneB) {
    return false;
  }

  // 5. Remaining positive matches
  if (uidA && uidB && uidA === uidB) return true;
  if (phoneA && phoneB && phoneA === phoneB) return true;

  // 6. Full name match (only if no conflicting email/KTA/phone/real uid)
  const nameA = normalizeParticipantName(a.nama || a.namaLengkap);
  const nameB = normalizeParticipantName(b.nama || b.namaLengkap);
  if (nameA && nameB && nameA.length >= 4 && nameA === nameB) {
    return true;
  }

  return false;
};

/**
 * Consolidates and merges a raw array of training applications into unique, deduplicated participants.
 * Automatically deep-merges attendance, assignments, and test scores.
 */
export const consolidateTrainingApplications = (rawApps: any[]): any[] => {
  if (!Array.isArray(rawApps) || rawApps.length === 0) return [];

  const sysEmails = ['admin@hwjateng.com', 'materihw@gmail.com', 'medkom@hwjateng.com', 'admin@hw.org'];
  const clusters: any[][] = [];

  for (const raw of rawApps) {
    if (!raw) continue;
    const name = String(raw.nama || raw.namaLengkap || '').trim();
    const email = String(raw.email || '').toLowerCase().trim();

    // Filter out obvious invalid / system entries
    if (sysEmails.includes(email)) continue;
    if (!name || name === '-' || name.toLowerCase() === 'tanpa nama' || name.includes('@')) continue;
    if (raw.status === 'deleted') continue;
    if (raw.id && (String(raw.id).startsWith('training-100') || String(raw.id).startsWith('train-api-placeholder'))) continue;

    // Find existing cluster
    const foundCluster = clusters.find(cluster => 
      cluster.some(item => isSameTrainingParticipant(item, raw))
    );

    if (foundCluster) {
      foundCluster.push(raw);
    } else {
      clusters.push([raw]);
    }
  }

  // Merge each cluster into a single consolidated record
  return clusters.map(cluster => {
    const parseTs = (val: any): number => {
      if (!val) return 0;
      const ms = Date.parse(String(val));
      return Number.isFinite(ms) ? ms : 0;
    };

    // If participant was freshly re-added (freshStartAt), ignore any older records from before that timestamp
    let latestFreshStartTs = 0;
    let latestFreshStartAt = '';
    for (const it of cluster) {
      const fsTs = parseTs(it?.freshStartAt);
      if (fsTs > latestFreshStartTs) {
        latestFreshStartTs = fsTs;
        latestFreshStartAt = String(it.freshStartAt);
      }
    }
    const effectiveCluster =
      latestFreshStartTs > 0
        ? cluster.filter((it) => {
            if (parseTs(it?.freshStartAt) >= latestFreshStartTs) return true;
            const recTs = parseTs(it?.updatedAt || it?.createdAt || it?.tanggalAjuan || it?.tanggalDaftar);
            return recTs >= latestFreshStartTs;
          })
        : cluster;
    const activeCluster = effectiveCluster.length > 0 ? effectiveCluster : cluster;

    // Priority ordering for base object (prefer newest updatedAt, then approved/terverifikasi with richer data)
    const sorted = [...activeCluster].sort((a, b) => {
      const tsA = parseTs(a.updatedAt || a.validasiPiagamAt || a.createdAt || a.tanggalDaftar);
      const tsB = parseTs(b.updatedAt || b.validasiPiagamAt || b.createdAt || b.tanggalDaftar);
      if (tsB !== tsA) return tsB - tsA;
      const scoreStatus = (s: string) => (s === 'approved' || s === 'terverifikasi' || s === 'disetujui') ? 3 : s === 'pending' ? 2 : 1;
      const sa = scoreStatus(a.status) + (a.photo ? 1 : 0) + (a.preTestScore !== undefined ? 1 : 0) + (a.postTestScore !== undefined ? 1 : 0);
      const sb = scoreStatus(b.status) + (b.photo ? 1 : 0) + (b.preTestScore !== undefined ? 1 : 0) + (b.postTestScore !== undefined ? 1 : 0);
      return sb - sa;
    });

    const base = { ...sorted[0] };

    // Deep merge fields
    const mergedKehadiranObj: Record<string, any> = {};
    const mergedTasksMap = new Map<string, any>();
    let mergedPreScore: any = undefined;
    let mergedPreData: any = '';
    let mergedPreSubmittedAt: any = '';
    let bestPreTs = -1;
    let bestPreAttempt = 0;
    let bestPreAnswerCount = 0;
    let mergedPostScore: any = undefined;
    let mergedPostData: any = '';
    let mergedPostSubmittedAt: any = '';
    let bestPostTs = -1;
    let bestPostAttempt = 0;
    let bestPostAnswerCount = 0;
    let bestPhoto = '';
    let bestUserId = '';
    let bestEmail = '';
    let bestNoWa = '';
    let bestNbm = '';
    let bestNoKta = '';
    let bestAsalDaerah = '';
    let bestTempatLahir = '';
    let bestTanggalLahir = '';
    let bestJenisKelamin = '';
    let bestQabilah = '';
    let bestActivityId = '';
    let bestJenisPelatihan = '';
    let bestPelatihGolongan = '';
    let bestStatusPembayaran = '';
    let bestNilai = '';
    let bestNilaiTs = -1;
    let bestRemark = '';
    let bestRemarkTs = -1;
    let bestStatusKelulusan = '';
    let bestStatusKelulusanTs = -1;
    let bestValidasiPiagam: boolean | undefined = undefined;
    let bestValidasiPiagamAt = '';
    let bestValidasiPiagamTs = -1;
    let newestUpdatedAt = '';
    let newestUpdatedTs = -1;

    for (const item of activeCluster) {
      const itemTs = parseTs(item.updatedAt || item.validasiPiagamAt || item.createdAt || item.tanggalDaftar);
      if (itemTs > newestUpdatedTs && (item.updatedAt || item.validasiPiagamAt)) {
        newestUpdatedTs = itemTs;
        newestUpdatedAt = String(item.updatedAt || item.validasiPiagamAt);
      }

      if (!bestPhoto && item.photo) bestPhoto = item.photo;
      if (!bestUserId && item.userId) bestUserId = item.userId;
      if (!bestEmail && item.email && item.email.includes('@')) bestEmail = item.email;
      if (!bestNoWa && (item.noWa || item.noHp)) bestNoWa = item.noWa || item.noHp;
      if (!bestNbm && (item.nbm || item.noKta || item.nomorKta)) bestNbm = item.nbm || item.noKta || item.nomorKta;
      if (!bestNoKta && (item.noKta || item.nomorKta || item.nbm)) bestNoKta = item.noKta || item.nomorKta || item.nbm;
      if (!bestAsalDaerah && item.asalDaerah) bestAsalDaerah = item.asalDaerah;
      if (!bestTempatLahir && (item.tempatLahir || (item as any)?.tempatlahir)) bestTempatLahir = item.tempatLahir || (item as any)?.tempatlahir;
      if (!bestTanggalLahir && (item.tanggalLahir || (item as any)?.tanggallahir)) bestTanggalLahir = item.tanggalLahir || (item as any)?.tanggallahir;
      if (!bestJenisKelamin && item.jenisKelamin) bestJenisKelamin = item.jenisKelamin;
      if (!bestQabilah && item.qabilah) bestQabilah = item.qabilah;
      if (!bestActivityId && item.activityId) bestActivityId = item.activityId;
      if (!bestJenisPelatihan && item.jenisPelatihan) bestJenisPelatihan = item.jenisPelatihan;
      if (!bestPelatihGolongan && item.pelatihGolongan) bestPelatihGolongan = item.pelatihGolongan;
      if (!bestStatusPembayaran && item.statusPembayaran) bestStatusPembayaran = item.statusPembayaran;

      // Latest nilai, remark, statusKelulusan, and validasiPiagam win by updatedAt timestamp
      if (item.nilai !== undefined && item.nilai !== null && item.nilai !== '') {
        if (!bestNilai || itemTs >= bestNilaiTs) {
          bestNilai = item.nilai;
          bestNilaiTs = itemTs;
        }
      }
      if (item.remark) {
        if (!bestRemark || itemTs >= bestRemarkTs) {
          bestRemark = item.remark;
          bestRemarkTs = itemTs;
        }
      }
      if (item.statusKelulusan) {
        if (
          !bestStatusKelulusan ||
          itemTs > bestStatusKelulusanTs ||
          (itemTs === bestStatusKelulusanTs && item.statusKelulusan === 'Lulus')
        ) {
          bestStatusKelulusan = item.statusKelulusan;
          bestStatusKelulusanTs = itemTs;
        }
      }
      if (item.validasiPiagam !== undefined && item.validasiPiagam !== null && item.validasiPiagam !== '') {
        const valTs = parseTs(item.validasiPiagamAt || item.updatedAt);
        const boolVal = item.validasiPiagam === true || item.validasiPiagam === 'true';
        if (
          bestValidasiPiagam === undefined ||
          valTs > bestValidasiPiagamTs ||
          (valTs === bestValidasiPiagamTs && boolVal)
        ) {
          bestValidasiPiagam = boolVal;
          bestValidasiPiagamTs = valTs;
          if (item.validasiPiagamAt) bestValidasiPiagamAt = String(item.validasiPiagamAt);
        }
      }

      // Extract Pre Test Score & Data — newest submission / higher attempt / richer answers wins
      const rawPre = item.preTestData || (item as any)?.pretestdata || (item as any)?.pre_test_data;
      let parsedPreObj: any = null;
      if (rawPre) {
        try {
          parsedPreObj = typeof rawPre === 'string' ? JSON.parse(rawPre) : rawPre;
        } catch {
          parsedPreObj = null;
        }
      }
      const rawPreScoreField =
        item.preTestScore !== undefined && item.preTestScore !== null && item.preTestScore !== ''
          ? Number(item.preTestScore)
          : (item as any)?.pretestscore !== undefined && (item as any)?.pretestscore !== null && (item as any)?.pretestscore !== ''
            ? Number((item as any)?.pretestscore)
            : (item as any)?.pre_test_score !== undefined && (item as any)?.pre_test_score !== null && (item as any)?.pre_test_score !== ''
              ? Number((item as any)?.pre_test_score)
              : undefined;
      const parsedPreScoreVal =
        parsedPreObj && parsedPreObj.score !== undefined && parsedPreObj.score !== null && parsedPreObj.score !== ''
          ? Number(parsedPreObj.score)
          : undefined;
      const candPreScore =
        parsedPreScoreVal !== undefined && !isNaN(parsedPreScoreVal) && (rawPreScoreField === undefined || isNaN(rawPreScoreField) || (rawPreScoreField === 0 && parsedPreScoreVal > 0))
          ? parsedPreScoreVal
          : rawPreScoreField !== undefined && !isNaN(rawPreScoreField)
            ? rawPreScoreField
            : parsedPreScoreVal !== undefined && !isNaN(parsedPreScoreVal)
              ? parsedPreScoreVal
              : undefined;
      const candPreTime =
        parsedPreObj?.submittedAt ||
        item.preTestSubmittedAt ||
        (item as any)?.pretestsubmittedat ||
        (item as any)?.pre_test_submitted_at ||
        '';
      const candPreTs = parseTs(candPreTime);
      const candPreAttempt = Number(parsedPreObj?.attemptNumber || 0);
      const candPreAnswerCount =
        parsedPreObj && typeof parsedPreObj.answers === 'object' && parsedPreObj.answers !== null
          ? Object.values(parsedPreObj.answers).filter((v) => String(v ?? '').trim() !== '').length
          : 0;

      if (candPreScore !== undefined && !isNaN(candPreScore)) {
        const shouldReplacePre =
          mergedPreScore === undefined ||
          candPreTs > bestPreTs ||
          (candPreTs === bestPreTs && candPreAttempt > bestPreAttempt) ||
          (candPreTs === bestPreTs && candPreAttempt === bestPreAttempt && candPreAnswerCount > bestPreAnswerCount);

        if (shouldReplacePre) {
          const scoreChanged = mergedPreScore !== undefined && Number(mergedPreScore) !== Number(candPreScore);
          mergedPreScore = candPreScore;
          bestPreTs = candPreTs;
          bestPreAttempt = candPreAttempt;
          bestPreAnswerCount = candPreAnswerCount;
          if (candPreTime) mergedPreSubmittedAt = candPreTime;
          if (rawPre) {
            mergedPreData = typeof rawPre === 'string' ? rawPre : JSON.stringify(rawPre);
          } else if (scoreChanged) {
            mergedPreData = '';
          }
        } else if (
          rawPre &&
          candPreAnswerCount > bestPreAnswerCount &&
          Number(candPreScore) === Number(mergedPreScore)
        ) {
          mergedPreData = typeof rawPre === 'string' ? rawPre : JSON.stringify(rawPre);
          bestPreAnswerCount = candPreAnswerCount;
        } else if (!mergedPreData && rawPre && Number(candPreScore) === Number(mergedPreScore)) {
          mergedPreData = typeof rawPre === 'string' ? rawPre : JSON.stringify(rawPre);
          bestPreAnswerCount = candPreAnswerCount;
        }
      } else if (!mergedPreData && rawPre) {
        mergedPreData = typeof rawPre === 'string' ? rawPre : JSON.stringify(rawPre);
        bestPreAnswerCount = candPreAnswerCount;
        if (!mergedPreSubmittedAt && candPreTime) mergedPreSubmittedAt = candPreTime;
      }

      // Extract Post Test Score & Data — newest submission / higher attempt / richer answers wins
      const rawPost = item.postTestData || (item as any)?.posttestdata || (item as any)?.post_test_data;
      let parsedPostObj: any = null;
      if (rawPost) {
        try {
          parsedPostObj = typeof rawPost === 'string' ? JSON.parse(rawPost) : rawPost;
        } catch {
          parsedPostObj = null;
        }
      }
      const rawPostScoreField =
        item.postTestScore !== undefined && item.postTestScore !== null && item.postTestScore !== ''
          ? Number(item.postTestScore)
          : (item as any)?.posttestscore !== undefined && (item as any)?.posttestscore !== null && (item as any)?.posttestscore !== ''
            ? Number((item as any)?.posttestscore)
            : (item as any)?.post_test_score !== undefined && (item as any)?.post_test_score !== null && (item as any)?.post_test_score !== ''
              ? Number((item as any)?.post_test_score)
              : undefined;
      const parsedPostScoreVal =
        parsedPostObj && parsedPostObj.score !== undefined && parsedPostObj.score !== null && parsedPostObj.score !== ''
          ? Number(parsedPostObj.score)
          : undefined;
      const candPostScore =
        parsedPostScoreVal !== undefined && !isNaN(parsedPostScoreVal) && (rawPostScoreField === undefined || isNaN(rawPostScoreField) || (rawPostScoreField === 0 && parsedPostScoreVal > 0))
          ? parsedPostScoreVal
          : rawPostScoreField !== undefined && !isNaN(rawPostScoreField)
            ? rawPostScoreField
            : parsedPostScoreVal !== undefined && !isNaN(parsedPostScoreVal)
              ? parsedPostScoreVal
              : undefined;
      const candPostTime =
        parsedPostObj?.submittedAt ||
        item.postTestSubmittedAt ||
        (item as any)?.posttestsubmittedat ||
        (item as any)?.post_test_submitted_at ||
        '';
      const candPostTs = parseTs(candPostTime);
      const candPostAttempt = Number(parsedPostObj?.attemptNumber || 0);
      const candPostAnswerCount =
        parsedPostObj && typeof parsedPostObj.answers === 'object' && parsedPostObj.answers !== null
          ? Object.values(parsedPostObj.answers).filter((v) => String(v ?? '').trim() !== '').length
          : 0;

      if (candPostScore !== undefined && !isNaN(candPostScore)) {
        const shouldReplacePost =
          mergedPostScore === undefined ||
          candPostTs > bestPostTs ||
          (candPostTs === bestPostTs && candPostAttempt > bestPostAttempt) ||
          (candPostTs === bestPostTs && candPostAttempt === bestPostAttempt && candPostAnswerCount > bestPostAnswerCount);

        if (shouldReplacePost) {
          const scoreChanged = mergedPostScore !== undefined && Number(mergedPostScore) !== Number(candPostScore);
          mergedPostScore = candPostScore;
          bestPostTs = candPostTs;
          bestPostAttempt = candPostAttempt;
          bestPostAnswerCount = candPostAnswerCount;
          if (candPostTime) mergedPostSubmittedAt = candPostTime;
          if (rawPost) {
            mergedPostData = typeof rawPost === 'string' ? rawPost : JSON.stringify(rawPost);
          } else if (scoreChanged) {
            mergedPostData = '';
          }
        } else if (
          rawPost &&
          candPostAnswerCount > bestPostAnswerCount &&
          Number(candPostScore) === Number(mergedPostScore)
        ) {
          mergedPostData = typeof rawPost === 'string' ? rawPost : JSON.stringify(rawPost);
          bestPostAnswerCount = candPostAnswerCount;
        } else if (!mergedPostData && rawPost && Number(candPostScore) === Number(mergedPostScore)) {
          mergedPostData = typeof rawPost === 'string' ? rawPost : JSON.stringify(rawPost);
          bestPostAnswerCount = candPostAnswerCount;
        }
      } else if (!mergedPostData && rawPost) {
        mergedPostData = typeof rawPost === 'string' ? rawPost : JSON.stringify(rawPost);
        bestPostAnswerCount = candPostAnswerCount;
        if (!mergedPostSubmittedAt && candPostTime) mergedPostSubmittedAt = candPostTime;
      }

      // Merge Attendance (Kehadiran) — canonicalize alias session keys & keep newest entry (including cancellation tombstones)
      const rawKehadiran = item.kehadiran || (item as any)?.presensi || (item as any)?.attendance;
      if (rawKehadiran) {
        try {
          const kObj = typeof rawKehadiran === 'string' ? JSON.parse(rawKehadiran) : rawKehadiran;
          if (kObj && typeof kObj === 'object') {
            const getCanonicalSessionKey = (rawKey: string): string => {
              const trimmed = String(rawKey || '').trim();
              const numMatch = trimmed.match(/^(?:sesi[\s_-]*|materi[\s_-]*)?(\d+)$/i);
              return numMatch ? `Sesi ${numMatch[1]}` : trimmed;
            };
            Object.entries(kObj).forEach(([sessId, entry]) => {
              const canonicalKey = getCanonicalSessionKey(sessId);
              const existing = mergedKehadiranObj[canonicalKey];
              if (!existing) {
                mergedKehadiranObj[canonicalKey] = entry;
                return;
              }
              const existingTs = typeof existing === 'object' && existing !== null ? parseTs(existing.timestamp) : 0;
              const nextTs = typeof entry === 'object' && entry !== null ? parseTs((entry as any).timestamp) : 0;
              const existingIsObj = typeof existing === 'object' && existing !== null;
              const nextIsObj = typeof entry === 'object' && entry !== null;
              if (nextTs > existingTs || (nextTs === existingTs && nextIsObj && !existingIsObj)) {
                mergedKehadiranObj[canonicalKey] = entry;
              }
            });
          }
        } catch (e) {}
      }

      // Merge Assignments (Tugas & Penugasan Wajib 2) — keep newest updatedAt / submittedAt per key
      const rawTugas = item.tugas || (item as any)?.tasks || (item as any)?.penugasan;
      if (rawTugas) {
        try {
          const tArr = Array.isArray(rawTugas) ? rawTugas : JSON.parse(rawTugas);
          if (Array.isArray(tArr)) {
            tArr.forEach((t: any) => {
              if (t && (t.title || t.id || t.link || t.materiId)) {
                const key = String(t.id || t.materiId || t.title || t.link);
                const prev = mergedTasksMap.get(key);
                if (!prev) {
                  mergedTasksMap.set(key, t);
                } else {
                  const prevTs = Math.max(parseTs(prev.updatedAt), parseTs(prev.submittedAt));
                  const nextTs = Math.max(parseTs(t.updatedAt), parseTs(t.submittedAt));
                  const prevScore = Number(prev.score ?? prev.nilai ?? 0);
                  const nextScore = Number(t.score ?? t.nilai ?? 0);
                  if (nextTs > prevTs || (nextTs === prevTs && nextScore > prevScore)) {
                    mergedTasksMap.set(key, t);
                  }
                }
              }
            });
          }
        } catch (e) {}
      }
    }

    const mergedTasksList = Array.from(mergedTasksMap.values());

    const resolvedTempat = (bestTempatLahir || base.tempatLahir || (base as any)?.tempatlahir || '').trim();
    const resolvedTanggal = normalizeDateForInput(bestTanggalLahir || base.tanggalLahir || (base as any)?.tanggallahir || '');

    const rawStatus = (base.status || '').toString().toLowerCase().trim();
    let normStatus: 'pending' | 'approved' | 'rejected' = 'pending';
    if (rawStatus === 'approved' || rawStatus === 'aktif' || rawStatus === 'disetujui' || rawStatus === 'sukses' || rawStatus === 'terbit' || rawStatus === 'active' || rawStatus === 'terverifikasi') {
      normStatus = 'approved';
    } else if (rawStatus === 'rejected' || rawStatus === 'ditolak') {
      normStatus = 'rejected';
    } else {
      normStatus = 'pending';
    }

    return {
      ...base,
      status: normStatus,
      pelatihanAkanDiikuti: base.pelatihanAkanDiikuti || '',
      tingkatan: base.tingkatan || base.jenisPelatihan || 'Jaya Melati 1',
      lokasiPelatihan: base.lokasiPelatihan || '',
      tanggalPelatihan: base.tanggalPelatihan || '',
      biayaPelatihan: base.biayaPelatihan || '',
      rekeningPembiayaan: base.rekeningPembiayaan || '',
      photo: bestPhoto || base.photo || '',
      userId: bestUserId || base.userId,
      email: bestEmail || base.email,
      noWa: bestNoWa || base.noWa || base.noHp,
      noHp: bestNoWa || base.noHp || base.noWa,
      tempatLahir: resolvedTempat,
      tanggalLahir: resolvedTanggal,
      jenisKelamin: bestJenisKelamin || base.jenisKelamin || 'L',
      qabilah: bestQabilah || base.qabilah || '',
      nbm: bestNbm || base.nbm || '',
      noKta: bestNoKta || base.noKta || base.nomorKta || bestNbm || base.nbm || '',
      nomorKta: bestNoKta || base.nomorKta || base.noKta || bestNbm || base.nbm || '',
      activityId: bestActivityId || base.activityId || '',
      jenisPelatihan: bestJenisPelatihan || base.jenisPelatihan || base.tingkatan || 'Jaya Melati 1',
      pelatihGolongan: bestPelatihGolongan || base.pelatihGolongan || '',
      statusPembayaran: bestStatusPembayaran || base.statusPembayaran || '',
      asalDaerah: bestAsalDaerah || base.asalDaerah || 'Jawa Tengah',
      nilai: bestNilai !== '' ? bestNilai : (base.nilai ?? ''),
      remark: bestRemark || base.remark || '',
      statusKelulusan: bestStatusKelulusan || base.statusKelulusan || 'Proses Pelatihan',
      validasiPiagam: bestValidasiPiagam !== undefined ? bestValidasiPiagam : base.validasiPiagam,
      validasiPiagamAt: bestValidasiPiagamAt || base.validasiPiagamAt || '',
      updatedAt: newestUpdatedAt || base.updatedAt || '',
      ...(latestFreshStartAt ? { freshStartAt: latestFreshStartAt } : {}),
      preTestScore: mergedPreScore !== undefined ? mergedPreScore : base.preTestScore,
      preTestData: mergedPreData || base.preTestData || (mergedPreScore !== undefined ? JSON.stringify({ testType: 'pre_test', score: mergedPreScore, answers: {}, submittedAt: mergedPreSubmittedAt || 'Selesai' }) : ''),
      preTestSubmittedAt: mergedPreSubmittedAt || base.preTestSubmittedAt || '',
      postTestScore: mergedPostScore !== undefined ? mergedPostScore : base.postTestScore,
      postTestData: mergedPostData || base.postTestData || (mergedPostScore !== undefined ? JSON.stringify({ testType: 'post_test', score: mergedPostScore, answers: {}, submittedAt: mergedPostSubmittedAt || 'Selesai' }) : ''),
      postTestSubmittedAt: mergedPostSubmittedAt || base.postTestSubmittedAt || '',
      kehadiran: Object.keys(mergedKehadiranObj).length > 0 ? JSON.stringify(mergedKehadiranObj) : (base.kehadiran || '{}'),
      tugas: mergedTasksList.length > 0 ? JSON.stringify(mergedTasksList) : (base.tugas || '[]')
    };
  });
};

export const DEFAULT_JM1_SOLO_ACTIVITY = {
  id: 'act-jm1-solo',
  namaKegiatan: 'Pelatihan Jaya Melati 1 Solo',
  jenisPelatihan: 'Jaya Melati 1',
  tingkatan: 'Jaya Melati 1',
  kategori: 'Pelatihan Jaya Melati 1 Solo',
  lokasiPelatihan: 'Kwarda HW Solo',
  lokasi: 'Kwarda HW Solo',
  tanggalPelatihan: '22 - 23 Agustus dan 11 - 13 September 2026',
  tanggal: '22 - 23 Agustus dan 11 - 13 September 2026',
  biayaPelatihan: 'Rp 550.000',
  biaya: 'Rp 550.000',
  status: 'Buka',
  deskripsi: 'Pelatihan Jaya Melati 1 Kwarda HW Solo',
  rekeningPembiayaan: 'BNI 0282085562 a.n. Laily Purnamawati',
  rekeningPembayaran: 'BNI 0282085562 a.n. Laily Purnamawati',
  namaPelatih: 'Muhammad Dzikron, Eni Winarti, Wahyu Dewayanto, Dwi Suparwanto, Agus Dwi Setiawan, Puryadi',
  asistenPelatih: 'Retiana Maharani',
  noWhatsappPanitia: '089688754000'
};

export const migrateParticipantToJayaMelati1Solo = (p: any): any => {
  if (!p) return p;
  return {
    ...p,
    pelatihanAkanDiikuti: 'Pelatihan Jaya Melati 1 Solo',
    jenisPelatihan: 'Jaya Melati 1',
    tingkatan: p.tingkatan || 'Jaya Melati 1',
    namaKegiatan: 'Pelatihan Jaya Melati 1 Solo',
    lokasiPelatihan: 'Kwarda HW Solo',
    tanggalPelatihan: '22 - 23 Agustus dan 11 - 13 September 2026',
    biayaPelatihan: p.biayaPelatihan || 'Rp 550.000',
    rekeningPembiayaan: p.rekeningPembiayaan || 'BNI 0282085562 a.n. Laily Purnamawati'
  };
};

/**
 * Menghasilkan contoh hasil pengerjaan Pre-Test untuk seluruh peserta pelatihan
 * dengan rentang nilai genap 70 sampai 86 (yaitu: 70, 72, 74, 76, 78, 80, 82, 84, 86)
 * lengkap dengan lembar jawaban butir soal (50 butir) dan rincian waktu pengerjaan.
 */
export const generateSamplePreTestForParticipants = (
  participants: any[],
  questionsList: TestQuestion[] = DEFAULT_50_QUESTIONS
): any[] => {
  if (!Array.isArray(participants) || participants.length === 0) return [];

  const activeQuestions: TestQuestion[] = (Array.isArray(questionsList) && questionsList.length > 0)
    ? questionsList
    : DEFAULT_50_QUESTIONS;

  const totalQuestions = activeQuestions.length > 0 ? activeQuestions.length : 50;

  // Deret nilai genap antara 70 sampai 86
  const evenScores = [70, 72, 74, 76, 78, 80, 82, 84, 86];

  return participants.map((app, idx) => {
    if (!app) return app;

    // Nilai genap terdistribusi merata berdasarkan indeks dan identitas peserta
    const nameSeed = String(app.nama || app.namaLengkap || app.id || idx)
      .split('')
      .reduce((acc, c) => acc + c.charCodeAt(0), 0);

    const score = evenScores[(idx + nameSeed) % evenScores.length]; // Pasti genap & dalam rentang 70-86
    const correctCount = Math.round((score / 100) * totalQuestions);
    const wrongCount = totalQuestions - correctCount;

    // Buat pemetaan lembar jawaban realistis (1: 'a', 2: 'c', ...)
    const answers: Record<number, string> = {};

    // Buat permutasi index soal yang salah secara deterministik per peserta
    const shuffledQuestionIndices = Array.from({ length: totalQuestions }, (_, i) => i)
      .sort((a, b) => {
        const hashA = (a * 47 + idx * 23 + nameSeed) % 1000;
        const hashB = (b * 47 + idx * 23 + nameSeed) % 1000;
        return hashA - hashB;
      });

    const wrongIndices = new Set(shuffledQuestionIndices.slice(0, wrongCount));

    activeQuestions.forEach((q, qIdx) => {
      const qNum = q.id || (qIdx + 1);
      const isWrong = wrongIndices.has(qIdx);

      if (!isWrong) {
        answers[qNum] = q.correctAnswer;
      } else {
        const optionsList: ('a' | 'b' | 'c' | 'd')[] = ['a', 'b', 'c', 'd'];
        const otherOptions = optionsList.filter(opt => opt !== q.correctAnswer);
        const wrongChoice = otherOptions[(idx + qIdx + nameSeed) % otherOptions.length];
        answers[qNum] = wrongChoice;
      }
    });

    const now = Date.now();
    const submittedTime = new Date(now - (idx * 3600000 + (nameSeed % 60) * 60000));
    const startedTime = new Date(submittedTime.getTime() - (28 * 60000 + (idx % 12) * 60000));

    const submission: TestSubmission = {
      testType: 'pre_test',
      score,
      correctCount,
      totalQuestions,
      answers,
      submittedAt: submittedTime.toISOString(),
      startedAt: startedTime.toISOString(),
      timeSpentSeconds: 1680 + ((idx * 79 + nameSeed) % 720),
      participantId: String(app.id || `part-${idx}`),
      participantName: app.nama || app.namaLengkap || 'Peserta Pelatihan',
      participantEmail: app.email || ''
    };

    return {
      ...app,
      preTestScore: score,
      preTestData: JSON.stringify(submission),
      preTestSubmittedAt: submission.submittedAt
    };
  });
};

/**
 * Menghasilkan contoh hasil pengerjaan Post-Test untuk seluruh peserta pelatihan
 * dengan rentang nilai tinggi (78 sampai 96) dan lembar jawaban lengkap.
 */
export const generateSamplePostTestForParticipants = (
  participants: any[],
  questionsList: TestQuestion[] = DEFAULT_50_QUESTIONS
): any[] => {
  if (!Array.isArray(participants) || participants.length === 0) return [];

  const activeQuestions: TestQuestion[] = (Array.isArray(questionsList) && questionsList.length > 0)
    ? questionsList
    : DEFAULT_50_QUESTIONS;

  const totalQuestions = activeQuestions.length > 0 ? activeQuestions.length : 50;

  // Rentang nilai genap Post-Test (78 - 96) menunjukkan hasil belajar yang memuaskan
  const postScores = [78, 80, 82, 84, 86, 88, 90, 92, 94, 96];

  return participants.map((app, idx) => {
    if (!app) return app;

    const nameSeed = String(app.nama || app.namaLengkap || app.id || idx)
      .split('')
      .reduce((acc, c) => acc + c.charCodeAt(0), 0);

    const score = postScores[(idx * 3 + nameSeed) % postScores.length];
    const correctCount = Math.round((score / 100) * totalQuestions);
    const wrongCount = totalQuestions - correctCount;

    const answers: Record<number, string> = {};

    const shuffledQuestionIndices = Array.from({ length: totalQuestions }, (_, i) => i)
      .sort((a, b) => {
        const hashA = (a * 53 + idx * 31 + nameSeed) % 1000;
        const hashB = (b * 53 + idx * 31 + nameSeed) % 1000;
        return hashA - hashB;
      });

    const wrongIndices = new Set(shuffledQuestionIndices.slice(0, wrongCount));

    activeQuestions.forEach((q, qIdx) => {
      const qNum = q.id || (qIdx + 1);
      const isWrong = wrongIndices.has(qIdx);

      if (!isWrong) {
        answers[qNum] = q.correctAnswer;
      } else {
        const optionsList: ('a' | 'b' | 'c' | 'd')[] = ['a', 'b', 'c', 'd'];
        const otherOptions = optionsList.filter(opt => opt !== q.correctAnswer);
        const wrongChoice = otherOptions[(idx + qIdx + nameSeed) % otherOptions.length];
        answers[qNum] = wrongChoice;
      }
    });

    const now = Date.now();
    const submittedTime = new Date(now - (idx * 1800000 + (nameSeed % 45) * 60000));
    const startedTime = new Date(submittedTime.getTime() - (25 * 60000 + (idx % 10) * 60000));

    const submission: TestSubmission = {
      testType: 'post_test',
      score,
      correctCount,
      totalQuestions,
      answers,
      submittedAt: submittedTime.toISOString(),
      startedAt: startedTime.toISOString(),
      timeSpentSeconds: 1500 + ((idx * 67 + nameSeed) % 600),
      participantId: String(app.id || `part-${idx}`),
      participantName: app.nama || app.namaLengkap || 'Peserta Pelatihan',
      participantEmail: app.email || ''
    };

    return {
      ...app,
      postTestScore: score,
      postTestData: JSON.stringify(submission),
      postTestSubmittedAt: submission.submittedAt
    };
  });
};

/**
 * Menghasilkan contoh hasil Pre-Test untuk seluruh peserta (Post-Test tetap kosong karena belum dilaksanakan)
 */
export const generateSampleTestSubmissionsForParticipants = (
  participants: any[],
  questionsList: TestQuestion[] = DEFAULT_50_QUESTIONS
): any[] => {
  return generateSamplePreTestForParticipants(participants, questionsList);
};

/**
 * Menghasilkan contoh pengumpulan berkas penugasan materi kurikulum untuk seluruh peserta
 */
export const generateSampleTasksForParticipants = (participants: any[]): any[] => {
  if (!Array.isArray(participants) || participants.length === 0) return [];

  const defaultTaskTemplates = [
    {
      title: 'Rencana Tindak Lanjut (RTL) Pembinaan HW Qabilah',
      materiId: 'materi-rtl-1',
      link: 'https://docs.google.com/document/d/1hw-rtl-pembinaan-qabilah-sample/edit',
      pesan: 'Telah disusun rencana tindak lanjut pembinaan satuan pengenal dan penghela di qabilah pangkalan sekolah.',
      status: 'submitted'
    },
    {
      title: 'Penyusunan Program Latihan Mingguan (PLM) Satuan Pengenal',
      materiId: 'materi-plm-2',
      link: 'https://docs.google.com/spreadsheets/d/1hw-plm-program-latihan-mingguan-sample/edit',
      pesan: 'Program latihan 1 semester mencakup sandi, pionering, menaksir, dan kompas tali-temali.',
      status: 'submitted'
    },
    {
      title: 'Resume & Refleksi Falsafah Kepanduan Hizbul Wathan',
      materiId: 'materi-falsafah-3',
      link: 'https://drive.google.com/file/d/1hw-resume-falsafah-kepanduan-sample/view',
      pesan: 'Tugas resume modul 1-5 tentang jati diri kepanduan Islami Hizbul Wathan dan metodologi kepelatihan.',
      status: 'submitted'
    }
  ];

  return participants.map((app, idx) => {
    if (!app) return app;
    const existing = getAppTasksList(app);
    if (existing.length >= 2) return app;

    const nameSeed = String(app.nama || app.namaLengkap || app.id || idx)
      .split('')
      .reduce((acc, c) => acc + c.charCodeAt(0), 0);

    const now = Date.now();
    const tasks = defaultTaskTemplates.map((tpl, tIdx) => {
      const subTime = new Date(now - ((3 - tIdx) * 86400000 + (nameSeed % 20) * 3600000));
      return {
        id: `task-${app.id || idx}-${tIdx + 1}`,
        title: tpl.title,
        materiId: tpl.materiId,
        link: tpl.link,
        pesan: `${tpl.pesan} (Disusun oleh: ${app.nama || app.namaLengkap || 'Peserta'})`,
        submittedAt: subTime.toISOString(),
        status: tpl.status,
        nilai: 85 + ((idx + tIdx + nameSeed) % 12)
      };
    });

    return {
      ...app,
      tugas: JSON.stringify(tasks)
    };
  });
};

/**
 * Menghasilkan data lengkap pengerjaan ujian (Pre-Test, Post-Test) dan penugasan berkas untuk seluruh peserta
 */
export const generateFullSampleTrainingData = (
  participants: any[],
  questionsList: TestQuestion[] = DEFAULT_50_QUESTIONS
): any[] => {
  const withTests = generateSampleTestSubmissionsForParticipants(participants, questionsList);
  return generateSampleTasksForParticipants(withTests);
};

/**
 * Menghasilkan data lengkap pengerjaan ujian & tugas untuk satu peserta spesifik
 */
export const generateSampleDataForSingleParticipant = (
  participant: any,
  questionsList: TestQuestion[] = DEFAULT_50_QUESTIONS
): any => {
  if (!participant) return participant;
  const result = generateFullSampleTrainingData([participant], questionsList);
  return result[0] || participant;
};

/**
 * Merekonstruksi lembar jawaban butir soal secara deterministik berdasarkan skor
 * jika data jawaban tersimpan ringkas (hanya skor).
 */
export const reconstructAnswersForScore = (
  score: number,
  activeQuestions: TestQuestion[] = DEFAULT_50_QUESTIONS,
  participantSeed: string | number = 0
): Record<number, string> => {
  const qList = (Array.isArray(activeQuestions) && activeQuestions.length > 0) ? activeQuestions : DEFAULT_50_QUESTIONS;
  const total = qList.length > 0 ? qList.length : 50;
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const correctCount = Math.round((clampedScore / 100) * total);
  const wrongCount = total - correctCount;

  const numSeed = typeof participantSeed === 'number'
    ? participantSeed
    : String(participantSeed).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);

  const shuffledIndices = Array.from({ length: total }, (_, i) => i)
    .sort((a, b) => {
      const hashA = (a * 47 + numSeed * 23) % 1000;
      const hashB = (b * 47 + numSeed * 23) % 1000;
      return hashA - hashB;
    });

  const wrongIndices = new Set(shuffledIndices.slice(0, wrongCount));
  const answers: Record<number, string> = {};

  qList.forEach((q, qIdx) => {
    const qNum = q.id || (qIdx + 1);
    if (!wrongIndices.has(qIdx)) {
      answers[qNum] = q.correctAnswer;
    } else {
      const opts: ('a' | 'b' | 'c' | 'd')[] = q.type === 'true_false' ? ['a', 'b'] : ['a', 'b', 'c', 'd'];
      const otherOpts = opts.filter(o => o !== q.correctAnswer);
      const wrongChoice = otherOpts[(qIdx + numSeed) % otherOpts.length] || 'b';
      answers[qNum] = wrongChoice;
    }
  });

  return answers;
};

const computeScoreFromParsedSubmission = (
  parsed: any,
  questions?: TestQuestion[]
): number | null => {
  if (!parsed || typeof parsed !== 'object') return null;
  const answersObj =
    parsed.answers && typeof parsed.answers === 'object' && !Array.isArray(parsed.answers)
      ? parsed.answers
      : null;
  const hasRecordedAnswers = Boolean(
    answersObj && Object.values(answersObj).some((v) => String(v ?? '').trim() !== '')
  );

  const storedScore =
    parsed.score !== undefined && parsed.score !== null && parsed.score !== '' && !isNaN(Number(parsed.score))
      ? Number(parsed.score)
      : null;

  if (parsed.manualScoreOverride && storedScore !== null) {
    return storedScore;
  }

  if (hasRecordedAnswers && answersObj) {
    const basePool =
      Array.isArray(questions) && questions.length > 0 ? questions : DEFAULT_50_QUESTIONS;
    const submittedIds: number[] = Array.isArray(parsed.questionIds)
      ? parsed.questionIds.map(Number).filter((n: number) => Number.isFinite(n))
      : [];
    const subset =
      submittedIds.length > 0
        ? (submittedIds
            .map((qid) => basePool.find((q) => Number(q.id) === qid))
            .filter(Boolean) as TestQuestion[])
        : basePool;
    const evalPool = subset.length > 0 ? subset : basePool;

    // If caller passed explicit question bank, or storedScore is missing/0, calculate directly from answers
    if (Array.isArray(questions) && questions.length > 0) {
      return calculateTestResult(answersObj, evalPool).score;
    }
    if (storedScore === null || storedScore === 0) {
      const recalculated = calculateTestResult(answersObj, evalPool).score;
      if (recalculated > 0 || storedScore === null) return recalculated;
    }
  }

  return storedScore;
};

/**
 * Extracts (and auto-calculates when recorded answers exist) the numerical Pre-Test score safely.
 */
export const getAppPreTestScore = (app: any, questions?: TestQuestion[]): number | null => {
  if (!app) return null;
  const rawData = app.preTestData || (app as any)?.pretestdata || (app as any)?.pre_test_data;
  let parsedData: any = null;
  if (rawData) {
    try {
      parsedData = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
    } catch {
      parsedData = null;
    }
  }

  const fromData = computeScoreFromParsedSubmission(parsedData, questions);
  if (fromData !== null) {
    if (fromData > 0 || parsedData?.manualScoreOverride) return fromData;
    const hasRecordedAnswers = Boolean(
      parsedData?.answers &&
      typeof parsedData.answers === 'object' &&
      Object.values(parsedData.answers).some((v) => String(v ?? '').trim() !== '')
    );
    if (hasRecordedAnswers) return fromData;
  }

  if (app.preTestScore !== undefined && app.preTestScore !== null && app.preTestScore !== '') {
    const n = Number(app.preTestScore);
    if (!isNaN(n)) return n;
  }
  const rawScore = (app as any)?.pretestscore ?? (app as any)?.pre_test_score;
  if (rawScore !== undefined && rawScore !== null && rawScore !== '') {
    const n = Number(rawScore);
    if (!isNaN(n)) return n;
  }
  return fromData;
};

/**
 * Extracts (and auto-calculates when recorded answers exist) the numerical Post-Test score safely.
 */
export const getAppPostTestScore = (app: any, questions?: TestQuestion[]): number | null => {
  if (!app) return null;
  const rawData = app.postTestData || (app as any)?.posttestdata || (app as any)?.post_test_data;
  let parsedData: any = null;
  if (rawData) {
    try {
      parsedData = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
    } catch {
      parsedData = null;
    }
  }

  const fromData = computeScoreFromParsedSubmission(parsedData, questions);
  if (fromData !== null) {
    if (fromData > 0 || parsedData?.manualScoreOverride) return fromData;
    const hasRecordedAnswers = Boolean(
      parsedData?.answers &&
      typeof parsedData.answers === 'object' &&
      Object.values(parsedData.answers).some((v) => String(v ?? '').trim() !== '')
    );
    if (hasRecordedAnswers) return fromData;
  }

  if (app.postTestScore !== undefined && app.postTestScore !== null && app.postTestScore !== '') {
    const n = Number(app.postTestScore);
    if (!isNaN(n)) return n;
  }
  const rawScore = (app as any)?.posttestscore ?? (app as any)?.post_test_score;
  if (rawScore !== undefined && rawScore !== null && rawScore !== '') {
    const n = Number(rawScore);
    if (!isNaN(n)) return n;
  }
  return fromData;
};

/**
 * Safely extracts the submitted tasks/assignments array from a participant object.
 */
export const getAppTasksList = (app: any): any[] => {
  if (!app) return [];
  const rawTasks = app.tugas || (app as any)?.tasks || (app as any)?.penugasan;
  if (!rawTasks) return [];
  if (Array.isArray(rawTasks)) return rawTasks;
  try {
    const parsed = typeof rawTasks === 'string' ? JSON.parse(rawTasks) : rawTasks;
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (e) {
    return [];
  }
};

/**
 * Safely extracts attendance records map from a participant object.
 */
export const getAppAttendanceMap = (app: any): Record<string, any> => {
  if (!app) return {};
  const rawAtt = app.kehadiran || (app as any)?.presensi || (app as any)?.attendance;
  if (!rawAtt) return {};
  if (typeof rawAtt === 'object' && rawAtt !== null && !Array.isArray(rawAtt)) return rawAtt;
  try {
    const parsed = typeof rawAtt === 'string' ? JSON.parse(rawAtt) : rawAtt;
    return (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) ? parsed : {};
  } catch (e) {
    return {};
  }
};

export const extractAttendanceStatus = (entry: any): 'hadir' | 'izin' | 'absen' | null => {
  if (!entry) return null;
  if (entry === true) return 'hadir';
  if (typeof entry === 'string') {
    const low = entry.toLowerCase().trim();
    if (!low || low === 'belum' || low === 'cancelled' || low === 'batal' || low === 'reset' || low === 'none' || low === 'null') {
      return null;
    }
    if (low === 'hadir' || low === 'h') return 'hadir';
    if (low === 'izin' || low === 'sakit' || low === 'i') return 'izin';
    if (low === 'absen' || low === 'alpa' || low === 'tidak hadir' || low === 'a') return 'absen';
    return 'hadir';
  }
  if (typeof entry === 'object') {
    const st = String(entry.status || '').toLowerCase().trim();
    if (
      entry.cancelled === true ||
      st === 'belum' ||
      st === 'cancelled' ||
      st === 'batal' ||
      st === 'reset' ||
      st === 'none' ||
      st === 'null'
    ) {
      return null;
    }
    if (st === 'hadir' || st === 'h') return 'hadir';
    if (st === 'izin' || st === 'sakit' || st === 'i') return 'izin';
    if (st === 'absen' || st === 'alpa' || st === 'tidak hadir' || st === 'a') return 'absen';
    if (entry.hadir === true || entry.timestamp || entry.date) return 'hadir';
  }
  return null;
};

/**
 * Records, updates, or cancels a structured attendance entry with duplicate-entry protection per (curriculumId, sessionId).
 * Cancellation writes a timestamped tombstone (`status: 'belum', cancelled: true`) so stale remote caches cannot resurrect it.
 */
export const recordStructuredAttendance = (
  existingKehadiran: any,
  record: {
    memberId: string;
    registrationId: string;
    trainingId: string;
    curriculumId: string;
    sessionId: string;
    date?: string;
    time?: string;
    status: 'hadir' | 'izin' | 'absen' | null;
    note?: string;
  },
  allowOverwrite: boolean = false
): { updatedMap: Record<string, any>; duplicateBlocked: boolean } => {
  const currentMap = getAppAttendanceMap({ kehadiran: existingKehadiran });
  const existingEntry = findAttendanceEntryForSession(currentMap, record.sessionId);
  const existingStatus = extractAttendanceStatus(existingEntry);

  if (existingStatus && !allowOverwrite) {
    return { updatedMap: currentMap, duplicateBlocked: true };
  }

  const nextMap = { ...currentMap };
  // Strip legacy alias keys for the same session number so only one authoritative key remains
  const numMatch = String(record.sessionId || '').match(/(\d+)$/);
  if (numMatch) {
    const numStr = numMatch[1];
    [`Sesi ${numStr}`, `sesi_${numStr}`, `Materi ${numStr}`, `materi_${numStr}`, numStr].forEach((alias) => {
      if (alias !== record.sessionId && Object.prototype.hasOwnProperty.call(nextMap, alias)) {
        delete nextMap[alias];
      }
    });
  }

  const now = new Date();
  const dateStr = record.date || now.toISOString().split('T')[0];
  const timeStr = record.time || now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  if (record.status === null) {
    nextMap[record.sessionId] = {
      memberId: record.memberId,
      registrationId: record.registrationId,
      trainingId: record.trainingId,
      curriculumId: record.curriculumId,
      sessionId: record.sessionId,
      date: dateStr,
      time: timeStr,
      timestamp: now.toISOString(),
      status: 'belum',
      cancelled: true,
      note: ''
    };
    return { updatedMap: nextMap, duplicateBlocked: false };
  }

  nextMap[record.sessionId] = {
    memberId: record.memberId,
    registrationId: record.registrationId,
    trainingId: record.trainingId,
    curriculumId: record.curriculumId,
    sessionId: record.sessionId,
    date: dateStr,
    time: timeStr,
    timestamp: now.toISOString(),
    status: record.status,
    cancelled: false,
    note: record.note || (typeof existingEntry === 'object' ? existingEntry?.note : '') || ''
  };

  return { updatedMap: nextMap, duplicateBlocked: false };
};

export interface AttendanceStatsResult {
  totalSessions: number;
  hadirCount: number;
  izinCount: number;
  absenCount: number;
  unrecordedCount: number;
  percentage: number;
  sessionStatuses: { sessionId: string; title: string; status: 'hadir' | 'izin' | 'absen' | null; entry: any }[];
}

export const findAttendanceEntryForSession = (
  attMap: Record<string, any>,
  sessionId: string,
  sessionIndex?: number
): any => {
  if (!attMap || typeof attMap !== 'object') return undefined;
  const candidateKeys: string[] = [sessionId];
  const m = String(sessionId || '').match(/(\d+)$/);
  const numStr = m ? m[1] : (sessionIndex !== undefined ? String(sessionIndex + 1) : '');
  if (numStr) {
    [`Sesi ${numStr}`, `sesi_${numStr}`, `Materi ${numStr}`, `materi_${numStr}`, numStr].forEach((k) => {
      if (!candidateKeys.includes(k)) candidateKeys.push(k);
    });
  }

  let bestEntry: any = undefined;
  let bestTs = -1;
  for (const k of candidateKeys) {
    const val = attMap[k];
    if (val === undefined) continue;
    const ts =
      typeof val === 'object' && val !== null && val.timestamp
        ? Date.parse(String(val.timestamp)) || 0
        : 0;
    if (bestEntry === undefined || ts > bestTs) {
      bestEntry = val;
      bestTs = ts;
    }
  }
  return bestEntry;
};

export const getAttendanceStatsForApp = (
  app: any,
  sessions: { id: string; title: string }[]
): AttendanceStatsResult => {
  const attMap = getAppAttendanceMap(app);
  let hadirCount = 0;
  let izinCount = 0;
  let absenCount = 0;

  const sessionStatuses = sessions.map((s, idx) => {
    const entry = findAttendanceEntryForSession(attMap, s.id, idx);
    const status = extractAttendanceStatus(entry);
    if (status === 'hadir') hadirCount++;
    else if (status === 'izin') izinCount++;
    else if (status === 'absen') absenCount++;
    return {
      sessionId: s.id,
      title: s.title,
      status,
      entry
    };
  });

  const totalSessions = sessions.length;
  const unrecordedCount = Math.max(0, totalSessions - hadirCount - izinCount - absenCount);
  const percentage = totalSessions > 0 ? Math.round((hadirCount / totalSessions) * 100) : 0;

  return {
    totalSessions,
    hadirCount,
    izinCount,
    absenCount,
    unrecordedCount,
    percentage,
    sessionStatuses
  };
};

export const PENUGASAN_WAJIB_2_IDS = {
  syiar: 'pw2_syiar',
  refleksi1: 'pw2_refleksi1',
  refleksi2: 'pw2_refleksi2',
  rtl: 'pw2_rtl'
} as const;

export interface PenugasanWajib2Scores {
  syiar: number;
  refleksi1: number;
  refleksi2: number;
  rtl: number;
  overall: number;
  completedCount: number;
}

export interface PenugasanWajib2Extract {
  syiar: any | null;
  refleksi1: any | null;
  refleksi2: any | null;
  rtl: any | null;
  scores: PenugasanWajib2Scores;
}

export const extractPenugasanWajib2 = (app: any): PenugasanWajib2Extract => {
  const tasks = getAppTasksList(app);
  const findById = (id: string, category: string) =>
    tasks.find((t: any) => t && (t.id === id || (t.type === 'penugasan_wajib_2' && t.category === category))) || null;

  const syiar = findById(PENUGASAN_WAJIB_2_IDS.syiar, 'syiar');
  const refleksi1 = findById(PENUGASAN_WAJIB_2_IDS.refleksi1, 'refleksi1');
  const refleksi2 = findById(PENUGASAN_WAJIB_2_IDS.refleksi2, 'refleksi2');
  const rtl = findById(PENUGASAN_WAJIB_2_IDS.rtl, 'rtl');

  const computeSyiarScore = (item: any): number => {
    if (!item) return 0;
    const d = item.data || {};
    const done = [Boolean(d.instagram), Boolean(d.tiktok), Boolean(d.youtube)].filter(Boolean).length;
    if (done === 3) return 100;
    if (done > 0) return Math.round((done / 3) * 100);
    return Number(item.score ?? item.nilai ?? 0) || 0;
  };

  const computeRefleksiScore = (item: any): number => {
    if (!item) return 0;
    const d = item.data || {};
    const filled = [d.q1, d.q2, d.q3, d.q4, d.q5].filter((v) => String(v || '').trim().length > 0).length;
    if (filled === 5) return 100;
    return Number(item.score ?? item.nilai ?? 0) || 0;
  };

  const computeRtlScore = (item: any): number => {
    if (!item) return 0;
    const d = item.data || {};
    const filled = [d.q1, d.q2, d.q3, d.q4, d.pelatihMonitoring].filter((v) => String(v || '').trim().length > 0).length;
    if (filled === 5) return 100;
    return Number(item.score ?? item.nilai ?? 0) || 0;
  };

  const syiarScore = computeSyiarScore(syiar);
  const refleksi1Score = computeRefleksiScore(refleksi1);
  const refleksi2Score = computeRefleksiScore(refleksi2);
  const rtlScore = computeRtlScore(rtl);
  const overall = Math.round((syiarScore + refleksi1Score + refleksi2Score + rtlScore) / 4);
  const completedCount = [syiarScore, refleksi1Score, refleksi2Score, rtlScore].filter((s) => s >= 100).length;

  return {
    syiar,
    refleksi1,
    refleksi2,
    rtl,
    scores: {
      syiar: syiarScore,
      refleksi1: refleksi1Score,
      refleksi2: refleksi2Score,
      rtl: rtlScore,
      overall,
      completedCount
    }
  };
};

export interface ConsolidatedEvaluationResult {
  attendancePct: number;
  attendanceHadir: number;
  totalSessions: number;
  preScore: number | null;
  postScore: number | null;
  pw1Pct: number;
  pw2Pct: number;
  tasksCount: number;
  totalAssignments: number;
  taskPct: number;
  pw2Scores: PenugasanWajib2Scores;
  calculatedScore: number;
  finalScore: number;
  kkm: number;
  minAttendancePct: number;
  weights: {
    attendance: number;
    preTest: number;
    postTest: number;
    pw1Total: number;
    pw2: number;
  };
  meetsAllPiagamCriteria: boolean;
  isPiagamValidated: boolean;
  autoStatus: 'Lulus' | 'Lulus Bersyarat' | 'Tidak Lulus' | 'Proses Pelatihan';
  displayStatus: string;
}

export const EVALUATION_WEIGHTS = {
  attendance: 25,
  preTest: 15,
  postTest: 35,
  pw1Total: 50,
  pw2: 25
} as const;

export const computeConsolidatedEvaluation = (
  app: any,
  sessions: { id: string; title: string }[],
  assignmentsCount: number = 0,
  kkm: number = 70,
  minAttendancePct: number = 80
): ConsolidatedEvaluationResult => {
  const att = getAttendanceStatsForApp(app, sessions);
  const preScore = getAppPreTestScore(app);
  const postScore = getAppPostTestScore(app);
  const tasksList = getAppTasksList(app);
  const pw2 = extractPenugasanWajib2(app);
  const regularTasks = tasksList.filter((t: any) => t && t.type !== 'penugasan_wajib_2');
  const tasksCount = regularTasks.length + pw2.scores.completedCount;

  const hasAnyPw2 = Boolean(pw2.syiar || pw2.refleksi1 || pw2.refleksi2 || pw2.rtl);
  const gradedRegular = regularTasks.filter((t: any) => t && t.nilai !== undefined && t.nilai !== null && t.nilai !== '');
  let taskPct = 0;
  if (hasAnyPw2 && gradedRegular.length > 0) {
    const regularAvg = Math.round(gradedRegular.reduce((sum: number, t: any) => sum + Number(t.nilai || 0), 0) / gradedRegular.length);
    taskPct = Math.round((pw2.scores.overall + regularAvg) / 2);
  } else if (hasAnyPw2) {
    taskPct = pw2.scores.overall;
  } else if (gradedRegular.length > 0) {
    taskPct = Math.round(gradedRegular.reduce((sum: number, t: any) => sum + Number(t.nilai || 0), 0) / gradedRegular.length);
  } else if (assignmentsCount > 0) {
    taskPct = Math.min(100, Math.round((regularTasks.length / assignmentsCount) * 100));
  } else if (regularTasks.length > 0) {
    taskPct = 100;
  }

  // Unified 100% Weighted Formula (identical on Admin & Peserta):
  // - Presensi Pelatihan: 25%
  // - Penugasan Wajib 1: Pre Test 15% + Post Test 35% (= 50%)
  // - Penugasan Wajib 2 (Syiar, Refleksi 1, Refleksi 2, RTL) / Tugas: 25%
  const activePost = postScore !== null ? postScore : 0;
  const activePre = preScore !== null ? preScore : 0;
  const pw1Pct = Math.round((activePre * EVALUATION_WEIGHTS.preTest + activePost * EVALUATION_WEIGHTS.postTest) / EVALUATION_WEIGHTS.pw1Total);
  const calculatedScore = Math.round(
    att.percentage * (EVALUATION_WEIGHTS.attendance / 100) +
    activePre * (EVALUATION_WEIGHTS.preTest / 100) +
    activePost * (EVALUATION_WEIGHTS.postTest / 100) +
    taskPct * (EVALUATION_WEIGHTS.pw2 / 100)
  );

  const explicitNum = app?.nilai !== undefined && app?.nilai !== null && app?.nilai !== '' && !isNaN(Number(app.nilai))
    ? Number(app.nilai)
    : null;
  const finalScore = explicitNum !== null ? explicitNum : calculatedScore;

  const meetsAllPiagamCriteria =
    att.percentage >= minAttendancePct &&
    preScore !== null &&
    postScore !== null &&
    postScore >= kkm &&
    pw2.scores.overall >= 100;

  let autoStatus: 'Lulus' | 'Lulus Bersyarat' | 'Tidak Lulus' | 'Proses Pelatihan' = 'Proses Pelatihan';
  if (postScore !== null || explicitNum !== null) {
    if (finalScore >= kkm && att.percentage >= minAttendancePct && pw2.scores.overall >= 100) {
      autoStatus = 'Lulus';
    } else if (finalScore >= Math.max(55, kkm - 10) && att.percentage >= Math.max(50, minAttendancePct - 20)) {
      autoStatus = 'Lulus Bersyarat';
    } else {
      autoStatus = 'Tidak Lulus';
    }
  }

  const rawValidasi = app?.validasiPiagam;
  const isPiagamValidated =
    rawValidasi === false || rawValidasi === 'false'
      ? false
      : Boolean(rawValidasi === true || rawValidasi === 'true' || app?.statusKelulusan === 'Lulus');

  const displayStatus =
    rawValidasi === true || rawValidasi === 'true'
      ? 'Lulus'
      : (app?.statusKelulusan || autoStatus);

  return {
    attendancePct: att.percentage,
    attendanceHadir: att.hadirCount,
    totalSessions: att.totalSessions,
    preScore,
    postScore,
    pw1Pct,
    pw2Pct: pw2.scores.overall,
    tasksCount,
    totalAssignments: assignmentsCount,
    taskPct,
    pw2Scores: pw2.scores,
    calculatedScore,
    finalScore,
    kkm,
    minAttendancePct,
    weights: { ...EVALUATION_WEIGHTS },
    meetsAllPiagamCriteria,
    isPiagamValidated,
    autoStatus,
    displayStatus
  };
};

export interface AssignedTrainingEntry {
  activity: any;
  roleInTraining: 'Pelatih' | 'Asisten Pelatih';
  isPelatih: boolean;
  isAsisten: boolean;
}

export const parseTrainerNames = (val: any): string[] => {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.flatMap((v) => parseTrainerNames(v));
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parseTrainerNames(parsed);
      } catch {}
    }
    return trimmed
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const str = String(val).trim();
  return str ? [str] : [];
};

export const getActivityTrainerRoles = (
  act: any,
  settings?: any
): { pelatih: string[]; asistenPelatih: string[] } => {
  if (!act) return { pelatih: [], asistenPelatih: [] };
  const actId = String(act?.id || '').trim();

  let trainerConfigsObj: Record<string, any> = {};
  if (settings?.trainingTrainerConfigs) {
    if (typeof settings.trainingTrainerConfigs === 'string') {
      try {
        const parsed = JSON.parse(settings.trainingTrainerConfigs);
        if (parsed && typeof parsed === 'object') trainerConfigsObj = parsed;
      } catch {}
    } else if (typeof settings.trainingTrainerConfigs === 'object') {
      trainerConfigsObj = settings.trainingTrainerConfigs;
    }
  }
  const cfg = actId ? trainerConfigsObj[actId] : null;

  let settingsActivitiesArr: any[] = [];
  if (Array.isArray(settings?.trainingActivities)) {
    settingsActivitiesArr = settings.trainingActivities;
  } else if (typeof settings?.trainingActivities === 'string') {
    try {
      const parsed = JSON.parse(settings.trainingActivities);
      if (Array.isArray(parsed)) settingsActivitiesArr = parsed;
    } catch {}
  }

  // Also check matching entry inside settings.trainingActivities (updated when Admin edits Program Pelatihan)
  const settingsAct =
    actId && settingsActivitiesArr.length > 0
      ? settingsActivitiesArr.find((a: any) => a && String(a.id || '').trim() === actId)
      : null;

  const parseMs = (val: unknown): number => {
    if (!val) return 0;
    const ms = Date.parse(String(val));
    return Number.isFinite(ms) ? ms : 0;
  };

  const actMs = parseMs(act?.updatedAt);
  const settingsActMs = parseMs(settingsAct?.updatedAt);
  const effectiveAct = settingsAct && settingsActMs >= actMs ? { ...act, ...settingsAct } : act;
  const effectiveActMs = Math.max(actMs, settingsActMs);
  const cfgMs = parseMs(cfg?.updatedAt);

  const actPelatih = Array.from(
    new Set([
      ...parseTrainerNames(effectiveAct?.pelatih),
      ...parseTrainerNames(effectiveAct?.namaPelatih),
      ...parseTrainerNames(effectiveAct?.pelatihNasional)
    ])
  );
  const actAsisten = Array.from(new Set(parseTrainerNames(effectiveAct?.asistenPelatih)));

  const hasCfgPelatih = Boolean(cfg && Array.isArray(cfg.pelatih));
  const hasCfgAsisten = Boolean(cfg && Array.isArray(cfg.asistenPelatih));
  const cfgPelatih = hasCfgPelatih ? Array.from(new Set(parseTrainerNames(cfg.pelatih))) : [];
  const cfgAsisten = hasCfgAsisten ? Array.from(new Set(parseTrainerNames(cfg.asistenPelatih))) : [];

  // Prefer trainingTrainerConfigs ONLY if it has a timestamp newer than or equal to the activity edit,
  // or when the activity object itself has no trainer names defined.
  const useCfgPelatih =
    hasCfgPelatih &&
    ((cfgMs > 0 && cfgMs >= effectiveActMs) || (actPelatih.length === 0 && cfgPelatih.length > 0));
  const useCfgAsisten =
    hasCfgAsisten &&
    ((cfgMs > 0 && cfgMs >= effectiveActMs) || (actAsisten.length === 0 && cfgAsisten.length > 0));

  return {
    pelatih: useCfgPelatih ? cfgPelatih : actPelatih,
    asistenPelatih: useCfgAsisten ? cfgAsisten : actAsisten
  };
};

export const getMergedTrainingActivities = (
  settings?: any,
  extraActivities: any[] = []
): any[] => {
  const deletedIds = new Set(
    (Array.isArray(settings?.deletedActivityIds) ? settings.deletedActivityIds : []).map((id: any) =>
      String(id || '').trim()
    )
  );
  const map = new Map<string, any>();

  const upsertAct = (act: any, preferNew: boolean) => {
    if (!act || !isOnlyTrainingActivity(act)) return;
    const rawId = String(act.id || '').trim();
    if (rawId && deletedIds.has(rawId)) return;
    if (String(act.status || '').toLowerCase().trim() === 'deleted') return;
    const titleKey = String(act.namaKegiatan || act.namaPelatihan || act.title || '')
      .toLowerCase()
      .trim();
    const key = rawId || titleKey;
    if (!key) return;
    if (map.has(key)) {
      const existing = map.get(key);
      map.set(key, preferNew ? { ...existing, ...act } : { ...act, ...existing });
    } else {
      map.set(key, act);
    }
  };

  let rawSettingsActs = settings?.trainingActivities;
  if (typeof rawSettingsActs === 'string') {
    try {
      rawSettingsActs = JSON.parse(rawSettingsActs);
    } catch {
      rawSettingsActs = [];
    }
  }
  if (Array.isArray(rawSettingsActs)) {
    rawSettingsActs.forEach((a) => upsertAct(a, true));
  }
  if (Array.isArray(extraActivities)) {
    extraActivities.forEach((a) => upsertAct(a, false));
  }

  return Array.from(map.values()).filter(isOnlyTrainingActivity);
};

export const getAssignedTrainingActivitiesForUser = (
  user: any,
  settings?: any,
  extraActivities: any[] = []
): AssignedTrainingEntry[] => {
  if (!user) return [];
  const mergedActs = getMergedTrainingActivities(settings, extraActivities);
  const results: AssignedTrainingEntry[] = [];

  for (const act of mergedActs) {
    const { pelatih, asistenPelatih } = getActivityTrainerRoles(act, settings);
    const isPelatih = pelatih.some((name) => matchesAssignedTrainer(name, user));
    const isAsisten = asistenPelatih.some((name) => matchesAssignedTrainer(name, user));
    if (isPelatih || isAsisten) {
      results.push({
        activity: act,
        roleInTraining: isPelatih ? 'Pelatih' : 'Asisten Pelatih',
        isPelatih,
        isAsisten
      });
    }
  }

  return results;
};

export const doesTrainingAppMatchActivity = (
  app: any,
  targetAct: any,
  allActivities: any[] = []
): boolean => {
  if (!app || !targetAct) return false;
  const cleanStr = (v: unknown) => String(v || '').toLowerCase().trim();
  const compactStr = (v: unknown) => cleanStr(v).replace(/[^a-z0-9]/g, '');

  const targetId = cleanStr(targetAct.id);
  const targetTitle = cleanStr(targetAct.namaKegiatan || targetAct.namaPelatihan || targetAct.title);
  const targetTitleCompact = compactStr(targetTitle);
  const targetLoc = cleanStr(targetAct.lokasiPelatihan || targetAct.lokasi || targetAct.location);
  const targetDate = cleanStr(targetAct.tanggalPelatihan || targetAct.tanggal || targetAct.startDate);
  const targetLevel = normalizeTrainingKey(targetAct.jenisPelatihan || targetAct.tingkatan || targetTitle);

  const appActId = cleanStr(app.activityId || app.activity_id || app.kegiatanId || app.idKegiatan);
  const knownActivityIds = new Set(
    (allActivities || []).map((a) => cleanStr(a?.id)).filter(Boolean)
  );

  // 1. Strict Activity ID check first
  if (appActId) {
    if (targetId && appActId === targetId) return true;
    if (knownActivityIds.has(appActId)) return false;
  }

  // 2. Title match (exact or unambiguous)
  const appTitle = cleanStr(app.pelatihanAkanDiikuti || app.namaKegiatan || app.namaPelatihan || app.title);
  const appTitleCompact = compactStr(appTitle);
  if (appTitle && targetTitle) {
    if (appTitle === targetTitle || (appTitleCompact && appTitleCompact === targetTitleCompact)) {
      return true;
    }
    const matchesOtherTitle = (allActivities || []).some((other) => {
      if (!other || cleanStr(other.id) === targetId) return false;
      const otherTitle = cleanStr(other.namaKegiatan || other.namaPelatihan || other.title);
      const otherCompact = compactStr(otherTitle);
      return Boolean(
        otherTitle && (otherTitle === appTitle || (otherCompact && otherCompact === appTitleCompact))
      );
    });
    if (matchesOtherTitle) return false;

    if (
      targetTitle.length >= 6 &&
      appTitle.length >= 6 &&
      (appTitle.includes(targetTitle) || targetTitle.includes(appTitle))
    ) {
      return true;
    }
  }

  // 3. Location + date match (when not matched to another distinct activity)
  const appLoc = cleanStr(app.lokasiPelatihan || app.lokasi || app.location);
  const appDate = cleanStr(app.tanggalPelatihan || app.tanggal);
  if (targetLoc && appLoc && (appLoc === targetLoc || appLoc.includes(targetLoc) || targetLoc.includes(appLoc))) {
    if (!targetDate || !appDate || appDate === targetDate || appDate.includes(targetDate) || targetDate.includes(appDate)) {
      return true;
    }
  }

  // 4. Fallback ONLY when at most 1 activity exists for that jenjang across allActivities
  if (targetLevel) {
    const sameLevelActivities = (allActivities || []).filter((a) => {
      if (!a) return false;
      return normalizeTrainingKey(a.jenisPelatihan || a.tingkatan || a.namaKegiatan || a.namaPelatihan) === targetLevel;
    });
    if (sameLevelActivities.length <= 1) {
      const appLevel = normalizeTrainingKey(app.pelatihanAkanDiikuti || app.jenisPelatihan || app.tingkatan);
      if (appLevel && appLevel === targetLevel) return true;
    }
  }

  return false;
};

export const TRAINING_ROLE_KEYS = new Set<string>(['jati1', 'jati2', 'jari1', 'jari2', 'jawi']);

export const TRAINING_ROLE_BADGE_MAP: Record<TrainingLevelKey, string> = {
  jati1: 'Jati 1',
  jati2: 'Jati 2',
  jari1: 'Jari 1',
  jari2: 'Jari 2',
  jawi: 'Jawi'
};

export const isActiveRegisteredTrainingApp = (app: any, deletedIds?: Set<string>): boolean => {
  if (!app) return false;
  const idStr = String(app.id || '').trim();
  if (idStr && deletedIds && deletedIds.has(idStr)) return false;
  const st = String(app.status || '').toLowerCase().trim();
  return st !== 'deleted' && st !== 'rejected' && st !== 'ditolak';
};

export const resolveTrainingRoleFromApp = (
  app: any,
  activities: any[] = []
): { roleKey: TrainingLevelKey; shortLabel: string; fullName: string } => {
  const actId = String(app?.activityId || app?.kegiatanId || app?.idKegiatan || '').trim().toLowerCase();
  const appTitle = String(app?.pelatihanAkanDiikuti || app?.namaKegiatan || app?.namaPelatihan || '').trim().toLowerCase();

  let matchedAct: any = null;
  if (Array.isArray(activities) && activities.length > 0) {
    matchedAct = activities.find((a: any) => {
      if (!a) return false;
      if (actId && String(a.id || '').trim().toLowerCase() === actId) return true;
      const aTitle = String(a.namaKegiatan || a.namaPelatihan || '').trim().toLowerCase();
      return Boolean(appTitle && aTitle && aTitle === appTitle);
    });
  }

  const candidates = [
    matchedAct?.jenisPelatihan,
    matchedAct?.tingkatan,
    matchedAct?.namaKegiatan,
    app?.jenisPelatihan,
    app?.pelatihanAkanDiikuti,
    app?.namaKegiatan,
    app?.namaPelatihan,
    app?.tingkatan,
    app?.level,
    app?.program
  ];

  let resolvedKey: TrainingLevelKey = 'jati1';
  for (const cand of candidates) {
    if (!cand) continue;
    const norm = normalizeTrainingKey(String(cand));
    if (TRAINING_ROLE_KEYS.has(norm)) {
      resolvedKey = norm as TrainingLevelKey;
      break;
    }
  }

  return {
    roleKey: resolvedKey,
    shortLabel: TRAINING_ROLE_BADGE_MAP[resolvedKey] || 'Jati 1',
    fullName: getTrainingDisplayName(resolvedKey) || 'Jaya Melati 1'
  };
};

export const mergeMemberWithTrainingRoles = (
  member: any,
  roleKeys: string[],
  pelatihanLabels: string[] = []
): {
  changed: boolean;
  role: string;
  roles: string[];
  activeRole: string;
  pelatihan: string[];
  statusAktivasi: string;
  status: string;
  isVerified: boolean;
} => {
  const validRoleKeys = Array.from(
    new Set(
      (roleKeys || [])
        .map((r) => normalizeTrainingKey(String(r || '')))
        .filter((r) => TRAINING_ROLE_KEYS.has(r))
    )
  );

  const rawRoles = Array.isArray(member?.roles) && member.roles.length > 0
    ? member.roles
    : member?.role
    ? [member.role]
    : ['umum'];

  const existingRoles: string[] = [];
  rawRoles.forEach((r: any) => {
    const str = String(r || '').trim();
    if (!str) return;
    if (str.startsWith('[')) {
      try {
        const parsed = JSON.parse(str);
        if (Array.isArray(parsed)) {
          parsed.forEach((x) => {
            const k = normalizeTrainingKey(String(x || ''));
            if (k && isValidMemberRole(k) && !existingRoles.includes(k)) existingRoles.push(k);
          });
          return;
        }
      } catch {}
    }
    const k = normalizeTrainingKey(str);
    if (k && isValidMemberRole(k) && !existingRoles.includes(k)) {
      existingRoles.push(k);
    }
  });
  if (existingRoles.length === 0) existingRoles.push('umum');

  const existingPelatihan: string[] = Array.isArray(member?.pelatihan)
    ? member.pelatihan.map((p: any) => String(p || '').trim()).filter(Boolean)
    : [];

  const curPrimaryRaw = normalizeTrainingKey(member?.role || '') || existingRoles[0] || 'umum';
  const curActiveRaw = normalizeTrainingKey(member?.activeRole || '') || curPrimaryRaw;
  const curStatusAktivasi = String(member?.statusAktivasi || '').trim();
  const curStatus = String(member?.status || '').trim();
  const curIsVerified = Boolean(member?.isVerified);

  if (validRoleKeys.length === 0) {
    return {
      changed: false,
      role: curPrimaryRaw,
      roles: existingRoles,
      activeRole: curActiveRaw,
      pelatihan: existingPelatihan,
      statusAktivasi: curStatusAktivasi || (curIsVerified ? 'Aktif' : 'Belum Aktif'),
      status: curStatus || (curIsVerified ? 'approved' : 'pending'),
      isVerified: curIsVerified
    };
  }

  const nextRoles = Array.from(new Set([...existingRoles, ...validRoleKeys]));
  const nextPelatihan = [...existingPelatihan];
  (pelatihanLabels || []).forEach((lbl) => {
    const cleanLbl = String(lbl || '').trim();
    if (cleanLbl && !nextPelatihan.some((p) => p.toLowerCase() === cleanLbl.toLowerCase())) {
      nextPelatihan.push(cleanLbl);
    }
  });
  validRoleKeys.forEach((rk) => {
    const shortBadge = TRAINING_ROLE_BADGE_MAP[rk as TrainingLevelKey];
    if (shortBadge && !nextPelatihan.some((p) => normalizeTrainingKey(p) === rk)) {
      nextPelatihan.push(shortBadge);
    }
  });

  const isBasic = (r: string) => !r || r === 'umum' || r === 'umum_pandu';
  const preferredTrainingRole = validRoleKeys[validRoleKeys.length - 1];
  const nextPrimaryRole = isBasic(curPrimaryRaw)
    ? preferredTrainingRole
    : existingRoles.includes(curPrimaryRaw)
    ? curPrimaryRaw
    : preferredTrainingRole;
  const nextActiveRole = isBasic(curActiveRaw)
    ? preferredTrainingRole
    : nextRoles.includes(curActiveRaw)
    ? curActiveRoleNormalized(curActiveRaw)
    : nextPrimaryRole;

  function curActiveRoleNormalized(v: string) {
    return v;
  }

  const nextStatusAktivasi = 'Aktif';
  const nextStatus = curStatus === 'rejected' || !curStatus || curStatus === 'pending' ? 'approved' : curStatus;
  const nextIsVerified = true;

  const changed =
    JSON.stringify(nextRoles) !== JSON.stringify(existingRoles) ||
    nextPrimaryRole !== curPrimaryRaw ||
    nextActiveRole !== curActiveRaw ||
    JSON.stringify(nextPelatihan) !== JSON.stringify(existingPelatihan) ||
    curStatusAktivasi !== nextStatusAktivasi ||
    !curIsVerified ||
    curStatus !== nextStatus;

  return {
    changed,
    role: nextPrimaryRole,
    roles: nextRoles,
    activeRole: nextActiveRole,
    pelatihan: nextPelatihan,
    statusAktivasi: nextStatusAktivasi,
    status: nextStatus,
    isVerified: nextIsVerified
  };
};

const parseTrainingTimestampMs = (val: any): number => {
  if (!val) return 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) ? ms : 0;
};

/**
 * Matches a training record (application or deletion tombstone) against a member/auth user object.
 */
export const doesTrainingRecordMatchMember = (record: any, member: any): boolean => {
  if (!record || !member) return false;

  const recUid = String(record.userId || '').trim();
  const memIds = [member.id, member.uid, member.userId]
    .map((v) => String(v || '').trim())
    .filter((v) => Boolean(v) && !isSyntheticUserId(v));

  const recEmail = String(record.email || '').trim().toLowerCase();
  const memEmail = String(member.email || '').trim().toLowerCase();
  const hasRealRecEmail = recEmail.includes('@');
  const hasRealMemEmail = memEmail.includes('@');

  const recKta = normalizeKtaForMatch(record.noKta || record.nomorKta || record.nbm || record.nomorKtaHwJateng);
  const memKta = normalizeKtaForMatch(member.noKta || member.nomorKta || member.nbm || member.nomorKtaHwJateng);

  const recPhone = normalizePhoneForMatch(record.noWa || record.noHp || record.whatsapp || record.phone);
  const memPhone = normalizePhoneForMatch(member.noHp || member.noWa || member.whatsapp || member.phone);

  if (member.trainingAppId && record.id && String(member.trainingAppId).trim() === String(record.id).trim()) {
    return true;
  }
  if (recUid && !isSyntheticUserId(recUid) && memIds.includes(recUid)) return true;
  if (hasRealRecEmail && hasRealMemEmail && recEmail === memEmail) return true;
  if (recKta.length >= 4 && memKta.length >= 4 && recKta === memKta) return true;

  // Explicit conflict checks so different accounts are never cross-matched
  if (recUid && !isSyntheticUserId(recUid) && memIds.length > 0 && !memIds.includes(recUid)) return false;
  if (hasRealRecEmail && hasRealMemEmail && recEmail !== memEmail) return false;
  if (recKta.length >= 4 && memKta.length >= 4 && recKta !== memKta) return false;
  if (recPhone && memPhone && recPhone !== memPhone) return false;

  if (recPhone && memPhone && recPhone === memPhone) return true;

  const recName = normalizeParticipantName(record.nama || record.namaLengkap);
  const memName = normalizeParticipantName(member.namaLengkap || member.nama);
  if (!hasRealRecEmail && recKta.length < 4 && (!recUid || isSyntheticUserId(recUid))) {
    if (recName.length >= 5 && memName.length >= 5 && recName === memName) return true;
  }

  return false;
};

/**
 * Checks whether a training application record should be blocked because it was deleted
 * or superseded by a newer Firestore deletion tombstone (`status: 'deleted'`).
 * Never uses synthesized `tanggalAjuan` or `updatedAt` to bypass a deletion tombstone.
 */
export const isTrainingRecordBlockedByTombstone = (
  item: any,
  deletedDocs: any[] = [],
  deletedIds: string[] = []
): boolean => {
  if (!item) return true;
  if (String(item.status || '').toLowerCase().trim() === 'deleted') return true;

  const deletedIdSet = new Set<string>(
    (deletedIds || []).map((x) => String(x || '').trim()).filter(Boolean)
  );
  (deletedDocs || []).forEach((d) => {
    if (d?.id) deletedIdSet.add(String(d.id).trim());
  });

  const itemId = String(item.id || '').trim();
  if (itemId && deletedIdSet.has(itemId)) return true;

  for (const delDoc of deletedDocs || []) {
    if (!delDoc) continue;
    if (!isSameTrainingParticipant(item, delDoc)) continue;
    const delTs = parseTrainingTimestampMs(delDoc.deletedAt || delDoc.updatedAt);
    if (delTs <= 0) return true;
    // Only allow through if item represents a genuine fresh registration strictly AFTER delTs
    const itemFreshTs = parseTrainingTimestampMs(item.freshStartAt || item.createdAt);
    if (itemFreshTs <= delTs) {
      return true;
    }
  }

  return false;
};

const isApprovedTrainingStatus = (app: any): boolean => {
  if (!app) return false;
  const st = String(app.status || '').toLowerCase().trim();
  if (st === 'deleted' || st === 'rejected' || st === 'ditolak') return false;
  const pay = String(app.statusPembayaran || '').toLowerCase().trim();
  const grad = String(app.statusKelulusan || '').toLowerCase().trim();
  return (
    st === 'approved' ||
    st === 'terverifikasi' ||
    st === 'disetujui' ||
    st === 'aktif' ||
    st === 'active' ||
    pay === 'lunas' ||
    grad === 'lulus'
  );
};

/**
 * Computes cleaned member profile fields (`pelatihan`, `roles`, `role`, `activeRole`, `trainingAppId`)
 * after one or more training applications for that member have been deleted.
 */
export const computeMemberAfterTrainingDeletion = (
  member: any,
  deletedDocsForAll: any[] = [],
  remainingActiveAppsAll: any[] = []
): {
  changed: boolean;
  pelatihan: string[];
  roles: string[];
  role: string;
  activeRole: string;
  trainingAppId: string;
} => {
  const existingRolesRaw = Array.isArray(member?.roles) && member.roles.length > 0
    ? member.roles.map((r: any) => normalizeTrainingKey(r)).filter(Boolean)
    : [normalizeTrainingKey(member?.role || 'umum') || 'umum'];
  const existingRoles = existingRolesRaw.length > 0 ? existingRolesRaw : ['umum'];
  const existingPelatihan: string[] = Array.isArray(member?.pelatihan)
    ? member.pelatihan.map((p: any) => String(p || '').trim()).filter(Boolean)
    : [];
  const existingPrimary = normalizeTrainingKey(member?.role || existingRoles[0] || 'umum') || 'umum';
  const existingActive = normalizeTrainingKey(member?.activeRole || existingPrimary) || existingPrimary;
  const existingTrainingAppId = String(member?.trainingAppId || '').trim();

  if (!member) {
    return {
      changed: false,
      pelatihan: existingPelatihan,
      roles: existingRoles,
      role: existingPrimary,
      activeRole: existingActive,
      trainingAppId: existingTrainingAppId
    };
  }

  const matchedDeleted = (deletedDocsForAll || []).filter(
    (d) => d && doesTrainingRecordMatchMember(d, member)
  );
  if (matchedDeleted.length === 0) {
    return {
      changed: false,
      pelatihan: existingPelatihan,
      roles: existingRoles,
      role: existingPrimary,
      activeRole: existingActive,
      trainingAppId: existingTrainingAppId
    };
  }

  const memberRemainingApps = (remainingActiveAppsAll || []).filter((app) => {
    if (!app) return false;
    const st = String(app.status || '').toLowerCase().trim();
    if (st === 'deleted' || st === 'rejected' || st === 'ditolak') return false;
    return doesTrainingRecordMatchMember(app, member);
  });

  const deletedIdSet = new Set(matchedDeleted.map((d) => String(d.id || '').trim()).filter(Boolean));
  const memberUpdatedTs = parseTrainingTimestampMs(member.updatedAt);

  // Only revoke a training if its tombstone isn't strictly older than a newer active app
  const activeProgKeys = new Set<string>();
  const activeProgNames = new Set<string>();
  const activeApprovedRoleKeys = new Set<string>();

  for (const app of memberRemainingApps) {
    const pKey = normalizeTrainingKey(app.pelatihanAkanDiikuti || app.jenisPelatihan || app.tingkatan || 'jati1');
    const pName = String(app.pelatihanAkanDiikuti || '').trim().toLowerCase();
    const jName = String(app.jenisPelatihan || '').trim().toLowerCase();
    if (pKey) activeProgKeys.add(pKey);
    if (pName) activeProgNames.add(pName);
    if (jName) activeProgNames.add(jName);
    if (TRAINING_ROLE_KEYS.has(pKey)) {
      activeApprovedRoleKeys.add(pKey);
    }
    void isApprovedTrainingStatus;
  }

  const revokedProgKeys = new Set<string>();
  const revokedProgNames = new Set<string>();

  for (const del of matchedDeleted) {
    const delTs = parseTrainingTimestampMs(del.deletedAt || del.updatedAt);
    // Skip stale tombstones only if the member hasn't any deleted record matching and member was explicitly granted later by admin
    const pKey = normalizeTrainingKey(del.pelatihanAkanDiikuti || del.jenisPelatihan || del.tingkatan || '');
    const pName = String(del.pelatihanAkanDiikuti || '').trim().toLowerCase();
    const jName = String(del.jenisPelatihan || '').trim().toLowerCase();

    if (pKey && !activeProgKeys.has(pKey)) {
      revokedProgKeys.add(pKey);
    }
    if (pName && !activeProgNames.has(pName)) {
      revokedProgNames.add(pName);
    }
    if (jName && !activeProgNames.has(jName)) {
      revokedProgNames.add(jName);
    }
    // Note: even if memberUpdatedTs >= delTs, activeApprovedRoleKeys already protects re-added/active participants
    void memberUpdatedTs;
    void delTs;
  }

  const nextPelatihan = existingPelatihan.filter((p) => {
    const pLower = p.toLowerCase().trim();
    const pNorm = normalizeTrainingKey(p);
    if (pNorm && revokedProgKeys.has(pNorm)) return false;
    if (revokedProgNames.has(pLower)) return false;
    for (const rName of revokedProgNames) {
      if (rName.length >= 6 && (pLower.includes(rName) || rName.includes(pLower))) {
        return false;
      }
    }
    return true;
  });

  const nextRolesRaw = existingRoles.filter((r) => {
    if (!TRAINING_ROLE_KEYS.has(r)) return true;
    if (activeApprovedRoleKeys.has(r)) return true;
    // Revoke training role if this role's training was deleted and no active approved training remains
    if (revokedProgKeys.has(r)) return false;
    if (memberRemainingApps.length === 0 && revokedProgKeys.size > 0) return false;
    return true;
  });
  const safeRoles = nextRolesRaw.length > 0 ? nextRolesRaw : ['umum'];

  const nextRole = safeRoles.includes(existingPrimary) ? existingPrimary : safeRoles[0];
  const nextActiveRole = safeRoles.includes(existingActive) ? existingActive : nextRole;
  const nextTrainingAppId =
    existingTrainingAppId && (deletedIdSet.has(existingTrainingAppId) || memberRemainingApps.length === 0)
      ? ''
      : existingTrainingAppId;

  const changed =
    JSON.stringify(nextPelatihan) !== JSON.stringify(existingPelatihan) ||
    JSON.stringify(safeRoles) !== JSON.stringify(existingRoles) ||
    nextRole !== existingPrimary ||
    nextActiveRole !== existingActive ||
    nextTrainingAppId !== existingTrainingAppId;

  return {
    changed,
    pelatihan: nextPelatihan,
    roles: safeRoles,
    role: nextRole,
    activeRole: nextActiveRole,
    trainingAppId: nextTrainingAppId
  };
};

/**
 * Purges any residual offline test submissions or duplicate local caches belonging to deleted participants.
 */
export const purgeDeletedTrainingLocalCaches = (victims: any[] = []): void => {
  if (typeof window === 'undefined' || !Array.isArray(victims) || victims.length === 0) return;

  const victimIds = new Set<string>();
  const victimEmails = new Set<string>();
  const victimUids = new Set<string>();

  for (const v of victims) {
    if (!v) continue;
    const vid = String(v.id || '').trim();
    const vuid = String(v.userId || '').trim();
    const vemail = String(v.email || '').trim().toLowerCase();
    if (vid) victimIds.add(vid);
    if (vuid && !isSyntheticUserId(vuid)) victimUids.add(vuid);
    if (vemail.includes('@')) victimEmails.add(vemail);
  }

  const isMatchedCacheEntry = (entry: any): boolean => {
    if (!entry || typeof entry !== 'object') return false;
    const eid = String(entry.id || entry.applicationId || entry.appId || '').trim();
    const euid = String(entry.userId || entry.memberId || '').trim();
    const eemail = String(entry.email || entry.participantEmail || '').trim().toLowerCase();
    if (eid && victimIds.has(eid)) return true;
    if (euid && victimUids.has(euid)) return true;
    if (eemail && victimEmails.has(eemail)) return true;
    return victims.some((v) => doesTrainingRecordMatchMember(v, entry));
  };

  const cacheKeys = [
    'offline_pre_test_submissions',
    'offline_post_test_submissions',
    'pre_test_submissions',
    'post_test_submissions',
    'hw_training_applications'
  ];

  for (const key of cacheKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const next = parsed.filter((item) => !isMatchedCacheEntry(item));
        if (next.length !== parsed.length) {
          if (next.length === 0) localStorage.removeItem(key);
          else localStorage.setItem(key, JSON.stringify(next));
        }
      } else if (parsed && typeof parsed === 'object') {
        let mutated = false;
        const nextObj: Record<string, any> = {};
        for (const [k, val] of Object.entries(parsed)) {
          if (victimIds.has(k) || victimUids.has(k) || victimEmails.has(k.toLowerCase()) || isMatchedCacheEntry(val)) {
            mutated = true;
            continue;
          }
          nextObj[k] = val;
        }
        if (mutated) {
          if (Object.keys(nextObj).length === 0) localStorage.removeItem(key);
          else localStorage.setItem(key, JSON.stringify(nextObj));
        }
      }
    } catch {}
  }
};

export const isLegacySoloTrainingActivity = (actOrName: any): boolean => {
  if (!actOrName) return false;
  const isObj = typeof actOrName === 'object';
  const id = isObj ? String(actOrName.id || '').toLowerCase().trim() : '';
  const name = (
    isObj
      ? String(
          actOrName.namaKegiatan ||
            actOrName.namaPelatihan ||
            actOrName.title ||
            actOrName.pelatihanAkanDiikuti ||
            actOrName.kategori ||
            ''
        )
      : String(actOrName)
  )
    .toLowerCase()
    .trim();
  const loc = isObj
    ? String(actOrName.lokasiPelatihan || actOrName.lokasi || actOrName.location || '')
        .toLowerCase()
        .trim()
    : '';
  if (id === 'act-jm1-solo') return true;
  if (name.includes('jaya melati 1 solo') || name.includes('jm1 solo')) return true;
  if (loc === 'kwarda hw solo' && !name.includes('semarang')) return true;
  return false;
};

export const isPlainJayaMelati1Activity = (actOrName: any): boolean => {
  if (!actOrName) return false;
  const isObj = typeof actOrName === 'object';
  const id = isObj ? String(actOrName.id || '').toLowerCase().trim() : '';
  if (id === 'act-jati1-default') return true;
  const name = (
    isObj
      ? String(
          actOrName.namaKegiatan ||
            actOrName.namaPelatihan ||
            actOrName.title ||
            actOrName.pelatihanAkanDiikuti ||
            ''
        )
      : String(actOrName)
  )
    .toLowerCase()
    .trim();
  return (
    name === 'jaya melati 1' ||
    name === 'pelatihan jaya melati 1' ||
    name === 'jati 1' ||
    name === 'jati1'
  );
};

export const isLegacySoloOrPlainJayaMelati1Activity = (actOrName: any): boolean => {
  return isLegacySoloTrainingActivity(actOrName) || isPlainJayaMelati1Activity(actOrName);
};

export const isLegacySoloTrainingParticipant = (app: any): boolean => {
  if (!app || typeof app !== 'object') return false;
  const id = String(app.id || '').toLowerCase().trim();
  const actId = String(app.activityId || app.activity_id || app.kegiatanId || '')
    .toLowerCase()
    .trim();
  const prog = String(app.pelatihanAkanDiikuti || app.namaKegiatan || '')
    .toLowerCase()
    .trim();
  const loc = String(app.lokasiPelatihan || app.lokasi || '')
    .toLowerCase()
    .trim();
  const rem = String(app.remark || '').toLowerCase().trim();

  if (id.startsWith('train-jm1-solo')) return true;
  if (actId === 'act-jm1-solo') return true;
  if (prog.includes('jaya melati 1 solo') || prog.includes('jm1 solo')) return true;
  if (loc === 'kwarda hw solo' && !prog.includes('semarang')) return true;
  if (rem.includes('jaya melati 1 kwarda hw solo')) return true;
  return false;
};

export const isPlainJayaMelati1OrphanParticipant = (
  app: any,
  activeActivities: any[] = []
): boolean => {
  if (!app || typeof app !== 'object') return false;
  const prog = String(app.pelatihanAkanDiikuti || app.namaKegiatan || '')
    .toLowerCase()
    .trim();
  if (!isPlainJayaMelati1Activity(prog)) return false;

  const actId = String(app.activityId || app.activity_id || app.kegiatanId || '').trim();
  const loc = String(app.lokasiPelatihan || app.lokasi || '')
    .toLowerCase()
    .trim();
  const nonLegacyActs = (Array.isArray(activeActivities) ? activeActivities : []).filter(
    (a) => a && !isLegacySoloOrPlainJayaMelati1Activity(a)
  );
  const matchesRealActivity = nonLegacyActs.some((a) => {
    const aId = String(a.id || '').trim();
    const aLoc = String(a.lokasiPelatihan || a.lokasi || '')
      .toLowerCase()
      .trim();
    if (actId && aId && actId === aId) return true;
    if (loc && aLoc && (loc === aLoc || aLoc.includes(loc) || loc.includes(aLoc))) return true;
    return false;
  });
  return !matchesRealActivity;
};

export const normalizeParticipantProgramWithActivities = (
  app: any,
  activeActivities: any[] = []
): any => {
  if (!app || typeof app !== 'object') return app;
  const prog = String(app.pelatihanAkanDiikuti || '').trim();
  if (!isPlainJayaMelati1Activity(prog)) return app;

  const nonLegacyActs = (Array.isArray(activeActivities) ? activeActivities : []).filter(
    (a) => a && !isLegacySoloOrPlainJayaMelati1Activity(a)
  );
  const actId = String(app.activityId || app.activity_id || app.kegiatanId || '').trim();
  const loc = String(app.lokasiPelatihan || app.lokasi || '')
    .toLowerCase()
    .trim();
  const matched = nonLegacyActs.find((a) => {
    const aId = String(a.id || '').trim();
    const aLoc = String(a.lokasiPelatihan || a.lokasi || '')
      .toLowerCase()
      .trim();
    if (actId && aId && actId === aId) return true;
    if (loc && aLoc && (loc === aLoc || aLoc.includes(loc) || loc.includes(aLoc))) return true;
    return false;
  });
  if (matched && matched.namaKegiatan) {
    return {
      ...app,
      activityId: matched.id || app.activityId,
      pelatihanAkanDiikuti: matched.namaKegiatan,
      namaKegiatan: matched.namaKegiatan
    };
  }
  return app;
};

export const sanitizeTrainingSettingsObject = (settingsObj: any): any => {
  if (!settingsObj || typeof settingsObj !== 'object') return settingsObj;
  const next: any = { ...settingsObj };

  if (Array.isArray(next.trainingActivities)) {
    next.trainingActivities = next.trainingActivities.filter(
      (a: any) => a && !isLegacySoloOrPlainJayaMelati1Activity(a)
    );
  }
  if (Array.isArray(next.trainingLocations)) {
    next.trainingLocations = next.trainingLocations.filter(
      (loc: any) => String(loc || '').trim().toLowerCase() !== 'kwarda hw solo'
    );
  }
  if (Array.isArray(next.trainingDates)) {
    next.trainingDates = next.trainingDates.filter(
      (dt: any) =>
        String(dt || '').trim().toLowerCase() !== '22 - 23 agustus dan 11 - 13 september 2026'
    );
  }

  const removeTargetKeys = ['act-jm1-solo', 'act-jati1-default', 'Pelatihan Jaya Melati 1 Solo', 'Jaya Melati 1'];
  for (const mapKey of ['trainingTrainerConfigs', 'trainingPaymentConfigs', 'testConfigsByTarget', 'testAccessByTarget']) {
    if (next[mapKey] && typeof next[mapKey] === 'object' && !Array.isArray(next[mapKey])) {
      const cleanedMap: Record<string, any> = {};
      for (const [k, v] of Object.entries(next[mapKey])) {
        const kLow = k.toLowerCase().trim();
        if (
          removeTargetKeys.some((rk) => rk.toLowerCase() === kLow) ||
          kLow.includes('jaya melati 1 solo')
        ) {
          continue;
        }
        cleanedMap[k] = v;
      }
      next[mapKey] = cleanedMap;
    }
  }

  return next;
};

export const buildTrainingDirectUrl = (training?: any): string => {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  const actId = String(typeof training === 'string' ? training : (training?.id || '')).trim();
  if (!actId) {
    return `${origin}/pelatihan`;
  }
  return `${origin}/pelatihan?id=${encodeURIComponent(actId)}`;
};

export const buildTrainingShareWhatsAppText = (training: any): string => {
  const title = String(training?.namaKegiatan || training?.jenisPelatihan || 'Pelatihan HW Jawa Tengah').trim();
  const jenjang = String(training?.jenisPelatihan || training?.tingkatan || '').trim();
  const deskripsi = String(training?.deskripsi || '').trim();
  const lokasi = String(training?.lokasiPelatihan || training?.lokasi || training?.location || '').trim();
  const tanggal = String(training?.tanggalPelatihan || training?.tanggal || training?.startDate || '').trim();
  const biaya = String(training?.biayaPelatihan || training?.biaya || '').trim();
  const directUrl = buildTrainingDirectUrl(training);

  const lines: string[] = [
    `Assalamu'alaikum Wr. Wb.`,
    `Mari ikuti pelatihan resmi Hizbul Wathan Jawa Tengah:`,
    `*${title}*`,
  ];
  if (jenjang && !title.toLowerCase().includes(jenjang.toLowerCase())) {
    lines.push(`Jenjang: ${jenjang}`);
  }
  if (deskripsi) {
    lines.push(deskripsi);
  }
  lines.push('');
  if (tanggal) lines.push(`Tanggal: ${tanggal}`);
  if (lokasi) lines.push(`Lokasi: ${lokasi}`);
  if (biaya) lines.push(`Biaya: ${biaya}`);
  lines.push('');
  lines.push(`Informasi lengkap & pendaftaran pelatihan melalui link:`);
  lines.push(directUrl);

  return lines.join('\n');
};

export const buildTrainingShareWhatsAppUrl = (training: any): string => {
  const text = buildTrainingShareWhatsAppText(training);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
};

const cleanIdentityValue = (val: any): string => {
  if (val === undefined || val === null) return '';
  const str = String(val).trim();
  if (!str || str === '-' || str === '--' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined' || str.toLowerCase() === 'n/a') {
    return '';
  }
  return str;
};

const normalizeGenderCode = (raw: any): 'L' | 'P' => {
  const s = String(raw || '').trim().toLowerCase();
  if (
    s === 'p' ||
    s.startsWith('perempuan') ||
    s.startsWith('putri') ||
    s.startsWith('wanita') ||
    s.startsWith('female')
  ) {
    return 'P';
  }
  return 'L';
};

/**
 * Builds a comprehensive O(1) lookup map from members using ID, Email, WhatsApp (raw & 62-normalized),
 * KTA HW Jateng, and Nama Lengkap (exact lowercase & alphanumeric-normalized).
 */
export const buildTrainingMemberLookupMap = (members: any[]): Map<string, any> => {
  const map = new Map<string, any>();
  if (!Array.isArray(members)) return map;

  for (const m of members) {
    if (!m) continue;
    const id = cleanIdentityValue(m.id);
    if (id) map.set(`id:${id}`, m);

    const email = cleanIdentityValue(m.email).toLowerCase();
    if (email) map.set(`email:${email}`, m);

    const rawWa = String(m.noHp || m.noWa || m.whatsapp || '').replace(/[^0-9]/g, '');
    if (rawWa) {
      map.set(`wa:${rawWa}`, m);
      const normWa = normalizePhoneForMatch(rawWa);
      if (normWa) map.set(`wa:${normWa}`, m);
    }

    const ktaNorm = normalizeKtaForMatch(m.noKta || m.nomorKta || m.nbm || m.nomorKtaHwJateng);
    if (ktaNorm && ktaNorm.length >= 4) {
      map.set(`kta:${ktaNorm}`, m);
    }

    const rawName = cleanIdentityValue(m.namaLengkap || m.nama).toLowerCase();
    if (rawName) {
      map.set(`name:${rawName}`, m);
      const normName = normalizeParticipantName(rawName);
      if (normName && normName.length >= 3) {
        map.set(`nameNorm:${normName}`, m);
      }
    }
  }
  return map;
};

/**
 * Resolves the linked Member record for a training application using the same priority
 * as Data Peserta Pelatihan (ID -> Email -> WhatsApp -> KTA -> Nama Lengkap).
 */
export const resolveTrainingMember = (
  app: any,
  memberLookupMap?: Map<string, any>
): any | null => {
  if (!app || !memberLookupMap || memberLookupMap.size === 0) return null;

  const uid = cleanIdentityValue(app.userId);
  if (uid && memberLookupMap.has(`id:${uid}`)) {
    return memberLookupMap.get(`id:${uid}`);
  }

  const email = cleanIdentityValue(app.email).toLowerCase();
  if (email && memberLookupMap.has(`email:${email}`)) {
    return memberLookupMap.get(`email:${email}`);
  }

  const rawWa = String(app.noWa || app.noHp || app.whatsapp || '').replace(/[^0-9]/g, '');
  if (rawWa) {
    if (memberLookupMap.has(`wa:${rawWa}`)) return memberLookupMap.get(`wa:${rawWa}`);
    const normWa = normalizePhoneForMatch(rawWa);
    if (normWa && memberLookupMap.has(`wa:${normWa}`)) return memberLookupMap.get(`wa:${normWa}`);
  }

  const ktaNorm = normalizeKtaForMatch(app.noKta || app.nomorKta || app.nbm);
  if (ktaNorm && ktaNorm.length >= 4 && memberLookupMap.has(`kta:${ktaNorm}`)) {
    return memberLookupMap.get(`kta:${ktaNorm}`);
  }

  const rawName = cleanIdentityValue(app.nama || app.namaLengkap).toLowerCase();
  if (rawName) {
    if (memberLookupMap.has(`name:${rawName}`)) return memberLookupMap.get(`name:${rawName}`);
    const normName = normalizeParticipantName(rawName);
    if (normName && normName.length >= 3 && memberLookupMap.has(`nameNorm:${normName}`)) {
      return memberLookupMap.get(`nameNorm:${normName}`);
    }
  }

  return null;
};

export interface UnifiedParticipantIdentity {
  member: any | null;
  nama: string;
  noKta: string;
  email: string;
  noWa: string;
  genderCode: 'L' | 'P';
  genderShort: 'Putra' | 'Putri';
  genderLabel: 'Laki-Laki' | 'Perempuan';
  asalDaerah: string;
  qabilah: string;
  tempatLahir: string;
  tanggalLahir: string;
  programPelatihan: string;
  photo: string;
}

/**
 * Single source of truth for participant identity fields across all 5 training tabs
 * (Data Peserta, Rekap Presensi, Penugasan Wajib 1, Penugasan Wajib 2, Evaluasi & Piagam)
 * and all Excel / PDF exports.
 */
export const getUnifiedParticipantIdentity = (
  app: any,
  memberLookupMap?: Map<string, any>
): UnifiedParticipantIdentity => {
  const m = resolveTrainingMember(app, memberLookupMap);

  const nama =
    cleanIdentityValue(m?.namaLengkap) ||
    cleanIdentityValue(app?.nama) ||
    cleanIdentityValue(app?.namaLengkap) ||
    'Tanpa Nama';

  const noKta =
    cleanIdentityValue(app?.noKta) ||
    cleanIdentityValue(app?.nomorKta) ||
    cleanIdentityValue(app?.nbm) ||
    cleanIdentityValue(m?.noKta) ||
    cleanIdentityValue(m?.nomorKta) ||
    cleanIdentityValue(m?.nbm) ||
    cleanIdentityValue(m?.nomorKtaHwJateng) ||
    '-';

  const email = cleanIdentityValue(app?.email) || cleanIdentityValue(m?.email) || '-';
  const noWa =
    cleanIdentityValue(app?.noWa) ||
    cleanIdentityValue(app?.noHp) ||
    cleanIdentityValue(m?.noHp) ||
    cleanIdentityValue(m?.noWa) ||
    '-';

  const genderCode = normalizeGenderCode(
    cleanIdentityValue(app?.jenisKelamin) ||
      cleanIdentityValue(app?.gender) ||
      cleanIdentityValue(m?.jenisKelamin) ||
      cleanIdentityValue(m?.gender) ||
      'L'
  );

  const asalDaerah =
    cleanIdentityValue(app?.asalDaerah) ||
    cleanIdentityValue(m?.asalKwarda) ||
    cleanIdentityValue(m?.asalDaerah) ||
    '-';

  const qabilah = cleanIdentityValue(app?.qabilah) || cleanIdentityValue(m?.qabilah) || '-';
  const tempatLahir = cleanIdentityValue(app?.tempatLahir) || cleanIdentityValue(m?.tempatLahir) || '-';
  const tanggalLahir = cleanIdentityValue(app?.tanggalLahir) || cleanIdentityValue(m?.tanggalLahir) || '-';
  const programPelatihan =
    cleanIdentityValue(app?.pelatihanAkanDiikuti) ||
    cleanIdentityValue(app?.jenisPelatihan) ||
    cleanIdentityValue(app?.tingkatan) ||
    'Pelatihan HW';
  const photo = cleanIdentityValue(app?.photo) || cleanIdentityValue(m?.photo) || '';

  return {
    member: m,
    nama,
    noKta,
    email,
    noWa,
    genderCode,
    genderShort: genderCode === 'P' ? 'Putri' : 'Putra',
    genderLabel: genderCode === 'P' ? 'Perempuan' : 'Laki-Laki',
    asalDaerah,
    qabilah,
    tempatLahir,
    tanggalLahir,
    programPelatihan,
    photo
  };
};

/**
 * Enriches a training application object with unified identity fields from the linked member
 * so every tab, modal, search filter, and export sees the exact same participant data.
 */
export const enrichTrainingAppWithMember = (
  app: any,
  memberLookupMap?: Map<string, any>
): any => {
  if (!app) return app;
  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
  const ktaVal = idn.noKta !== '-' ? idn.noKta : '';
  const emailVal = idn.email !== '-' ? idn.email : '';
  const waVal = idn.noWa !== '-' ? idn.noWa : '';
  const daerahVal = idn.asalDaerah !== '-' ? idn.asalDaerah : '';
  const qabilahVal = idn.qabilah !== '-' ? idn.qabilah : '';
  const tempatVal = idn.tempatLahir !== '-' ? idn.tempatLahir : '';
  const tanggalVal = idn.tanggalLahir !== '-' ? idn.tanggalLahir : '';

  return {
    ...app,
    nama: idn.nama,
    namaLengkap: idn.nama,
    noKta: ktaVal,
    nomorKta: ktaVal,
    nbm: ktaVal || app.nbm || '',
    email: emailVal,
    noWa: waVal,
    noHp: waVal,
    jenisKelamin: idn.genderCode,
    asalDaerah: daerahVal,
    qabilah: qabilahVal,
    tempatLahir: tempatVal,
    tanggalLahir: tanggalVal,
    photo: idn.photo || app.photo || ''
  };
};

export const UNIFIED_PARTICIPANT_EXCEL_HEADERS = [
  'No',
  'Nama Lengkap',
  'Nomor KTA HW Jateng',
  'Jenis Kelamin',
  'No. WhatsApp',
  'Email',
  'Asal Kwarda / Daerah',
  'Qabilah',
  'Program Pelatihan'
] as const;

export const buildUnifiedParticipantExcelRecord = (
  app: any,
  index: number,
  memberLookupMap?: Map<string, any>
): Record<string, any> => {
  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
  return {
    No: index + 1,
    'Nama Lengkap': idn.nama,
    'Nomor KTA HW Jateng': idn.noKta,
    'Jenis Kelamin': idn.genderLabel,
    'No. WhatsApp': idn.noWa,
    Email: idn.email,
    'Asal Kwarda / Daerah': idn.asalDaerah,
    Qabilah: idn.qabilah,
    'Program Pelatihan': idn.programPelatihan
  };
};

export const buildUnifiedParticipantExcelRowValues = (
  app: any,
  index: number,
  memberLookupMap?: Map<string, any>
): any[] => {
  const idn = getUnifiedParticipantIdentity(app, memberLookupMap);
  return [
    index + 1,
    idn.nama,
    idn.noKta,
    idn.genderLabel,
    idn.noWa,
    idn.email,
    idn.asalDaerah,
    idn.qabilah,
    idn.programPelatihan
  ];
};



