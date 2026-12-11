export interface SosmedLinkItem {
  id: string;
  platform: string;
  name?: string;
  customLabel?: string;
  url: string;
}

export interface ParsedKontakData {
  namaKontak: string;
  noWa: string;
  waDigits: string;
  waLink: string;
  website: string;
  websiteLink: string;
  alamatKantor: string;
  mapsUrl: string;
}

export const SOSMED_PLATFORM_OPTIONS = [
  'Instagram',
  'TikTok',
  'YouTube',
  'Facebook',
  'X / Twitter',
  'Threads',
  'Telegram',
  'Website',
  'WhatsApp',
  'Lainnya'
] as const;

export const SINGLETON_CONTENT_SECTIONS = ['sosmed', 'kontak', 'running-text', 'profil'] as const;

export const DEFAULT_RUNNING_TEXT =
  'Selamat Datang di Portal Resmi Gerakan Kepanduan Hizbul Wathan Jawa Tengah - Satu HW Jateng | Fastabiqul Khairat';
export const DEFAULT_RUNNING_TEXT_LABEL = 'Info:';

export const isRunningTextSection = (section?: string | null): boolean => {
  const s = String(section || '').trim().toLowerCase();
  return ['running-text', 'running_text', 'running text', 'runningtext', 'teks-berjalan', 'teks_berjalan'].includes(s);
};

export interface ParsedRunningTextData {
  id: string;
  text: string;
  active: boolean;
  label: string;
  updatedAt: string;
  hasSavedRecord: boolean;
}

export const parseRunningTextData = (content?: any): ParsedRunningTextData => {
  if (!content) {
    return {
      id: 'running-text-1',
      text: DEFAULT_RUNNING_TEXT,
      active: true,
      label: DEFAULT_RUNNING_TEXT_LABEL,
      updatedAt: '',
      hasSavedRecord: false,
    };
  }
  const rawText = String(content.field1 ?? '').trim();
  const rawStatus = String(content.field2 ?? '').trim().toLowerCase();
  const rawLabel = String(content.field3 ?? '').trim();
  const active = rawStatus !== 'nonaktif' && rawStatus !== 'inactive' && rawStatus !== 'false' && rawStatus !== '0';

  return {
    id: String(content.id || 'running-text-1').trim(),
    text: rawText || DEFAULT_RUNNING_TEXT,
    active,
    label: rawLabel || DEFAULT_RUNNING_TEXT_LABEL,
    updatedAt: String(content.updatedAt || content.updatedat || '').trim(),
    hasSavedRecord: Boolean(rawText || content.updatedAt || content.updatedat),
  };
};

export const isSingletonContentSection = (section?: string | null): boolean => {
  const s = String(section || '').trim().toLowerCase();
  return (SINGLETON_CONTENT_SECTIONS as readonly string[]).includes(s) || isRunningTextSection(s);
};

export const getSosmedDisplayName = (item: Pick<SosmedLinkItem, 'platform' | 'name' | 'customLabel'>): string => {
  const explicitName = String(item.name || '').trim();
  if (explicitName) return explicitName;
  const custom = String(item.customLabel || '').trim();
  if (custom) return custom;
  const plat = String(item.platform || '').trim();
  return plat && plat !== 'Lainnya' ? plat : 'Media Sosial';
};

export const normalizeExternalUrl = (raw?: string, fallbackBase?: string): string => {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('@')) {
    const handle = val.slice(1);
    return fallbackBase ? `${fallbackBase}${handle}` : `https://${handle}`;
  }
  if (fallbackBase && !val.includes('.')) {
    return `${fallbackBase}${val}`;
  }
  return `https://${val}`;
};

export const formatPlatformLink = (platform: string, rawUrl?: string): string => {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  const p = String(platform || '').toLowerCase();
  if (p.includes('instagram') || p === 'ig') {
    return `https://www.instagram.com/${val.replace(/^@/, '')}`;
  }
  if (p.includes('tiktok')) {
    const clean = val.replace(/^@/, '');
    return `https://www.tiktok.com/@${clean}`;
  }
  if (p.includes('youtube') || p === 'yt') {
    if (val.startsWith('@')) return `https://www.youtube.com/${val}`;
    if (val.startsWith('UC')) return `https://www.youtube.com/channel/${val}`;
    return `https://www.youtube.com/@${val}`;
  }
  if (p.includes('facebook') || p === 'fb') {
    return `https://www.facebook.com/${val.replace(/^@/, '')}`;
  }
  if (p.includes('threads')) {
    return `https://www.threads.net/@${val.replace(/^@/, '')}`;
  }
  if (p.includes('telegram') || p === 'tg') {
    return `https://t.me/${val.replace(/^@/, '')}`;
  }
  if (p.includes('twitter') || p === 'x' || p.includes('x /')) {
    return `https://x.com/${val.replace(/^@/, '')}`;
  }
  if (p.includes('whatsapp') || p === 'wa') {
    const digits = val.replace(/[^0-9]/g, '').replace(/^0/, '62');
    return digits ? `https://wa.me/${digits}` : val;
  }
  return `https://${val}`;
};

export const getSosmedVisualStyle = (platformOrName: string): {
  kind: 'instagram' | 'tiktok' | 'youtube' | 'facebook' | 'twitter' | 'telegram' | 'whatsapp' | 'website' | 'other';
  colorClass: string;
} => {
  const p = String(platformOrName || '').toLowerCase();
  if (p.includes('instagram') || p === 'ig') {
    return { kind: 'instagram', colorClass: 'bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600' };
  }
  if (p.includes('tiktok')) {
    return { kind: 'tiktok', colorClass: 'bg-slate-900' };
  }
  if (p.includes('youtube') || p === 'yt') {
    return { kind: 'youtube', colorClass: 'bg-red-600' };
  }
  if (p.includes('facebook') || p === 'fb') {
    return { kind: 'facebook', colorClass: 'bg-blue-600' };
  }
  if (p.includes('twitter') || p === 'x' || p.includes('x /')) {
    return { kind: 'twitter', colorClass: 'bg-neutral-900' };
  }
  if (p.includes('telegram') || p === 'tg') {
    return { kind: 'telegram', colorClass: 'bg-sky-500' };
  }
  if (p.includes('whatsapp') || p === 'wa') {
    return { kind: 'whatsapp', colorClass: 'bg-emerald-600' };
  }
  if (p.includes('website') || p.includes('web') || p.includes('portal')) {
    return { kind: 'website', colorClass: 'bg-teal-600' };
  }
  return { kind: 'other', colorClass: 'bg-gradient-to-tr from-indigo-600 to-sky-500' };
};

export const parseSosmedList = (sosmedContent: any): SosmedLinkItem[] => {
  const field5 = String(sosmedContent?.field5 || '').trim();
  if (field5 && (field5.startsWith('[') || field5.startsWith('{'))) {
    try {
      const parsed = JSON.parse(field5);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const cleaned = arr
        .filter((item: any) => item && (item.platform || item.name || item.customLabel || item.url))
        .map((item: any, idx: number) => {
          const platform = String(item.platform || 'Lainnya').trim();
          const customLabel = String(item.customLabel || '').trim();
          const name = String(item.name || '').trim() || (platform === 'Lainnya' ? customLabel : platform);
          return {
            id: String(item.id || `sm-${idx}-${Date.now()}`),
            platform,
            name,
            customLabel: platform === 'Lainnya' ? (customLabel || name) : customLabel,
            url: String(item.url || '').trim()
          };
        })
        .filter((item: SosmedLinkItem) => item.url !== '');
      if (cleaned.length > 0) return cleaned;
    } catch {
      // fall back to legacy field1..field3
    }
  }

  const defaults: SosmedLinkItem[] = [
    {
      id: 'sm-ig',
      platform: 'Instagram',
      name: 'Instagram',
      url: String(sosmedContent?.field1 || 'https://www.instagram.com/hwjateng').trim()
    },
    {
      id: 'sm-tt',
      platform: 'TikTok',
      name: 'TikTok',
      url: String(sosmedContent?.field2 || 'https://www.tiktok.com/@hwjateng').trim()
    },
    {
      id: 'sm-yt',
      platform: 'YouTube',
      name: 'YouTube',
      url: String(sosmedContent?.field3 || 'https://www.youtube.com/@hwjateng').trim()
    }
  ];

  return defaults.filter(item => item.url !== '');
};

export const buildWaDigits = (rawPhone?: any): string => {
  const digits = String(rawPhone ?? '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
};

export const parseKontakData = (kontakContent: any): ParsedKontakData => {
  const raw1 = String(kontakContent?.field1 ?? '').trim();
  const raw2 = String(kontakContent?.field2 ?? '').trim();
  const raw3 = String(kontakContent?.field3 ?? '').trim();
  const raw4 = String(kontakContent?.field4 ?? '').trim();
  const raw5 = String(kontakContent?.field5 ?? '').trim();

  // Detect legacy swapped mock where field2='Semarang, Jawa Tengah' and field3='089688754000'
  const raw2HasDigits = /^\+?[0-9\s-]{8,}$/.test(raw2);
  const raw3HasDigits = /^\+?[0-9\s-]{8,}$/.test(raw3);

  const namaKontak = raw1 || 'Kwartir Wilayah HW Jawa Tengah';
  const noWa = raw2HasDigits
    ? raw2
    : raw3HasDigits
    ? raw3
    : raw2 || '6289688754000';
  const waDigits = buildWaDigits(noWa) || '6289688754000';
  const waLink = `https://wa.me/${waDigits}`;

  let website = 'https://hwjateng.com';
  if (raw3 && !raw3HasDigits && raw3 !== 'www...') {
    website = raw3;
  }
  const websiteLink = normalizeExternalUrl(website) || 'https://hwjateng.com';

  const defaultAlamat = 'Jl. Singosari No.33, Wonodri, Kec. Semarang Sel., Kota Semarang, Jawa Tengah 50242';
  const alamatKantor =
    raw4 && !raw4.includes('@')
      ? raw4
      : !raw2HasDigits && raw2
      ? raw2
      : defaultAlamat;

  const mapsUrl =
    raw5 && /^https?:\/\//i.test(raw5)
      ? raw5
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(alamatKantor)}`;

  return {
    namaKontak,
    noWa,
    waDigits,
    waLink,
    website,
    websiteLink,
    alamatKantor,
    mapsUrl
  };
};

const isMockSeedRecord = (item: any, section: string): boolean => {
  if (!item) return true;
  if (section === 'sosmed') {
    const f4 = String(item.field4 || '');
    const f5 = String(item.field5 || '').trim();
    const f1 = String(item.field1 || '').trim();
    if (f5.startsWith('[')) return false;
    if (f4.includes('L7r0U0u0U0u0U0u0U0u0') || f1 === '@hw_pusat' || f1 === 'HW Jateng') return true;
  }
  if (section === 'kontak') {
    const f2 = String(item.field2 || '').trim();
    const f4 = String(item.field4 || '').trim();
    if (f2 === 'Semarang, Jawa Tengah' && f4 === 'kwarwiljateng@gmail.com') return true;
  }
  return false;
};

/**
 * Picks the single most authoritative record for a singleton section (sosmed, kontak, running-text, profil).
 * Prefers records with structured field5 / latest updatedAt and deprioritizes legacy mock seeds.
 */
export const pickLatestSingletonContent = <T extends Record<string, any>>(
  list: T[] | null | undefined,
  section: string
): T | null => {
  if (!Array.isArray(list) || list.length === 0) return null;
  const target = section.trim().toLowerCase();
  const targetIsRunningText = isRunningTextSection(target);
  const matches = list.filter((c) => {
    if (!c) return false;
    const cSec = String(c.section || '').trim().toLowerCase();
    return targetIsRunningText ? isRunningTextSection(cSec) : cSec === target;
  });
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  const scored = [...matches].sort((a, b) => {
    const aMock = isMockSeedRecord(a, target) ? 0 : 1;
    const bMock = isMockSeedRecord(b, target) ? 0 : 1;
    if (aMock !== bMock) return bMock - aMock;

    const aHasStructured = target === 'sosmed' && String(a.field5 || '').trim().startsWith('[') ? 1 : 0;
    const bHasStructured = target === 'sosmed' && String(b.field5 || '').trim().startsWith('[') ? 1 : 0;
    if (aHasStructured !== bHasStructured) return bHasStructured - aHasStructured;

    const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() || 0 : 0;
    const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() || 0 : 0;
    if (aTime !== bTime) return bTime - aTime;

    return 0;
  });

  return scored[0];
};
