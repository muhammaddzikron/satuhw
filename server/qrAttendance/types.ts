export type QrCardStatus = 'AKTIF' | 'BELUM_AKTIF' | 'NONAKTIF';

export type AttendanceStatusType = 'HADIR' | 'BELUM_HADIR' | 'IZIN';

export interface MemberQrRecord {
  memberId: string;
  memberEmail: string;
  memberName: string;
  ktaNumber: string;
  qrToken: string;
  qrStatus: QrCardStatus;
  membershipType: string;
  kwarda: string;
  qabilah: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventAttendanceRecord {
  attendanceId: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  memberId: string;
  memberEmail: string;
  memberName: string;
  ktaNumber: string;
  membershipType: string;
  kwarda: string;
  qabilah: string;
  attendanceStatus: AttendanceStatusType;
  checkInTime: string;
  scannerAdminId: string;
  scannerAdminName: string;
  scannerDevice: string;
  createdAt: string;
}

export interface AttendanceNotificationRecord {
  notificationId: string;
  memberId: string;
  memberEmail: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  checkInTime: string;
  title: string;
  message: string;
  notificationStatus: 'unread' | 'read';
  createdAt: string;
}

export interface AttendanceScanLog {
  logId: string;
  eventId: string;
  eventName: string;
  memberId: string;
  memberName: string;
  ktaNumber: string;
  qrToken: string;
  action: 'SCAN_CHECKIN' | 'DIRECT_CHECKIN' | 'CANCEL_CHECKIN' | 'QR_GENERATED' | 'QR_ACTIVATED' | 'QR_DEACTIVATED' | 'QR_REGENERATED';
  result: 'SUCCESS' | 'REJECTED';
  reason: string;
  scannerAdminId: string;
  scannerAdminName: string;
  scannerDevice: string;
  createdAt: string;
}

export interface CancelledAttendanceTombstone {
  attendanceId?: string;
  eventId: string;
  memberId: string;
  memberEmail?: string;
  ktaKey?: string;
  cancelledAt: string;
}

export interface ActivityOwnerRecord {
  eventId: string;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  ownerOrgCode?: string;
  ownerOrgName?: string;
  createdAt: string;
}

export interface QrAttendanceStateFile {
  memberQrs: MemberQrRecord[];
  attendances: EventAttendanceRecord[];
  notifications: AttendanceNotificationRecord[];
  logs: AttendanceScanLog[];
  cancelledAttendances?: CancelledAttendanceTombstone[];
  activityOwners?: ActivityOwnerRecord[];
}

export interface ScanValidationResponse {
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
  attendance?: EventAttendanceRecord;
  previousCheckInTime?: string;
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
