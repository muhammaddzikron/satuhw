export interface RoleUpgradeRequirementConfig {
  id: string;
  label: string;
  shortLabel: string;
  requirementLabel: string;
  inputLabel: string;
  inputPlaceholder: string;
  defaultFee: string;
  description: string;
  isTrainingFreeEligible: boolean;
}

export const KTA_REGISTRATION_URL = 'https://kta.hwjateng.org';
export const DEFAULT_MEDKOM_WA = '6289688754000';

export const ROLE_UPGRADE_CONFIGS: Record<string, RoleUpgradeRequirementConfig> = {
  jati1: {
    id: 'jati1',
    label: 'Jaya Melati 1 (Jati 1)',
    shortLabel: 'Jaya Melati 1',
    requirementLabel: 'Lampirkan Link Drive Sertifikat Jaya Melati 1',
    inputLabel: 'Link Drive Sertifikat Jaya Melati 1',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 50.000',
    description: 'Akses penuh materi & modul tingkat Jaya Melati 1.',
    isTrainingFreeEligible: true,
  },
  jati2: {
    id: 'jati2',
    label: 'Jaya Melati 2 (Jati 2)',
    shortLabel: 'Jaya Melati 2',
    requirementLabel: 'Lampirkan Link Drive Sertifikat Jaya Melati 2',
    inputLabel: 'Link Drive Sertifikat Jaya Melati 2',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 50.000',
    description: 'Akses penuh materi & modul tingkat Jaya Melati 2.',
    isTrainingFreeEligible: true,
  },
  jari1: {
    id: 'jari1',
    label: 'Jaya Matahari 1 (Jari 1)',
    shortLabel: 'Jaya Matahari 1',
    requirementLabel: 'Lampirkan Link Drive Sertifikat Jaya Matahari 1',
    inputLabel: 'Link Drive Sertifikat Jaya Matahari 1',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 50.000',
    description: 'Akses penuh materi & modul pelatih tingkat Jaya Matahari 1.',
    isTrainingFreeEligible: true,
  },
  jari2: {
    id: 'jari2',
    label: 'Jaya Matahari 2 (Jari 2)',
    shortLabel: 'Jaya Matahari 2',
    requirementLabel: 'Lampirkan Link Drive Sertifikat Jaya Matahari 2',
    inputLabel: 'Link Drive Sertifikat Jaya Matahari 2',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 50.000',
    description: 'Akses penuh materi & modul pelatih tingkat Jaya Matahari 2.',
    isTrainingFreeEligible: true,
  },
  jawi: {
    id: 'jawi',
    label: 'Jaya Pertiwi (Jawi)',
    shortLabel: 'Jaya Pertiwi',
    requirementLabel: 'Lampirkan Link Drive Sertifikat Jaya Pertiwi',
    inputLabel: 'Link Drive Sertifikat Jaya Pertiwi',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 50.000',
    description: 'Akses penuh materi & modul tingkat Jaya Pertiwi.',
    isTrainingFreeEligible: true,
  },
  sugli: {
    id: 'sugli',
    label: 'Dewan Sugli',
    shortLabel: 'Dewan Sugli',
    requirementLabel: 'Lampirkan Link Drive SK Dewan Sugli',
    inputLabel: 'Link Drive SK Dewan Sugli',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 0',
    description: 'Akses koordinasi dan materi Dewan Sugli.',
    isTrainingFreeEligible: false,
  },
  kwarda: {
    id: 'kwarda',
    label: 'Kwarda / Qabilah PTMA',
    shortLabel: 'Kwarda / Qabilah PTMA',
    requirementLabel: 'Lampirkan Link Drive SK Kwarda/ Qabilah PTMA',
    inputLabel: 'Link Drive SK Kwarda / Qabilah PTMA',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 0',
    description: 'Akses pengelolaan data & materi tingkat Kwarda / Qabilah PTMA.',
    isTrainingFreeEligible: false,
  },
  ptma: {
    id: 'ptma',
    label: 'Kwarda / Qabilah PTMA',
    shortLabel: 'Kwarda / Qabilah PTMA',
    requirementLabel: 'Lampirkan Link Drive SK Kwarda/ Qabilah PTMA',
    inputLabel: 'Link Drive SK Kwarda / Qabilah PTMA',
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: 'Rp 0',
    description: 'Akses pengelolaan data & materi tingkat Kwarda / Qabilah PTMA.',
    isTrainingFreeEligible: false,
  },
};

export function getRoleUpgradeConfig(roleId: string, customLabel?: string, customFee?: string): RoleUpgradeRequirementConfig {
  const key = String(roleId || '').trim().toLowerCase();
  const base = ROLE_UPGRADE_CONFIGS[key];
  if (base) {
    return {
      ...base,
      label: customLabel || base.label,
      defaultFee: customFee || base.defaultFee,
    };
  }
  const fallbackLabel = customLabel || roleId;
  return {
    id: key,
    label: fallbackLabel,
    shortLabel: fallbackLabel,
    requirementLabel: `Lampirkan Link Drive Sertifikat / SK ${fallbackLabel}`,
    inputLabel: `Link Drive Sertifikat / SK ${fallbackLabel}`,
    inputPlaceholder: 'https://drive.google.com/file/d/...',
    defaultFee: customFee || 'Rp 50.000',
    description: `Akses hak peran ${fallbackLabel}.`,
    isTrainingFreeEligible: true,
  };
}

export function isValidSafeExternalUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeWhatsAppPhone(phone?: string): string {
  const digits = String(phone || DEFAULT_MEDKOM_WA).replace(/[^0-9]/g, '');
  if (!digits) return DEFAULT_MEDKOM_WA;
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

export function buildMedkomUpgradeWaUrl(params: {
  waNumber?: string;
  roleLabel: string;
  fee: string;
  namaLengkap: string;
  email: string;
  asalKwarda?: string;
  noKta: string;
  documentLabel: string;
  documentUrl: string;
}): string {
  const normalizedPhone = normalizeWhatsAppPhone(params.waNumber);
  const lines = [
    `Assalamu'alaikum Medkom HW Jateng,`,
    `Saya telah mengajukan Upgrade Hak Akses Role pada aplikasi SATU HW:`,
    ``,
    `• Nama: ${params.namaLengkap || '-'}`,
    `• Email: ${params.email || '-'}`,
    params.asalKwarda ? `• Asal Kwarda/PTMA: ${params.asalKwarda}` : '',
    `• Role Diajukan: ${params.roleLabel}`,
    `• Biaya Upgrade: ${params.fee} (Bagi Peserta Pelatihan di Jawa Tengah dan telah Lulus biaya Free)`,
    `• Nomor KTA HW: ${params.noKta}`,
    `• ${params.documentLabel}: ${params.documentUrl}`,
    ``,
    `Mohon verifikasi dan persetujuan dari Admin / Super Admin. Terima kasih.`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}
