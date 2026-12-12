import { KWARDA_QABILAH_JATENG } from '../data/kwardaList';

export const isParticipantOfActivity = (app: any, activity: any): boolean => {
  if (!app) return false;
  if (!activity || activity === 'semua') return true;

  const targetActId = String(typeof activity === 'string' ? activity : (activity?.id || '')).trim().toLowerCase();
  if (!targetActId || targetActId === 'semua') return true;

  const appActId = String(app.activityId || app.activity_id || app.kegiatanId || app.idKegiatan || '').trim().toLowerCase();

  // 1. Direct ID match
  if (appActId && appActId === targetActId) return true;

  // 2. Legacy alias check for default Silaturahmi Pelatih activity
  if (
    (appActId === 'keg-silaturahmi-pelatih' || appActId === 'keg-1') &&
    (targetActId === 'keg-silaturahmi-pelatih' || targetActId === 'keg-1')
  ) {
    return true;
  }

  // 3. Strict separation: If both appActId and targetActId exist and differ, they belong to different activities
  if (appActId && targetActId && appActId !== targetActId) {
    return false;
  }

  // 4. Fallback matching by exact activity title if app has no activityId set
  const actObj = typeof activity === 'object' ? activity : null;
  const appTitle = String(app.namaKegiatan || app.activityTitle || app.title || '').trim().toLowerCase();
  const actTitle = actObj
    ? String(actObj.namaKegiatan || actObj.title || actObj.jenisPelatihan || '').trim().toLowerCase()
    : targetActId;

  if (appTitle && actTitle) {
    if (appTitle === actTitle) return true;
    const cleanApp = appTitle.replace(/[^a-z0-9]/g, '');
    const cleanAct = actTitle.replace(/[^a-z0-9]/g, '');
    if (cleanApp && cleanAct && cleanApp === cleanAct && cleanApp.length >= 5) {
      return true;
    }
  }

  return false;
};

export const extractYoutubeId = (rawUrl: any): string => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let url = rawUrl.trim();
  if (!url) return '';

  // Extract from iframe tag if passed
  if (url.includes('<iframe') && url.includes('src=')) {
    const srcMatch = url.match(/src=["']([^"']+)["']/i);
    if (srcMatch && srcMatch[1]) url = srcMatch[1];
  }

  // Match standard youtu.be/ID
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
  if (shortMatch && shortMatch[1]) return shortMatch[1];

  // Match shorts/ID, embed/ID, live/ID, v/ID
  const pathMatch = url.match(/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{11})/i);
  if (pathMatch && pathMatch[1]) return pathMatch[1];

  // Match watch?v=ID or &v=ID (even with preceding query params like ?feature=share&v=ID)
  const paramMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{11})/i);
  if (paramMatch && paramMatch[1]) return paramMatch[1];

  // Match any youtube domain with 11 char ID
  const generalMatch = url.match(/(?:youtube\.com\/(?:[^\/\s]+\/)*|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  if (generalMatch && generalMatch[1]) return generalMatch[1];

  // Fallback: check if plain 11-char ID is passed
  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) {
    return url;
  }

  return '';
};

export const resolveVideoMetadata = (item: any) => {
  if (!item) return { title: 'Video Hizbul Wathan', url: '', videoId: '', category: 'Galeri HW', description: '', date: '' };
  let f1 = (item.field1 || item.videoUrl || item.url || item.link || item.linkVideo || item.youtubeUrl || item.youtube || '').toString().trim();
  let f2 = (item.field2 || item.judul || item.title || item.nama || item.namaKegiatan || '').toString().trim();
  const f3 = (item.field3 || item.kategori || item.category || 'Galeri HW').toString().trim();
  const f4 = (item.field4 || item.tanggal || item.date || item.waktuMulai || '').toString().trim();
  const f5 = (item.field5 || item.deskripsi || item.description || item.konten || '').toString().trim();

  const isUrlLike = (s: string) => s.startsWith('http://') || s.startsWith('https://') || s.includes('youtube.com') || s.includes('youtu.be') || s.includes('drive.google.com');

  if (!isUrlLike(f1) && isUrlLike(f2)) {
    const temp = f1;
    f1 = f2;
    f2 = temp;
  }

  let vId = (item.videoId ? String(item.videoId).trim() : '') || extractYoutubeId(f1) || extractYoutubeId(f2);
  if (!vId && f5) {
    vId = extractYoutubeId(f5);
  }

  const explicitTitle = (item.title || item.judul || item.nama || item.namaKegiatan || '').toString().trim();
  let finalTitle = explicitTitle;
  if (!finalTitle || isUrlLike(finalTitle)) {
    if (f2 && !isUrlLike(f2)) {
      finalTitle = f2;
    } else if (f1 && !isUrlLike(f1)) {
      finalTitle = f1;
    } else {
      finalTitle = 'Video Hizbul Wathan';
    }
  }

  const finalUrl = f1 || (vId ? `https://www.youtube.com/watch?v=${vId}` : '');

  return {
    title: finalTitle,
    url: finalUrl,
    videoId: vId,
    category: f3 || 'Galeri HW',
    description: f5,
    date: f4
  };
};

export const isOnlyTrainingActivity = (act: any): boolean => {
  if (!act) return false;

  const id = String(act.id || '').toLowerCase().trim();
  // 1. Explicitly known Kegiatan IDs
  if (id === 'keg-silaturahmi-pelatih' || id === 'keg-1') {
    return false;
  }

  // 2. Explicit boolean flag
  if (act.isPelatihan === false) return false;
  if (act.isPelatihan === true) return true;

  const cat = String(act.kategori || act.category || '').toLowerCase().trim();
  const name = String(act.namaKegiatan || act.title || '').toLowerCase().trim();
  const jenis = String(act.jenisPelatihan || act.pelatihanAkanDiikuti || '').toLowerCase().trim();
  const loc = String(act.lokasi || act.lokasiPelatihan || act.location || '').toLowerCase().trim();

  // 3. Gathering / Silaturahmi / General Activity Categories & Titles
  const isSilaturahmiOrGathering =
    cat === 'silaturahmi' ||
    cat === 'rapat' ||
    cat === 'rapat hw' ||
    cat === 'perkemahan' ||
    cat === 'musyawarah' ||
    cat === 'lomba' ||
    cat === 'pertemuan' ||
    cat === 'kegiatan' ||
    cat === 'umum' ||
    cat === 'kegiatan umum' ||
    cat === 'raker' ||
    cat === 'rakerwil' ||
    cat === 'muswil' ||
    cat === 'musda' ||
    name.includes('silaturahmi') ||
    name.includes('pertemuan silaturahmi') ||
    name.includes('temu alumni') ||
    name.includes('reuni') ||
    name.includes('pandu senior');

  if (isSilaturahmiOrGathering && !cat.includes('pelatihan') && !cat.includes('diklat')) {
    return false;
  }

  // 4. Explicit training category
  if (
    cat === 'pelatihan' ||
    cat === 'diklat' ||
    cat === 'kegiatan pelatihan' ||
    cat === 'pelatihan hw' ||
    cat === 'diklat hw'
  ) {
    return true;
  }

  // 5. Training keywords in name, jenisPelatihan, or location
  const hasTrainingName = 
    name.includes('pelatihan') ||
    name.includes('diklat') ||
    name.includes('jaya melati') ||
    name.includes('jaya matahari') ||
    name.includes('taruna melati') ||
    name.includes('jaya pertiwi') ||
    name.includes('kursus pembina') ||
    name.includes('kursus pelatih') ||
    name.includes('kpd') ||
    name.includes('kpl') ||
    name.includes('training') ||
    name.includes('jml') ||
    name.includes('jmt') ||
    name.includes('jati') ||
    name.includes('jari') ||
    ((name.includes('solo') || name.includes('surakarta') || loc.includes('solo') || loc.includes('surakarta')) && (name.includes('pembina') || name.includes('pelatih') || name.includes('pandu')));

  const hasTrainingJenis = 
    jenis.includes('jaya melati') ||
    jenis.includes('jaya matahari') ||
    jenis.includes('taruna melati') ||
    jenis.includes('jaya pertiwi') ||
    jenis.includes('jati') ||
    jenis.includes('jari') ||
    jenis.includes('pelatihan') ||
    jenis.includes('diklat');

  if (hasTrainingName || hasTrainingJenis) {
    if (name.includes('silaturahmi') || name.includes('alumni') || name.includes('pertemuan')) {
      return false;
    }
    return true;
  }

  return false;
};

const dateParseCache = new Map<string, number>();

export const parseDateToTimestamp = (d: any): number => {
  if (!d) return 0;
  if (typeof d === 'number') return d;
  if (d instanceof Date) return isNaN(d.getTime()) ? 0 : d.getTime();
  const str = String(d).trim();
  if (!str) return 0;

  const cached = dateParseCache.get(str);
  if (cached !== undefined) return cached;

  let result = 0;
  // 1. Try standard ISO or RFC parse (e.g. 2026-09-04T04:28:00.000Z or 2026-08-29)
  const direct = Date.parse(str);
  if (!isNaN(direct) && direct > 0) {
    result = direct;
  } else {
    // 2. Parse Indonesian date strings (single dates or ranges e.g. "23 – 25 Oktober 2026", "29-30 Agustus 2026", "12 Agustus 2026")
    const bulanMap: Record<string, number> = {
      jan: 0, januari: 0, january: 0,
      feb: 1, februari: 1, february: 1,
      mar: 2, maret: 2, march: 2,
      apr: 3, april: 3,
      mei: 4, may: 4,
      jun: 5, juni: 5, june: 5,
      jul: 6, juli: 6, july: 6,
      agu: 7, ags: 7, agustus: 7, aug: 7, august: 7,
      sep: 8, sept: 8, september: 8,
      okt: 9, oktob: 9, oktober: 9, oct: 9, october: 9,
      nov: 10, november: 10,
      des: 11, desember: 11, dec: 11, december: 11
    };

    // Normalize dashes and split
    const cleanStr = str.replace(/[–—]/g, '-');
    const tokens = cleanStr.toLowerCase().split(/[\s,./-]+/).filter(Boolean);

    let foundMonth: number | undefined = undefined;
    let foundYear: number | undefined = undefined;
    let foundDay: number | undefined = undefined;

    // 1. Locate month and year
    for (const tok of tokens) {
      if (foundMonth === undefined) {
        for (const [key, mIndex] of Object.entries(bulanMap)) {
          if (tok === key || (key.length >= 3 && tok.startsWith(key))) {
            foundMonth = mIndex;
            break;
          }
        }
      }
      if (/^\d{4}$/.test(tok) && foundYear === undefined) {
        foundYear = parseInt(tok, 10);
      }
    }

    // 2. Locate first day number (1-31)
    for (const tok of tokens) {
      if (/^\d{1,2}$/.test(tok)) {
        const num = parseInt(tok, 10);
        if (num >= 1 && num <= 31) {
          foundDay = num;
          break;
        }
      }
    }

    if (foundMonth !== undefined && foundYear !== undefined) {
      const day = foundDay !== undefined ? foundDay : 1;
      const dt = new Date(foundYear, foundMonth, day);
      if (!isNaN(dt.getTime())) {
        result = dt.getTime();
      }
    }
  }

  if (dateParseCache.size > 2000) dateParseCache.clear();
  dateParseCache.set(str, result);
  return result;
};

export const sortActivityAppsByDate = (apps: any[], ascending: boolean = true): any[] => {
  if (!Array.isArray(apps)) return [];
  return [...apps].sort((a, b) => {
    const timeA = parseDateToTimestamp(a?.tanggalDaftar || a?.createdAt || a?.tanggal || a?.tglAjuan);
    const timeB = parseDateToTimestamp(b?.tanggalDaftar || b?.createdAt || b?.tanggal || b?.tglAjuan);

    if (timeA === timeB) {
      const nameA = String(a?.namaLengkap || a?.nama || '');
      const nameB = String(b?.namaLengkap || b?.nama || '');
      return nameA.localeCompare(nameB);
    }

    return ascending ? timeA - timeB : timeB - timeA;
  });
};

export const sortActivitiesNewestFirst = (activities: any[]): any[] => {
  if (!Array.isArray(activities)) return [];
  return [...activities].sort((a, b) => {
    // 1. Compare updatedAt or createdAt timestamp first
    const updatedA = parseDateToTimestamp(a?.updatedAt || a?.createdAt);
    const updatedB = parseDateToTimestamp(b?.updatedAt || b?.createdAt);
    if (updatedA !== updatedB) return updatedB - updatedA;

    // 2. Check startDate or tanggal
    const dateA = parseDateToTimestamp(a?.startDate || a?.tanggal || a?.tanggalPelatihan);
    const dateB = parseDateToTimestamp(b?.startDate || b?.tanggal || b?.tanggalPelatihan);
    if (dateA !== dateB) return dateB - dateA;

    // 3. Fallback to ID comparison
    return String(b?.id || '').localeCompare(String(a?.id || ''));
  });
};

export interface ExternalRegistrationLinkItem {
  id?: string;
  label: string;
  url: string;
}

export const getExternalLinks = (activity: any): ExternalRegistrationLinkItem[] => {
  if (!activity) return [];
  const regType = String(activity.registrationType || activity.jenisPendaftaran || '').toLowerCase().trim();
  if (regType === 'internal') return [];

  const links = activity.externalLinks || activity.linkEksternal || activity.linksEksternal;
  if (Array.isArray(links)) {
    return links
      .filter((l: any) => l && (typeof l === 'object' ? (l.url || l.link) : l))
      .map((l: any, idx: number) => {
        if (typeof l === 'string') {
          return { id: String(idx + 1), label: `Link Pendaftaran ${idx + 1}`, url: l.trim() };
        }
        return {
          id: l.id || String(idx + 1),
          label: (l.label || l.nama || l.title || `Link Pendaftaran ${idx + 1}`).trim(),
          url: (l.url || l.link || '').trim()
        };
      });
  }
  if (typeof links === 'string' && links.trim()) {
    try {
      const parsed = JSON.parse(links);
      if (Array.isArray(parsed)) {
        return getExternalLinks({ externalLinks: parsed });
      }
    } catch (e) {
      if (links.startsWith('http://') || links.startsWith('https://')) {
        return [{ id: '1', label: activity.namaLinkEksternal || 'Link Pendaftaran (Google Form)', url: links.trim() }];
      }
    }
  }
  // Single external url fallback
  const singleUrl = activity.externalUrl || activity.linkPendaftaran || activity.googleFormUrl || activity.externalLink;
  if (singleUrl && typeof singleUrl === 'string' && singleUrl.trim()) {
    return [{
      id: '1',
      label: activity.namaLinkEksternal || 'Link Pendaftaran (Google Form)',
      url: singleUrl.trim()
    }];
  }
  return [];
};

export const isExternalRegistration = (activity: any): boolean => {
  if (!activity) return false;
  const regType = String(activity.registrationType || activity.jenisPendaftaran || '').toLowerCase().trim();
  if (regType === 'external' || regType === 'eksternal') return true;
  if (regType === 'internal') return false;
  // If not explicitly set, check if externalLinks exists and has valid urls
  const links = getExternalLinks(activity);
  return links.length > 0 && links.some(l => l.url.trim().length > 0);
};

/**
 * Builds a clean, crawler-friendly direct shareable URL pointing straight to a specific activity
 * (e.g. https://www.satuhw.com/kegiatan?id=keg-...) so WhatsApp/social crawlers receive
 * server-rendered Open Graph thumbnail metadata while browsers seamlessly open the detail view.
 */
export const buildActivityDirectUrl = (activity?: any): string => {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  const actId = String(typeof activity === 'string' ? activity : (activity?.id || '')).trim();
  if (!actId || actId === 'semua') {
    return `${origin}/kegiatan`;
  }
  return `${origin}/kegiatan?id=${encodeURIComponent(actId)}`;
};

/**
 * Builds a ready-to-share WhatsApp invitation message for a specific activity.
 */
export const buildActivityShareWhatsAppText = (activity: any): string => {
  const title = String(activity?.namaKegiatan || activity?.title || 'Kegiatan HW Jateng').trim();
  const tanggal = String(activity?.tanggal || '').trim();
  const lokasi = String(activity?.lokasi || '').trim();
  const directUrl = buildActivityDirectUrl(activity);

  const lines: string[] = [
    `Assalamu'alaikum Wr. Wb.`,
    `Mari ikuti kegiatan *${title}*`,
  ];
  if (tanggal) lines.push(`Tanggal: ${tanggal}`);
  if (lokasi) lines.push(`Tempat: ${lokasi}`);
  lines.push('');
  lines.push(`Informasi lengkap & pendaftaran melalui link:`);
  lines.push(directUrl);

  return lines.join('\n');
};

export const buildActivityShareWhatsAppUrl = (activity: any): string => {
  const text = buildActivityShareWhatsAppText(activity);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
};

/**
 * Formats a participant's Kwarda / Qabilah PTMA origin cleanly for WhatsApp recaps.
 */
export const formatParticipantOriginLabel = (app: any): string => {
  const unsur = String(app?.unsur || '').trim();
  const utusan = String(app?.utusan || app?.asalKwarda || '').trim();
  const qabilahPtma = String(app?.qabilahPtma || '').trim();

  if (unsur.toLowerCase() === 'qabilah ptma') {
    const campus = qabilahPtma || utusan;
    if (campus && campus.toLowerCase() !== 'qabilah ptma') {
      return campus;
    }
    return 'Qabilah PTMA';
  }

  if (unsur.toLowerCase() === 'kwarda hw') {
    if (utusan && utusan.toLowerCase() !== 'kwarda hw') {
      return /^kwarda\b/i.test(utusan) ? utusan : `Kwarda HW ${utusan}`;
    }
    return 'Kwarda HW';
  }

  if (qabilahPtma && qabilahPtma !== '-') return qabilahPtma;
  if (utusan && utusan !== '-') return utusan;
  if (unsur && unsur !== '-') return unsur;
  return 'Umum';
};

/**
 * Resolves the official Kwarda (codes 01-35) or Qabilah PTMA (codes 36-58) code
 * for an activity participant without falsely matching Kwarwil/DSW/Luar Jateng
 * or confusing Kabupaten vs Kota names.
 */
const matchParticipantOrgCode = (app: any): string | null => {
  if (!app) return null;
  const unsur = String(app?.unsur || '').trim().toLowerCase();
  const utusan = String(app?.utusan || app?.asalKwarda || '').trim();
  const qabilahPtma = String(app?.qabilahPtma || '').trim();

  // Exclude non-Kwarda / non-PTMA institutional delegations
  if (
    unsur.includes('kwarwil') ||
    unsur.includes('dsw') ||
    unsur.includes('dewan sugl') ||
    unsur.includes('luar jawa tengah') ||
    unsur === 'umum'
  ) {
    return null;
  }

  const kwardaList = KWARDA_QABILAH_JATENG.slice(0, 35);
  const ptmaList = KWARDA_QABILAH_JATENG.slice(35);

  const normalizeText = (s: string) =>
    s
      .toLowerCase()
      .replace(/^kwarda\s+hw\s+/i, '')
      .replace(/^kwarda\s+/i, '')
      .replace(/^qabilah\s+ptma\s+/i, '')
      .replace(/^qabilah\s+/i, '')
      .replace(/\bkab\.\s*/gi, 'kabupaten ')
      .replace(/\bkab\s+/gi, 'kabupaten ')
      .replace(/\s+/g, ' ')
      .trim();

  const tryMatchPtma = (raw: string): string | null => {
    const clean = normalizeText(raw);
    if (!clean || clean === '-' || clean === 'qabilah ptma') return null;
    for (const item of ptmaList) {
      const itemLow = item.name.toLowerCase();
      const baseName = itemLow.replace(/\s*\([^)]+\)\s*/g, '').trim();
      const acroMatch = itemLow.match(/\(([^)]+)\)/);
      const acro = acroMatch ? acroMatch[1].toLowerCase() : '';
      if (
        clean === itemLow ||
        clean === baseName ||
        (acro && (clean === acro || new RegExp(`\\b${acro}\\b`, 'i').test(clean))) ||
        clean.includes(baseName) ||
        baseName.includes(clean)
      ) {
        return item.code;
      }
    }
    return null;
  };

  const tryMatchKwarda = (raw: string): string | null => {
    const clean = normalizeText(raw);
    if (
      !clean ||
      clean === '-' ||
      clean === 'kwarda hw' ||
      clean.includes('kwarwil') ||
      clean.includes('dsw') ||
      clean.includes('dewan sugl') ||
      clean.includes('luar jawa tengah') ||
      clean === 'jawa tengah' ||
      clean === 'jateng'
    ) {
      return null;
    }

    // 1. Exact full name match (e.g. "kabupaten pekalongan" or "kota pekalongan")
    const exact = kwardaList.find((item) => item.name.toLowerCase() === clean);
    if (exact) return exact.code;

    // 2. Explicit Kota vs Kabupaten disambiguation
    const isKota = clean.startsWith('kota ') || clean.endsWith(' kota');
    const isKab = clean.startsWith('kabupaten ') || clean.endsWith(' kabupaten');

    if (isKota) {
      const kotaMatch = kwardaList.slice(29, 35).find((item) => {
        const core = item.name.toLowerCase().replace(/^kota\s+/i, '').trim();
        return clean === `kota ${core}` || clean.includes(core);
      });
      if (kotaMatch) return kotaMatch.code;
      return null;
    }

    if (isKab) {
      const kabMatch = kwardaList.slice(0, 29).find((item) => {
        const core = item.name.toLowerCase().replace(/^kabupaten\s+/i, '').trim();
        return clean === `kabupaten ${core}` || clean.includes(core);
      });
      if (kabMatch) return kabMatch.code;
      return null;
    }

    // 3. Bare city/regency name fallback (e.g. "Klaten", "Solo", "Surakarta", "Salatiga")
    if (clean === 'solo' || clean === 'surakarta') return '34';
    if (clean === 'salatiga') return '32';
    const bareMatch = kwardaList.find((item) => {
      const core = item.name.toLowerCase().replace(/^(kabupaten|kota)\s+/i, '').trim();
      return clean === core;
    });
    if (bareMatch) return bareMatch.code;

    return null;
  };

  if (unsur === 'qabilah ptma') {
    return tryMatchPtma(qabilahPtma) || tryMatchPtma(utusan);
  }

  if (unsur === 'kwarda hw') {
    return tryMatchKwarda(utusan);
  }

  return tryMatchPtma(qabilahPtma) || tryMatchPtma(utusan) || tryMatchKwarda(utusan);
};

/**
 * Returns the formatted list of official Kwarda HW & Qabilah PTMA delegations
 * that do not yet have any registered participants in the given list.
 */
export const getUnregisteredKwardaAndPtma = (participants: any[]): string[] => {
  const safeList = Array.isArray(participants) ? participants : [];
  const registeredCodes = new Set<string>();

  safeList.forEach((app) => {
    const code = matchParticipantOrgCode(app);
    if (code) registeredCodes.add(code);
  });

  return KWARDA_QABILAH_JATENG
    .filter((item) => !registeredCodes.has(item.code))
    .map((item) => {
      const codeNum = parseInt(item.code, 10);
      return codeNum <= 35 ? `Kwarda HW ${item.name}` : item.name;
    });
};

const getCanonicalParticipantOrigin = (
  app: any
): { key: string; label: string; includeInSummary: boolean; groupTier: number } => {
  const unsurLow = String(app?.unsur || '').trim().toLowerCase();
  const label = formatParticipantOriginLabel(app);
  const labelLow = label.toLowerCase();

  if (unsurLow.includes('kwarwil') || labelLow.includes('kwarwil')) {
    return {
      key: 'org:kwarwil',
      label: 'Kwarwil HW Jateng',
      includeInSummary: true,
      groupTier: 0
    };
  }

  const code = matchParticipantOrgCode(app);
  if (code) {
    const matched = KWARDA_QABILAH_JATENG.find((item) => item.code === code);
    if (matched) {
      const isKwarda = parseInt(matched.code, 10) <= 35;
      const canonicalLabel = isKwarda ? `Kwarda HW ${matched.name}` : matched.name;
      return {
        key: `org:${matched.code}`,
        label: canonicalLabel,
        includeInSummary: true,
        groupTier: isKwarda ? 1 : 2
      };
    }
  }

  const isCustomKwarda = unsurLow === 'kwarda hw' || /^kwarda\b/i.test(label);
  const isCustomPtma = unsurLow === 'qabilah ptma' || /^qabilah\s+ptma\b/i.test(label);

  if (isCustomKwarda) {
    return { key: `label:${labelLow}`, label, includeInSummary: true, groupTier: 1 };
  }
  if (isCustomPtma) {
    return { key: `label:${labelLow}`, label, includeInSummary: true, groupTier: 2 };
  }
  return { key: `label:${labelLow}`, label, includeInSummary: false, groupTier: 3 };
};

const getJabatanSortRank = (rawJabatan: string): number => {
  const clean = rawJabatan.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!clean || clean === '-') return 8;
  if (/^wakil\s+ketua\b|\bwaka\b/.test(clean)) return 1;
  if (/^wakil\s+sekretaris\b|\bwasek\b/.test(clean)) return 3;
  if (/^wakil\s+bendahara\b|\bwaben\b/.test(clean)) return 5;
  if (
    /^ketua(?:\s+(?:umum|kwarda|kwarwil|qabilah|kafilah|dsw|dewan\s+sugli|[0-9]+|i|ii|iii|iv|v))?$/.test(
      clean
    )
  ) {
    return 0;
  }
  if (
    /^sekretaris(?:\s+(?:umum|kwarda|kwarwil|qabilah|kafilah|dsw|dewan\s+sugli|[0-9]+|i|ii|iii|iv|v))?$/.test(
      clean
    )
  ) {
    return 2;
  }
  if (
    /^bendahara(?:\s+(?:umum|kwarda|kwarwil|qabilah|kafilah|dsw|dewan\s+sugli|[0-9]+|i|ii|iii|iv|v))?$/.test(
      clean
    )
  ) {
    return 4;
  }
  if (/\banggota\b/.test(clean)) return 6;
  return 7;
};

/**
 * Builds the formatted WhatsApp recap text listing registered participants
 * grouped alphabetically by Kwarda / Qabilah PTMA and ordered by jabatan hierarchy,
 * direct registration link, attendance count per Kwarda / PTMA, and the list of
 * Kwarda / Qabilah PTMA that have not yet registered.
 */
export const buildActivityParticipantsRecapText = (
  activity: any | null,
  participants: any[]
): string => {
  const title = activity
    ? String(activity.namaKegiatan || activity.title || 'Kegiatan HW Jateng').trim()
    : 'Kegiatan HW Jateng';
  const directUrl = buildActivityDirectUrl(activity);
  const safeList = Array.isArray(participants) ? participants : [];

  const normalizedEntries = safeList.map((app) => {
    const originInfo = getCanonicalParticipantOrigin(app);
    const fullName = String(app?.namaLengkap || app?.nama || 'Peserta').trim();
    const rawJabatan = String(app?.jabatan || app?.posisi || '').trim();
    const jabatan = rawJabatan && rawJabatan !== '-' ? rawJabatan : '';
    return {
      ...originInfo,
      fullName,
      jabatan,
      jabatanRank: getJabatanSortRank(jabatan)
    };
  });

  normalizedEntries.sort((a, b) => {
    if (a.groupTier !== b.groupTier) return a.groupTier - b.groupTier;
    const orgCmp = a.label.localeCompare(b.label, 'id', { sensitivity: 'base' });
    if (orgCmp !== 0) return orgCmp;
    if (a.jabatanRank !== b.jabatanRank) return a.jabatanRank - b.jabatanRank;
    if (a.jabatanRank === 7) {
      const jabCmp = a.jabatan.localeCompare(b.jabatan, 'id', { sensitivity: 'base' });
      if (jabCmp !== 0) return jabCmp;
    }
    return a.fullName.localeCompare(b.fullName, 'id', { sensitivity: 'base' });
  });

  const lines: string[] = [
    `Daftar Peserta yang akan mengikuti Kegiatan ${title}`,
    ''
  ];

  if (normalizedEntries.length === 0) {
    lines.push('(Belum ada peserta terdaftar)');
  } else {
    normalizedEntries.forEach((entry, idx) => {
      const jabatanSuffix = entry.jabatan ? ` - ${entry.jabatan}` : '';
      lines.push(`${idx + 1}. ${entry.label} - ${entry.fullName}${jabatanSuffix}`);
    });
  }

  lines.push('');
  lines.push(`Pendaftaran melalui link: ${directUrl}`);

  const orgCountsMap = new Map<string, { label: string; groupTier: number; count: number }>();
  normalizedEntries.forEach((entry) => {
    if (!entry.includeInSummary) return;
    const current = orgCountsMap.get(entry.key);
    if (current) {
      current.count += 1;
    } else {
      orgCountsMap.set(entry.key, {
        label: entry.label,
        groupTier: entry.groupTier,
        count: 1
      });
    }
  });

  const registeredOrgSummary = Array.from(orgCountsMap.values()).sort((a, b) => {
    if (a.groupTier !== b.groupTier) return a.groupTier - b.groupTier;
    return a.label.localeCompare(b.label, 'id', { sensitivity: 'base' });
  });

  lines.push('');
  lines.push('Rekap Kwarda/ PTMA yang akan hadir');
  if (registeredOrgSummary.length === 0) {
    lines.push('(Belum ada Kwarda/ PTMA yang mendaftar)');
  } else {
    registeredOrgSummary.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.label} ${item.count} Orang`);
    });
  }

  const unregisteredList = getUnregisteredKwardaAndPtma(safeList);
  lines.push('');
  lines.push('Daftar Kwarda/ Qabilah PTMA yang belum mendaftar');
  if (unregisteredList.length === 0) {
    lines.push('(Semua Kwarda & Qabilah PTMA sudah mendaftar)');
  } else {
    unregisteredList.forEach((orgName, idx) => {
      lines.push(`${idx + 1}. ${orgName}`);
    });
  }

  return lines.join('\n');
};

export const buildActivityParticipantsWhatsAppUrl = (
  activity: any | null,
  participants: any[]
): string => {
  const text = buildActivityParticipantsRecapText(activity, participants);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
};

/**
 * Returns true if the activity specifies a real infaq/fee (not empty, "-", "0", "Rp 0", or "Gratis").
 */
export const hasActivityFee = (activity: any): boolean => {
  if (!activity) return false;
  const raw = String(activity.biaya ?? activity.infaq ?? activity.fee ?? '').trim();
  if (!raw) return false;

  const cleaned = raw
    .replace(/^(?:infaq|infak|biaya)\s*[:\-–—]?\s*/i, '')
    .trim();
  if (!cleaned) return false;

  const lower = cleaned.toLowerCase();
  if (
    /^[-–—._/\\]+$/.test(lower) ||
    lower === '0' ||
    /^rp\.?\s*0+(?:[.,]0+)?(?:\s*,-)?$/.test(lower) ||
    /^idr\.?\s*0+(?:[.,]0+)?$/.test(lower) ||
    lower === 'gratis' ||
    lower === 'free' ||
    lower === 'tidak ada' ||
    lower === 'tanpa biaya' ||
    lower === 'tanpa infaq' ||
    lower === 'tanpa infak' ||
    lower === 'bebas biaya' ||
    lower === 'tidak berbayar' ||
    lower === 'non berbayar' ||
    lower === 'n/a' ||
    lower === 'na' ||
    lower === 'none' ||
    lower === 'kosong'
  ) {
    return false;
  }

  return true;
};



