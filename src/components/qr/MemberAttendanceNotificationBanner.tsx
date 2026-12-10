import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, X } from 'lucide-react';
import type { AttendanceNotificationRecord, User } from '../../types';
import { qrAttendanceService } from '../../services/qrAttendanceService';

interface MemberAttendanceNotificationBannerProps {
  user: User | null;
}

export const MemberAttendanceNotificationBanner: React.FC<MemberAttendanceNotificationBannerProps> = ({ user }) => {
  const [unreadItems, setUnreadItems] = useState<AttendanceNotificationRecord[]>([]);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const items = await qrAttendanceService.getMyAttendanceNotifications(false);
      setUnreadItems(items.filter((n) => n.notificationStatus === 'unread'));
    } catch {
      // ignore background error
    }
  };

  useEffect(() => {
    if (!user) {
      setUnreadItems([]);
      return;
    }
    void loadNotifications();
    const onUpdated = () => void loadNotifications();
    window.addEventListener('qr_attendance_updated', onUpdated);
    window.addEventListener('qr_attendance_notifications_updated', onUpdated);
    return () => {
      window.removeEventListener('qr_attendance_updated', onUpdated);
      window.removeEventListener('qr_attendance_notifications_updated', onUpdated);
    };
  }, [user?.id, user?.email]);

  if (!user || unreadItems.length === 0) return null;

  const latest = unreadItems[0];

  const handleDismiss = async () => {
    setUnreadItems((prev) => prev.filter((item) => item.notificationId !== latest.notificationId));
    try {
      await qrAttendanceService.markNotificationRead(latest.notificationId);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative rounded-2xl bg-white/15 backdrop-blur-md border border-emerald-300/40 p-3.5 sm:p-4 flex items-start justify-between gap-3 text-white">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-emerald-400/25 border border-emerald-200/40 flex items-center justify-center shrink-0 mt-0.5">
          <CheckCircle2 size={18} className="text-emerald-200" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs sm:text-sm font-extrabold text-white leading-snug">
            {latest.title}
          </p>
          <p className="text-[11px] sm:text-xs text-emerald-100/95 leading-relaxed">
            {latest.message}
          </p>
          <Link
            to="/profile#riwayat-presensi"
            onClick={() => void handleDismiss()}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 pt-1 transition-colors"
          >
            <span>Lihat Riwayat Presensi</span>
            <ChevronRight size={13} />
          </Link>
        </div>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-100 transition-colors cursor-pointer shrink-0"
        aria-label="Tandai sudah dibaca"
        title="Tandai sudah dibaca"
      >
        <X size={14} />
      </button>
    </div>
  );
};
