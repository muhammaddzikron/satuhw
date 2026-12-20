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
  CreateSongRequestInput,
  SaveDonationSettingInput,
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

const REQUESTS_CACHE_KEY = 'hw_song_requests_cache_v1';
const SETTINGS_CACHE_KEY = 'hw_song_donation_settings_cache_v1';

const VALID_GENRES: SongGenre[] = ['Pop Rock', 'Pop Slow', 'Lagu Anak'];
const VALID_VOCALISTS: VocalistType[] = ['Perempuan', 'Laki-laki', 'Duet'];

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
  const suffix = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4).padEnd(4, 'X');
  return `HW-LAGU-${yyyy}${mm}${dd}-${suffix}`;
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
    const ta = new Date(a.created_at || a.updated_at || 0).getTime();
    const tb = new Date(b.created_at || b.updated_at || 0).getTime();
    return tb - ta;
  });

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

const normalizeDonationSetting = (raw: any, docId: string): SongDonationSetting => ({
  id: sanitizeText(raw?.id || docId, 160),
  bank_name: sanitizeText(raw?.bank_name || '', SONG_FIELD_LIMITS.BANK_NAME_MAX),
  account_number: sanitizeText(raw?.account_number || '', SONG_FIELD_LIMITS.ACCOUNT_NUMBER_MAX),
  account_holder: sanitizeText(raw?.account_holder || '', SONG_FIELD_LIMITS.ACCOUNT_HOLDER_MAX),
  donation_amount:
    typeof raw?.donation_amount === 'number' && Number.isFinite(raw.donation_amount) && raw.donation_amount > 0
      ? Math.round(raw.donation_amount)
      : null,
  payment_instruction: sanitizeText(raw?.payment_instruction || '', SONG_FIELD_LIMITS.PAYMENT_INSTRUCTION_MAX),
  is_active: Boolean(raw?.is_active),
  created_at: sanitizeText(raw?.created_at || new Date().toISOString(), 64),
  updated_at: sanitizeText(raw?.updated_at || new Date().toISOString(), 64),
  updated_by: sanitizeText(raw?.updated_by || '', 160),
});

const normalizeSongRequest = (raw: any, docId: string): SongRequestRecord => {
  const genre: SongGenre = VALID_GENRES.includes(raw?.song_genre) ? raw.song_genre : 'Pop Slow';
  const vocalist: VocalistType = VALID_VOCALISTS.includes(raw?.vocalist_type) ? raw.vocalist_type : 'Perempuan';
  const orderStatus: SongOrderStatus = SONG_ORDER_STATUS_LIST.includes(raw?.order_status)
    ? raw.order_status
    : 'pesanan_baru';
  const paymentStatus: SongPaymentStatus = SONG_PAYMENT_STATUS_LIST.includes(raw?.payment_status)
    ? raw.payment_status
    : 'menunggu_donasi';

  const historyRaw = Array.isArray(raw?.status_history) ? raw.status_history : [];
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
    id: sanitizeText(raw?.id || docId, 160),
    order_number: sanitizeText(raw?.order_number || docId, 64),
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
      typeof raw?.donation_amount === 'number' && Number.isFinite(raw.donation_amount) && raw.donation_amount > 0
        ? Math.round(raw.donation_amount)
        : null,
    bank_name_snapshot: sanitizeText(raw?.bank_name_snapshot || '', SONG_FIELD_LIMITS.BANK_NAME_MAX),
    account_number_snapshot: sanitizeText(raw?.account_number_snapshot || '', SONG_FIELD_LIMITS.ACCOUNT_NUMBER_MAX),
    account_holder_snapshot: sanitizeText(raw?.account_holder_snapshot || '', SONG_FIELD_LIMITS.ACCOUNT_HOLDER_MAX),
    payment_instruction_snapshot: sanitizeText(
      raw?.payment_instruction_snapshot || '',
      SONG_FIELD_LIMITS.PAYMENT_INSTRUCTION_MAX
    ),
    donation_available_snapshot: Boolean(raw?.donation_available_snapshot),
    payment_status: paymentStatus,
    order_status: orderStatus,
    admin_notes: sanitizeText(raw?.admin_notes || '', SONG_FIELD_LIMITS.ADMIN_NOTES_MAX),
    status_history,
    created_at: sanitizeText(raw?.created_at || new Date().toISOString(), 64),
    updated_at: sanitizeText(raw?.updated_at || new Date().toISOString(), 64),
    updated_by: sanitizeText(raw?.updated_by || '', 160),
  };
};

export const songRequestService = {
  async listDonationSettings(): Promise<SongDonationSetting[]> {
    const cached = sortByNewest(readLocalCache<SongDonationSetting>(SETTINGS_CACHE_KEY));
    if (isFirestoreQuotaPaused()) {
      return cached;
    }

    try {
      const q = query(collection(db, SONG_DONATION_SETTINGS_COLLECTION), limit(50));
      const snap = await getDocs(q);
      const items = sortByNewest(snap.docs.map((d) => normalizeDonationSetting(d.data(), d.id)));
      writeLocalCache(SETTINGS_CACHE_KEY, items);
      return items;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        return cached;
      }
      if (cached.length > 0) return cached;
      handleFirestoreError(error, OperationType.LIST, SONG_DONATION_SETTINGS_COLLECTION);
    }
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
    const existingList = await this.listDonationSettings().catch(() => readLocalCache<SongDonationSetting>(SETTINGS_CACHE_KEY));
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

    try {
      const batch = writeBatch(db);
      if (record.is_active) {
        // Ensure only one primary bank account is active at a time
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
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        throw new Error('Kuota Firestore sedang penuh sementara. Coba lagi beberapa saat.');
      }
      handleFirestoreError(error, OperationType.WRITE, `${SONG_DONATION_SETTINGS_COLLECTION}/${targetId}`);
    }

    const updatedCache = sortByNewest([
      record,
      ...existingList
        .filter((x) => x.id !== targetId)
        .map((x) => (record.is_active ? { ...x, is_active: false, updated_at: now, updated_by: actorName } : x)),
    ]);
    writeLocalCache(SETTINGS_CACHE_KEY, updatedCache);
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
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${SONG_DONATION_SETTINGS_COLLECTION}/${settingId}`);
    }

    const nextList = list.map((item) => {
      if (item.id === settingId) {
        return { ...item, is_active: isActive, updated_at: now, updated_by: actorName };
      }
      if (isActive && item.is_active) {
        return { ...item, is_active: false, updated_at: now, updated_by: actorName };
      }
      return item;
    });
    writeLocalCache(SETTINGS_CACHE_KEY, nextList);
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

    try {
      await deleteDoc(doc(db, SONG_DONATION_SETTINGS_COLLECTION, settingId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${SONG_DONATION_SETTINGS_COLLECTION}/${settingId}`);
    }

    const nextList = list.filter((s) => s.id !== settingId);
    writeLocalCache(SETTINGS_CACHE_KEY, nextList);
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

    // Fetch current active bank setting dynamically at submission time for archival snapshot
    const activeBank = await this.getActiveDonationSetting().catch(() => null);
    const hasDonationInfo = Boolean(
      activeBank &&
        activeBank.is_active &&
        activeBank.bank_name.trim() &&
        activeBank.account_number.trim() &&
        activeBank.account_holder.trim()
    );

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
      donation_amount: hasDonationInfo ? activeBank?.donation_amount ?? null : null,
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

    try {
      await setDoc(doc(db, SONG_REQUESTS_COLLECTION, id), record);
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        throw new Error('Kuota database sementara penuh. Mohon coba kirim pesanan kembali beberapa saat lagi.');
      }
      handleFirestoreError(error, OperationType.CREATE, `${SONG_REQUESTS_COLLECTION}/${id}`);
    }

    const cached = readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY);
    writeLocalCache(REQUESTS_CACHE_KEY, sortByNewest([record, ...cached.filter((x) => x.id !== id)]).slice(0, 300));
    return record;
  },

  async listMemberSongRequests(userId: string): Promise<SongRequestRecord[]> {
    const cleanUid = sanitizeText(userId, 128);
    if (!cleanUid) return [];

    const cachedAll = readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY);
    const cachedOwn = sortByNewest(cachedAll.filter((item) => item.user_id === cleanUid));

    if (isFirestoreQuotaPaused()) {
      return cachedOwn;
    }

    try {
      const q = query(
        collection(db, SONG_REQUESTS_COLLECTION),
        where('user_id', '==', cleanUid),
        limit(150)
      );
      const snap = await getDocs(q);
      const items = sortByNewest(snap.docs.map((d) => normalizeSongRequest(d.data(), d.id)));
      const mergedOthers = cachedAll.filter((item) => item.user_id !== cleanUid);
      writeLocalCache(REQUESTS_CACHE_KEY, sortByNewest([...items, ...mergedOthers]).slice(0, 300));
      return items;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        return cachedOwn;
      }
      if (cachedOwn.length > 0) return cachedOwn;
      handleFirestoreError(error, OperationType.LIST, SONG_REQUESTS_COLLECTION);
    }
  },

  async listAllSongRequests(adminUser: User | null | undefined): Promise<SongRequestRecord[]> {
    if (!isAdminPortalUser(adminUser)) {
      throw new Error('Akses ditolak. Hanya Admin yang dapat melihat seluruh pesanan lagu.');
    }

    const cached = sortByNewest(readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY));
    if (isFirestoreQuotaPaused()) {
      return cached;
    }

    try {
      const q = query(collection(db, SONG_REQUESTS_COLLECTION), limit(500));
      const snap = await getDocs(q);
      const items = sortByNewest(snap.docs.map((d) => normalizeSongRequest(d.data(), d.id)));
      writeLocalCache(REQUESTS_CACHE_KEY, items.slice(0, 500));
      return items;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        return cached;
      }
      if (cached.length > 0) return cached;
      handleFirestoreError(error, OperationType.LIST, SONG_REQUESTS_COLLECTION);
    }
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

    try {
      await updateDoc(doc(db, SONG_REQUESTS_COLLECTION, existingRecord.id), updatePayload);
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaExceeded();
        throw new Error('Kuota Firestore sedang penuh sementara. Mohon coba kembali beberapa saat lagi.');
      }
      handleFirestoreError(error, OperationType.UPDATE, `${SONG_REQUESTS_COLLECTION}/${existingRecord.id}`);
    }

    const updatedRecord: SongRequestRecord = {
      ...existingRecord,
      ...updatePayload,
    };

    const cached = readLocalCache<SongRequestRecord>(REQUESTS_CACHE_KEY);
    writeLocalCache(
      REQUESTS_CACHE_KEY,
      sortByNewest([updatedRecord, ...cached.filter((x) => x.id !== existingRecord.id)]).slice(0, 500)
    );

    return updatedRecord;
  },
};
