import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin, QrCode, RefreshCw } from 'lucide-react';
import type { AttendanceNotificationRecord, MemberAttendanceHistoryItem, User } from '../../types';
import { qrAttendanceService } from '../../services/qrAttendanceService';

interface MemberAttendanceHistorySectionProps {
  user: User | null;
}

function formatWibDateTime(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta'
    }).format(d) + ' WIB'
  );
}

export const MemberAttendanceHistorySection: React.FC<MemberAttendanceHistorySectionProps> = ({ user }) => {
  const [history, setHistory] = useState<MemberAttendanceHistoryItem[]>([]);
  const [notifications, setNotifications] = useState<AttendanceNotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async (forceRefresh = false) => {
    if (!user) return;
    setLoading(true);
    try {
      const [hist, notifs] = await Promise.all([
        qrAttendanceService.getMyAttendanceHistory(forceRefresh),
        qrAttendanceService.getMyAttendanceNotifications(forceRefresh)
      ]);
      setHistory(hist);
      setNotifications(notifs);
    } catch {
      // Keep previous list on transient network issue
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(false);
    const onUpdated = () => void loadData(true);
    window.addEventListener('qr_attendance_updated', onUpdated);
    return () => {
      window.removeEventListener('qr_attendance_updated', onUpdated);
    };
  }, [user?.id, user?.email]);

  if (!user) return null;

  const latestUnread = notifications.find((n) => n.notificationStatus === 'unread') || notifications[0];

  return (
    <div id="riwayat-presensi" className="bg-white rounded-3xl shadow-xs border border-slate-200/80 overflow-hidden">
      <div className="p-5 bg-gradient-to-r from-emerald-50 via-teal-50/60 to-sky-50/50 border-b border-slate-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <QrCode size={18} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-display font-black text-slate-900">Riwayat Presensi Kegiatan</h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Catatan kehadiran resmi Anda melalui pemindaian QR Code HW Jawa Tengah
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          title="Muat ulang riwayat presensi"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Sinkron</span>
        </button>
      </div>

      {/* Latest attendance confirmation highlight for this member */}
      {latestUnread && (
        <div className="px-5 pt-4">
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-black text-emerald-950">{latestUnread.title}</p>
              <p className="text-[11px] text-emerald-800 leading-relaxed">{latestUnread.message}</p>
            </div>
          </div>
        </div>
      )}

      <div className="p-5">
        {loading && history.length === 0 ? (
          <div className="py-8 text-center text-xs font-bold text-slate-400">
            Memuat riwayat presensi kegiatan...
          </div>
        ) : history.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 space-y-1.5">
            <QrCode size={28} className="mx-auto text-slate-300" />
            <p className="text-xs font-bold text-slate-600">Belum ada riwayat presensi QR</p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Tunjukkan Kartu Anggota Digital Anda kepada panitia saat mengikuti kegiatan HW Jawa Tengah agar kehadiran tercatat otomatis.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {history.map((item) => {
              const statusStyle =
                item.attendanceStatus === 'HADIR'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : item.attendanceStatus === 'IZIN'
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';
              const statusText =
                item.attendanceStatus === 'HADIR'
                  ? 'HADIR'
                  : item.attendanceStatus === 'IZIN'
                    ? 'IZIN'
                    : 'BELUM HADIR';

              return (
                <div
                  key={`${item.eventId}-${item.attendanceId || 'reg'}`}
                  className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40 hover:bg-white transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug">
                      {item.eventName}
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={12} className="text-emerald-600 shrink-0" />
                        {item.eventDate || '-'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} className="text-teal-600 shrink-0" />
                        {item.eventLocation || '-'}
                      </span>
                      {item.checkInTime && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <Clock size={12} className="shrink-0" />
                          {formatWibDateTime(item.checkInTime)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 self-start sm:self-center">
                    <span className={`inline-flex items-center px-3 py-1 rounded-xl border text-[10px] font-black tracking-wider ${statusStyle}`}>
                      {statusText}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
