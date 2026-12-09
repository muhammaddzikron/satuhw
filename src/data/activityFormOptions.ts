import { KWARDA_QABILAH_JATENG } from './kwardaList';

export const ACTIVITY_UNSUR_OPTIONS = [
  'Kwarwil HW Jateng',
  'DSW HW Jateng',
  'Kwarda HW',
  'Qabilah PTMA',
  'Luar Jawa Tengah'
] as const;

export const ACTIVITY_JABATAN_OPTIONS = [
  'Ketua',
  'Wakil Ketua',
  'Sekretaris',
  'Wakil Sekretaris',
  'Bendahara',
  'Wakil Bendahara',
  'Anggota'
] as const;

export const ACTIVITY_KATEGORI_UNDANGAN_OPTIONS = [
  'Tidak Ada / Umum',
  'Panitia',
  'Pendamping',
  'Peserta',
  'Pelatih Nasional HW Jateng',
  'Pandu Senior',
  'Alumni Jati 2 HW Jateng di Klaten'
] as const;

export const ACTIVITY_KWARDA_OPTIONS: string[] = KWARDA_QABILAH_JATENG.slice(0, 35).map((item) => item.name);
export const ACTIVITY_QABILAH_PTMA_OPTIONS: string[] = KWARDA_QABILAH_JATENG.slice(35).map((item) => item.name);

/**
 * Ensures an existing value is always present in a dropdown's option list
 * so editing legacy/custom values never blanks out the select box.
 */
export function withCurrentOption(options: readonly string[], current?: string | null): string[] {
  const clean = String(current || '').trim();
  if (!clean) return [...options];
  const exists = options.some((opt) => opt.toLowerCase() === clean.toLowerCase());
  return exists ? [...options] : [clean, ...options];
}

/**
 * Normalizes an existing activity participant's unsur/utusan/qabilahPtma
 * into clean dropdown-compatible values.
 */
export function normalizeActivityParticipantOrigin(participant: any): {
  unsur: string;
  utusan: string;
  qabilahPtma: string;
} {
  const rawUnsur = String(participant?.unsur || '').trim();
  const rawUtusan = String(participant?.utusan || participant?.asalKwarda || '').trim();
  const rawPtma = String(participant?.qabilahPtma || '').trim();

  if (rawUnsur === 'Kwarda HW') {
    const matchedKwarda =
      ACTIVITY_KWARDA_OPTIONS.find((k) => k.toLowerCase() === rawUtusan.toLowerCase()) ||
      ACTIVITY_KWARDA_OPTIONS.find(
        (k) => rawUtusan && (k.toLowerCase().includes(rawUtusan.toLowerCase()) || rawUtusan.toLowerCase().includes(k.replace(/^Kwarda HW\s+/i, '').toLowerCase()))
      );
    return {
      unsur: 'Kwarda HW',
      utusan: matchedKwarda || rawUtusan || ACTIVITY_KWARDA_OPTIONS[0],
      qabilahPtma: rawPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0] || ''
    };
  }

  if (rawUnsur === 'Qabilah PTMA') {
    const candidatePtma = rawPtma || rawUtusan;
    const matchedPtma =
      ACTIVITY_QABILAH_PTMA_OPTIONS.find((q) => q.toLowerCase() === candidatePtma.toLowerCase()) ||
      ACTIVITY_QABILAH_PTMA_OPTIONS.find(
        (q) => candidatePtma && (q.toLowerCase().includes(candidatePtma.toLowerCase()) || candidatePtma.toLowerCase().includes(q.toLowerCase()))
      );
    return {
      unsur: 'Qabilah PTMA',
      utusan: rawUtusan || ACTIVITY_KWARDA_OPTIONS[0],
      qabilahPtma: matchedPtma || candidatePtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0] || ''
    };
  }

  if (rawUnsur) {
    return {
      unsur: rawUnsur,
      utusan: rawUtusan || rawUnsur,
      qabilahPtma: rawPtma || ACTIVITY_QABILAH_PTMA_OPTIONS[0] || ''
    };
  }

  // Fallback inference from asalKwarda/utusan
  const probe = (rawUtusan || rawPtma).toLowerCase();
  if (probe) {
    const matchedPtma = ACTIVITY_QABILAH_PTMA_OPTIONS.find(
      (q) => q.toLowerCase() === probe || q.toLowerCase().includes(probe) || probe.includes(q.toLowerCase())
    );
    if (matchedPtma) {
      return {
        unsur: 'Qabilah PTMA',
        utusan: ACTIVITY_KWARDA_OPTIONS[0],
        qabilahPtma: matchedPtma
      };
    }
    const matchedKwarda = ACTIVITY_KWARDA_OPTIONS.find(
      (k) => k.toLowerCase() === probe || k.toLowerCase().includes(probe) || probe.includes(k.replace(/^Kwarda HW\s+/i, '').toLowerCase())
    );
    if (matchedKwarda) {
      return {
        unsur: 'Kwarda HW',
        utusan: matchedKwarda,
        qabilahPtma: ACTIVITY_QABILAH_PTMA_OPTIONS[0] || ''
      };
    }
    if (probe.includes('dsw')) {
      return { unsur: 'DSW HW Jateng', utusan: 'DSW HW Jateng', qabilahPtma: ACTIVITY_QABILAH_PTMA_OPTIONS[0] || '' };
    }
    if (probe.includes('kwarwil')) {
      return { unsur: 'Kwarwil HW Jateng', utusan: 'Kwarwil HW Jateng', qabilahPtma: ACTIVITY_QABILAH_PTMA_OPTIONS[0] || '' };
    }
  }

  return {
    unsur: 'Kwarwil HW Jateng',
    utusan: ACTIVITY_KWARDA_OPTIONS[0],
    qabilahPtma: ACTIVITY_QABILAH_PTMA_OPTIONS[0] || ''
  };
}

/**
 * Maps a registered member object from the members list into
 * Activity Registration form fields.
 */
export function mapMemberToActivityFormFields(member: any): {
  userId: string;
  namaLengkap: string;
  noKta: string;
  noHp: string;
  email: string;
  unsur: string;
  utusan: string;
  qabilahPtma: string;
  jabatan: string;
  kategoriUndangan: string;
} {
  const namaLengkap = String(member?.namaLengkap || member?.nama || '').trim();
  const noKta = String(member?.noKta || member?.nomorKta || member?.nbm || '').trim();
  const noHp = String(member?.noHp || member?.noWa || member?.telepon || '').trim();
  const email = String(member?.email || '').trim();

  const originProbe = String(member?.asalKwarda || member?.qabilah || member?.utusan || '').trim();
  const originLower = originProbe.toLowerCase();

  let unsur = 'Kwarda HW';
  let utusan = ACTIVITY_KWARDA_OPTIONS[0];
  let qabilahPtma = ACTIVITY_QABILAH_PTMA_OPTIONS[0] || '';

  if (originLower.includes('kwarwil')) {
    unsur = 'Kwarwil HW Jateng';
    utusan = 'Kwarwil HW Jateng';
  } else if (originLower.includes('dsw') || originLower.includes('dewan sugl')) {
    unsur = 'DSW HW Jateng';
    utusan = 'DSW HW Jateng';
  } else {
    const matchedPtma = originProbe
      ? ACTIVITY_QABILAH_PTMA_OPTIONS.find(
          (q) =>
            q.toLowerCase() === originLower ||
            q.toLowerCase().includes(originLower) ||
            originLower.includes(q.toLowerCase())
        )
      : undefined;

    if (matchedPtma) {
      unsur = 'Qabilah PTMA';
      qabilahPtma = matchedPtma;
    } else {
      const cleanedProbe = originLower
        .replace(/^kwarda\s+hw\s+/i, '')
        .replace(/^kabupaten\s+/i, 'kab. ')
        .replace(/^kab\.\s*/i, '')
        .replace(/^kota\s+/i, '')
        .trim();

      const matchedKwarda = originProbe
        ? ACTIVITY_KWARDA_OPTIONS.find((k) => {
            const kl = k.toLowerCase();
            return (
              kl === originLower ||
              kl.includes(originLower) ||
              (cleanedProbe && kl.includes(cleanedProbe))
            );
          })
        : undefined;

      if (matchedKwarda) {
        unsur = 'Kwarda HW';
        utusan = matchedKwarda;
      } else if (originProbe) {
        unsur = 'Kwarda HW';
        utusan = originProbe;
      } else {
        unsur = 'Kwarwil HW Jateng';
        utusan = 'Kwarwil HW Jateng';
      }
    }
  }

  const rawJabatan = String(member?.jabatan || '').trim();
  const matchedJabatan =
    ACTIVITY_JABATAN_OPTIONS.find((j) => j.toLowerCase() === rawJabatan.toLowerCase()) || 'Anggota';

  return {
    userId: String(member?.id || member?.uid || '').trim(),
    namaLengkap,
    noKta,
    noHp,
    email,
    unsur,
    utusan,
    qabilahPtma,
    jabatan: matchedJabatan,
    kategoriUndangan: 'Peserta'
  };
}
