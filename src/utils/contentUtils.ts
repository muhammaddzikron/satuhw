export interface SosmedLinkItem {
  id: string;
  platform: string;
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
  'Website',
  'Facebook',
  'Threads',
  'X / Twitter',
  'WhatsApp',
  'Lainnya'
] as const;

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
  const p = platform.toLowerCase();
  if (p.includes('instagram')) {
    return `https://www.instagram.com/${val.replace(/^@/, '')}`;
  }
  if (p.includes('tiktok')) {
    const clean = val.replace(/^@/, '');
    return `https://www.tiktok.com/@${clean}`;
  }
  if (p.includes('youtube')) {
    if (val.startsWith('@')) return `https://www.youtube.com/${val}`;
    if (val.startsWith('UC')) return `https://www.youtube.com/channel/${val}`;
    return `https://www.youtube.com/@${val}`;
  }
  if (p.includes('facebook')) {
    return `https://www.facebook.com/${val.replace(/^@/, '')}`;
  }
  if (p.includes('threads')) {
    return `https://www.threads.net/@${val.replace(/^@/, '')}`;
  }
  if (p.includes('twitter') || p === 'x' || p.includes('x /')) {
    return `https://x.com/${val.replace(/^@/, '')}`;
  }
  if (p.includes('whatsapp')) {
    const digits = val.replace(/[^0-9]/g, '').replace(/^0/, '62');
    return digits ? `https://wa.me/${digits}` : val;
  }
  return `https://${val}`;
};

export const parseSosmedList = (sosmedContent: any): SosmedLinkItem[] => {
  const field5 = String(sosmedContent?.field5 || '').trim();
  if (field5 && (field5.startsWith('[') || field5.startsWith('{'))) {
    try {
      const parsed = JSON.parse(field5);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const cleaned = arr
        .filter((item: any) => item && (item.platform || item.url))
        .map((item: any, idx: number) => ({
          id: String(item.id || `sm-${idx}-${Date.now()}`),
          platform: String(item.platform || 'Lainnya').trim(),
          customLabel: item.customLabel ? String(item.customLabel).trim() : '',
          url: String(item.url || '').trim()
        }));
      if (cleaned.length > 0) return cleaned;
    } catch {
      // fall back to legacy field1..field3
    }
  }

  const defaults: SosmedLinkItem[] = [
    {
      id: 'sm-ig',
      platform: 'Instagram',
      url: String(sosmedContent?.field1 || 'https://www.instagram.com/hwjateng').trim()
    },
    {
      id: 'sm-tt',
      platform: 'TikTok',
      url: String(sosmedContent?.field2 || 'https://www.tiktok.com/@hwjateng').trim()
    },
    {
      id: 'sm-yt',
      platform: 'YouTube',
      url: String(sosmedContent?.field3 || 'https://www.youtube.com/@hwjateng').trim()
    }
  ];

  return defaults.filter(item => item.url !== '');
};

export const buildWaDigits = (rawPhone?: string): string => {
  const digits = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
};

export const parseKontakData = (kontakContent: any): ParsedKontakData => {
  const raw1 = String(kontakContent?.field1 || '').trim();
  const raw2 = String(kontakContent?.field2 || '').trim();
  const raw3 = String(kontakContent?.field3 || '').trim();
  const raw4 = String(kontakContent?.field4 || '').trim();
  const raw5 = String(kontakContent?.field5 || '').trim();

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
