import { ProfilPengurus } from '../types';

export const DEFAULT_JENJANG_PELATIHAN_OPTIONS: string[] = [
  'Jaya Matahari 1',
  'Jaya Matahari 2',
  'Jaya Melati 1',
  'Jaya Melati 2',
  'Jaya Pertiwi',
  'Pelatih HW',
  'Belum Memiliki Jenjang Pelatihan',
];

/**
 * Removes parenthetical abbreviations from training level labels for clean display & filtering.
 * Example: "Jaya Matahari 1 (Jari 1)" -> "Jaya Matahari 1", "Jaya Pertiwi (Jawi)" -> "Jaya Pertiwi".
 */
export function formatJenjangDisplay(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const stripped = clean
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return stripped || clean;
}

/**
 * Formats and deduplicates a list of training levels using clean display names (without abbreviations).
 */
export function formatJenjangListDisplay(list?: string[] | null): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Map<string, string>();
  list.forEach((item) => {
    const formatted = formatJenjangDisplay(item);
    if (!formatted) return;
    const key = formatted.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, formatted);
    }
  });
  return Array.from(seen.values());
}

export interface JenjangColorStyle {
  badge: string;
  activeTab: string;
  inactiveTab: string;
  dot: string;
}

/**
 * Returns harmonious, high-contrast color styling per training level.
 */
export function getJenjangColorStyle(rawJenjang: string): JenjangColorStyle {
  const norm = formatJenjangDisplay(rawJenjang).toLowerCase();

  if (norm.includes('matahari 2')) {
    return {
      badge: 'bg-amber-50 text-amber-800 border-amber-200/90',
      activeTab: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-transparent shadow-xs',
      inactiveTab: 'bg-white border-amber-200/80 text-amber-800 hover:bg-amber-50 hover:border-amber-300',
      dot: 'bg-amber-500',
    };
  }
  if (norm.includes('matahari 1') || norm.includes('matahari')) {
    return {
      badge: 'bg-emerald-50 text-emerald-800 border-emerald-200/90',
      activeTab: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-transparent shadow-xs',
      inactiveTab: 'bg-white border-emerald-200/80 text-emerald-800 hover:bg-emerald-50 hover:border-emerald-300',
      dot: 'bg-emerald-500',
    };
  }
  if (norm.includes('pertiwi')) {
    return {
      badge: 'bg-rose-50 text-rose-800 border-rose-200/90',
      activeTab: 'bg-gradient-to-r from-rose-500 to-pink-600 text-white border-transparent shadow-xs',
      inactiveTab: 'bg-white border-rose-200/80 text-rose-800 hover:bg-rose-50 hover:border-rose-300',
      dot: 'bg-rose-500',
    };
  }
  if (norm.includes('melati 2')) {
    return {
      badge: 'bg-blue-50 text-blue-800 border-blue-200/90',
      activeTab: 'bg-gradient-to-r from-blue-600 to-sky-600 text-white border-transparent shadow-xs',
      inactiveTab: 'bg-white border-blue-200/80 text-blue-800 hover:bg-blue-50 hover:border-blue-300',
      dot: 'bg-blue-500',
    };
  }
  if (norm.includes('melati 1') || norm.includes('melati')) {
    return {
      badge: 'bg-cyan-50 text-cyan-800 border-cyan-200/90',
      activeTab: 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white border-transparent shadow-xs',
      inactiveTab: 'bg-white border-cyan-200/80 text-cyan-800 hover:bg-cyan-50 hover:border-cyan-300',
      dot: 'bg-cyan-500',
    };
  }
  if (norm.includes('pelatih')) {
    return {
      badge: 'bg-indigo-50 text-indigo-800 border-indigo-200/90',
      activeTab: 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-transparent shadow-xs',
      inactiveTab: 'bg-white border-indigo-200/80 text-indigo-800 hover:bg-indigo-50 hover:border-indigo-300',
      dot: 'bg-indigo-500',
    };
  }
  if (norm.includes('belum')) {
    return {
      badge: 'bg-slate-100 text-slate-700 border-slate-200/90',
      activeTab: 'bg-slate-700 text-white border-transparent shadow-xs',
      inactiveTab: 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300',
      dot: 'bg-slate-400',
    };
  }
  return {
    badge: 'bg-violet-50 text-violet-800 border-violet-200/90',
    activeTab: 'bg-gradient-to-r from-violet-600 to-purple-600 text-white border-transparent shadow-xs',
    inactiveTab: 'bg-white border-violet-200/80 text-violet-800 hover:bg-violet-50 hover:border-violet-300',
    dot: 'bg-violet-500',
  };
}

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

export function validateProfileImageFile(file: File, maxSizeMb = 10): { valid: boolean; error?: string } {
  const lowerName = (file.name || '').toLowerCase();
  const extOk = ALLOWED_IMAGE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const mimeOk = ALLOWED_IMAGE_MIME_TYPES.has((file.type || '').toLowerCase());

  if (!mimeOk && !extOk) {
    return { valid: false, error: 'Format foto harus JPG, JPEG, PNG, atau WebP.' };
  }
  if (file.size > maxSizeMb * 1024 * 1024) {
    return { valid: false, error: `Ukuran file foto maksimal ${maxSizeMb}MB.` };
  }
  return { valid: true };
}

/**
 * Normalizes Indonesian or international phone numbers into clean international digits
 * suitable for https://wa.me/<digits> (e.g. 0812-3456-7890 -> 6281234567890).
 */
export function normalizeWhatsappNumber(raw?: string | null): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0062')) return '62' + digits.slice(4);
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

export function validateWhatsappNumber(raw?: string | null): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  const normalized = normalizeWhatsappNumber(trimmed);
  if (!/^[1-9][0-9]{8,14}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Nomor WhatsApp harus berupa format internasional yang valid (9–15 digit, contoh: 6281234567890 atau 081234567890).',
    };
  }
  return { valid: true, normalized };
}

export function formatWhatsappDisplay(raw?: string | null): string {
  const normalized = normalizeWhatsappNumber(raw);
  if (!normalized) return '';
  if (normalized.startsWith('62') && normalized.length >= 10) {
    const rest = normalized.slice(2);
    const p1 = rest.slice(0, 3);
    const p2 = rest.slice(3, 7);
    const p3 = rest.slice(7);
    return `+62 ${p1}${p2 ? `-${p2}` : ''}${p3 ? `-${p3}` : ''}`;
  }
  return `+${normalized}`;
}

export function buildWhatsappUrl(raw?: string | null): string {
  const normalized = normalizeWhatsappNumber(raw);
  if (!normalized || !/^[1-9][0-9]{8,14}$/.test(normalized)) return '';
  return `https://wa.me/${normalized}`;
}

export type SocialPlatformKey =
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'youtube'
  | 'website'
  | 'sosial_media_lain';

const UNSAFE_SCHEME_REGEX = /^\s*(javascript|data|vbscript|file|blob):/i;

/**
 * Validates and normalizes social media / website URLs.
 * Strictly allows only http: or https: URLs and blocks script/data URI injection.
 */
export function sanitizeSocialUrl(
  raw?: string | null,
  platform?: SocialPlatformKey
): { valid: boolean; url: string; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { valid: true, url: '' };

  if (UNSAFE_SCHEME_REGEX.test(trimmed)) {
    return { valid: false, url: '', error: 'URL tidak diizinkan. Gunakan tautan http:// atau https:// yang valid.' };
  }

  let candidate = trimmed;

  // Support convenient @username entry for social platforms
  if (candidate.startsWith('@') && platform) {
    const handle = candidate.slice(1).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!handle) {
      return { valid: false, url: '', error: 'Username media sosial tidak valid.' };
    }
    if (platform === 'instagram') candidate = `https://instagram.com/${handle}`;
    else if (platform === 'tiktok') candidate = `https://www.tiktok.com/@${handle}`;
    else if (platform === 'facebook') candidate = `https://facebook.com/${handle}`;
    else if (platform === 'youtube') candidate = `https://www.youtube.com/@${handle}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.includes('.') && !/\s/.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return {
        valid: false,
        url: '',
        error: 'Masukkan URL lengkap yang diawali https:// (contoh: https://instagram.com/username).',
      };
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, url: '', error: 'Hanya protokol http:// atau https:// yang diizinkan.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, url: '', error: 'Format domain URL tidak valid.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, url: '', error: 'Format URL tidak valid.' };
  }
}

export function isSafeDisplayUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = String(raw).trim();
  if (!trimmed || UNSAFE_SCHEME_REGEX.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseJenjangList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .map((item) => String(item || '').trim())
          .filter(Boolean)
      )
    );
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return Array.from(
            new Set(parsed.map((x) => String(x || '').trim()).filter(Boolean))
          );
        }
      } catch {
        // fallback to comma split
      }
    }
    return Array.from(
      new Set(
        trimmed
          .split(/[,;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }
  return [];
}

export function mergeJenjangOptions(customOptions: string[], profiles: ProfilPengurus[] = []): string[] {
  const seen = new Map<string, string>();
  const addOption = (opt: string) => {
    const clean = formatJenjangDisplay(opt);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  };

  DEFAULT_JENJANG_PELATIHAN_OPTIONS.forEach(addOption);
  customOptions.forEach(addOption);
  profiles.forEach((p) => {
    (Array.isArray(p.jenjang_pelatihan) ? p.jenjang_pelatihan : []).forEach(addOption);
  });

  return Array.from(seen.values());
}

export function sortProfilPengurus(list: ProfilPengurus[]): ProfilPengurus[] {
  return [...list].sort((a, b) => {
    const orderDiff = (Number(a.urutan) || 0) - (Number(b.urutan) || 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });
}

export function getProfileInitials(nama?: string): string {
  const cleaned = String(nama || '')
    .replace(/^(H\.|Hj\.|Dr\.|Drs\.|Ir\.|Prof\.|KH\.|Ust\.|Ustadz)\s+/i, '')
    .trim();
  if (!cleaned) return 'HW';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
