export interface KwardaMapping {
  code: string;
  name: string;
}

export const KWARDA_QABILAH_JATENG: KwardaMapping[] = [
  { code: '01', name: 'Kabupaten Banjarnegara' },
  { code: '02', name: 'Kabupaten Banyumas' },
  { code: '03', name: 'Kabupaten Batang' },
  { code: '04', name: 'Kabupaten Blora' },
  { code: '05', name: 'Kabupaten Boyolali' },
  { code: '06', name: 'Kabupaten Brebes' },
  { code: '07', name: 'Kabupaten Cilacap' },
  { code: '08', name: 'Kabupaten Demak' },
  { code: '09', name: 'Kabupaten Grobogan' },
  { code: '10', name: 'Kabupaten Jepara' },
  { code: '11', name: 'Kabupaten Karanganyar' },
  { code: '12', name: 'Kabupaten Kebumen' },
  { code: '13', name: 'Kabupaten Kendal' },
  { code: '14', name: 'Kabupaten Klaten' },
  { code: '15', name: 'Kabupaten Kudus' },
  { code: '16', name: 'Kabupaten Magelang' },
  { code: '17', name: 'Kabupaten Pati' },
  { code: '18', name: 'Kabupaten Pekalongan' },
  { code: '19', name: 'Kabupaten Pemalang' },
  { code: '20', name: 'Kabupaten Purbalingga' },
  { code: '21', name: 'Kabupaten Purworejo' },
  { code: '22', name: 'Kabupaten Rembang' },
  { code: '23', name: 'Kabupaten Semarang' },
  { code: '24', name: 'Kabupaten Sragen' },
  { code: '25', name: 'Kabupaten Sukoharjo' },
  { code: '26', name: 'Kabupaten Tegal' },
  { code: '27', name: 'Kabupaten Temanggung' },
  { code: '28', name: 'Kabupaten Wonogiri' },
  { code: '29', name: 'Kabupaten Wonosobo' },
  { code: '30', name: 'Kota Magelang' },
  { code: '31', name: 'Kota Pekalongan' },
  { code: '32', name: 'Kota Salatiga' },
  { code: '33', name: 'Kota Semarang' },
  { code: '34', name: 'Kota Surakarta' },
  { code: '35', name: 'Kota Tegal' },
  { code: '36', name: 'Universitas Muhammadiyah Surakarta (UMS)' },
  { code: '37', name: 'Universitas Muhammadiyah Magelang (UNIMMA)' },
  { code: '38', name: 'Universitas Muhammadiyah Purwokerto (UMP)' },
  { code: '39', name: 'Universitas Muhammadiyah Purworejo (UMPWR)' },
  { code: '40', name: 'Universitas Muhammadiyah Semarang (UNIMUS)' },
  { code: '41', name: 'Universitas Muhammadiyah Klaten (UMKLA)' },
  { code: '42', name: 'Universitas Muhammadiyah Kudus (UMKU)' },
  { code: '43', name: 'Universitas Aisyiyah Surakarta (AISKA)' },
  { code: '44', name: 'Universitas Muhammadiyah Gombong Kebumen (UNIMUGO)' },
  { code: '45', name: 'Universitas Muhammadiyah Kendal Batang (UMKABA)' },
  { code: '46', name: 'Universitas Muhammadiyah Karanganyar (UMUKA)' },
  { code: '47', name: 'Universitas Muhammadiyah PKU Surakarta (UMPKU)' },
  { code: '48', name: 'STAIM Blora' },
  { code: '49', name: 'STKIP Muhammadiyah Blora' },
  { code: '50', name: 'STIE Muhammadiyah Cilacap' },
  { code: '51', name: 'Universitas Muhammadiyah Pekajangan Pekalongan (UMPP)' },
  { code: '52', name: 'Universitas Muhammadiyah Brebes (UMBS)' },
  { code: '53', name: 'Akademi Ilmu Statistik dan Bisnis Muhammadiyah Semarang (ITESA)' },
  { code: '54', name: 'Politeknik Muhammadiyah Magelang' },
  { code: '55', name: 'Akkes Muhammadiyah Temanggung' },
  { code: '56', name: 'Institut Teknologi dan Bisnis Muhammadiyah Grobogan' },
  { code: '57', name: 'Stikes Muhammadiyah Wonosobo' },
  { code: '58', name: 'Universitas Muhammadiyah Tegal' }
];

export function resolveSingleCode(input?: string): string | null {
  if (!input) return null;
  const clean = input.trim().toLowerCase();
  if (!clean || clean === '-' || clean === 'tidak ada' || clean === 'null' || clean === 'undefined') return null;

  const directByCode = KWARDA_QABILAH_JATENG.find(
    item => item.code === clean || item.code === clean.padStart(2, '0')
  );
  if (directByCode) return directByCode.code;

  const aliases: Record<string, string> = {
    'jawa tengah': '33',
    'jateng': '33',
    'kwarda jateng': '33',
    'wilayah jateng': '33',
    'kwarda': '33',
    'pusdiklat': '33',
    'surakarta': '34',
    'solo': '34',
    'kota solo': '34',
    'kota surakarta': '34',
    'purwokerto': '02',
    'banyumas': '02',
    'kabupaten banyumas': '02',
    'ungaran': '23',
    'slawi': '26',
    'kajen': '18',
    'salatiga': '32',
    'kota salatiga': '32',
    'gombong': '12',
    'kebumen': '12',
    'kabupaten kebumen': '12',
    'brebes': '06',
    'bumiayu': '06',
    'kab brebes': '06',
    'kab. brebes': '06',
    'kwarda brebes': '06',
    'banjarnegara': '01',
    'batang': '03',
    'blora': '04',
    'boyolali': '05',
    'cilacap': '07',
    'demak': '08',
    'grobogan': '09',
    'jepara': '10',
    'karanganyar': '11',
    'kendal': '13',
    'klaten': '14',
    'kudus': '15',
    'magelang': '16',
    'pati': '17',
    'pekalongan': '18',
    'pemalang': '19',
    'kabupaten pemalang': '19',
    'kab pemalang': '19',
    'kab. pemalang': '19',
    'kwarda pemalang': '19',
    'kwarda hw pemalang': '19',
    'qabilah pemalang': '19',
    'purbalingga': '20',
    'purworejo': '21',
    'rembang': '22',
    'semarang': '23',
    'sragen': '24',
    'sukoharjo': '25',
    'tegal': '26',
    'temanggung': '27',
    'wonogiri': '28',
    'wonosobo': '29',
    'kota magelang': '30',
    'kota pekalongan': '31',
    'kota semarang': '33',
    'kota tegal': '35',
    'ums': '36',
    'unimma': '37',
    'ump': '38',
    'umpwr': '39',
    'unimus': '40',
    'umkla': '41',
    'umku': '42',
    'aiska': '43',
    'unimugo': '44',
    'umkaba': '45',
    'umuka': '46',
    'itspku': '47',
    'umpku': '47',
    'its pku muhammadiyah surakarta': '47',
    'its pku muhammadiyah surakarta (itspku)': '47',
    'universitas muhammadiyah pku surakarta': '47',
    'universitas muhammadiyah pku surakarta (umpku)': '47',
    'staim': '48',
    'staim blora': '48',
    'stkip': '49',
    'stkip blora': '49',
    'stkip muhammadiyah blora': '49',
    'stie': '50',
    'stie cilacap': '50',
    'stie muhammadiyah cilacap': '50',
    'umpp': '51',
    'umbs': '52',
    'itesa': '53',
    'polimma': '54',
    'politeknik muhammadiyah magelang': '54',
    'akkes': '55',
    'akkes temanggung': '55',
    'akkes muhammadiyah temanggung': '55',
    'itbmg': '56',
    'itb grobogan': '56',
    'institut teknologi dan bisnis muhammadiyah grobogan': '56',
    'stikes': '57',
    'stikes wonosobo': '57',
    'stikes muhammadiyah wonosobo': '57',
    'umt': '58',
    'um tegal': '58',
    'universitas muhammadiyah tegal': '58'
  };
  if (aliases[clean]) return aliases[clean];

  const exactName = KWARDA_QABILAH_JATENG.find(
    item => item.name.toLowerCase() === clean
  );
  if (exactName) return exactName.code;

  const ptmaByAcronym = KWARDA_QABILAH_JATENG.slice(35).find(item => {
    const matchParen = item.name.toLowerCase().match(/\(([^)]+)\)/);
    if (matchParen) {
      const acro = matchParen[1].toLowerCase();
      const regex = new RegExp(`\\b${acro}\\b`, 'i');
      if (regex.test(clean) || clean === acro) return true;
    }
    return false;
  });
  if (ptmaByAcronym) return ptmaByAcronym.code;

  const hasPtmaKeyword = /universitas|univ|institut|itb|itspku|umpku|stie|stkip|staim|politeknik|polimma|akkes|stikes|kafilah|ptma|kampus|fakultas/i.test(clean);
  if (hasPtmaKeyword) {
    const ptmaMatch = KWARDA_QABILAH_JATENG.slice(35).find(item => {
      const itemName = item.name.toLowerCase();
      return clean.includes(itemName) || itemName.includes(clean);
    });
    if (ptmaMatch) return ptmaMatch.code;
  }

  const isKotaInput = clean.startsWith('kota ') || clean.endsWith(' kota');
  const isKabInput = clean.startsWith('kabupaten ') || clean.startsWith('kab ') || clean.endsWith(' kab');

  if (isKotaInput) {
    const kotaItem = KWARDA_QABILAH_JATENG.slice(29, 35).find(item => {
      const coreName = item.name.toLowerCase().replace('kota ', '').trim();
      return clean.includes(coreName);
    });
    if (kotaItem) return kotaItem.code;
  }

  if (isKabInput) {
    const kabItem = KWARDA_QABILAH_JATENG.slice(0, 29).find(item => {
      const coreName = item.name.toLowerCase().replace('kabupaten ', '').trim();
      return clean.includes(coreName);
    });
    if (kabItem) return kabItem.code;
  }

  const kwardaMatch = KWARDA_QABILAH_JATENG.slice(0, 35).find(item => {
    const itemName = item.name.toLowerCase();
    const coreName = itemName.replace(/^(kabupaten|kota)\s+/i, '').trim();
    return clean.includes(coreName) || itemName.includes(clean);
  });
  if (kwardaMatch) return kwardaMatch.code;

  return null;
}

export interface DetectedOrigin {
  code: string;
  name: string;
  type: 'Kwarda' | 'Qabilah PTMA';
  isPtma: boolean;
  qabilah: string;
  source: string;
}

export function detectOrgOrigin(record: any, fallbackMember?: any): DetectedOrigin {
  const merged = { ...(fallbackMember || {}), ...(record || {}) };

  const explicitCode = merged.kodeKwarda || merged.kwardaCode || record?.kodeKwarda || record?.kwardaCode || fallbackMember?.kodeKwarda;
  if (explicitCode) {
    const normCode = String(explicitCode).trim().padStart(2, '0');
    const item = KWARDA_QABILAH_JATENG.find(k => k.code === normCode);
    if (item) {
      const isPtma = parseInt(item.code, 10) >= 36;
      const qab = merged.qabilah || (isPtma ? `Kafilah ${item.name.match(/\(([^)]+)\)/)?.[1] || item.name}` : `Qabilah Pangkalan ${item.name.replace(/^(Kabupaten|Kota)\s+/i, '')}`);
      return {
        code: item.code,
        name: item.name,
        type: isPtma ? 'Qabilah PTMA' : 'Kwarda',
        isPtma,
        qabilah: qab,
        source: 'explicitCode'
      };
    }
  }

  const rawPtmaField = merged.qabilahPtma || merged.ptma || record?.qabilahPtma || fallbackMember?.qabilahPtma;
  if (rawPtmaField) {
    const ptmaCode = resolveSingleCode(String(rawPtmaField));
    if (ptmaCode) {
      const item = KWARDA_QABILAH_JATENG.find(k => k.code === ptmaCode);
      if (item) {
        return {
          code: item.code,
          name: item.name,
          type: 'Qabilah PTMA',
          isPtma: true,
          qabilah: merged.qabilah || `Kafilah ${item.name.match(/\(([^)]+)\)/)?.[1] || item.name}`,
          source: 'qabilahPtmaField'
        };
      }
    }
  }

  const regionCandidates = [
    merged.asalKwarda,
    merged.asalDaerah,
    record?.asalKwarda,
    record?.asalDaerah,
    fallbackMember?.asalKwarda,
    fallbackMember?.asalDaerah,
    merged.kwarda,
    merged.kabupaten,
    merged.kota
  ].filter(Boolean);

  for (const candidate of regionCandidates) {
    const resolved = resolveSingleCode(String(candidate));
    if (resolved) {
      const item = KWARDA_QABILAH_JATENG.find(k => k.code === resolved);
      if (item) {
        const isPtma = parseInt(item.code, 10) >= 36;
        const qab = merged.qabilah || (isPtma ? `Kafilah ${item.name.match(/\(([^)]+)\)/)?.[1] || item.name}` : `Qabilah Pangkalan ${item.name.replace(/^(Kabupaten|Kota)\s+/i, '')}`);
        return {
          code: item.code,
          name: item.name,
          type: isPtma ? 'Qabilah PTMA' : 'Kwarda',
          isPtma,
          qabilah: qab,
          source: 'regionField'
        };
      }
    }
  }

  const rawQabilah = merged.qabilah || record?.qabilah || fallbackMember?.qabilah;
  if (rawQabilah) {
    const qCode = resolveSingleCode(String(rawQabilah));
    if (qCode) {
      const item = KWARDA_QABILAH_JATENG.find(k => k.code === qCode);
      if (item) {
        const isPtma = parseInt(item.code, 10) >= 36;
        return {
          code: item.code,
          name: item.name,
          type: isPtma ? 'Qabilah PTMA' : 'Kwarda',
          isPtma,
          qabilah: String(rawQabilah),
          source: 'qabilahField'
        };
      }
    }
  }

  const rawAlamat = (merged.alamat || record?.alamat || fallbackMember?.alamat || '').toString().toLowerCase();
  if (rawAlamat) {
    for (const entity of KWARDA_QABILAH_JATENG) {
      const matchParen = entity.name.toLowerCase().match(/\(([^)]+)\)/);
      if (matchParen && rawAlamat.includes(matchParen[1].toLowerCase())) {
        return {
          code: entity.code,
          name: entity.name,
          type: 'Qabilah PTMA',
          isPtma: true,
          qabilah: merged.qabilah || `Kafilah ${matchParen[1]}`,
          source: 'alamatPtma'
        };
      }
      const coreName = entity.name.toLowerCase().replace(/^(kabupaten|kota)\s+/i, '').trim();
      if (coreName.length > 3 && rawAlamat.includes(coreName)) {
        const isPtma = parseInt(entity.code, 10) >= 36;
        return {
          code: entity.code,
          name: entity.name,
          type: isPtma ? 'Qabilah PTMA' : 'Kwarda',
          isPtma,
          qabilah: merged.qabilah || (isPtma ? `Kafilah ${entity.name}` : `Qabilah HW ${coreName}`),
          source: 'alamatKwarda'
        };
      }
    }
  }

  const rawTempatLahir = (merged.tempatLahir || record?.tempatLahir || fallbackMember?.tempatLahir || '').toString().trim();
  if (rawTempatLahir) {
    const tCode = resolveSingleCode(rawTempatLahir);
    if (tCode) {
      const item = KWARDA_QABILAH_JATENG.find(k => k.code === tCode);
      if (item) {
        const isPtma = parseInt(item.code, 10) >= 36;
        return {
          code: item.code,
          name: item.name,
          type: isPtma ? 'Qabilah PTMA' : 'Kwarda',
          isPtma,
          qabilah: merged.qabilah || (isPtma ? `Kafilah ${item.name}` : `Qabilah HW ${rawTempatLahir}`),
          source: 'tempatLahir'
        };
      }
    }
  }

  const fallbackEntity = KWARDA_QABILAH_JATENG[0];
  return {
    code: fallbackEntity.code,
    name: fallbackEntity.name,
    type: 'Kwarda',
    isPtma: false,
    qabilah: merged.qabilah || `Qabilah HW ${fallbackEntity.name.replace(/^(Kabupaten|Kota)\s+/i, '')}`,
    source: 'defaultFallback'
  };
}

export function isMatchKwarda(record: any, targetKwardaName: string): boolean {
  if (!record) return false;
  if (!targetKwardaName || targetKwardaName === 'Semua') return true;

  const cleanTarget = targetKwardaName.trim();
  const targetCode = resolveSingleCode(cleanTarget);
  const detected = detectOrgOrigin(record);

  if (targetCode && detected && detected.code) {
    return detected.code === targetCode;
  }

  if (detected && detected.name.toLowerCase() === cleanTarget.toLowerCase()) {
    return true;
  }

  const coreTarget = cleanTarget.toLowerCase().replace(/^(kabupaten|kota)\s+/i, '').trim();
  if (coreTarget && detected && detected.name.toLowerCase().includes(coreTarget)) {
    return true;
  }

  const cleanApp = `${record.asalDaerah || ''} ${record.asalKwarda || ''} ${record.kwarda || ''} ${record.qabilah || ''} ${record.qabilahPtma || ''} ${record.alamat || ''}`.toLowerCase();
  if (coreTarget && cleanApp.includes(coreTarget)) {
    return true;
  }

  return false;
}

export function getKwardaCode(asalKwardaOrQabilah?: any, qabilahParam?: string): string {
  if (typeof asalKwardaOrQabilah === 'object' && asalKwardaOrQabilah !== null) {
    return detectOrgOrigin(asalKwardaOrQabilah).code;
  }

  const strAsal = (asalKwardaOrQabilah || '').toString().trim();
  const strQab = (qabilahParam || '').toString().trim();

  if (strAsal && strAsal !== '-' && strAsal.toLowerCase() !== 'jawa tengah' && strAsal.toLowerCase() !== 'jateng') {
    const aCode = resolveSingleCode(strAsal);
    if (aCode) return aCode;
  }

  if (strQab && strQab !== '-') {
    const qCode = resolveSingleCode(strQab);
    if (qCode) return qCode;
  }

  if (strAsal) {
    const aCode = resolveSingleCode(strAsal);
    if (aCode) return aCode;
  }

  return '01';
}
