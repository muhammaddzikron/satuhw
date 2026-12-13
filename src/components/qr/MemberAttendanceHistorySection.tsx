import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Calendar, CheckCircle2, ChevronRight, Clock, ExternalLink, MapPin, QrCode, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { AttendanceNotificationRecord, MemberAttendanceHistoryItem, User } from '../../types';
import { qrAttendanceService } from '../../services/qrAttendanceService';
import { sheetsService } from '../../services/sheetsService';
import { isOnlyTrainingActivity } from '../../utils/activityUtils';
import { KegiatanPiagamModal } from './KegiatanPiagamModal';
import {
  hasValidKtaNumber,
  KTA_REGISTRATION_URL,
  MISSING_KTA_PIAGAM_MESSAGE
} from '../../utils/kegiatanPiagamGenerator';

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

function formatEventDateLabel(raw?: string): string {
  const val = String(raw || '').trim();
  if (!val) return '-';
  if (/^\d{4}-\d{2}-\d{2}T/.test(val)) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta'
      }).format(d);
    }
  }
  return val;
}

export const MemberAttendanceHistorySection: React.FC<MemberAttendanceHistorySectionProps> = ({ user }) => {
  const [history, setHistory] = useState<MemberAttendanceHistoryItem[]>([]);
  const [notifications, setNotifications] = useState<AttendanceNotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [piagamItem, setPiagamItem] = useState<MemberAttendanceHistoryItem | null>(null);
  const [missingKtaOpen, setMissingKtaOpen] = useState(false);

  const loadData = async (forceRefresh = false) => {
    if (!user) return;
    setLoading(true);
    try {
      const [hist, notifs, activeActivities] = await Promise.all([
        qrAttendanceService.getMyAttendanceHistory(forceRefresh),
        qrAttendanceService.getMyAttendanceNotifications(forceRefresh),
        sheetsService.getActivities(forceRefresh).catch(() => [])
      ]);

      const validActs = Array.isArray(activeActivities)
        ? activeActivities.filter((a: any) => a && !isOnlyTrainingActivity(a))
        : [];
      const actById = new Map<string, any>();
      const actByTitle = new Map<string, any>();
      validActs.forEach((a: any) => {
        const id = String(a.id || '').trim();
        const title = String(a.namaKegiatan || a.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (id) actById.set(id, a);
        if (title) actByTitle.set(title, a);
      });

      const cleanedHistory = hist
        .filter((item) => {
          // Always show genuine HADIR / IZIN attendance records
          if (item.attendanceStatus === 'HADIR' || item.attendanceStatus === 'IZIN') return true;
          // For BELUM_HADIR, strictly show only if the activity currently exists in activeActivities
          if (validActs.length === 0) return false;
          const normT = String(item.eventName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          return actById.has(item.eventId) || (normT && actByTitle.has(normT));
        })
        .map((item) => {
          const normT = String(item.eventName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          const matchedAct = actById.get(item.eventId) || (normT ? actByTitle.get(normT) : undefined);
          if (!matchedAct) return item;
          return {
            ...item,
            eventId: String(matchedAct.id || item.eventId),
            eventName: String(matchedAct.namaKegiatan || matchedAct.title || item.eventName),
            eventDate: String(matchedAct.tanggal || item.eventDate || '-'),
            eventLocation: String(matchedAct.lokasi || item.eventLocation || '-'),
            nomorSuratPiagam: String(
              matchedAct.nomorSuratPiagam ||
                matchedAct.nomorPiagam ||
                matchedAct.noSuratPiagam ||
                item.nomorSuratPiagam ||
                ''
            ),
            piagamTemplateUrl: String(
              matchedAct.piagamTemplateUrl ||
                matchedAct.templatePiagamUrl ||
                matchedAct.linkTemplatePiagam ||
                item.piagamTemplateUrl ||
                ''
            )
          };
        });

      setHistory(cleanedHistory);
      setNotifications(notifs);
    } catch {
      // Keep previous list on transient network issue
    } finally {
      setLoading(false);
    }
  };

  const userKtaSignature = `${(user as any)?.noKta || ''}|${(user as any)?.nomorKta || ''}|${user?.nbm || ''}`;

  useEffect(() => {
    void loadData(false);
    const onUpdated = () => void loadData(true);
    window.addEventListener('qr_attendance_updated', onUpdated);
    return () => {
      window.removeEventListener('qr_attendance_updated', onUpdated);
    };
  }, [user?.id, user?.email, userKtaSignature]);

  if (!user) return null;

  const latestUnread = notifications.find((n) => n.notificationStatus === 'unread') || notifications[0];

  return (
    <div id="riwayat-presensi" className="bg-white rounded-3xl shadow-xs border border-teal-200/80 overflow-hidden">
      <div className="p-5 bg-gradient-to-r from-teal-50/90 via-emerald-50/70 to-cyan-50/50 border-b border-teal-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <QrCode size={18} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-display font-bold text-slate-900">Riwayat Presensi Kegiatan</h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Catatan kehadiran resmi Anda melalui pemindaian QR Code HW Jawa Tengah
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/kegiatan?tab=saya"
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <span>Kegiatan Saya</span>
            <ChevronRight size={14} />
          </Link>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={loading}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-teal-200 hover:bg-teal-50 text-teal-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
            title="Muat ulang riwayat presensi"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Sinkron</span>
          </button>
        </div>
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
                        {formatEventDateLabel(item.eventDate)}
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
                  <div className="shrink-0 self-start sm:self-center flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl border text-[10px] font-black tracking-wider ${statusStyle}`}>
                      {item.attendanceStatus === 'HADIR' && <CheckCircle2 size={12} />}
                      {statusText}
                    </span>
                    {item.attendanceStatus === 'HADIR' && (() => {
                      const profileKta = [
                        (user as any)?.noKta,
                        (user as any)?.nomorKta,
                        (user as any)?.ktaNumber,
                        user?.nbm,
                        item.ktaNumber
                      ].find((v) => hasValidKtaNumber(v));
                      const canDownload = Boolean(profileKta);
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            if (canDownload) {
                              setPiagamItem({ ...item, ktaNumber: String(profileKta || '') });
                            } else {
                              setMissingKtaOpen(true);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            canDownload
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                              : 'bg-slate-200 hover:bg-amber-100 text-slate-600 hover:text-amber-900 border border-slate-300'
                          }`}
                          title={canDownload ? 'Download piagam kegiatan (PDF / PNG)' : MISSING_KTA_PIAGAM_MESSAGE}
                        >
                          <Award size={13} />
                          Download Piagam
                        </button>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {piagamItem && (
        <KegiatanPiagamModal
          participantName={user.namaLengkap || (user as any).nama || 'Peserta'}
          ktaNumber={piagamItem.ktaNumber || (user as any)?.noKta || ''}
          initialNomorSurat={piagamItem.nomorSuratPiagam || ''}
          initialJenisKegiatan={piagamItem.eventName || ''}
          initialTanggalKegiatan={formatEventDateLabel(piagamItem.eventDate)}
          initialTempatKegiatan={piagamItem.eventLocation || ''}
          initialTemplateUrl={piagamItem.piagamTemplateUrl || ''}
          readOnly
          onClose={() => setPiagamItem(null)}
        />
      )}

      {missingKtaOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setMissingKtaOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-900">
                <ShieldAlert size={20} className="text-amber-600 shrink-0" />
                <h3 className="text-sm font-black">Nomor KTA HW Jateng Diperlukan</h3>
              </div>
              <button
                type="button"
                onClick={() => setMissingKtaOpen(false)}
                className="p-1.5 rounded-lg text-amber-800/70 hover:text-amber-950 hover:bg-amber-100 cursor-pointer"
                aria-label="Tutup peringatan KTA"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-sm text-slate-700 leading-relaxed">{MISSING_KTA_PIAGAM_MESSAGE}</p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                Jika belum memiliki KTA HW Jateng, silakan mendaftar melalui{' '}
                <a
                  href={KTA_REGISTRATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-emerald-700 hover:underline break-all"
                >
                  {KTA_REGISTRATION_URL}
                </a>{' '}
                lalu perbarui nomor KTA Anda lewat tombol <strong>Update Profil Akun</strong>.
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMissingKtaOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
              <a
                href={KTA_REGISTRATION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-2xs"
              >
                Buat KTA HW Jateng
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
