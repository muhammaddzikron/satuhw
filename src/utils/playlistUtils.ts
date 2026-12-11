import { resolveTrackMetadata } from '../data/playlistCatalog';

export const isPlaylistSectionName = (s?: string): boolean =>
  ['playlist', 'lagu', 'musik', 'audio', 'songs', 'song', 'music', 'mars', 'daftarlagu', 'dataplaylist'].includes(
    (s || '').trim().toLowerCase()
  );

export const getDeletedContentIds = (): string[] => {
  try {
    const s = localStorage.getItem('hw_settings');
    if (s) {
      const parsedS = JSON.parse(s);
      if (Array.isArray(parsedS.deletedContentIds)) {
        return parsedS.deletedContentIds.map((x: any) => String(x));
      }
    }
  } catch {}
  return [];
};

const parseUpdatedAtMs = (item: any): number => {
  if (!item) return 0;
  const raw = item.updatedAt || item.updatedat || item.updated_at || item.createdAt || item.createdat;
  if (!raw) return 0;
  const ms = new Date(String(raw)).getTime();
  return Number.isFinite(ms) ? ms : 0;
};

const mergeTrackRecords = (existing: any, incoming: any) => {
  if (!existing) return { ...(incoming || {}) };
  if (!incoming) return { ...existing };

  const existingTime = parseUpdatedAtMs(existing);
  const incomingTime = parseUpdatedAtMs(incoming);
  const existingPending = Boolean(existing._pendingSync);
  const incomingPending = Boolean(incoming._pendingSync);

  // Determine which record is authoritative
  const incomingWins =
    (incomingPending && !existingPending) ||
    (incomingTime > 0 && existingTime === 0) ||
    (incomingTime > existingTime) ||
    (incomingTime === existingTime && !existingPending);

  const primary = incomingWins ? incoming : existing;
  const secondary = incomingWins ? existing : incoming;

  const result: any = { ...secondary, ...primary };

  // Keep lyrics from primary if primary explicitly defined the field (even if edited/shortened/cleared on a newer edit)
  const primaryHasLyricsKey =
    'field5' in primary || 'lirik' in primary || 'lyrics' in primary;
  const primaryLyrics = String(primary.field5 ?? primary.lirik ?? primary.lyrics ?? '').trim();
  const secondaryLyrics = String(secondary.field5 ?? secondary.lirik ?? secondary.lyrics ?? '').trim();
  const chosenLyrics = primaryHasLyricsKey && (incomingWins || primaryLyrics !== '')
    ? primaryLyrics
    : (primaryLyrics || secondaryLyrics);

  result.field5 = chosenLyrics;
  result.lirik = chosenLyrics;
  result.lyrics = chosenLyrics;

  // Fill empty structural fields from secondary without clobbering newer edits
  const fallbackKeys = ['field1', 'audioUrl', 'audiourl', 'field2', 'judul', 'title', 'field3', 'creator', 'pencipta', 'field4', 'vocalist', 'vokalis'];
  fallbackKeys.forEach((k) => {
    const val = result[k];
    if (val === undefined || val === null || String(val).trim() === '') {
      if (secondary[k] !== undefined && secondary[k] !== null && String(secondary[k]).trim() !== '') {
        result[k] = secondary[k];
      }
    }
  });

  if (existingTime > 0 || incomingTime > 0) {
    result.updatedAt = new Date(Math.max(existingTime, incomingTime)).toISOString();
  }

  return result;
};

export const sanitizePlaylistItems = (list: any[]) => {
  const deletedIds = getDeletedContentIds();
  const seenKeys = new Set<string>();

  return (list || [])
    .filter((item: any) => {
      if (!item) return false;
      const itemId = String(item.id || '');
      if (itemId && deletedIds.includes(itemId)) return false;

      const explicitTitle = (item.field2 || item.judul || item.title || '').toString().trim();
      const meta = resolveTrackMetadata(item);
      const title = explicitTitle || meta.title || '';
      if (!title || title.toLowerCase() === 'judul lagu' || title === '-') return false;

      const normTitleKey = title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const dedupKey = itemId || normTitleKey;
      if (seenKeys.has(dedupKey)) return false;
      seenKeys.add(dedupKey);
      return true;
    })
    .map((item) => {
      const meta = resolveTrackMetadata(item);
      const explicitTitle = (item.field2 || item.judul || item.title || '').toString().trim();
      const title = explicitTitle || meta.title;
      const audio = (item.field1 || item.audioUrl || item.audiourl || meta.audioUrl || '').toString().trim();
      const creator =
        (item.field3 || item.pencipta || item.creator || (meta.creator !== 'Pandu Hizbul Wathan' ? meta.creator : '') || '')
          .toString()
          .trim() || 'Pandu Hizbul Wathan';
      const vocalist =
        (item.field4 || item.vokalis || item.vocalist || (meta.vocalist !== 'Paduan Suara HW' ? meta.vocalist : '') || '')
          .toString()
          .trim() || 'Paduan Suara HW';

      const hasExplicitLyricsProp =
        item.field5 !== undefined || item.lirik !== undefined || item.lyrics !== undefined;
      const explicitLyrics = (item.field5 ?? item.lirik ?? item.lyrics ?? '').toString().trim();
      const lyrics =
        explicitLyrics ||
        (!hasExplicitLyricsProp && meta.lyrics && !meta.lyrics.includes('Lirik lagu belum tersedia') ? meta.lyrics : '');

      return {
        ...item,
        id: item.id || meta.id || `playlist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        section: item.section || 'playlist',
        field1: audio,
        field2: title,
        field3: creator,
        field4: vocalist,
        field5: lyrics,
        title,
        judul: title,
        creator,
        pencipta: creator,
        vocalist,
        vokalis: vocalist,
        audioUrl: audio,
        audiourl: audio,
        lyrics,
        lirik: lyrics,
        category: item.kategori || item.category || meta.category || 'Lagu Pandu HW',
        theme: meta.theme,
        updatedAt: item.updatedAt || item.updatedat || ''
      };
    });
};

export const mergeAndNormalizePlaylist = (serverList: any[] = []) => {
  const deletedIds = getDeletedContentIds();

  let cachedContentsPl: any[] = [];
  try {
    const cStr = localStorage.getItem('contents');
    if (cStr) {
      const parsedC = JSON.parse(cStr);
      if (Array.isArray(parsedC)) {
        cachedContentsPl = parsedC.filter((c: any) => c && isPlaylistSectionName(c.section) && !deletedIds.includes(String(c.id)));
      }
    }
  } catch {}

  let localPl: any[] = [];
  try {
    const stored = localStorage.getItem('hw_playlist') || localStorage.getItem('playlist');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        localPl = parsed.filter((c: any) => c && !deletedIds.includes(String(c.id)));
      }
    }
  } catch {}

  const cleanServer = (serverList || []).filter((c) => c && !deletedIds.includes(String(c.id)));
  const sourceItems = cleanServer.length > 0 ? [...cleanServer, ...localPl] : [...cachedContentsPl, ...localPl];

  const trackMap = new Map<string, any>();

  sourceItems.forEach((item: any) => {
    if (!item) return;
    const title = (item.field2 || item.judul || item.title || '').toString().trim();
    if (!title || title.toLowerCase() === 'judul lagu' || title === '-') return;

    const titleKey = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const idKey = String(item.id || '').trim().toLowerCase();

    let matchedKey = '';
    if (idKey && trackMap.has(idKey)) {
      matchedKey = idKey;
    } else {
      for (const [k, v] of trackMap.entries()) {
        const vTitle = (v.field2 || v.judul || v.title || '').toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        const vId = String(v.id || '').trim().toLowerCase();
        if ((idKey && vId === idKey) || (titleKey && vTitle === titleKey)) {
          matchedKey = k;
          break;
        }
      }
    }

    if (matchedKey) {
      trackMap.set(matchedKey, mergeTrackRecords(trackMap.get(matchedKey), item));
    } else {
      trackMap.set(idKey || titleKey, item);
    }
  });

  return sanitizePlaylistItems(Array.from(trackMap.values()));
};
