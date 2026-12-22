import type {
  AttendanceNotificationRecord,
  AttendanceRecapRow,
  AttendanceScanLog,
  MemberAttendanceHistoryItem,
  MemberQrRecord,
  QrCardStatus,
  User
} from '../types';
import { useAuthStore } from '../store/useAuthStore';

export interface MyDigitalCardResponse {
  status: QrCardStatus;
  isNewlyGenerated?: boolean;
  message: string;
  record: MemberQrRecord | null;
}

export interface ScanQrAttendanceResponse {
  ok: boolean;
  code:
    | 'SUCCESS'
    | 'INVALID_INPUT'
    | 'QR_NOT_FOUND'
    | 'QR_REVOKED'
    | 'MEMBER_INACTIVE'
    | 'INVALID_KTA'
    | 'EVENT_INACTIVE'
    | 'ALREADY_CHECKED_IN'
    | 'RATE_LIMITED'
    | 'FORBIDDEN';
  title: string;
  message: string;
  previousCheckInTime?: string;
  attendance?: any;
  accountMatched?: boolean;
  matchedVia?: 'USER_ID' | 'EMAIL' | 'KTA' | 'NONE';
  member?: {
    memberId: string;
    memberName: string;
    ktaNumber: string;
    membershipType: string;
    kwarda: string;
    qabilah: string;
  };
  event?: {
    eventId: string;
    eventName: string;
    eventDate: string;
    eventLocation: string;
  };
}

export interface AttendanceRecapResponse {
  eventId: string;
  stats: {
    totalRegistered: number;
    totalParticipants: number;
    totalPresent: number;
    totalAbsent: number;
    attendancePercentage: number;
  };
  rows: AttendanceRecapRow[];
}

const NOTIF_CACHE_KEY_PREFIX = 'hw_qr_attendance_notifications_';

let cachedSessionToken: string | null = null;
let cachedSessionUserKey: string | null = null;

function getCurrentAuthContext(): { user: User; authToken: string | null } | null {
  const state = useAuthStore.getState();
  if (!state.user) return null;
  return { user: state.user, authToken: state.token || null };
}

function getUserSessionKey(user: User): string {
  const rolesKey = Array.isArray(user.roles) ? user.roles.join(',') : '';
  return `${user.id || ''}::${user.email || ''}::${user.role || ''}::${user.activeRole || ''}::${rolesKey}`;
}

export function clearQrAttendanceSession(): void {
  cachedSessionToken = null;
  cachedSessionUserKey = null;
}

async function ensureSessionToken(forceRefresh = false): Promise<string> {
  const ctx = getCurrentAuthContext();
  if (!ctx) {
    throw new Error('Silakan login terlebih dahulu.');
  }
  const key = getUserSessionKey(ctx.user);
  if (!forceRefresh && cachedSessionToken && cachedSessionUserKey === key) {
    return cachedSessionToken;
  }

  const res = await fetch('/api/qr-attendance/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user: ctx.user,
      authToken: ctx.authToken
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.sessionToken) {
    throw new Error(data?.error || 'Gagal memverifikasi sesi keanggotaan.');
  }
  cachedSessionToken = String(data.sessionToken);
  cachedSessionUserKey = key;
  return cachedSessionToken;
}

async function authorizedFetch(url: string, init: RequestInit = {}, retryAuth = true): Promise<Response> {
  const token = await ensureSessionToken(false);
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 && retryAuth) {
    const freshToken = await ensureSessionToken(true);
    headers.set('Authorization', `Bearer ${freshToken}`);
    return fetch(url, { ...init, headers });
  }
  return res;
}

export function getCachedAttendanceNotifications(user?: User | null): AttendanceNotificationRecord[] {
  if (typeof window === 'undefined' || !user) return [];
  try {
    const key = `${NOTIF_CACHE_KEY_PREFIX}${String(user.id || user.email || '').replace(/[^a-zA-Z0-9]/g, '_')}`;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedAttendanceNotifications(user: User | null | undefined, items: AttendanceNotificationRecord[]): void {
  if (typeof window === 'undefined' || !user) return;
  try {
    const key = `${NOTIF_CACHE_KEY_PREFIX}${String(user.id || user.email || '').replace(/[^a-zA-Z0-9]/g, '_')}`;
    localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('qr_attendance_notifications_updated', { detail: { count: items.length } }));
  } catch {
    // ignore storage quota errors
  }
}

export const qrAttendanceService = {
  async getMyDigitalCard(profileOverride?: Partial<User>): Promise<MyDigitalCardResponse> {
    const ctx = getCurrentAuthContext();
    if (!ctx) {
      throw new Error('Silakan login terlebih dahulu.');
    }
    const mergedProfile = { ...ctx.user, ...(profileOverride || {}) };
    const res = await authorizedFetch('/api/qr-attendance/my-card', {
      method: 'POST',
      body: JSON.stringify({ profile: mergedProfile })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal memuat Kartu Anggota Digital.');
    }
    return data as MyDigitalCardResponse;
  },

  async getMyAttendanceHistory(forceRefresh = false): Promise<MemberAttendanceHistoryItem[]> {
    const res = await authorizedFetch(`/api/qr-attendance/my-history${forceRefresh ? '?refresh=1' : ''}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal memuat riwayat presensi.');
    }
    return Array.isArray(data?.items) ? data.items : [];
  },

  async getMyAttendanceNotifications(forceRefresh = false): Promise<AttendanceNotificationRecord[]> {
    const ctx = getCurrentAuthContext();
    if (!ctx) return [];
    const res = await authorizedFetch(`/api/qr-attendance/my-notifications${forceRefresh ? '?refresh=1' : ''}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return getCachedAttendanceNotifications(ctx.user);
    }
    const items = Array.isArray(data?.items) ? (data.items as AttendanceNotificationRecord[]) : [];
    saveCachedAttendanceNotifications(ctx.user, items);
    return items;
  },

  async markNotificationRead(notificationId: string): Promise<void> {
    const ctx = getCurrentAuthContext();
    await authorizedFetch(`/api/qr-attendance/my-notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST'
    });
    if (ctx) {
      const current = getCachedAttendanceNotifications(ctx.user).map((n) =>
        n.notificationId === notificationId ? { ...n, notificationStatus: 'read' as const } : n
      );
      saveCachedAttendanceNotifications(ctx.user, current);
    }
  },

  async scanEventQr(payload: {
    qrToken: string;
    eventId: string;
    event?: Record<string, unknown>;
    scannerDevice?: string;
  }): Promise<ScanQrAttendanceResponse> {
    const res = await authorizedFetch('/api/qr-attendance/scan', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = (await res.json().catch(() => ({}))) as ScanQrAttendanceResponse;
    if (res.status === 403 && !data?.code) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        title: 'AKSES DITOLAK',
        message: 'Fitur Scan Presensi QR hanya dapat digunakan oleh Admin / Panitia yang berwenang.'
      };
    }
    if (data?.ok) {
      window.dispatchEvent(new CustomEvent('qr_attendance_updated', { detail: { eventId: payload.eventId } }));
    }
    return data;
  },

  async directCheckInParticipant(payload: {
    eventId: string;
    event?: Record<string, unknown>;
    registrationId?: string;
    ktaNumber?: string;
    participant?: Record<string, unknown>;
    scannerDevice?: string;
  }): Promise<ScanQrAttendanceResponse> {
    const res = await authorizedFetch('/api/qr-attendance/admin/direct-checkin', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = (await res.json().catch(() => ({}))) as ScanQrAttendanceResponse;
    if (res.status === 403 && !data?.code) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        title: 'AKSES DITOLAK',
        message: 'Fitur Presensi Langsung hanya dapat digunakan oleh Admin / Panitia yang berwenang.'
      };
    }
    if (data?.ok) {
      window.dispatchEvent(new CustomEvent('qr_attendance_updated', { detail: { eventId: payload.eventId } }));
    }
    return data;
  },

  async directCheckInBulk(payload: {
    eventId?: string;
    event?: Record<string, unknown>;
    items: Array<{
      eventId: string;
      event?: Record<string, unknown>;
      registrationId?: string;
      ktaNumber?: string;
      participant?: Record<string, unknown>;
    }>;
  }): Promise<{
    ok: boolean;
    succeeded: number;
    alreadyCheckedIn: number;
    matchedAccounts: number;
    failed: number;
    results: Array<{
      registrationId: string;
      memberName: string;
      ok: boolean;
      code: string;
      accountMatched?: boolean;
      message: string;
    }>;
  }> {
    const res = await authorizedFetch('/api/qr-attendance/admin/direct-checkin-bulk', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal memproses presensi langsung massal.');
    }
    if (data?.succeeded > 0) {
      window.dispatchEvent(new CustomEvent('qr_attendance_updated', { detail: { eventId: payload.eventId || 'semua' } }));
    }
    return data;
  },

  async cancelCheckInParticipant(payload: {
    eventId: string;
    attendanceId?: string;
    memberId?: string;
    memberEmail?: string;
    memberName?: string;
    ktaNumber?: string;
    registrationId?: string;
    reason?: string;
  }): Promise<{ ok: boolean; message: string; removedCount?: number }> {
    const res = await authorizedFetch('/api/qr-attendance/admin/cancel-checkin', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || data?.message || 'Gagal membatalkan presensi peserta.');
    }
    window.dispatchEvent(new CustomEvent('qr_attendance_updated', { detail: { eventId: payload.eventId || 'semua' } }));
    return {
      ok: true,
      message: String(data.message || 'Presensi peserta berhasil dibatalkan.'),
      removedCount: Number(data.removedCount || 1)
    };
  },

  async getAdminAttendanceRecap(eventId: string, forceRefresh = false): Promise<AttendanceRecapResponse> {
    const qs = new URLSearchParams();
    if (eventId) qs.set('eventId', eventId);
    if (forceRefresh) qs.set('refresh', '1');
    const res = await authorizedFetch(`/api/qr-attendance/admin/recap?${qs.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal memuat rekap presensi.');
    }
    return data as AttendanceRecapResponse;
  },

  async getAdminMemberQrList(forceRefresh = false): Promise<{ items: MemberQrRecord[]; canManageStatus: boolean }> {
    const res = await authorizedFetch(`/api/qr-attendance/admin/qr-list${forceRefresh ? '?refresh=1' : ''}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal memuat daftar QR anggota.');
    }
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      canManageStatus: Boolean(data?.canManageStatus)
    };
  },

  async setMemberQrStatus(payload: {
    memberId: string;
    qrStatus?: 'AKTIF' | 'NONAKTIF';
    regenerateToken?: boolean;
  }): Promise<MemberQrRecord> {
    const res = await authorizedFetch('/api/qr-attendance/admin/qr-status', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.record) {
      throw new Error(data?.error || 'Gagal memperbarui status QR anggota.');
    }
    return data.record as MemberQrRecord;
  },

  async getAdminScanLogs(eventId?: string, forceRefresh = false): Promise<AttendanceScanLog[]> {
    const qs = new URLSearchParams();
    if (eventId && eventId !== 'semua') qs.set('eventId', eventId);
    if (forceRefresh) qs.set('refresh', '1');
    const res = await authorizedFetch(`/api/qr-attendance/admin/logs?${qs.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal memuat log presensi.');
    }
    return Array.isArray(data?.items) ? data.items : [];
  },

  async exportBackupState(): Promise<{
    memberQrs: MemberQrRecord[];
    attendances: any[];
    notifications: AttendanceNotificationRecord[];
    logs: AttendanceScanLog[];
    activityOwners: any[];
  }> {
    const res = await authorizedFetch('/api/qr-attendance/admin/backup');
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.state) {
      throw new Error(data?.error || 'Gagal mengambil backup QR Presensi.');
    }
    return {
      memberQrs: Array.isArray(data.state.memberQrs) ? data.state.memberQrs : [],
      attendances: Array.isArray(data.state.attendances) ? data.state.attendances : [],
      notifications: Array.isArray(data.state.notifications) ? data.state.notifications : [],
      logs: Array.isArray(data.state.logs) ? data.state.logs : [],
      activityOwners: Array.isArray(data.state.activityOwners) ? data.state.activityOwners : []
    };
  },

  async restoreBackupState(state: {
    memberQrs?: any[];
    attendances?: any[];
    notifications?: any[];
    logs?: any[];
    activityOwners?: any[];
  }): Promise<{ success: boolean; counts?: Record<string, number> }> {
    const res = await authorizedFetch('/api/qr-attendance/admin/restore', {
      method: 'POST',
      body: JSON.stringify({ state })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || 'Gagal merestore data QR Presensi.');
    }
    window.dispatchEvent(new CustomEvent('qr_attendance_updated', { detail: { eventId: 'semua' } }));
    return data;
  },

  async getActivityOwners(forceRefresh = false): Promise<Array<{
    eventId: string;
    ownerId: string;
    ownerEmail: string;
    ownerName: string;
    ownerOrgCode?: string;
    ownerOrgName?: string;
    createdAt: string;
  }>> {
    try {
      const ctx = getCurrentAuthContext();
      if (!ctx) return [];
      const res = await authorizedFetch(`/api/qr-attendance/activity-owners${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) return [];
      const data = await res.json().catch(() => ({}));
      return Array.isArray(data?.items) ? data.items : [];
    } catch {
      return [];
    }
  },

  async registerActivityOwner(payload: {
    eventId: string;
    ownerOrgCode?: string;
    ownerOrgName?: string;
  }): Promise<boolean> {
    try {
      const ctx = getCurrentAuthContext();
      if (!ctx) return false;
      const res = await authorizedFetch('/api/qr-attendance/activity-owner', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async removeActivityOwner(eventId: string): Promise<void> {
    try {
      const ctx = getCurrentAuthContext();
      if (!ctx || !eventId) return;
      await authorizedFetch(`/api/qr-attendance/activity-owner/${encodeURIComponent(eventId)}`, {
        method: 'DELETE'
      });
    } catch {
      // Non-fatal cleanup
    }
  }
};
