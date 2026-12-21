import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  markFirestoreQuotaExceeded,
  OperationType,
} from '../lib/firebase';
import { User } from '../types';
import { isAdminPortalUser } from '../utils/authRoles';
import { safeStorageSet } from '../utils/safeStorage';
import {
  fetchSheetsApi,
  IS_API_VALID,
  postSheetsApi,
  updateApiUrlFromStorage,
} from '../utils/sheetsClient';
import {
  enqueuePendingSheetMutation,
  flushPendingTrainingSpreadsheetWrites,
  postTrainingSheetMutationReliable,
  removePendingSheetMutation,
} from './trainingSpreadsheetSync';
import { broadcastSpreadsheetSync } from './trainingRealtimeService';
import {
  CreateSongRequestInput,
  SaveDonationSettingInput,
  SONG_DONATION_CUSTOM_MIN,
  SONG_FIELD_LIMITS,
  SONG_ORDER_STATUS_LIST,
  SONG_PAYMENT_STATUS_LIST,
  SongDonationSetting,
  SongGenre,
  SongOrderStatus,
  SongPaymentStatus,
  SongRequestRecord,
  SongStatusHistoryEntry,
  UpdateSongRequestAdminInput,
  VocalistType,
} from '../types/songRequest';

const SONG_REQUESTS_COLLECTION = 'song_requests';
const SONG_DONATION_SETTINGS_COLLECTION = 'song_donation_settings';

export const SONG_REQUESTS_SYNC_CHANNEL = 'hw_song_requests_sync';
export const SONG_REQUESTS_READ_CHANNEL = 'hw_song_requests_read_sync';
export const SONG_DONATION_SYNC_CHANNEL = 'hw_song_donation_settings_sync';

const REQUESTS_CACHE_KEY = 'hw_song_requests_cache_v1';
const SETTINGS_CACHE_KEY = 'hw_song_donation_settings_cache_v1';
export const SONG_REQUESTS_READ_IDS_KEY = 'hw_song_requests_read_ids_v1';
const MAX_READ_ORDER_IDS = 1000;

const VALID_GENRES: SongGenre[] = ['Pop Rock', 'Pop Slow', 'Lagu Anak'];
const VALID_VOCALISTS: VocalistType[] = ['Perempuan', 'Laki-laki', 'Duet'];

const sessionMirroredOrderKeys = new Set<string>();
const sessionMirroredSettingKeys = new Set<string>();

const sanitizeText = (val: unknown, maxLen: number): string =>
  String(val ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);

const sanitizeAccountNumber = (val: unknown): string =>
  String(val ?? '')
    .replace(/[^0-9A-Za-z\-\s]/g, '')
    .trim()
    .slice(0, SONG_FIELD_LIMITS.ACCOUNT_NUMBER_MAX);

const generateSafeId = (prefix: string): string => {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
};

const generateOrderNumber = (date = new Date()): string => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const suffix = Math.random()
    .toString(36)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
    .padEnd(4, 'X');
  return `HW-LAGU-${yyyy}${mm}${dd}-${suffix}`;
};

const parseIsoMs = (val?: string | null): number => {
  if (!val) return 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) ? ms : 0;
};

const readLocalCache = <T,>(key: string): T[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
};

const writeLocalCache = <T,>(key: string, items: T[]): void => {
  safeStorageSet(key, JSON.stringify(items));
};

const sortByNewest = <T extends { created_at?: string; updated_at?: string }>(items: T[]): T[] =>
  [...items].sort((a, b) => {
    const ta = parseIsoMs(a.created_at || a.updated_at);
    const tb = parseIsoMs(b.created_at || b.updated_at);
    return tb - ta;
  });

const mergeRecordsById = <T extends { id: string; updated_at?: string; created_at?: string }>(
  sources: T[][]
): T[] => {
  const map = new Map<string, T>();
  for (const list of sources) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.id) continue;
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
        continue;
      }
      const exMs = parseIsoMs(existing.updated_at || existing.created_at);
      const inMs = parseIsoMs(item.updated_at || item.created_at);
      if (inMs >= exMs) {
        map.set(item.id, item);
      }
    }
  }
  return sortByNewest(Array.from(map.values()));
};

const dispatchSongEvent = (channel: string) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(channel));
  }
  try {
    broadcastSpreadsheetSync(channel, { type: 'updated', at: Date.now() });
  } catch {
    // ignore broadcast failures
  }
};

export const getReadSongRequestIds = (): Set<string> => {
  const list = readLocalCache<string>(SONG_REQUESTS_READ_IDS_KEY);
  return new Set(list.filter((id) => typeof id === 'string' && id.trim().length > 0));
};

export const markSongRequestAsRead = (orderId: string): Set<string> => {
  const cleanId = sanitizeText(orderId, 160);
  const current = getReadSongRequestIds();
  if (!cleanId || current.has(cleanId)) {
    return current;
  }
  const nextList = [cleanId, ...Array.from(current)].slice(0, MAX_READ_ORDER_IDS);
  safeStorageSet(SONG_REQUESTS_READ_IDS_KEY, JSON.stringify(nextList));
  dispatchSongEvent(SONG_REQUESTS_READ_CHANNEL);
  return new Set(nextList);
};

export const countUnreadNewSongRequests = (
  orders: SongRequestRecord[],
  readIds: Set<string> = getReadSongRequestIds()
): number => {
  if (!Array.isArray(orders) || orders.length === 0) return 0;
  return orders.filter(
    (item) => item && item.order_status === 'pesanan_baru' && !readIds.has(item.id)
  ).length;
};

export const resolveMemberIdentity = (user: User | null | undefined) => {
  const userId = sanitizeText(user?.id || user?.uid || user?.email || '', 128);
  const memberName = sanitizeText(user?.namaLengkap || user?.nama || (user as any)?.name || user?.email || '', 160);
  const memberNumber = sanitizeText(
    (user as any)?.noKta || (user as any)?.nomorKta || (user as any)?.nbm || (user as any)?.noNbm || '',
    80
  );
  const memberEmail = sanitizeText(user?.email || '', 160);
  const memberPhone = sanitizeText(user?.noHp || (user as any)?.whatsapp || '', 40);

  const asalKwarda = sanitizeText(user?.asalKwarda || '', 120);
  const qabilah = sanitizeText(user?.qabilah || '', 120);
  let kwardaQabilah = '-';
  if (asalKwarda && qabilah && asalKwarda.toLowerCase() !== qabilah.toLowerCase()) {
    kwardaQabilah = `${asalKwarda} / ${qabilah}`;
  } else if (asalKwarda) {
    kwardaQabilah = asalKwarda;
  } else if (qabilah) {
    kwardaQabilah = qabilah;
  }

  return {
    userId,
    memberName,
    memberNumber,
    memberEmail,
    memberPhone,
    kwardaQabilah: kwardaQabilah.slice(0, 240),
  };
};

const normalizeDonationSetting = (raw: any, docId?: string): SongDonationSetting | null => {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeText(raw?.id || docId || '', 160);
  if (!id) return null;
  return {
    id,
    bank_name: sanitizeText(raw?.bank_name || '', SONG_FIELD_LIMITS.BANK_NAME_MAX),
    account_number: sanitizeText(raw?.account_number || '', SONG_FIELD_LIMITS.ACCOUNT_NUMBER_MAX),
    account_holder: sanitizeText(raw?.account_holder || '', SONG_FIELD_LIMITS.ACCOUNT_HOLDER_MAX),
    donation_amount:
      raw?.donation_amount !== null &&
      raw?.donation_amount !== undefined &&
      raw?.donation_amount !== '' &&
      Number.isFinite(Number(raw.donation_amount)) &&
      Number(raw.donation_amount) > 0
        ? Math.round(Number(raw.donation_amount))
        : null,
    payment_instruction: sanitizeText(raw?.payment_instruction || '', SONG_FIELD_LIMITS.PAYMENT_INSTRUCTION_MAX),
    is_active:
      raw?.is_active === true ||
      raw?.is_active === 1 ||
      String(raw?.is_active || '').toLowerCase() === 'true',
    created_at: sanitizeText(raw?.created_at || new Date().toISOString(), 64),
    updated_at: sanitizeText(raw?.updated_at || new Date().toISOString(), 64),
    updated_by: sanitizeText(raw?.updated_by || '', 160),
  };
};

const normalizeSongRequest = (raw: any, docId?: string): SongRequestRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeText(raw?.id || docId || '', 160);
  if (!id) return null;

  const genre: SongGenre = VALID_GENRES.includes(raw?.song_genre) ? raw.song_genre : 'Pop Slow';
  const vocalist: VocalistType = VALID_VOCALISTS.includes(raw?.vocalist_type) ? raw.vocalist_type : 'Perempuan';
  const orderStatus: SongOrderStatus = SONG_ORDER_STATUS_LIST.includes(raw?.order_status)
    ? raw.order_status
    : 'pesanan_baru';
  const paymentStatus: SongPaymentStatus = SONG_PAYMENT_STATUS_LIST.includes(raw?.payment_status)
    ? raw.payment_status
    : 'menunggu_donasi';

  let historyRaw: any[] = [];
  if (Array.isArray(raw?.status_history)) {
    historyRaw = raw.status_history;
  } else if (typeof raw?.status_history === 'string') {
    try {
      const parsed = JSON.parse(raw.status_history);
      if (Array.isArray(parsed)) historyRaw = parsed;
    } catch {
      historyRaw = [];
    }
  }

  const status_history: SongStatusHistoryEntry[] = historyRaw
    .filter((entry: any) => entry && typeof entry === 'object')
    .slice(0, 30)
    .map((entry: any) => ({
      order_status: SONG_ORDER_STATUS_LIST.includes(entry.order_status) ? entry.order_status : orderStatus,
      payment_status: SONG_PAYMENT_STATUS_LIST.includes(entry.payment_status) ? entry.payment_status : paymentStatus,
      note: sanitizeText(entry.note || '', 500),
      changed_by: sanitizeText(entry.changed_by || 'Sistem', 160),
      changed_at: sanitizeText(entry.changed_at || raw?.created_at || new Date().toISOString(), 64),
    }));

  return {
    id,
    order_number: sanitizeText(raw?.order_number || id, 64),
    user_id: sanitizeText(raw?.user_id || '', 128),
    member_name: sanitizeText(raw?.member_name || '', 160),
    member_number: sanitizeText(raw?.member_number || '', 80),
    member_email: sanitizeText(raw?.member_email || '', 160),
    member_phone: sanitizeText(raw?.member_phone || '', 40),
    kwarda_qabilah: sanitizeText(raw?.kwarda_qabilah || '-', 240),
    song_genre: genre,
    vocalist_type: vocalist,
    song_title: sanitizeText(raw?.song_title || '', SONG_FIELD_LIMITS.TITLE_MAX),
    song_description: sanitizeText(raw?.song_description || '', SONG_FIELD_LIMITS.DESCRIPTION_MAX),
    additional_notes: sanitizeText(raw?.additional_notes || '', SONG_FIELD_LIMITS.NOTES_MAX),
    donation_amount:
      raw?.donation_amount !== null &&
      raw?.donation_amount !== undefined &&
      raw?.donation_amount !== '' &&
      Number.isFinite(Number(raw.donation_amount)) &&
      Number(raw.donation_amount) > 0
        ? Math.round(Number(raw.donation_amount))
        : null,
    bank_name_snapshot: sanitizeText(raw?.bank_name_snapshot || '', SONG_FIELD_LIMITS.BANK_NAME_MAX),
    account_number_snapshot: sanitizeText(raw?.account_number_snapshot || '', SONG_FIELD_LIMITS.ACCOUNT_NUMBER_MAX),
    account_holder_snapshot: sanitizeText(raw?.account_holder_snapshot || '', SONG_FIELD_LIMITS.ACCOUNT_HOLDER_MAX),
    payment_instruction_snapshot: sanitizeText(
      raw?.payment_instruction_snapshot || '',
      SONG_FIELD_LIMITS.PAYMENT_INSTRUCTION_MAX
    ),
    donation_available_snapshot:
      raw?.donation_available_snapshot === true ||
      raw?.donation_available_snapshot === 1 ||
      String(raw?.donation_available_snapshot || '').toLowerCase() === 'true',
    payment_status: paymentStatus,
    order_status: orderStatus,
    admin_notes: sanitizeText(raw?.admin_notes || '', SONG_FIELD_LIMITS.ADMIN_NOTES_MAX),
    status_history,
    created_at: sanitizeText(raw?.created_at || new Date().toISOString(), 64),
    updated_at: sanitizeText(raw?.updated_at || new Date().toISOString(), 64),
    updated_by: sanitizeText(raw?.updated_by || '', 160),
  };
};

// ============================================================================
// GOOGLE SPREADSHEET BRIDGE (REALTIME UPSERT + RETRY QUEUE + AUTO-BACKFILL)
// ============================================================================

const fetchSongRequestsFromSheets = async (userId?: string): Promise<SongRequestRecord[] | null> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  try {
    const res = await fetchSheetsApi(
      'getSongRequests',
      userId ? { userId } : {},
      12000
    );
    if (!res) return null;
    const rawList = Array.isArray(res) ? res : Array.isArray(res.items) ? res.items : null;
    if (!rawList) return null;
    return rawList
      .map((item: any) => normalizeSongRequest(item))
      .filter((x): x is SongRequestRecord => Boolean(x));
  } catch {
    return null;
  }
};

const pushSongRequestToSheets = async (record: SongRequestRecord) => {
  const res = await postTrainingSheetMutationReliable(
    `saveSongRequest::${record.id}`,
    {
      action: 'saveSongRequest',
      record,
    },
    SONG_REQUESTS_SYNC_CHANNEL
  );
  if (res.synced) {
    sessionMirroredOrderKeys.add(`${record.id}::${record.updated_at}`);
  }
  return res;
};

const pushSongRequestsBatchToSheets = async (
  records: SongRequestRecord[]
): Promise<{ synced: number; queued: number }> => {
  if (!records || records.length === 0) return { synced: 0, queued: 0 };
  updateApiUrlFromStorage();
  if (!IS_API_VALID) {
    for (const rec of records) {
      enqueuePendingSheetMutation(
        `saveSongRequest::${rec.id}`,
        { action: 'saveSongRequest', record: rec },
        SONG_REQUESTS_SYNC_CHANNEL,
        'API URL not configured'
      );
    }
    return { synced: 0, queued: records.length };
  }

  let synced = 0;
  let queued = 0;
  const CHUNK_SIZE = 20;

  for (let i = 0; i < records.length; i += CHUNK_SIZE) {
    const chunk = records.slice(i, i + CHUNK_SIZE);
    try {
      await postSheetsApi(
        {
          action: 'syncSongRequestsBatch',
          records: chunk,
        },
        22000
      );
      chunk.forEach((rec) => {
        removePendingSheetMutation(`saveSongRequest::${rec.id}`);
        sessionMirroredOrderKeys.add(`${rec.id}::${rec.updated_at}`);
      });
      synced += chunk.length;
    } catch {
      for (const rec of chunk) {
        const single = await pushSongRequestToSheets(rec);
        if (single.synced) synced += 1;
        else if (single.queued) queued += 1;
      }
    }
  }

  return { synced, queued };
};

const fetchDonationSettingsFromSheets = async (): Promise<SongDonationSetting[] | null> => {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  try {
    const res = await fetchSheetsApi('getSongDonationSettings', {}, 12000);
    if (!res) return null;
    const rawList = Array.isArray(res) ? res : Array.isArray(res.items) ? res.items : null;
    if (!rawList) return null;
    return rawList
      .map((item: any) => normalizeDonationSetting(item))
      .filter((x): x is SongDonationSetting => Boolean(x));
  } catch {
    return null;
  }
};

const pushDonationSettingToSheets = async (record: SongDonationSetting) => {
  const res = await postTrainingSheetMutationReliable(
    `saveSongDonationSetting::${record.id}`,
    {
      action: 'saveSongDonationSetting',
      record,
    },
    SONG_DONATION_SYNC_CHANNEL
  );
  if (res.synced) {
    sessionMirroredSettingKeys.add(`${record.id}::${record.updated_at}`);
  }
  return res;
};

const pushDonationSettingsBatchToSheets = async (
  records: SongDonationSetting[]
): Promise<{ synced: number; queued: number }> => {
  if (!records || records.length === 0) return { synced: 0, queued: 0 };
  updateApiUrlFromStorage();
  if (!IS_API_VALID) {
    for (const rec of records) {
      enqueuePendingSheetMutation(
        `saveSongDonationSetting::${rec.id}`,
        { action: 'saveSongDonationSetting', record: rec },
        SONG_DONATION_SYNC_CHANNEL,
        'API URL not configured'
      );
    }
    return { synced: 0, queued: records.length };
  }

  try {
    await postSheetsApi(
      {
        action: 'syncSongDonationSettingsBatch',
        records,
      },
      20000
    );
    records.forEach((rec) => {
      removePendingSheetMutation(`saveSongDonationSetting::${rec.id}`);
      sessionMirroredSettingKeys.add(`${rec.id}::${rec.updated_at}`);
    });
    return { synced: records.length, queued: 0 };
  } catch {
    let synced = 0;
    let queued = 0;
    for (const rec of records) {
      const single = await pushDonationSettingToSheets(rec);
      if (single.synced) synced += 1;
      else if (single.queued) queued += 1;
    }
    return { synced, queued };
  }
};

const mirrorMissingOrdersToSheets = async (
  merged: SongRequestRecord[],
  sheetItems: SongRequestRecord[] | null,
  forceAll = false
): Promise<{ synced: number; queued: number }> => {
  if (sheetItems === null && !forceAll) return { synced: 0, queued: 0 };
  const sheetMap = new Map<string, SongRequestRecord>();
  for (const s of sheetItems || []) {
    sheetMap.set(s.id, s);
  }

  const toMirror: SongRequestRecord[] = [];
  for (const rec of merged) {
    const guardKey = `${rec.id}::${rec.updated_at}`;
    if (!forceAll && sessionMirroredOrderKeys.has(guardKey)) continue;
    const existing = sheetMap.get(rec.id);
    const srcMs = parseIsoMs(rec.updated_at || rec.created_at);
    const shMs = existing ? parseIsoMs(existing.updated_at || existing.created_at) : -1;
    const missingDonationInSheet =
      Boolean(existing) &&
      (existing?.donation_amount === null || existing?.donation_amount === undefined || existing?.donation_amount <= 0) &&
      typeof rec.donation_amount === 'number' &&
      rec.donation_amount > 0;
    if (forceAll || !existing || srcMs > shMs + 1000 || missingDonationInSheet) {
      toMirror.push(rec);
    }
  }

  if (toMirror.length === 0) return { synced: 0, queued: 0 };
  return pushSongRequestsBatchToSheets(toMirror);
};

const mirrorMissingSettingsToSheets = async (
  merged: SongDonationSetting[],
  sheetItems: SongDonationSetting[] | null,
  forceAll = false
): Promise<{ synced: number; queued: number }> => {
  if (sheetItems === null && !forceAll) return { synced: 0, queued: 0 };
  const sheetMap = new Map<string, SongDonationSetting>();
  for (const s of sheetItems || []) {
    sheetMap.set(s.id, s);
  }

  const toMirror: SongDonationSetting[] = [];
  for (const rec of merged) {
    const guardKey = `${rec.id}::${rec.updated_at}`;
    if (!forceAll && sessionMirroredSettingKeys.has(guardKey)) continue;
    const existing = sheetMap.get(rec.id);
    const srcMs = parseIsoMs(rec.updated_at || rec.created_at);
    const shMs = existing ? parseIsoMs(existing.updated_at || existing.created_at) : -1;
    if (forceAll || !existing || srcMs > shMs + 1000) {
      toMirror.push(rec);
    }
  }

  if (toMirror.length === 0) return { synced: 0, queued: 0 };
  return pushDonationSettingsBatchToSheets(toMirror);
};

// ============================================================================
// PUBLIC SERVICE API
// ============================================================================

export const songRequestService = {
  async listDonationSettings(): Promise<SongDonationSetting[]> {
    const cached = sortByNewest(readLocalCache<SongDonationSetting>(SETTINGS_CACHE_KEY));
    flushPendingTrainingSpreadsheetWrites().catch(() => {});

    const [sheetResult, firestoreResult] = await Promise.all([
      fetchDonationSettingsFromSheets(),
      (async (): Promise<SongDonationSetting[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const q = query(collection(db, SONG_DONATION_SETTINGS_COLLECTION), limit(50));
          const snap = await getDocs(q);
          return snap.docs
            .map((d) => normalizeDonationSetting(d.data(), d.id))
            .filter((x): x is SongDonationSetting => Boolean(x));
        } catch (error) {
          if (isFirestoreQuotaError(error)) {
            markFirestoreQuotaExceeded();
            return [];
          }
          return [];
        }
      })(),
    ]);

    const merged = mergeRecordsById([cached, firestoreResult, sheetResult || []]);
    writeLocalCache(SETTINGS_CACHE_KEY, merged);

    // Non-blocking auto-mirror of any settings not yet in Spreadsheet
    if (sheetResult !== null && merged.length > 0) {
      mirrorMissingSettingsToSheets(merged, sheetResult, false).catch(() => {});
    }

    return merged;
  },

  async getActiveDonationSetting(): Promise<SongDonationSetting | null> {
    const settings = await this.listDonationSettings();
    const active = settings.find(
      (item) =>
        item.is_active &&
        item.bank_name.trim().length > 0 &&
        item.account_number.trim().length > 0 &&
        item.account_holder.trim().length > 0
    );
    return active || null;
  },

  async saveDonationSetting(
    input: SaveDonationSettingInput,
    adminUser: User | null | undefined
  ): Promise<SongDonationSetting> {
    if (!isAdminPortalUser(adminUser)) {
      throw new Error('Akses ditolak. Hanya Admin yang dapat mengubah pengaturan rekening donasi.');
    }

    const bank_name = sanitizeText(input.bank_name, SONG_FIELD_LIMITS.BANK_NAME_MAX);
    const account_number = sanitizeAccountNumber(input.account_number);
    const account_holder = sanitizeText(input.account_holder, SONG_FIELD_LIMITS.ACCOUNT_HOLDER_MAX);
    const payment_instruction = sanitizeText(input.payment_instruction, SONG_FIELD_LIMITS.PAYMENT_INSTRUCTION_MAX);
    const donation_amount =
      input.donation_amount !== null &&
      input.donation_amount !== undefined &&
      Number.isFinite(Number(input.donation_amount)) &&
      Number(input.donation_amount) > 0
        ? Math.min(Math.round(Number(input.donation_amount)), SONG_FIELD_LIMITS.DONATION_AMOUNT_MAX)
        : null;

    if (!bank_name) throw new Error('Nama bank wajib diisi.');
    if (account_number.replace(/\D/g, '').length < 5) {
      throw new Error('Nomor rekening tidak valid (minimal 5 digit angka).');
    }
    if (!account_holder) throw new Error('Nama pemilik rekening wajib diisi.');

    const now = new Date().toISOString();
    const actorName = sanitizeText(adminUser?.namaLengkap || adminUser?.email || 'Admin SATU HW', 160);
    const existingList = await this.listDonationSettings().catch(() =>
      readLocalCache<SongDonationSetting>(SETTINGS_CACHE_KEY)
    );
    const existingItem = input.id ? existingList.find((x) => x.id === input.id) : undefined;
    const targetId = existingItem ? existingItem.id : generateSafeId('donbank');

    const record: SongDonationSetting = {
      id: targetId,
      bank_name,
      account_number,
      account_holder,
      donation_amount,
      payment_instruction,
      is_active: Boolean(input.is_active),
      created_at: existingItem?.created_at || now,
      updated_at: now,
      updated_by: actorName,
    };

    // Dual realtime write: Firestore + Google Spreadsheet in parallel
    const firestorePromise = (async () => {
      if (isFirestoreQuotaPaused()) return false;
      try {
        const batch = writeBatch(db);
        if (record.is_active) {
          for (const item of existingList) {
            if (item.id !== targetId && item.is_active) {
              batch.update(doc(db, SONG_DONATION_SETTINGS_COLLECTION, item.id), {
                is_active: false,
                updated_at: now,
                updated_by: actorName,
              });
            }
          }
        }
        batch.set(doc(db, SONG_DONATION_SETTINGS_COLLECTION, targetId), record);
        await batch.commit();
        return true;
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          markFirestoreQuotaExceeded();
          return false;
        }
        handleFirestoreError(error, OperationType.WRITE, `${SONG_DONATION_SETTINGS_COLLECTION}/${targetId}`);
      }
    })();

    const sheetPromise = pushDonationSettingToSheets(record);

    const [fsRes, shRes] = await Promise.allSettled([firestorePromise, sheetPromise]);
    const fsOk = fsRes.status === 'fulfilled' && fsRes.value === true;
    const shOk = shRes.status === 'fulfilled' && (shRes.value.synced || shRes.value.queued);

    if (!fsOk && !shOk) {
      throw new Error('Gagal menyimpan pengaturan rekening donasi ke server.');
    }

    const updatedCache = sortByNewest([
      record,
      ...existingList
        .filter((x) => x.id !== targetId)
        .map((x) => (record.is_active ? { ...x, is_active: false, updated_at: now, updated_by: actorName } : x)),
    ]);
    writeLocalCache(SETTINGS_CACHE_KEY, updatedCache);
    dispatchSongEvent(SONG_DONATION_SYNC_CHANNEL);
    return record;
  },

  async toggleDonationSettingStatus(
    settingId: string,
    isActive: boolean,
    adminUser: User | null | undefined
  ): Promise<SongDonationSetting[]> {
    if (!isAdminPortalUser(adminUser)) {
      throw new Error('Akses ditolak. Hanya Admin yang dapat mengubah status rekening donasi.');
    }
    const list = await this.listDonationSettings();
    const target = list.find((s) => s.id === settingId);
    if (!target) throw new Error('Data rekening donasi tidak ditemukan.');

    const now = new Date().toISOString();
    const actorName = sanitizeText(adminUser?.namaLengkap || adminUser?.email || 'Admin SATU HW', 160);
    const updatedTarget: SongDonationSetting = {
      ...target,
      is_active: isActive,
      updated_at: now,
      updated_by: actorName,
    };

    const firestorePromise = (async () => {
      if (isFirestoreQuotaPaused()) return false;
      try {
        const batch = writeBatch(db);
        if (isActive) {
          for (const item of list) {
            if (item.id !== settingId && item.is_active) {
              batch.update(doc(db, SONG_DONATION_SETTINGS_COLLECTION, item.id), {
                is_active: false,
                updated_at: now,
                updated_by: actorName,
              });
            }
          }
        }
        batch.update(doc(db, SONG_DONATION_SETTINGS_COLLECTION, settingId), {
          is_active: isActive,
          updated_at: now,
          updated_by: actorName,
        });
        await batch.commit();
        return true;
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          markFirestoreQuotaExceeded();
          return false;
        }
        handleFirestoreError(error, OperationType.UPDATE, `${SONG_DONATION_SETTINGS_COLLECTION}/${settingId}`);
      }
    })();

    const sheetPromise = pushDonationSettingToSheets(updatedTarget);
    await Promise.allSettled([firestorePromise, sheetPromise]);

    const nextList = list.map((item) => {
      if (item.id === settingId) return updatedTarget;
      if (isActive && item.is_active) {
        return { ...item, is_active: false, updated_at: now, updated_by: actorName };
      }
      return item;
    });
    writeLocalCache(SETTINGS_CACHE_KEY, nextList);
    dispatchSongEvent(SONG_DONATION_SYNC_CHANNEL);
    return nextList;
  },

  async deleteInactiveDonationSetting(
    settingId: string,
    adminUser: User | null | undefined
  ): Promise<SongDonationSetting[]> {
    if (!isAdminPortalUser(adminUser)) {
      throw new Error('Akses ditolak. Hanya Admin yang dapat menghapus rekening donasi.');
    }
    const list = await this.listDonationSettings();
    const target = list.find((s) => s.id === settingId);
    if (!target) throw new Error('Data rekening donasi tidak ditemukan.');
    if (target.is_active) {
      throw new Error('Nonaktifkan rekening terlebih dahulu sebelum menghapusnya.');
    }

    const firestorePromise = (async () => {
      if (isFirestoreQuotaPaused()) return;
      try {
        await deleteDoc(doc(db, SONG_DONATION_SETTINGS_COLLECTION, settingId));
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          markFirestoreQuotaExceeded();
        } else {
          handleFirestoreError(error, OperationType.DELETE, `${SONG_DONATION_SETTINGS_COLLECTION}/${settingId}`);
        }
      }
    })();

    const sheetPromise = (async () => {
      updateApiUrlFromStorage();
      if (!IS_API_VALID) return;
      try {
        await postSheetsApi({ action: 'deleteInactiveSongDonationSetting', id: settingId }, 15000);
      } catch {
        // Ignore if Apps Script hasn't been updated yet
      }
    })();

    await Promise.allSettled([firestorePromise, sheetPromise]);

    const nextList = list.filter((s) => s.id !== settingId);
    writeLocalCache(SETTINGS_CACHE_KEY, nextList);
    dispatchSongEvent(SONG_DONATION_SYNC_CHANNEL);
    return nextList;
  },

  async createSongRequest(
    input: CreateSongRequestInput,
    currentUser: User | null | undefined
  ): Promise<SongRequestRecord> {
    const identity = resolveMemberIdentity(currentUser);
    if (!identity.userId || !identity.memberName) {
      throw new Error('Silakan masuk menggunakan akun anggota terlebih dahulu untuk memesan lagu.');
    }

    if (!VALID_GENRES.includes(input.song_genre)) {
      throw new Error('Silakan pilih salah satu jenis lagu (Pop Rock, Pop Slow, atau Lagu Anak).');
    }
    if (!VALID_VOCALISTS.includes(input.vocalist_type)) {
      throw new Error('Silakan pilih salah satu jenis vokalis (Perempuan, Laki-laki, atau Duet).');
    }

    const activeBank = await this.getActiveDonationSetting().catch(() => null);
    const hasDonationInfo = Boolean(
      activeBank &&
        activeBank.is_active &&
        activeBank.bank_name.trim() &&
        activeBank.account_number.trim() &&
        activeBank.account_holder.trim()
    );

    let memberDonationAmount: number | null = null;
    if (input.donation_amount !== undefined && input.donation_amount !== null) {
      const parsed = Math.round(Number(input.donation_amount));
      if (!Number.isFinite(parsed) || parsed < SONG_DONATION_CUSTOM_MIN || parsed > SONG_FIELD_LIMITS.DONATION_AMOUNT_MAX) {
        throw new Error('Nominal donasi minimal Rp 100.000. Silakan pilih Rp 100.000, Rp 200.000, atau nominal custom minimal Rp 100.000.');
      }
      memberDonationAmount = parsed;
    } else if (hasDonationInfo && activeBank?.donation_amount && activeBank.donation_amount > 0) {
      memberDonationAmount = activeBank.donation_amount;
    }

    const now = new Date().toISOString();
    const id = generateSafeId('songreq');
    const orderNumber = generateOrderNumber();

    const initialPaymentStatus: SongPaymentStatus = hasDonationInfo ? 'menunggu_donasi' : 'belum_tersedia';
    const initialOrderStatus: SongOrderStatus = 'pesanan_baru';

    const record: SongRequestRecord = {
      id,
      order_number: orderNumber,
      user_id: identity.userId,
      member_name: identity.memberName,
      member_number: identity.memberNumber,
      member_email: identity.memberEmail,
      member_phone: identity.memberPhone,
      kwarda_qabilah: identity.kwardaQabilah,
      song_genre: input.song_genre,
      vocalist_type: input.vocalist_type,
      song_title: sanitizeText(input.song_title || '', SONG_FIELD_LIMITS.TITLE_MAX),
      song_description: sanitizeText(input.song_description || '', SONG_FIELD_LIMITS.DESCRIPTION_MAX),
      additional_notes: sanitizeText(input.additional_notes || '', SONG_FIELD_LIMITS.NOTES_MAX),
      donation_amount: memberDonationAmount,
      bank_name_snapshot: hasDonationInfo ? activeBank!.bank_name : '',
      account_number_snapshot: hasDonationInfo ? activeBank!.account_number : '',
      account_holder_snapshot: hasDonationInfo ? activeBank!.account_holder : '',
      payment_instruction_snapshot: hasDonationInfo ? activeBank!.payment_instruction : '',
      donation_available_snapshot: hasDonationInfo,
      payment_status: initialPaymentStatus,
      order_status: initialOrderStatus,
      admin_notes: '',
      status_history: [
        {
          order_status: initialOrderStatus,
          payment_status: initialPaymentStatus,
          note: 'Pesanan lagu dikirim oleh anggota.',
          changed_by: identity.memberName,
          changed_at: now,
        },
      ],
      created_at: now,
      updated_at: now,
      updated_by: identity.memberName,
    };

    // Immediate local cache update for zero-lag responsiveness
    const cached = readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY);
    writeLocalCache(
      REQUESTS_CACHE_KEY,
      sortByNewest([record, ...cached.filter((x) => x.id !== id)]).slice(0, 500)
    );

    // Realtime Dual Write: Google Spreadsheet + Firestore in parallel
    const firestorePromise = (async () => {
      if (isFirestoreQuotaPaused()) return false;
      try {
        await setDoc(doc(db, SONG_REQUESTS_COLLECTION, id), record);
        return true;
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          markFirestoreQuotaExceeded();
          return false;
        }
        handleFirestoreError(error, OperationType.CREATE, `${SONG_REQUESTS_COLLECTION}/${id}`);
      }
    })();

    const spreadsheetPromise = pushSongRequestToSheets(record);

    const [fsRes, shRes] = await Promise.allSettled([firestorePromise, spreadsheetPromise]);
    const fsOk = fsRes.status === 'fulfilled' && fsRes.value === true;
    const shOk = shRes.status === 'fulfilled' && (shRes.value.synced || shRes.value.queued);

    if (!fsOk && !shOk) {
      throw new Error('Gagal menyimpan pesanan lagu. Mohon periksa koneksi internet Anda lalu coba kembali.');
    }

    dispatchSongEvent(SONG_REQUESTS_SYNC_CHANNEL);
    return record;
  },

  async listMemberSongRequests(userId: string): Promise<SongRequestRecord[]> {
    const cleanUid = sanitizeText(userId, 128);
    if (!cleanUid) return [];

    flushPendingTrainingSpreadsheetWrites().catch(() => {});

    const cachedAll = readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY);
    const cachedOwn = sortByNewest(cachedAll.filter((item) => item.user_id === cleanUid));

    const [sheetResult, firestoreResult] = await Promise.all([
      fetchSongRequestsFromSheets(cleanUid),
      (async (): Promise<SongRequestRecord[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const q = query(
            collection(db, SONG_REQUESTS_COLLECTION),
            where('user_id', '==', cleanUid),
            limit(150)
          );
          const snap = await getDocs(q);
          return snap.docs
            .map((d) => normalizeSongRequest(d.data(), d.id))
            .filter((x): x is SongRequestRecord => Boolean(x));
        } catch (error) {
          if (isFirestoreQuotaError(error)) {
            markFirestoreQuotaExceeded();
            return [];
          }
          return [];
        }
      })(),
    ]);

    const mergedOwn = mergeRecordsById([cachedOwn, firestoreResult, sheetResult || []]).filter(
      (item) => item.user_id === cleanUid
    );

    const mergedOthers = cachedAll.filter((item) => item.user_id !== cleanUid);
    writeLocalCache(REQUESTS_CACHE_KEY, sortByNewest([...mergedOwn, ...mergedOthers]).slice(0, 500));

    // Mirror any member orders not yet present in Spreadsheet automatically
    if (sheetResult !== null && mergedOwn.length > 0) {
      mirrorMissingOrdersToSheets(mergedOwn, sheetResult, false).catch(() => {});
    }

    return mergedOwn;
  },

  async listAllSongRequests(adminUser: User | null | undefined): Promise<SongRequestRecord[]> {
    if (!isAdminPortalUser(adminUser)) {
      throw new Error('Akses ditolak. Hanya Admin yang dapat melihat seluruh pesanan lagu.');
    }

    flushPendingTrainingSpreadsheetWrites().catch(() => {});

    const cached = sortByNewest(readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY));

    const [sheetResult, firestoreResult] = await Promise.all([
      fetchSongRequestsFromSheets(),
      (async (): Promise<SongRequestRecord[]> => {
        if (isFirestoreQuotaPaused()) return [];
        try {
          const q = query(collection(db, SONG_REQUESTS_COLLECTION), limit(500));
          const snap = await getDocs(q);
          return snap.docs
            .map((d) => normalizeSongRequest(d.data(), d.id))
            .filter((x): x is SongRequestRecord => Boolean(x));
        } catch (error) {
          if (isFirestoreQuotaError(error)) {
            markFirestoreQuotaExceeded();
            return [];
          }
          return [];
        }
      })(),
    ]);

    const merged = mergeRecordsById([cached, firestoreResult, sheetResult || []]);
    writeLocalCache(REQUESTS_CACHE_KEY, merged.slice(0, 500));

    // Automatically backfill any Firestore/local orders that are missing in Spreadsheet
    if (sheetResult !== null && merged.length > 0) {
      mirrorMissingOrdersToSheets(merged, sheetResult, false).catch(() => {});
    }

    return merged;
  },

  async updateSongRequestByAdmin(
    existingRecord: SongRequestRecord,
    patch: UpdateSongRequestAdminInput,
    adminUser: User | null | undefined
  ): Promise<SongRequestRecord> {
    if (!isAdminPortalUser(adminUser)) {
      throw new Error('Akses ditolak. Hanya Admin yang dapat mengubah status pesanan lagu.');
    }
    if (!SONG_ORDER_STATUS_LIST.includes(patch.order_status)) {
      throw new Error('Status pesanan tidak valid.');
    }
    if (!SONG_PAYMENT_STATUS_LIST.includes(patch.payment_status)) {
      throw new Error('Status donasi tidak valid.');
    }

    const now = new Date().toISOString();
    const actorName = sanitizeText(adminUser?.namaLengkap || adminUser?.email || 'Admin SATU HW', 160);
    const cleanAdminNotes = sanitizeText(patch.admin_notes, SONG_FIELD_LIMITS.ADMIN_NOTES_MAX);

    const nextHistory: SongStatusHistoryEntry[] = [
      ...(Array.isArray(existingRecord.status_history) ? existingRecord.status_history : []),
      {
        order_status: patch.order_status,
        payment_status: patch.payment_status,
        note: cleanAdminNotes
          ? cleanAdminNotes.slice(0, 500)
          : `Status diperbarui oleh ${actorName}.`,
        changed_by: actorName,
        changed_at: now,
      },
    ].slice(-30);

    const updatePayload = {
      order_status: patch.order_status,
      payment_status: patch.payment_status,
      admin_notes: cleanAdminNotes,
      status_history: nextHistory,
      updated_at: now,
      updated_by: actorName,
    };

    const updatedRecord: SongRequestRecord = {
      ...existingRecord,
      ...updatePayload,
    };

    // Update local cache immediately
    const cached = readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY);
    writeLocalCache(
      REQUESTS_CACHE_KEY,
      sortByNewest([updatedRecord, ...cached.filter((x) => x.id !== existingRecord.id)]).slice(0, 500)
    );

    // Realtime Dual Write: Firestore + Google Spreadsheet in parallel
    const firestorePromise = (async () => {
      if (isFirestoreQuotaPaused()) return false;
      try {
        await updateDoc(doc(db, SONG_REQUESTS_COLLECTION, existingRecord.id), updatePayload);
        return true;
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          markFirestoreQuotaExceeded();
          return false;
        }
        // If doc didn't exist in Firestore (e.g., created during quota pause), try setDoc
        try {
          await setDoc(doc(db, SONG_REQUESTS_COLLECTION, existingRecord.id), updatedRecord);
          return true;
        } catch (setErr) {
          if (isFirestoreQuotaError(setErr)) {
            markFirestoreQuotaExceeded();
            return false;
          }
          handleFirestoreError(setErr, OperationType.UPDATE, `${SONG_REQUESTS_COLLECTION}/${existingRecord.id}`);
        }
      }
    })();

    const spreadsheetPromise = pushSongRequestToSheets(updatedRecord);

    const [fsRes, shRes] = await Promise.allSettled([firestorePromise, spreadsheetPromise]);
    const fsOk = fsRes.status === 'fulfilled' && fsRes.value === true;
    const shOk = shRes.status === 'fulfilled' && (shRes.value.synced || shRes.value.queued);

    if (!fsOk && !shOk) {
      throw new Error('Gagal memperbarui status pesanan lagu ke server.');
    }

    dispatchSongEvent(SONG_REQUESTS_SYNC_CHANNEL);
    return updatedRecord;
  },

  async forceSyncAllToSpreadsheet(
    adminUser: User | null | undefined
  ): Promise<{ ordersSynced: number; settingsSynced: number; queued: number }> {
    if (!isAdminPortalUser(adminUser)) {
      throw new Error('Akses ditolak. Hanya Admin yang dapat menjalankan sinkronisasi Spreadsheet.');
    }

    await flushPendingTrainingSpreadsheetWrites().catch(() => {});
    const [orders, settings] = await Promise.all([
      this.listAllSongRequests(adminUser),
      this.listDonationSettings(),
    ]);

    const [ordersRes, settingsRes] = await Promise.all([
      mirrorMissingOrdersToSheets(orders, null, true),
      mirrorMissingSettingsToSheets(settings, null, true),
    ]);

    return {
      ordersSynced: ordersRes.synced,
      settingsSynced: settingsRes.synced,
      queued: ordersRes.queued + settingsRes.queued,
    };
  },
};
