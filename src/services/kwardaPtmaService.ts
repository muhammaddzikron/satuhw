import { safeStorageGet, safeStorageSet } from '../utils/safeStorage';
import {
  PengurusOrgItem,
  DewanSugliOrgItem,
  QabilahOrgItem,
  KegiatanOrgItem,
  MateriOrgItem,
  KwardaPtmaSummaryItem
} from '../types';
import { getKwardaPtmaMasterList } from '../utils/kwardaPtmaUtils';
import { IS_API_VALID, fetchSheetsApi, postSheetsApi, updateApiUrlFromStorage } from '../utils/sheetsClient';

const INITIAL_SEED_PENGURUS: PengurusOrgItem[] = [
  { id: 'peng-01-1', orgCode: '01', jabatan: 'Ketua Kwarda', nama: 'Sugeng Riyadi, M.Pd.', sortOrder: 1, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'peng-01-2', orgCode: '01', jabatan: 'Sekretaris', nama: 'Ahmad Fauzi, S.Pd.I.', sortOrder: 2, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'peng-01-3', orgCode: '01', jabatan: 'Bendahara', nama: 'Nur Hidayati, S.E.', sortOrder: 3, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'peng-14-1', orgCode: '14', jabatan: 'Ketua Kwarda', nama: 'Drs. H. Sri Nugroho, M.Hum.', sortOrder: 1, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-14-2', orgCode: '14', jabatan: 'Wakil Ketua', nama: 'Muhammad Ridwan, S.Ag.', sortOrder: 2, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-14-3', orgCode: '14', jabatan: 'Sekretaris', nama: 'Bambang Triyono, S.Kom.', sortOrder: 3, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-14-4', orgCode: '14', jabatan: 'Bendahara', nama: 'Endang Kusparwati, S.Pd.', sortOrder: 4, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'peng-36-1', orgCode: '36', jabatan: 'Ketua Qabilah PTMA', nama: 'Dr. Ihsan Maulana, M.Si.', sortOrder: 1, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'peng-36-2', orgCode: '36', jabatan: 'Sekretaris Qabilah', nama: 'Rahmat Hidayat, S.Kom.', sortOrder: 2, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'peng-36-3', orgCode: '36', jabatan: 'Bendahara Qabilah', nama: 'Dewi Lestari, S.Pd.', sortOrder: 3, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'peng-40-1', orgCode: '40', jabatan: 'Ketua Qabilah PTMA', nama: 'Dr. Arif Wibowo, M.Kes.', sortOrder: 1, createdAt: '2025-01-18T08:00:00.000Z' },
  { id: 'peng-40-2', orgCode: '40', jabatan: 'Sekretaris Qabilah', nama: 'Fajar Nugroho, S.Pd.', sortOrder: 2, createdAt: '2025-01-18T08:00:00.000Z' }
];

const INITIAL_SEED_SUGLI: DewanSugliOrgItem[] = [
  { id: 'sugli-01-1', orgCode: '01', jabatan: 'Ketua Dewan Sugli', nama: 'Dimas Prasetyo', sortOrder: 1, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'sugli-01-2', orgCode: '01', jabatan: 'Sekretaris Sugli', nama: 'Annisa Rahmawati', sortOrder: 2, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'sugli-14-1', orgCode: '14', jabatan: 'Ketua Dewan Sugli', nama: 'Bagas Aditya Pratama', sortOrder: 1, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'sugli-14-2', orgCode: '14', jabatan: 'Wakil Ketua Sugli', nama: 'Rizky Kurniawan', sortOrder: 2, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'sugli-14-3', orgCode: '14', jabatan: 'Sekretaris Sugli', nama: 'Siti Nurjanah', sortOrder: 3, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'sugli-36-1', orgCode: '36', jabatan: 'Ketua Kafilah HW UMS', nama: 'Muhammad Farhan Syahputra', sortOrder: 1, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'sugli-36-2', orgCode: '36', jabatan: 'Sekretaris Kafilah', nama: 'Nabila Zahra', sortOrder: 2, createdAt: '2025-01-15T08:00:00.000Z' },
  { id: 'sugli-36-3', orgCode: '36', jabatan: 'Bendahara Kafilah', nama: 'Fadli Rahman', sortOrder: 3, createdAt: '2025-01-15T08:00:00.000Z' }
];

const INITIAL_SEED_QABILAH: QabilahOrgItem[] = [
  { id: 'qab-01-1', orgCode: '01', namaQabilah: 'Qabilah SMA Muhammadiyah 1 Banjarnegara', jumlahAnggota: 120, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'qab-01-2', orgCode: '01', namaQabilah: 'Qabilah SMP Muhammadiyah 1 Banjarnegara', jumlahAnggota: 95, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'qab-01-3', orgCode: '01', namaQabilah: 'Qabilah SD Muhammadiyah 1 Bawang', jumlahAnggota: 85, createdAt: '2025-01-10T08:00:00.000Z' },
  { id: 'qab-14-1', orgCode: '14', namaQabilah: 'Qabilah SMA Muhammadiyah 1 Klaten', jumlahAnggota: 245, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-2', orgCode: '14', namaQabilah: 'Qabilah SMK Muhammadiyah 1 Klaten Utara', jumlahAnggota: 380, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-3', orgCode: '14', namaQabilah: 'Qabilah SMP Muhammadiyah 1 Klaten', jumlahAnggota: 180, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-4', orgCode: '14', namaQabilah: 'Qabilah MIM PK Delanggu', jumlahAnggota: 140, createdAt: '2025-01-12T08:00:00.000Z' },
  { id: 'qab-14-5', orgCode: '14', namaQabilah: 'Qabilah Ponpes MBS Klaten', jumlahAnggota: 290, createdAt: '2025-01-12T08:00:00.000Z' }
];

const INITIAL_SEED_KEGIATAN: KegiatanOrgItem[] = [
  {
    id: 'keg-01-1',
    orgCode: '01',
    jenisKegiatan: 'Musyawarah Daerah Hizbul Wathan VII Banjarnegara',
    jadwal: '2025-06-20',
    keterangan: 'Musyawarah evaluasi periode dan pemilihan pimpinan Kwarda periode berikutnya.',
    linkProposal: 'https://drive.google.com/file/d/sample-musyda-banjarnegara/view',
    createdAt: '2025-01-10T08:00:00.000Z'
  },
  {
    id: 'keg-14-1',
    orgCode: '14',
    jenisKegiatan: 'Kemah Akbar Pandu Pengenal Se-Kabupaten Klaten',
    jadwal: '2025-08-15',
    keterangan: 'Perkemahan akbar di Bumi Perkemahan Kepurun diikuti 1.200 pandu HW.',
    linkProposal: 'https://drive.google.com/file/d/sample-kemah-akbar-klaten/view',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'keg-14-2',
    orgCode: '14',
    jenisKegiatan: 'Pelatihan Pelatih Jaya Melati 1 (JM1) Kwarda Klaten',
    jadwal: '2025-10-24',
    keterangan: 'Peningkatan kapasitas dan standardisasi pelatih pandu HW se-Klaten.',
    linkProposal: 'https://drive.google.com/file/d/sample-diklat-jm1-klaten/view',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'keg-36-1',
    orgCode: '36',
    jenisKegiatan: 'Penerimaan Anggota Baru (PAB) & Orientasi Pandu PTMA UMS',
    jadwal: '2025-09-05',
    keterangan: 'Orientasi calon anggota baru Kafilah Penuntun Hizbul Wathan UMS.',
    linkProposal: 'https://drive.google.com/file/d/sample-pab-ums/view',
    createdAt: '2025-01-15T08:00:00.000Z'
  }
];

const INITIAL_SEED_MATERI: MateriOrgItem[] = [
  {
    id: 'mat-01-1',
    orgCode: '01',
    namaMateri: 'Modul Pedoman & Administrasi Kwartir Daerah HW Banjarnegara',
    kategoriMateri: 'Administrasi & Keorganisasian',
    linkDrive: 'https://drive.google.com/drive/folders/sample-materi-kwarda-banjarnegara',
    keterangan: 'Format baku surat-menyurat, pengarsipan, dan tata laksana administrasi Kwarda.',
    pemateri: 'Kwarda HW Banjarnegara',
    createdAt: '2025-01-10T08:00:00.000Z'
  },
  {
    id: 'mat-14-1',
    orgCode: '14',
    namaMateri: 'Buku Saku Syarat Kenaikan Tingkat (SKT) Pandu Pengenal Klaten',
    kategoriMateri: 'Kepanduan HW',
    linkDrive: 'https://drive.google.com/drive/folders/sample-skt-klaten',
    keterangan: 'Panduan ujian syarat kenaikan tingkat pengenal purwa, madya, dan utama.',
    pemateri: 'Bidang Diklat Kwarda Klaten',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'mat-14-2',
    orgCode: '14',
    namaMateri: 'Materi Pelatihan Jaya Melati 1 (JM1) - Sejarah & Anggaran Dasar HW',
    kategoriMateri: 'Kepelatihan',
    linkDrive: 'https://drive.google.com/file/d/sample-jm1-sejarah/view',
    keterangan: 'Slide presentasi sejarah kepanduan Hizbul Wathan dan AD/ART HW terkini.',
    pemateri: 'Kwarda Klaten / Kwarwil Jateng',
    createdAt: '2025-01-12T08:00:00.000Z'
  },
  {
    id: 'mat-36-1',
    orgCode: '36',
    namaMateri: 'Diktat Orientasi & Pengkaderan Pandu Penuntun Kafilah HW UMS',
    kategoriMateri: 'Pedoman & Petunjuk Teknis',
    linkDrive: 'https://drive.google.com/drive/folders/sample-diktat-ums',
    keterangan: 'Bahan kajian kepanduan dan Al-Islam Kemuhammadiyahan untuk kader mahasiswa PTMA.',
    pemateri: 'Kafilah HW UMS',
    createdAt: '2025-01-15T08:00:00.000Z'
  }
];

const cleanData = <T extends Record<string, any>>(obj: T): T => {
  if (!obj || typeof obj !== 'object') return obj;
  const result: any = Array.isArray(obj) ? [] : {};
  for (const key in obj) {
    if (obj[key] !== undefined && typeof obj[key] !== 'function') {
      if (key === 'id' && obj[key] !== null && obj[key] !== undefined) {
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

async function loadKwardaCollection<T extends { id: string }>(
  type: 'pengurus' | 'sugli' | 'qabilah' | 'kegiatan' | 'materi',
  storageKey: string,
  seedData: T[]
): Promise<T[]> {
  let localData: T[] = [];
  try {
    const raw = safeStorageGet<T[]>(storageKey, []);
    if (raw && Array.isArray(raw)) localData = raw;
  } catch {}

  if (!localData || localData.length === 0) {
    localData = [...seedData];
    safeStorageSet(storageKey, localData);
  }

  updateApiUrlFromStorage();
  if (IS_API_VALID) {
    try {
      const remoteList = await fetchSheetsApi('getKwardaPtmaData', { type }, 8000);
      if (Array.isArray(remoteList) && remoteList.length > 0) {
        const map = new Map<string, T>();
        localData.forEach(item => {
          if (item?.id) map.set(String(item.id), item);
        });
        remoteList.forEach((item: any) => {
          if (item?.id) map.set(String(item.id), item as T);
        });
        localData = Array.from(map.values());
        safeStorageSet(storageKey, localData);
      }
    } catch (err) {
      console.warn(`[Sheets] Fallback cache untuk ${type}:`, err);
    }
  }

  return localData;
}

export const kwardaPtmaService = {
  // ---------------------------------------------------------------------------
  // PENGURUS
  // ---------------------------------------------------------------------------
  async getPengurusByOrg(orgCode: string): Promise<PengurusOrgItem[]> {
    const normCode = orgCode.trim().padStart(2, '0');
    const all = await loadKwardaCollection<PengurusOrgItem>('pengurus', 'hw_kwarda_ptma_pengurus', INITIAL_SEED_PENGURUS);
    return all
      .filter(item => (item.orgCode || '').padStart(2, '0') === normCode)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  },

  async savePengurus(item: PengurusOrgItem): Promise<PengurusOrgItem> {
    const cleanItem: PengurusOrgItem = {
      ...item,
      orgCode: item.orgCode.padStart(2, '0'),
      updatedAt: new Date().toISOString(),
      createdAt: item.createdAt || new Date().toISOString()
    };

    let list: PengurusOrgItem[] = [];
    try {
      list = safeStorageGet<PengurusOrgItem[]>('hw_kwarda_ptma_pengurus', []);
    } catch {}
    const existingIndex = list.findIndex(p => p.id === cleanItem.id);
    if (existingIndex >= 0) {
      list[existingIndex] = cleanItem;
    } else {
      list.push(cleanItem);
    }
    safeStorageSet('hw_kwarda_ptma_pengurus', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'saveKwardaPtmaItem', type: 'pengurus', item: cleanData(cleanItem) });
      } catch (err) {
        console.warn('[Sheets] Failed to save pengurus to Spreadsheet, cached locally:', err);
      }
    }

    return cleanItem;
  },

  async saveAllPengurusOrder(orgCode: string, items: PengurusOrgItem[]): Promise<boolean> {
    const normCode = orgCode.padStart(2, '0');
    let fullList: PengurusOrgItem[] = [];
    try {
      fullList = safeStorageGet<PengurusOrgItem[]>('hw_kwarda_ptma_pengurus', []);
    } catch {}

    const reorderedMap = new Map<string, number>();
    items.forEach((item, index) => {
      reorderedMap.set(item.id, index + 1);
    });

    const updatedFullList = fullList.map(item => {
      if (reorderedMap.has(item.id)) {
        return {
          ...item,
          sortOrder: reorderedMap.get(item.id)!,
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    });

    safeStorageSet('hw_kwarda_ptma_pengurus', updatedFullList);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const batchPayload = items.map((item, index) =>
          cleanData({
            ...item,
            orgCode: normCode,
            sortOrder: index + 1,
            updatedAt: new Date().toISOString()
          })
        );
        await postSheetsApi({ action: 'saveKwardaPtmaBatch', type: 'pengurus', items: batchPayload });
      } catch (err) {
        console.warn('[Sheets] Batch reorder pengurus cached locally:', err);
      }
    }

    return true;
  },

  async deletePengurus(id: string, _orgCode: string): Promise<boolean> {
    let list: PengurusOrgItem[] = [];
    try {
      list = safeStorageGet<PengurusOrgItem[]>('hw_kwarda_ptma_pengurus', []);
    } catch {}
    list = list.filter(item => item.id !== id);
    safeStorageSet('hw_kwarda_ptma_pengurus', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'pengurus', id });
      } catch (err) {
        console.warn('[Sheets] Delete pengurus cached locally:', err);
      }
    }

    return true;
  },

  // ---------------------------------------------------------------------------
  // DEWAN SUGLI / KAFILAH
  // ---------------------------------------------------------------------------
  async getDewanSugliByOrg(orgCode: string): Promise<DewanSugliOrgItem[]> {
    const normCode = orgCode.trim().padStart(2, '0');
    const all = await loadKwardaCollection<DewanSugliOrgItem>('sugli', 'hw_kwarda_ptma_sugli', INITIAL_SEED_SUGLI);
    return all
      .filter(item => (item.orgCode || '').padStart(2, '0') === normCode)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  },

  async saveDewanSugli(item: DewanSugliOrgItem): Promise<DewanSugliOrgItem> {
    const cleanItem: DewanSugliOrgItem = {
      ...item,
      orgCode: item.orgCode.padStart(2, '0'),
      updatedAt: new Date().toISOString(),
      createdAt: item.createdAt || new Date().toISOString()
    };

    let list: DewanSugliOrgItem[] = [];
    try {
      list = safeStorageGet<DewanSugliOrgItem[]>('hw_kwarda_ptma_sugli', []);
    } catch {}
    const existingIndex = list.findIndex(p => p.id === cleanItem.id);
    if (existingIndex >= 0) {
      list[existingIndex] = cleanItem;
    } else {
      list.push(cleanItem);
    }
    safeStorageSet('hw_kwarda_ptma_sugli', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'saveKwardaPtmaItem', type: 'sugli', item: cleanData(cleanItem) });
      } catch (err) {
        console.warn('[Sheets] Save dewan sugli cached locally:', err);
      }
    }

    return cleanItem;
  },

  async saveAllDewanSugliOrder(orgCode: string, items: DewanSugliOrgItem[]): Promise<boolean> {
    const normCode = orgCode.padStart(2, '0');
    let fullList: DewanSugliOrgItem[] = [];
    try {
      fullList = safeStorageGet<DewanSugliOrgItem[]>('hw_kwarda_ptma_sugli', []);
    } catch {}

    const reorderedMap = new Map<string, number>();
    items.forEach((item, index) => {
      reorderedMap.set(item.id, index + 1);
    });

    const updatedFullList = fullList.map(item => {
      if (reorderedMap.has(item.id)) {
        return {
          ...item,
          sortOrder: reorderedMap.get(item.id)!,
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    });

    safeStorageSet('hw_kwarda_ptma_sugli', updatedFullList);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        const batchPayload = items.map((item, index) =>
          cleanData({
            ...item,
            orgCode: normCode,
            sortOrder: index + 1,
            updatedAt: new Date().toISOString()
          })
        );
        await postSheetsApi({ action: 'saveKwardaPtmaBatch', type: 'sugli', items: batchPayload });
      } catch (err) {
        console.warn('[Sheets] Batch reorder sugli cached locally:', err);
      }
    }

    return true;
  },

  async deleteDewanSugli(id: string, _orgCode: string): Promise<boolean> {
    let list: DewanSugliOrgItem[] = [];
    try {
      list = safeStorageGet<DewanSugliOrgItem[]>('hw_kwarda_ptma_sugli', []);
    } catch {}
    list = list.filter(item => item.id !== id);
    safeStorageSet('hw_kwarda_ptma_sugli', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'sugli', id });
      } catch (err) {
        console.warn('[Sheets] Delete dewan sugli cached locally:', err);
      }
    }

    return true;
  },

  // ---------------------------------------------------------------------------
  // DATA QABILAH (Kwarda Only)
  // ---------------------------------------------------------------------------
  async getQabilahByOrg(orgCode: string): Promise<QabilahOrgItem[]> {
    const normCode = orgCode.trim().padStart(2, '0');
    const all = await loadKwardaCollection<QabilahOrgItem>('qabilah', 'hw_kwarda_ptma_qabilah', INITIAL_SEED_QABILAH);
    return all.filter(item => (item.orgCode || '').padStart(2, '0') === normCode);
  },

  async saveQabilah(item: QabilahOrgItem): Promise<QabilahOrgItem> {
    const cleanItem: QabilahOrgItem = {
      ...item,
      orgCode: item.orgCode.padStart(2, '0'),
      jumlahAnggota: Math.max(0, Number(item.jumlahAnggota) || 0),
      updatedAt: new Date().toISOString(),
      createdAt: item.createdAt || new Date().toISOString()
    };

    let list: QabilahOrgItem[] = [];
    try {
      list = safeStorageGet<QabilahOrgItem[]>('hw_kwarda_ptma_qabilah', []);
    } catch {}
    const existingIndex = list.findIndex(p => p.id === cleanItem.id);
    if (existingIndex >= 0) {
      list[existingIndex] = cleanItem;
    } else {
      list.push(cleanItem);
    }
    safeStorageSet('hw_kwarda_ptma_qabilah', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'saveKwardaPtmaItem', type: 'qabilah', item: cleanData(cleanItem) });
      } catch (err) {
        console.warn('[Sheets] Save qabilah cached locally:', err);
      }
    }

    return cleanItem;
  },

  async deleteQabilah(id: string, _orgCode: string): Promise<boolean> {
    let list: QabilahOrgItem[] = [];
    try {
      list = safeStorageGet<QabilahOrgItem[]>('hw_kwarda_ptma_qabilah', []);
    } catch {}
    list = list.filter(item => item.id !== id);
    safeStorageSet('hw_kwarda_ptma_qabilah', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'qabilah', id });
      } catch (err) {
        console.warn('[Sheets] Delete qabilah cached locally:', err);
      }
    }

    return true;
  },

  // ---------------------------------------------------------------------------
  // KEGIATAN ORGANISASI (Kwarda & Qabilah PTMA)
  // ---------------------------------------------------------------------------
  async getKegiatanByOrg(orgCode: string): Promise<KegiatanOrgItem[]> {
    const normCode = orgCode.trim().padStart(2, '0');
    const all = await loadKwardaCollection<KegiatanOrgItem>('kegiatan', 'hw_kwarda_ptma_kegiatan', INITIAL_SEED_KEGIATAN);
    return all
      .filter(item => (item.orgCode || '').padStart(2, '0') === normCode)
      .sort((a, b) => new Date(b.jadwal || 0).getTime() - new Date(a.jadwal || 0).getTime());
  },

  async saveKegiatan(item: KegiatanOrgItem): Promise<KegiatanOrgItem> {
    const cleanItem: KegiatanOrgItem = {
      ...item,
      orgCode: item.orgCode.padStart(2, '0'),
      updatedAt: new Date().toISOString(),
      createdAt: item.createdAt || new Date().toISOString()
    };

    let list: KegiatanOrgItem[] = [];
    try {
      list = safeStorageGet<KegiatanOrgItem[]>('hw_kwarda_ptma_kegiatan', []);
    } catch {}
    const existingIndex = list.findIndex(p => p.id === cleanItem.id);
    if (existingIndex >= 0) {
      list[existingIndex] = cleanItem;
    } else {
      list.push(cleanItem);
    }
    safeStorageSet('hw_kwarda_ptma_kegiatan', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'saveKwardaPtmaItem', type: 'kegiatan', item: cleanData(cleanItem) });
      } catch (err) {
        console.warn('[Sheets] Save kegiatan cached locally:', err);
      }
    }

    return cleanItem;
  },

  async deleteKegiatan(id: string, _orgCode: string): Promise<boolean> {
    let list: KegiatanOrgItem[] = [];
    try {
      list = safeStorageGet<KegiatanOrgItem[]>('hw_kwarda_ptma_kegiatan', []);
    } catch {}
    list = list.filter(item => item.id !== id);
    safeStorageSet('hw_kwarda_ptma_kegiatan', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'kegiatan', id });
      } catch (err) {
        console.warn('[Sheets] Delete kegiatan cached locally:', err);
      }
    }

    return true;
  },

  // ---------------------------------------------------------------------------
  // MATERI KWARDA / PTMA
  // ---------------------------------------------------------------------------
  async getAllMateri(): Promise<MateriOrgItem[]> {
    const all = await loadKwardaCollection<MateriOrgItem>('materi', 'hw_kwarda_ptma_materi', INITIAL_SEED_MATERI);
    return all.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async getMateriByOrg(orgCode: string): Promise<MateriOrgItem[]> {
    const normCode = orgCode.trim().padStart(2, '0');
    const all = await loadKwardaCollection<MateriOrgItem>('materi', 'hw_kwarda_ptma_materi', INITIAL_SEED_MATERI);
    return all
      .filter(item => (item.orgCode || '').padStart(2, '0') === normCode)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async addOrUpdateMateri(item: MateriOrgItem): Promise<MateriOrgItem> {
    const cleanItem: MateriOrgItem = {
      ...item,
      id: item.id || `mat-${item.orgCode}-${Date.now()}`,
      orgCode: item.orgCode.padStart(2, '0'),
      updatedAt: new Date().toISOString(),
      createdAt: item.createdAt || new Date().toISOString()
    };

    let list: MateriOrgItem[] = [];
    try {
      list = safeStorageGet<MateriOrgItem[]>('hw_kwarda_ptma_materi', []);
    } catch {}
    const existingIndex = list.findIndex(p => p.id === cleanItem.id);
    if (existingIndex >= 0) {
      list[existingIndex] = cleanItem;
    } else {
      list.push(cleanItem);
    }
    safeStorageSet('hw_kwarda_ptma_materi', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'saveKwardaPtmaItem', type: 'materi', item: cleanData(cleanItem) });
      } catch (err) {
        console.warn('[Sheets] Save materi cached locally:', err);
      }
    }

    return cleanItem;
  },

  async deleteMateri(id: string, _orgCode: string): Promise<boolean> {
    let list: MateriOrgItem[] = [];
    try {
      list = safeStorageGet<MateriOrgItem[]>('hw_kwarda_ptma_materi', []);
    } catch {}
    list = list.filter(item => item.id !== id);
    safeStorageSet('hw_kwarda_ptma_materi', list);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('kwarda_ptma_updated'));

    updateApiUrlFromStorage();
    if (IS_API_VALID) {
      try {
        await postSheetsApi({ action: 'deleteKwardaPtmaItem', type: 'materi', id });
      } catch (err) {
        console.warn('[Sheets] Delete materi cached locally:', err);
      }
    }

    return true;
  },

  // ---------------------------------------------------------------------------
  // SUMMARY METRICS & MONITORING
  // ---------------------------------------------------------------------------
  async getAllSummaryStats(): Promise<{
    totalKwarda: number;
    totalQabilahPtma: number;
    totalQabilahCount: number;
    totalAnggotaCount: number;
    totalPengurusCount: number;
    totalDewanSugliCount: number;
    totalKegiatanCount: number;
    totalMateriCount: number;
    items: KwardaPtmaSummaryItem[];
  }> {
    const masterList = getKwardaPtmaMasterList();

    updateApiUrlFromStorage();
    let batchRemote: Record<string, any[]> | null = null;
    if (IS_API_VALID) {
      try {
        const res = await fetchSheetsApi('getKwardaPtmaData', {}, 9000);
        if (res && typeof res === 'object' && !Array.isArray(res)) {
          batchRemote = res;
        }
      } catch {}
    }

    const resolveList = async <T extends { id: string }>(
      type: 'pengurus' | 'sugli' | 'qabilah' | 'kegiatan' | 'materi',
      storageKey: string,
      seedData: T[]
    ): Promise<T[]> => {
      if (batchRemote && Array.isArray(batchRemote[type]) && batchRemote[type].length > 0) {
        let localList: T[] = [];
        try {
          localList = safeStorageGet<T[]>(storageKey, []);
          if (!Array.isArray(localList) || localList.length === 0) localList = [...seedData];
        } catch {
          localList = [...seedData];
        }
        const map = new Map<string, T>();
        localList.forEach(item => { if (item?.id) map.set(String(item.id), item); });
        batchRemote[type].forEach((item: any) => { if (item?.id) map.set(String(item.id), item as T); });
        const merged = Array.from(map.values());
        safeStorageSet(storageKey, merged);
        return merged;
      }
      return loadKwardaCollection<T>(type, storageKey, seedData);
    };

    const [pengurusList, sugliList, qabilahList, kegiatanList, materiList] = await Promise.all([
      resolveList<PengurusOrgItem>('pengurus', 'hw_kwarda_ptma_pengurus', INITIAL_SEED_PENGURUS),
      resolveList<DewanSugliOrgItem>('sugli', 'hw_kwarda_ptma_sugli', INITIAL_SEED_SUGLI),
      resolveList<QabilahOrgItem>('qabilah', 'hw_kwarda_ptma_qabilah', INITIAL_SEED_QABILAH),
      resolveList<KegiatanOrgItem>('kegiatan', 'hw_kwarda_ptma_kegiatan', INITIAL_SEED_KEGIATAN),
      resolveList<MateriOrgItem>('materi', 'hw_kwarda_ptma_materi', INITIAL_SEED_MATERI)
    ]);

    const pengurusMap = new Map<string, number>();
    pengurusList.forEach(p => {
      const code = (p.orgCode || '').padStart(2, '0');
      pengurusMap.set(code, (pengurusMap.get(code) || 0) + 1);
    });

    const sugliMap = new Map<string, number>();
    sugliList.forEach(s => {
      const code = (s.orgCode || '').padStart(2, '0');
      sugliMap.set(code, (sugliMap.get(code) || 0) + 1);
    });

    const qabilahCountMap = new Map<string, number>();
    const qabilahAnggotaMap = new Map<string, number>();
    qabilahList.forEach(q => {
      const code = (q.orgCode || '').padStart(2, '0');
      qabilahCountMap.set(code, (qabilahCountMap.get(code) || 0) + 1);
      qabilahAnggotaMap.set(code, (qabilahAnggotaMap.get(code) || 0) + (Number(q.jumlahAnggota) || 0));
    });

    const kegiatanMap = new Map<string, number>();
    kegiatanList.forEach(k => {
      const code = (k.orgCode || '').padStart(2, '0');
      kegiatanMap.set(code, (kegiatanMap.get(code) || 0) + 1);
    });

    const materiMap = new Map<string, number>();
    materiList.forEach(m => {
      const code = (m.orgCode || '').padStart(2, '0');
      materiMap.set(code, (materiMap.get(code) || 0) + 1);
    });

    let totalQabilahCount = 0;
    let totalAnggotaCount = 0;
    let totalPengurusCount = 0;
    let totalDewanSugliCount = 0;
    let totalKegiatanCount = 0;
    let totalMateriCount = 0;

    const items: KwardaPtmaSummaryItem[] = masterList.map(entity => {
      const code = entity.code;
      const tQabilah = entity.type === 'Kwarda' ? qabilahCountMap.get(code) || 0 : 0;
      const tAnggota = entity.type === 'Kwarda' ? qabilahAnggotaMap.get(code) || 0 : 0;
      const tPengurus = pengurusMap.get(code) || 0;
      const tSugli = sugliMap.get(code) || 0;
      const tKegiatan = kegiatanMap.get(code) || 0;
      const tMateri = materiMap.get(code) || 0;

      totalQabilahCount += tQabilah;
      totalAnggotaCount += tAnggota;
      totalPengurusCount += tPengurus;
      totalDewanSugliCount += tSugli;
      totalKegiatanCount += tKegiatan;
      totalMateriCount += tMateri;

      return {
        code: entity.code,
        name: entity.name,
        type: entity.type,
        kodeWilayah: entity.kodeWilayah,
        order: entity.order,
        totalQabilah: tQabilah,
        totalAnggota: tAnggota,
        totalPengurus: tPengurus,
        totalDewanSugli: tSugli,
        totalKegiatan: tKegiatan,
        totalMateri: tMateri
      };
    });

    return {
      totalKwarda: 35,
      totalQabilahPtma: 23,
      totalQabilahCount,
      totalAnggotaCount,
      totalPengurusCount,
      totalDewanSugliCount,
      totalKegiatanCount,
      totalMateriCount,
      items
    };
  }
};
