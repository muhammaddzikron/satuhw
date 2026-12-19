export type TravelPermitStatus =
  | 'pending'
  | 'approved'
  | 'out'
  | 'returned'
  | 'rejected'
  | 'cancelled';

export type TravelApprovalStatus = 'pending' | 'approved' | 'rejected';

export type EffectiveTravelStatus =
  | 'pending'
  | 'approved'
  | 'out'
  | 'late'
  | 'returned'
  | 'rejected'
  | 'cancelled';

export type TravelOfficerRole =
  | 'superadmin'
  | 'admin'
  | 'diklat'
  | 'admin_pandu'
  | 'pelatih'
  | 'asisten_pelatih';

export type TravelAuditAction =
  | 'created'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'departure_confirmed'
  | 'return_confirmed'
  | 'follow_up_noted'
  | 'admin_corrected';

export interface TravelPermitAuditEntry {
  action: TravelAuditAction;
  actor_id: string;
  actor_name: string;
  actor_role: TravelOfficerRole;
  timestamp: string;
  reason?: string;
  summary?: string;
}

export interface TravelPermitRecord {
  id: string;
  training_program_id: string;
  training_program_name: string;
  training_jenjang?: string;
  participant_id: string;
  participant_app_id?: string;
  participant_name_snapshot: string;
  participant_registration_no?: string;
  participant_origin?: string;
  participant_phone?: string;
  travel_date: string; // YYYY-MM-DD (Asia/Jakarta)
  destination: string;
  reason: string;
  departure_time: string; // ISO WIB planned departure
  estimated_return_time: string; // ISO WIB estimated return
  actual_departure_time: string | null;
  actual_return_time: string | null;
  total_duration_minutes: number | null;
  status: TravelPermitStatus;
  approval_status: TravelApprovalStatus;
  approved_by: string | null;
  approved_by_name?: string | null;
  approved_at: string | null;
  departure_confirmed_by: string | null;
  departure_confirmed_by_name?: string | null;
  return_confirmed_by: string | null;
  return_confirmed_by_name?: string | null;
  return_confirmed_at: string | null;
  notes: string;
  follow_up_note?: string;
  rejection_or_cancel_reason?: string;
  created_by: string;
  created_by_name?: string;
  created_by_role?: TravelOfficerRole;
  created_at: string;
  updated_at: string;
  audit_log: TravelPermitAuditEntry[];
}

export interface TravelParticipantOption {
  participantId: string;
  appId: string;
  nama: string;
  registrationNo: string;
  origin: string;
  trainingProgramId: string;
  trainingProgramName: string;
  trainingJenjang: string;
  phone: string;
  photo?: string;
  rawApp: any;
}

export interface TravelBookSummaryStats {
  total: number;
  outNow: number; // includes currently out + late (all outside zone)
  returned: number;
  lateNow: number; // currently out AND past estimated return
  pending: number;
  approvedWaitingExit: number;
  cancelledOrRejected: number;
}

export const TRAVEL_BOOK_TIMEZONE = 'Asia/Jakarta';
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * Converts epoch ms into WIB (UTC+7) wall-clock components without relying on host TZ.
 */
const toWibParts = (ms: number) => {
  const shifted = new Date(ms + WIB_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
};

export const getTodayWibDate = (nowMs: number = Date.now()): string => {
  const p = toWibParts(nowMs);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
};

export const getCurrentWibTimeHHmm = (nowMs: number = Date.now()): string => {
  const p = toWibParts(nowMs);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
};

export const getCurrentWibIso = (nowMs: number = Date.now()): string => {
  const p = toWibParts(nowMs);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}+07:00`;
};

export const combineWibDateAndTime = (dateStr: string, timeHHmm: string): string => {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '').trim())
    ? String(dateStr).trim()
    : getTodayWibDate();
  const cleanTime = String(timeHHmm || '').trim();
  const match = cleanTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  const hh = match ? pad2(Math.min(23, Math.max(0, Number(match[1])))) : '00';
  const mm = match ? pad2(Math.min(59, Math.max(0, Number(match[2])))) : '00';
  const ss = match && match[3] ? pad2(Math.min(59, Math.max(0, Number(match[3])))) : '00';
  return `${safeDate}T${hh}:${mm}:${ss}+07:00`;
};

export const parseIsoTimestampMs = (iso?: string | null): number | null => {
  if (!iso || typeof iso !== 'string') return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;
  // If string looks like YYYY-MM-DDTHH:mm without timezone, treat as WIB (+07:00)
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? `${trimmed}+07:00`
    : trimmed;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
};

export const extractWibDatePart = (iso?: string | null): string => {
  const ms = parseIsoTimestampMs(iso);
  if (ms === null) return '';
  return getTodayWibDate(ms);
};

export const extractWibTimePart = (iso?: string | null): string => {
  const ms = parseIsoTimestampMs(iso);
  if (ms === null) return '';
  return getCurrentWibTimeHHmm(ms);
};

export const formatWibDate = (dateOrIso?: string | null): string => {
  if (!dateOrIso) return '-';
  const str = String(dateOrIso).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
    return dt.toLocaleDateString('id-ID', {
      timeZone: TRAVEL_BOOK_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const ms = parseIsoTimestampMs(str);
  if (ms === null) return str;
  return new Date(ms).toLocaleDateString('id-ID', {
    timeZone: TRAVEL_BOOK_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const formatWibTime = (iso?: string | null): string => {
  const ms = parseIsoTimestampMs(iso);
  if (ms === null) return '-';
  const p = toWibParts(ms);
  return `${pad2(p.hour)}:${pad2(p.minute)} WIB`;
};

export const formatWibDateTime = (iso?: string | null): string => {
  const ms = parseIsoTimestampMs(iso);
  if (ms === null) return '-';
  const datePart = formatWibDate(iso);
  const p = toWibParts(ms);
  return `${datePart}, ${pad2(p.hour)}:${pad2(p.minute)} WIB`;
};

export const formatDurationIndonesian = (totalMinutes?: number | null): string => {
  if (totalMinutes === null || totalMinutes === undefined || !Number.isFinite(totalMinutes)) {
    return '-';
  }
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) {
    return `${safe} menit`;
  }
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (mins === 0) {
    return `${hours} jam`;
  }
  return `${hours} jam ${mins} menit`;
};

export const computeDurationMinutes = (
  startIso?: string | null,
  endIso?: string | null
): number | null => {
  const startMs = parseIsoTimestampMs(startIso);
  const endMs = parseIsoTimestampMs(endIso);
  if (startMs === null || endMs === null) return null;
  return Math.max(0, Math.round((endMs - startMs) / 60000));
};

export const isPermitActive = (permit: Pick<TravelPermitRecord, 'status'>): boolean => {
  return (
    permit.status === 'pending' ||
    permit.status === 'approved' ||
    permit.status === 'out'
  );
};

export const isPermitLate = (
  permit: Pick<TravelPermitRecord, 'status' | 'estimated_return_time'>,
  nowMs: number = Date.now()
): boolean => {
  if (permit.status !== 'out') return false;
  const estMs = parseIsoTimestampMs(permit.estimated_return_time);
  if (estMs === null) return false;
  return nowMs > estMs;
};

export const getLateMinutes = (
  permit: Pick<TravelPermitRecord, 'status' | 'estimated_return_time' | 'actual_return_time'>,
  nowMs: number = Date.now()
): number => {
  const estMs = parseIsoTimestampMs(permit.estimated_return_time);
  if (estMs === null) return 0;
  if (permit.status === 'returned') {
    const retMs = parseIsoTimestampMs(permit.actual_return_time);
    if (retMs === null || retMs <= estMs) return 0;
    return Math.round((retMs - estMs) / 60000);
  }
  if (permit.status === 'out' && nowMs > estMs) {
    return Math.max(1, Math.round((nowMs - estMs) / 60000));
  }
  return 0;
};

export const getLiveElapsedMinutes = (
  permit: Pick<TravelPermitRecord, 'status' | 'actual_departure_time' | 'departure_time' | 'total_duration_minutes' | 'actual_return_time'>,
  nowMs: number = Date.now()
): number | null => {
  if (permit.status === 'returned') {
    if (typeof permit.total_duration_minutes === 'number') {
      return permit.total_duration_minutes;
    }
    return computeDurationMinutes(
      permit.actual_departure_time || permit.departure_time,
      permit.actual_return_time
    );
  }
  if (permit.status === 'out') {
    const startMs = parseIsoTimestampMs(permit.actual_departure_time || permit.departure_time);
    if (startMs === null) return null;
    return Math.max(0, Math.round((nowMs - startMs) / 60000));
  }
  return null;
};

/**
 * Positive = returned late by N minutes; negative = returned earlier by |N| minutes; 0 = exact.
 */
export const getReturnVarianceMinutes = (
  permit: Pick<TravelPermitRecord, 'estimated_return_time' | 'actual_return_time'>
): number | null => {
  const estMs = parseIsoTimestampMs(permit.estimated_return_time);
  const retMs = parseIsoTimestampMs(permit.actual_return_time);
  if (estMs === null || retMs === null) return null;
  return Math.round((retMs - estMs) / 60000);
};

export const getEffectiveTravelStatus = (
  permit: Pick<TravelPermitRecord, 'status' | 'estimated_return_time'>,
  nowMs: number = Date.now()
): EffectiveTravelStatus => {
  if (permit.status === 'out' && isPermitLate(permit, nowMs)) {
    return 'late';
  }
  return permit.status;
};

export const getTravelStatusMeta = (
  effectiveStatus: EffectiveTravelStatus
): {
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
} => {
  switch (effectiveStatus) {
    case 'returned':
      return {
        label: 'Sudah Kembali',
        shortLabel: 'Kembali',
        badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        dotClass: 'bg-emerald-600',
      };
    case 'out':
      return {
        label: 'Sedang Bepergian',
        shortLabel: 'Di Luar Zona',
        badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
        dotClass: 'bg-blue-600',
      };
    case 'late':
      return {
        label: 'Terlambat Kembali',
        shortLabel: 'Terlambat',
        badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
        dotClass: 'bg-rose-600',
      };
    case 'approved':
      return {
        label: 'Disetujui (Belum Keluar)',
        shortLabel: 'Disetujui',
        badgeClass: 'bg-teal-50 text-teal-700 border border-teal-200',
        dotClass: 'bg-teal-600',
      };
    case 'pending':
      return {
        label: 'Menunggu Persetujuan',
        shortLabel: 'Menunggu',
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
        dotClass: 'bg-amber-500',
      };
    case 'rejected':
      return {
        label: 'Ditolak',
        shortLabel: 'Ditolak',
        badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200',
        dotClass: 'bg-slate-500',
      };
    case 'cancelled':
    default:
      return {
        label: 'Dibatalkan',
        shortLabel: 'Dibatalkan',
        badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200',
        dotClass: 'bg-slate-400',
      };
  }
};

export const computeTravelBookSummary = (
  permits: TravelPermitRecord[],
  nowMs: number = Date.now()
): TravelBookSummaryStats => {
  let outNow = 0;
  let returned = 0;
  let lateNow = 0;
  let pending = 0;
  let approvedWaitingExit = 0;
  let cancelledOrRejected = 0;

  for (const p of permits) {
    const eff = getEffectiveTravelStatus(p, nowMs);
    if (eff === 'late') {
      outNow += 1;
      lateNow += 1;
    } else if (eff === 'out') {
      outNow += 1;
    } else if (eff === 'returned') {
      returned += 1;
    } else if (eff === 'pending') {
      pending += 1;
    } else if (eff === 'approved') {
      approvedWaitingExit += 1;
    } else {
      cancelledOrRejected += 1;
    }
  }

  return {
    total: permits.length,
    outNow,
    returned,
    lateNow,
    pending,
    approvedWaitingExit,
    cancelledOrRejected,
  };
};

export const normalizeIndonesianPhoneToWa = (phone?: string | null): string => {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
};

export const buildTravelBookWhatsAppUrl = (
  phone?: string | null,
  participantName?: string,
  programName?: string
): string | null => {
  const wa = normalizeIndonesianPhoneToWa(phone);
  if (!wa || wa.length < 9) return null;
  const text = `Assalamu'alaikum ${participantName || 'Peserta'}, kami dari Panitia/Pelatih ${programName || 'Pelatihan HW Jawa Tengah'} mengonfirmasi status kepulangan Anda ke zona pelatihan sesuai Buku Bepergian Peserta. Mohon konfirmasinya. Terima kasih.`;
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
};
