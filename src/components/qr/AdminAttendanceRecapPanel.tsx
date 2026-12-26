import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Activity,
  ArrowUpDown,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
  X
} from 'lucide-react';
import type { AttendanceRecapRow, AttendanceScanLog, MemberQrRecord } from '../../types';
import { qrAttendanceService } from '../../services/qrAttendanceService';
import { sheetsService } from '../../services/sheetsService';
import { KegiatanPiagamModal } from './KegiatanPiagamModal';
import {
  hasValidKtaNumber,
  KTA_REGISTRATION_URL,
  MISSING_KTA_PIAGAM_MESSAGE
} from '../../utils/kegiatanPiagamGenerator';

interface AdminAttendanceRecapPanelProps {
  activities: any[];
  members?: any[];
  initialEventId?: string;
  ownerMode?: boolean;
  onOpenScanner: (activity: any) => void;
  showToast?: (type: 'success' | 'error', text: string) => void;
}

const CLIENT_KTA_KEYS = [
  'noKta',
  'nomorKta',
  'ktaNumber',
  'kta',
  'no_kta',
  'nomor_kta',
  'nomorKtaHwJateng',
  'noKtaHwJateng',
  'nbm'
];

function normalizeClientKtaKey(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  const low = val.toLowerCase();
  if (val === '-' || low === 'null' || low === 'undefined' || low === 'belum ada' || low === 'n/a') {
    return '';
  }
  const stripped = val
    .replace(/^'+/, '')
    .replace(/^(?:no\.?\s*)?(?:kta\s*(?:hw\s*(?:jateng|jawa\s*tengah)?\s*)?)[:#.\-\s]*/i, '');
  const clean = stripped.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.length >= 4 ? clean : '';
}

function isGuestUserId(rawId: unknown): boolean {
  const s = String(rawId ?? '').trim().toLowerCase();
  return !s || s.startsWith('user-act-') || s.startsWith('actreg-') || s.startsWith('guest');
}

function getMemberDisplayRoleLabel(member: any): string {
  const roleMap: Record<string, string> = {
    superadmin: 'Super Admin',
    admin: 'Admin Kwarwil',
    diklat: 'Admin Diklat',
    umum: 'Anggota HW',
    umum_pandu: 'Anggota Pandu HW',
    jati1: 'Pelatih Jaya Melati 1',
    jayamelati1: 'Pelatih Jaya Melati 1',
    jati2: 'Pelatih Jaya Melati 2',
    jayamelati2: 'Pelatih Jaya Melati 2',
    jari1: 'Pelatih Jaya Matahari 1',
    jayamatahari1: 'Pelatih Jaya Matahari 1',
    jari2: 'Pelatih Jaya Matahari 2',
    jayamatahari2: 'Pelatih Jaya Matahari 2',
    jawi: 'Pelatih Jaya Pertiwi',
    jayapertiwi: 'Pelatih Jaya Pertiwi',
    sugli: 'Dewan Sugli',
    kwarda: 'Pengurus Kwarda',
    ptma: 'Qabilah PTMA',
    pelatih: 'Pelatih HW',
    pelatih_qabilah: 'Pelatih Qabilah'
  };
  const golongan = String(member?.golongan || '').trim();
  const activeRole = String(member?.activeRole || member?.role || '').trim().toLowerCase();
  const roleLabel = roleMap[activeRole] || (activeRole ? activeRole.toUpperCase() : 'Anggota Pandu HW');
  if (golongan && golongan.toLowerCase() !== 'dewasa' && golongan.toLowerCase() !== 'umum') {
    return `${roleLabel} · ${golongan}`;
  }
  return roleLabel;
}

function getMemberFirstValidKta(member: any): string {
  for (const key of CLIENT_KTA_KEYS) {
    const val = String(member?.[key] ?? '').trim();
    if (normalizeClientKtaKey(val)) return val;
  }
  return '';
}

function formatWibDateTime(iso?: string): string {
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

function formatPercent(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

export const AdminAttendanceRecapPanel: React.FC<AdminAttendanceRecapPanelProps> = ({
  activities,
  members: membersProp,
  initialEventId,
  ownerMode = false,
  onOpenScanner,
  showToast
}) => {
  const [selectedEventId, setSelectedEventId] = useState<string>(
    initialEventId || (activities[0]?.id ? String(activities[0].id) : 'semua')
  );
  const [subView, setSubView] = useState<'recap' | 'qr_tokens' | 'logs'>('recap');
  const [loading, setLoading] = useState(false);

  // Recap data
  const [rows, setRows] = useState<AttendanceRecapRow[]>([]);
  const [stats, setStats] = useState({
    totalRegistered: 0,
    totalParticipants: 0,
    totalPresent: 0,
    totalAbsent: 0,
    attendancePercentage: 0
  });

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [kwardaFilter, setKwardaFilter] = useState('semua');
  const [qabilahFilter, setQabilahFilter] = useState('semua');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'HADIR' | 'BELUM_HADIR'>('semua');
  const [sortBy, setSortBy] = useState<'time_desc' | 'time_asc' | 'name_asc'>('time_desc');
  const [detailRow, setDetailRow] = useState<AttendanceRecapRow | null>(null);
  const [piagamRow, setPiagamRow] = useState<AttendanceRecapRow | null>(null);
  const [missingKtaRow, setMissingKtaRow] = useState<AttendanceRecapRow | null>(null);
  const [checkingInKey, setCheckingInKey] = useState<string | null>(null);
  const [cancellingKey, setCancellingKey] = useState<string | null>(null);
  const [cancelConfirmRow, setCancelConfirmRow] = useState<AttendanceRecapRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [directModalOpen, setDirectModalOpen] = useState(false);
  const [directSearch, setDirectSearch] = useState('');
  const [directKtaInputs, setDirectKtaInputs] = useState<Record<string, string>>({});

  // QR Token Management & Scan Logs
  const [qrList, setQrList] = useState<MemberQrRecord[]>([]);
  const [canManageQrStatus, setCanManageQrStatus] = useState(false);
  const [qrSearch, setQrSearch] = useState('');
  const [updatingQrMemberId, setUpdatingQrMemberId] = useState<string | null>(null);
  const [scanLogs, setScanLogs] = useState<AttendanceScanLog[]>([]);

  const selectedActivity = useMemo(
    () => activities.find((a) => String(a.id) === String(selectedEventId)) || null,
    [activities, selectedEventId]
  );

  const getRowKey = (row: AttendanceRecapRow) =>
    `${row.eventId}::${row.registrationId || row.memberId || row.memberEmail || row.memberName}`;

  const [fallbackMembers, setFallbackMembers] = useState<any[]>(() =>
    sheetsService.getCachedMembersSync()
  );

  useEffect(() => {
    if (membersProp && membersProp.length > 0) return;
    if (fallbackMembers.length > 0) return;
    let cancelled = false;
    void sheetsService
      .getMembers()
      .then((list) => {
        if (!cancelled && Array.isArray(list) && list.length > 0) {
          setFallbackMembers(list);
        }
      })
      .catch(() => {
        // Ignore silent fallback lookup failure
      });
    return () => {
      cancelled = true;
    };
  }, [membersProp?.length]);

  const effectiveMembers = useMemo(
    () => (fallbackMembers.length > 0 ? [...fallbackMembers, ...(membersProp || [])] : membersProp || []),
    [membersProp, fallbackMembers]
  );

  const memberLookup = useMemo(() => {
    const byId = new Map<string, any>();
    const byEmail = new Map<string, any>();
    const byKta = new Map<string, any>();
    for (const m of effectiveMembers) {
      if (!m || typeof m !== 'object') continue;
      const id = String(m.id ?? m.userId ?? '').trim();
      const email = String(m.email ?? m.alamatEmail ?? '').trim().toLowerCase();
      if (isGuestUserId(id) && !email) continue;
      if (id && !isGuestUserId(id) && !byId.has(id)) byId.set(id, m);
      if (email && !byEmail.has(email)) byEmail.set(email, m);
      for (const key of CLIENT_KTA_KEYS) {
        const ktaKey = normalizeClientKtaKey(m[key]);
        if (ktaKey && !byKta.has(ktaKey)) byKta.set(ktaKey, m);
      }
    }
    return { byId, byEmail, byKta };
  }, [effectiveMembers]);

  const matchMemberForCandidate = (candidate: {
    userId?: string;
    email?: string;
    ktaNumber?: string;
  }): { member: any; matchedVia: 'USER_ID' | 'EMAIL' | 'KTA' } | null => {
    const id = String(candidate.userId || '').trim();
    if (id && !isGuestUserId(id)) {
      const m = memberLookup.byId.get(id);
      if (m) return { member: m, matchedVia: 'USER_ID' };
    }
    const email = String(candidate.email || '').trim().toLowerCase();
    if (email) {
      const m = memberLookup.byEmail.get(email);
      if (m) return { member: m, matchedVia: 'EMAIL' };
    }
    const ktaKey = normalizeClientKtaKey(candidate.ktaNumber);
    if (ktaKey) {
      const m = memberLookup.byKta.get(ktaKey);
      if (m) return { member: m, matchedVia: 'KTA' };
    }
    return null;
  };

  const enrichedRows = useMemo<AttendanceRecapRow[]>(() => {
    if (rows.length === 0) return rows;
    return rows.map((row) => {
      if (row.accountMatched && !isGuestUserId(row.memberId)) return row;
      const found = matchMemberForCandidate({
        userId: row.memberId,
        email: row.memberEmail,
        ktaNumber: row.ktaNumber
      });
      if (!found) return row;
      const { member, matchedVia } = found;
      const linkedId = String(member.id ?? member.userId ?? '').trim() || row.memberId;
      const linkedEmail = String(member.email ?? member.alamatEmail ?? '').trim().toLowerCase() || row.memberEmail;
      const linkedKta = getMemberFirstValidKta(member) || row.ktaNumber;
      const linkedRole = getMemberDisplayRoleLabel(member);
      return {
        ...row,
        memberId: linkedId,
        memberEmail: linkedEmail,
        ktaNumber: linkedKta || '-',
        membershipType: linkedRole || row.membershipType,
        accountMatched: true,
        matchedVia: row.accountMatched && row.matchedVia && row.matchedVia !== 'NONE' ? row.matchedVia : matchedVia
      };
    });
  }, [rows, memberLookup]);

  const handleDirectCheckIn = async (row: AttendanceRecapRow, ktaOverride?: string) => {
    const act = activities.find((a) => String(a.id) === String(row.eventId)) || selectedActivity;
    const rowKey = getRowKey(row);
    const effectiveKta = String(ktaOverride !== undefined ? ktaOverride : (row.ktaNumber && row.ktaNumber !== '-' ? row.ktaNumber : '')).trim();
    const liveMatch = matchMemberForCandidate({
      userId: row.memberId,
      email: row.memberEmail,
      ktaNumber: effectiveKta
    });
    const resolvedUserId = liveMatch
      ? String(liveMatch.member.id ?? liveMatch.member.userId ?? '').trim() || row.memberId
      : row.memberId;
    const resolvedEmail = liveMatch
      ? String(liveMatch.member.email ?? liveMatch.member.alamatEmail ?? '').trim().toLowerCase() || row.memberEmail
      : row.memberEmail;
    setCheckingInKey(rowKey);
    try {
      const res = await qrAttendanceService.directCheckInParticipant({
        eventId: row.eventId || String(selectedActivity?.id || ''),
        event: act
          ? {
              id: act.id,
              namaKegiatan: act.namaKegiatan || act.title,
              tanggal: act.tanggal,
              lokasi: act.lokasi,
              status: act.status || 'Buka'
            }
          : undefined,
        registrationId: row.registrationId || undefined,
        ktaNumber: effectiveKta || undefined,
        participant: {
          id: row.registrationId,
          userId: resolvedUserId,
          email: resolvedEmail,
          namaLengkap: row.memberName,
          noKta: effectiveKta || (row.ktaNumber !== '-' ? row.ktaNumber : ''),
          unsur: row.membershipType,
          asalKwarda: row.kwarda,
          qabilah: row.qabilah,
          noHp: row.noHp
        }
      });

      if (res.ok) {
        showToast?.('success', res.message || `Presensi langsung ${row.memberName} berhasil dicatat.`);
        await loadRecap(true);
      } else {
        showToast?.('error', res.message || 'Gagal mencatat presensi langsung.');
      }
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal memproses presensi langsung.');
    } finally {
      setCheckingInKey(null);
    }
  };

  const handleConfirmCancelCheckIn = async () => {
    if (!cancelConfirmRow) return;
    const row = cancelConfirmRow;
    const rowKey = getRowKey(row);
    setCancellingKey(rowKey);
    try {
      const res = await qrAttendanceService.cancelCheckInParticipant({
        eventId: row.eventId || String(selectedActivity?.id || ''),
        attendanceId: row.attendanceId || undefined,
        memberId: row.memberId || undefined,
        memberEmail: row.memberEmail || undefined,
        memberName: row.memberName || undefined,
        ktaNumber: row.ktaNumber && row.ktaNumber !== '-' ? row.ktaNumber : undefined,
        registrationId: row.registrationId || undefined,
        reason: cancelReason.trim() || undefined
      });
      showToast?.('success', res.message);
      setCancelConfirmRow(null);
      setCancelReason('');
      if (detailRow && getRowKey(detailRow) === rowKey) {
        setDetailRow(null);
      }
      await loadRecap(true);
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal membatalkan presensi peserta.');
    } finally {
      setCancellingKey(null);
    }
  };

  const pendingRegisteredRows = useMemo(() => {
    const q = directSearch.trim().toLowerCase();
    return enrichedRows.filter((r) => {
      if (r.attendanceStatus === 'HADIR') return false;
      if (!q) return true;
      const hay = `${r.memberName} ${r.ktaNumber} ${r.kwarda} ${r.qabilah} ${r.noHp || ''} ${r.memberEmail || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [enrichedRows, directSearch]);

  const loadRecap = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const [res, freshMembers] = await Promise.all([
        qrAttendanceService.getAdminAttendanceRecap(selectedEventId, forceRefresh),
        forceRefresh ? sheetsService.getMembers(true).catch(() => null) : Promise.resolve(null)
      ]);
      if (Array.isArray(freshMembers) && freshMembers.length > 0) {
        setFallbackMembers(freshMembers);
      }
      setRows(res.rows || []);
      setStats(res.stats);
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal memuat rekap presensi.');
    } finally {
      setLoading(false);
    }
  };

  const loadQrTokens = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const res = await qrAttendanceService.getAdminMemberQrList(forceRefresh);
      setQrList(res.items);
      setCanManageQrStatus(res.canManageStatus);
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal memuat daftar QR anggota.');
    } finally {
      setLoading(false);
    }
  };

  const loadLogs = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const items = await qrAttendanceService.getAdminScanLogs(selectedEventId, forceRefresh);
      setScanLogs(items);
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal memuat log presensi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialEventId) {
      setSelectedEventId(initialEventId);
    } else if (selectedEventId === 'semua' && activities.length > 0) {
      setSelectedEventId(String(activities[0].id));
    }
  }, [initialEventId, activities.length]);

  useEffect(() => {
    if (subView === 'recap') {
      void loadRecap(false);
    } else if (subView === 'qr_tokens' && !ownerMode) {
      void loadQrTokens(false);
    } else {
      void loadLogs(false);
    }
  }, [selectedEventId, subView, ownerMode]);

  useEffect(() => {
    const onUpdated = () => {
      if (subView === 'recap') void loadRecap(true);
      if (subView === 'logs') void loadLogs(true);
    };
    window.addEventListener('qr_attendance_updated', onUpdated);
    return () => window.removeEventListener('qr_attendance_updated', onUpdated);
  }, [selectedEventId, subView]);

  const kwardaOptions = useMemo(() => {
    const set = new Set<string>();
    enrichedRows.forEach((r) => {
      if (r.kwarda && r.kwarda !== '-') set.add(r.kwarda);
    });
    return Array.from<string>(set).sort();
  }, [enrichedRows]);

  const qabilahOptions = useMemo(() => {
    const set = new Set<string>();
    enrichedRows.forEach((r) => {
      if (r.qabilah && r.qabilah !== '-') set.add(r.qabilah);
    });
    return Array.from<string>(set).sort();
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedRows.filter((r) => {
      if (statusFilter === 'HADIR' && r.attendanceStatus !== 'HADIR') return false;
      if (statusFilter === 'BELUM_HADIR' && r.attendanceStatus === 'HADIR') return false;
      if (kwardaFilter !== 'semua' && r.kwarda !== kwardaFilter) return false;
      if (qabilahFilter !== 'semua' && r.qabilah !== qabilahFilter) return false;
      if (q) {
        const hay = `${r.memberName} ${r.ktaNumber} ${r.kwarda} ${r.qabilah} ${r.membershipType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return (a.memberName || '').localeCompare(b.memberName || '');
      const ta = a.checkInTime ? new Date(a.checkInTime).getTime() : 0;
      const tb = b.checkInTime ? new Date(b.checkInTime).getTime() : 0;
      return sortBy === 'time_asc' ? ta - tb : tb - ta;
    });
  }, [enrichedRows, searchQuery, kwardaFilter, qabilahFilter, statusFilter, sortBy]);

  const filteredQrList = useMemo(() => {
    const q = qrSearch.trim().toLowerCase();
    if (!q) return qrList;
    return qrList.filter((item) =>
      `${item.memberName} ${item.ktaNumber} ${item.kwarda} ${item.qabilah} ${item.qrToken}`.toLowerCase().includes(q)
    );
  }, [qrList, qrSearch]);

  const handleToggleQrStatus = async (item: MemberQrRecord, nextStatus: 'AKTIF' | 'NONAKTIF') => {
    setUpdatingQrMemberId(item.memberId);
    try {
      await qrAttendanceService.setMemberQrStatus({
        memberId: item.memberId,
        qrStatus: nextStatus
      });
      showToast?.('success', `Status QR ${item.memberName} diubah menjadi ${nextStatus}.`);
      await loadQrTokens(true);
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal memperbarui status QR.');
    } finally {
      setUpdatingQrMemberId(null);
    }
  };

  const handleRegenerateQrToken = async (item: MemberQrRecord) => {
    setUpdatingQrMemberId(item.memberId);
    try {
      await qrAttendanceService.setMemberQrStatus({
        memberId: item.memberId,
        qrStatus: 'AKTIF',
        regenerateToken: true
      });
      showToast?.('success', `Token QR baru untuk ${item.memberName} berhasil dibuat (token lama dicabut).`);
      await loadQrTokens(true);
    } catch (err: any) {
      showToast?.('error', err?.message || 'Gagal memperbarui token QR.');
    } finally {
      setUpdatingQrMemberId(null);
    }
  };

  const handleExportExcel = () => {
    const eventTitle = selectedActivity?.namaKegiatan || 'Semua Kegiatan HW Jateng';
    const eventDate = selectedActivity?.tanggal || '-';
    const eventLocation = selectedActivity?.lokasi || '-';

    const headerMeta = [
      ['REKAP PRESENSI DIGITAL QR CODE - HIZBUL WATHAN JAWA TENGAH'],
      ['Nama Kegiatan', eventTitle],
      ['Tanggal', eventDate],
      ['Tempat', eventLocation],
      ['Total Peserta', stats.totalParticipants],
      ['Total Hadir', stats.totalPresent],
      ['Total Belum Hadir', stats.totalAbsent],
      ['Persentase Kehadiran', formatPercent(stats.attendancePercentage)],
      [],
      [
        'No',
        'Nama Anggota',
        'Nomor KTA',
        'Jenis Keanggotaan',
        'Kwarda / Qabilah PTMA',
        'Waktu Presensi',
        'Status Kehadiran'
      ]
    ];

    const tableRows = filteredRows.map((row, idx) => [
      idx + 1,
      row.memberName,
      row.ktaNumber,
      row.membershipType,
      [row.kwarda, row.qabilah].filter((v) => v && v !== '-').join(' / ') || '-',
      row.checkInTime ? formatWibDateTime(row.checkInTime) : '-',
      row.attendanceStatus === 'HADIR' ? 'HADIR' : row.attendanceStatus === 'IZIN' ? 'IZIN' : 'BELUM HADIR'
    ]);

    const ws = XLSX.utils.aoa_to_sheet([...headerMeta, ...tableRows]);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 30 },
      { wch: 18 },
      { wch: 24 },
      { wch: 32 },
      { wch: 26 },
      { wch: 16 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Presensi');
    const safeSlug = eventTitle.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 40);
    XLSX.writeFile(wb, `Rekap-Presensi-HW-${safeSlug}.xlsx`);
    showToast?.('success', 'Rekap Presensi Excel (.xlsx) berhasil diunduh.');
  };

  const handleExportPdf = () => {
    const eventTitle = selectedActivity?.namaKegiatan || 'Semua Kegiatan HW Jateng';
    const eventDate = selectedActivity?.tanggal || '-';
    const eventLocation = selectedActivity?.lokasi || '-';

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFillColor(6, 95, 70);
    doc.rect(0, 0, 297, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('REKAP PRESENSI DIGITAL QR CODE - HIZBUL WATHAN JAWA TENGAH', 14, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('SATU HW Jawa Tengah · www.satuhw.com', 14, 19);

    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`Kegiatan: ${eventTitle}`, 14, 34);
    doc.setFont('helvetica', 'normal');
    doc.text(`Tanggal: ${eventDate}   |   Tempat: ${eventLocation}`, 14, 40);
    doc.text(
      `Total Peserta: ${stats.totalParticipants}   |   Hadir: ${stats.totalPresent}   |   Belum Hadir: ${stats.totalAbsent}   |   Persentase Kehadiran: ${formatPercent(stats.attendancePercentage)}`,
      14,
      46
    );

    autoTable(doc, {
      startY: 52,
      head: [[
        'No',
        'Nama Anggota',
        'Nomor KTA',
        'Jenis Keanggotaan',
        'Kwarda / Qabilah PTMA',
        'Waktu Presensi',
        'Status Kehadiran'
      ]],
      body: filteredRows.map((row, idx) => [
        String(idx + 1),
        row.memberName,
        row.ktaNumber,
        row.membershipType,
        [row.kwarda, row.qabilah].filter((v) => v && v !== '-').join(' / ') || '-',
        row.checkInTime ? formatWibDateTime(row.checkInTime) : '-',
        row.attendanceStatus === 'HADIR' ? 'HADIR' : row.attendanceStatus === 'IZIN' ? 'IZIN' : 'BELUM HADIR'
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [6, 95, 70], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] }
    });

    const safeSlug = eventTitle.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 40);
    doc.save(`Rekap-Presensi-HW-${safeSlug}.pdf`);
    showToast?.('success', 'Rekap Presensi PDF berhasil diunduh.');
  };

  const isSelectedEventActive = selectedActivity
    ? String(selectedActivity.status || 'Buka').trim().toLowerCase() !== 'tutup'
    : false;

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    kwardaFilter !== 'semua' ||
    qabilahFilter !== 'semua' ||
    statusFilter !== 'semua';

  return (
    <div className="space-y-4 sm:space-y-5 pb-20 xl:pb-0">
      {/* Top Action & Activity Selector Bar */}
      <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
          <span className="text-xs font-black text-slate-500 uppercase tracking-wider shrink-0">
            Kegiatan:
          </span>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/20 flex-1 min-w-0"
          >
            {!ownerMode && <option value="semua">Semua Kegiatan HW Jateng</option>}
            {activities.map((act) => (
              <option key={act.id} value={act.id}>
                {act.namaKegiatan || act.title} ({act.status || 'Buka'})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedActivity && isSelectedEventActive && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDirectSearch('');
                  setDirectModalOpen(true);
                }}
                className="flex-1 sm:flex-none justify-center px-3.5 sm:px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Catat presensi langsung dari daftar peserta terdaftar tanpa scan QR"
              >
                <UserCheck size={15} /> Presensi Langsung
              </button>
              <button
                type="button"
                onClick={() => onOpenScanner(selectedActivity)}
                className="flex-1 sm:flex-none justify-center px-3.5 sm:px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <QrCode size={15} /> Scan Presensi
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              if (subView === 'recap') void loadRecap(true);
              else if (subView === 'qr_tokens') void loadQrTokens(true);
              else void loadLogs(true);
            }}
            disabled={loading}
            className="w-full sm:w-auto justify-center px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Sub-navigation: Rekap Presensi / Manajemen QR / Log Scan */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap no-scrollbar">
        <button
          type="button"
          onClick={() => setSubView('recap')}
          className={`shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            subView === 'recap'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <Users size={14} /> Rekap Presensi
        </button>
        {!ownerMode && (
          <button
            type="button"
            onClick={() => setSubView('qr_tokens')}
            className={`shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              subView === 'qr_tokens'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <QrCode size={14} /> Kartu &amp; Token QR Anggota
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubView('logs')}
          className={`shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            subView === 'logs'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <History size={14} /> Log Aktivitas Scan
        </button>
      </div>

      {subView === 'recap' && (
        <>
          {/* 4 KPI Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Peserta Terdaftar</p>
              <p className="text-xl sm:text-2xl font-display font-black text-slate-900 mt-1">{stats.totalParticipants}</p>
            </div>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 shadow-2xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Total Hadir</p>
              <p className="text-xl sm:text-2xl font-display font-black text-emerald-800 mt-1">{stats.totalPresent}</p>
            </div>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/70 border border-amber-200 shadow-2xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Total Belum Hadir</p>
              <p className="text-xl sm:text-2xl font-display font-black text-amber-800 mt-1">{stats.totalAbsent}</p>
            </div>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-100">Persentase Kehadiran</p>
              <p className="text-xl sm:text-2xl font-display font-black mt-1">{formatPercent(stats.attendancePercentage)}</p>
            </div>
          </div>

          {/* Search, Filter, Sort, Export Controls */}
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <div className="relative sm:col-span-3 lg:col-span-2">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama anggota atau Nomor KTA..."
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <select
                value={kwardaFilter}
                onChange={(e) => setKwardaFilter(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="semua">Semua Kwarda</option>
                {kwardaOptions.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>

              <select
                value={qabilahFilter}
                onChange={(e) => setQabilahFilter(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="semua">Semua Qabilah / PTMA</option>
                {qabilahOptions.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="semua">Semua Status</option>
                <option value="HADIR">Hadir</option>
                <option value="BELUM_HADIR">Belum Hadir</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <ArrowUpDown size={14} className="text-slate-400 shrink-0" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="flex-1 sm:flex-none bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="time_desc">Urutkan: Waktu Presensi Terbaru</option>
                  <option value="time_asc">Urutkan: Waktu Presensi Terlama</option>
                  <option value="name_asc">Urutkan: Nama Anggota (A-Z)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="justify-center px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet size={14} /> Export Excel
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="justify-center px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} /> Export PDF
                </button>
              </div>
            </div>
          </div>

          {/* Attendance Recap: Mobile & iPad Card Layout + Desktop Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
            {/* Mobile & iPad Card View (< xl) */}
            <div className="block xl:hidden">
              <div className="px-3.5 sm:px-4 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                <span>Menampilkan {filteredRows.length} peserta</span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setKwardaFilter('semua');
                      setQabilahFilter('semua');
                      setStatusFilter('semua');
                    }}
                    className="text-emerald-700 hover:text-emerald-800 font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X size={12} /> Reset Filter
                  </button>
                )}
              </div>

              {loading && filteredRows.length === 0 ? (
                <div className="py-12 px-4 text-center text-slate-400 font-bold text-xs">
                  <Loader2 size={22} className="animate-spin mx-auto mb-2 text-emerald-600" />
                  Memuat data presensi...
                </div>
              ) : filteredRows.length === 0 ? (
                <div className="py-12 px-4 text-center text-slate-400 font-bold text-xs">
                  Belum ada data presensi untuk filter/kegiatan yang dipilih.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
                  {filteredRows.map((row, idx) => {
                    const rowKey = getRowKey(row);
                    const isRowCheckingIn = checkingInKey === rowKey;
                    const isRowCancelling = cancellingKey === rowKey;
                    const rowEvent = activities.find((a) => String(a.id) === String(row.eventId));
                    const canDirectCheckIn =
                      row.attendanceStatus !== 'HADIR' &&
                      (!rowEvent || String(rowEvent.status || 'Buka').trim().toLowerCase() !== 'tutup');
                    const memberHasKta = hasValidKtaNumber(row.ktaNumber);
                    const unitLabel =
                      [row.kwarda, row.qabilah].filter((v) => v && v !== '-').join(' / ') || '-';

                    return (
                      <div
                        key={`card-${row.eventId}-${row.memberId}-${idx}`}
                        className="rounded-2xl border bg-white border-slate-200/90 hover:border-slate-300 p-3.5 sm:p-4 flex flex-col justify-between gap-3 shadow-2xs transition-all"
                      >
                        {/* Card Top: Index, Name, Account Status, Attendance Status */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-2">
                              <span className="inline-flex items-center justify-center min-w-[24px] h-5 px-1.5 rounded-md bg-slate-100 text-[10px] font-black text-slate-500 shrink-0 mt-0.5">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <h4 className="text-sm font-extrabold text-slate-900 leading-snug break-words">
                                  {row.memberName}
                                </h4>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  {row.accountMatched ? (
                                    <span
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md"
                                      title={
                                        row.matchedVia === 'KTA'
                                          ? 'Terhubung otomatis ke akun anggota melalui kecocokan Nomor KTA'
                                          : 'Terhubung ke akun anggota HW Jawa Tengah'
                                      }
                                    >
                                      <ShieldCheck size={10} />
                                      Akun HW Terhubung
                                    </span>
                                  ) : (
                                    <span className="inline-block text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
                                      Daftar Tanpa Login
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wider ${
                              row.attendanceStatus === 'HADIR'
                                ? 'bg-emerald-100 text-emerald-800'
                                : row.attendanceStatus === 'IZIN'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.attendanceStatus === 'HADIR' ? (
                              <>
                                <CheckCircle2 size={12} /> HADIR
                              </>
                            ) : row.attendanceStatus === 'IZIN' ? (
                              'IZIN'
                            ) : (
                              'BELUM HADIR'
                            )}
                          </span>
                        </div>

                        {/* Card Details Grid */}
                        <div className="grid grid-cols-2 gap-2.5 text-xs pt-2.5 border-t border-slate-100">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Nomor KTA
                            </p>
                            <p className="font-mono font-bold text-emerald-700 mt-0.5 break-all">
                              {row.ktaNumber || '-'}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Jenis Keanggotaan
                            </p>
                            <p className="font-semibold text-slate-700 mt-0.5 break-words">
                              {row.membershipType || '-'}
                            </p>
                          </div>
                          <div className="col-span-2 min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Kwarda / Qabilah PTMA
                            </p>
                            <p className="text-slate-700 font-medium mt-0.5 break-words">
                              {unitLabel}
                            </p>
                          </div>
                          <div className="col-span-2 min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Waktu Presensi
                            </p>
                            <p className="text-slate-600 font-medium mt-0.5">
                              {row.checkInTime ? formatWibDateTime(row.checkInTime) : '-'}
                            </p>
                          </div>
                        </div>

                        {/* Card Action Buttons */}
                        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 flex-1">
                            {canDirectCheckIn && (
                              <button
                                type="button"
                                disabled={isRowCheckingIn}
                                onClick={() => void handleDirectCheckIn(row)}
                                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                                title="Catat hadir langsung tanpa scan QR"
                              >
                                {isRowCheckingIn ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <UserCheck size={13} />
                                )}
                                Hadir
                              </button>
                            )}
                            {row.attendanceStatus === 'HADIR' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (memberHasKta) {
                                      setPiagamRow(row);
                                    } else {
                                      showToast?.('error', MISSING_KTA_PIAGAM_MESSAGE);
                                      setMissingKtaRow(row);
                                    }
                                  }}
                                  className={`px-3 py-2 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                    memberHasKta
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                      : 'bg-slate-200 hover:bg-amber-100 text-slate-600 hover:text-amber-900 border border-slate-300'
                                  }`}
                                  title={
                                    memberHasKta
                                      ? 'Download piagam kegiatan (PDF / PNG)'
                                      : MISSING_KTA_PIAGAM_MESSAGE
                                  }
                                >
                                  <Award size={13} />
                                  Piagam
                                </button>
                                <button
                                  type="button"
                                  disabled={isRowCancelling}
                                  onClick={() => {
                                    setCancelReason('');
                                    setCancelConfirmRow(row);
                                  }}
                                  className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                  title="Batalkan presensi / kembalikan status ke Belum Hadir"
                                >
                                  {isRowCancelling ? (
                                    <Loader2 size={13} className="animate-spin" />
                                  ) : (
                                    <UserX size={13} />
                                  )}
                                  Batal Hadir
                                </button>
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setDetailRow(row)}
                            className="shrink-0 px-3 py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            title="Lihat detail anggota"
                          >
                            <Eye size={13} /> Detail
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Desktop Table View (xl+) */}
            <div className="hidden xl:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-4">No</th>
                    <th className="py-3.5 px-4">Nama Anggota</th>
                    <th className="py-3.5 px-4">Nomor KTA</th>
                    <th className="py-3.5 px-4">Jenis Keanggotaan</th>
                    <th className="py-3.5 px-4">Kwarda / Qabilah PTMA</th>
                    <th className="py-3.5 px-4">Waktu Presensi</th>
                    <th className="py-3.5 px-4">Status Kehadiran</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading && filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-bold">
                        <Loader2 size={22} className="animate-spin mx-auto mb-2 text-emerald-600" />
                        Memuat data presensi...
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-bold">
                        Belum ada data presensi untuk filter/kegiatan yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row, idx) => {
                      const rowKey = getRowKey(row);
                      const isRowCheckingIn = checkingInKey === rowKey;
                      const rowEvent = activities.find((a) => String(a.id) === String(row.eventId));
                      const canDirectCheckIn =
                        row.attendanceStatus !== 'HADIR' &&
                        (!rowEvent || String(rowEvent.status || 'Buka').trim().toLowerCase() !== 'tutup');
                      return (
                      <tr key={`${row.eventId}-${row.memberId}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-extrabold text-slate-900">{row.memberName}</div>
                          {row.accountMatched ? (
                            <span
                              className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md"
                              title={
                                row.matchedVia === 'KTA'
                                  ? 'Terhubung otomatis ke akun anggota melalui kecocokan Nomor KTA'
                                  : 'Terhubung ke akun anggota HW Jawa Tengah'
                              }
                            >
                              <ShieldCheck size={10} />
                              Akun HW Terhubung
                            </span>
                          ) : (
                            <span className="inline-block mt-0.5 text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
                              Daftar Tanpa Login
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-700">{row.ktaNumber || '-'}</td>
                        <td className="py-3 px-4 text-slate-700 font-semibold">{row.membershipType || '-'}</td>
                        <td className="py-3 px-4 text-slate-700">
                          {[row.kwarda, row.qabilah].filter((v) => v && v !== '-').join(' / ') || '-'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium whitespace-nowrap">
                          {row.checkInTime ? formatWibDateTime(row.checkInTime) : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wider ${
                              row.attendanceStatus === 'HADIR'
                                ? 'bg-emerald-100 text-emerald-800'
                                : row.attendanceStatus === 'IZIN'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.attendanceStatus === 'HADIR' ? (
                              <>
                                <CheckCircle2 size={12} /> HADIR
                              </>
                            ) : row.attendanceStatus === 'IZIN' ? (
                              'IZIN'
                            ) : (
                              'BELUM HADIR'
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canDirectCheckIn && (
                              <button
                                type="button"
                                disabled={isRowCheckingIn}
                                onClick={() => void handleDirectCheckIn(row)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                                title="Catat hadir langsung tanpa scan QR"
                              >
                                {isRowCheckingIn ? <Loader2 size={12} className="animate-spin" /> : <UserCheck size={12} />}
                                Hadir
                              </button>
                            )}
                            {row.attendanceStatus === 'HADIR' && (() => {
                              const memberHasKta = hasValidKtaNumber(row.ktaNumber);
                              const isRowCancelling = cancellingKey === rowKey;
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (memberHasKta) {
                                        setPiagamRow(row);
                                      } else {
                                        showToast?.('error', MISSING_KTA_PIAGAM_MESSAGE);
                                        setMissingKtaRow(row);
                                      }
                                    }}
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                      memberHasKta
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                        : 'bg-slate-200 hover:bg-amber-100 text-slate-600 hover:text-amber-900 border border-slate-300'
                                    }`}
                                    title={
                                      memberHasKta
                                        ? 'Download piagam kegiatan (PDF / PNG)'
                                        : MISSING_KTA_PIAGAM_MESSAGE
                                    }
                                  >
                                    <Award size={12} />
                                    Download Piagam
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRowCancelling}
                                    onClick={() => {
                                      setCancelReason('');
                                      setCancelConfirmRow(row);
                                    }}
                                    className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-black inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                                    title="Batalkan presensi / kembalikan status ke Belum Hadir"
                                  >
                                    {isRowCancelling ? <Loader2 size={12} className="animate-spin" /> : <UserX size={12} />}
                                    Batal Hadir
                                  </button>
                                </>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => setDetailRow(row)}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer"
                              title="Lihat detail anggota"
                            >
                              <Eye size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subView === 'qr_tokens' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-display font-black text-slate-900">
                Daftar Kartu Anggota Digital &amp; Token QR ({qrList.length})
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {canManageQrStatus
                  ? 'Super Admin dapat menonaktifkan, mengaktifkan kembali, atau memperbarui token QR anggota.'
                  : 'Daftar status kartu digital anggota HW Jawa Tengah yang aktif.'}
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={qrSearch}
                onChange={(e) => setQrSearch(e.target.value)}
                placeholder="Cari nama, KTA, Kwarda..."
                className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              {qrSearch && (
                <button
                  type="button"
                  onClick={() => setQrSearch('')}
                  aria-label="Hapus pencarian kartu QR"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Mobile & iPad Card View (< xl) */}
          <div className="block xl:hidden">
            {filteredQrList.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-400 font-bold text-xs">
                Belum ada Kartu Anggota Digital yang diterbitkan.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
                {filteredQrList.map((item) => {
                  const unitLabel =
                    [item.kwarda, item.qabilah].filter((v) => v && v !== '-').join(' / ') || '-';
                  return (
                    <div
                      key={`qr-card-${item.memberId}`}
                      className="rounded-2xl border bg-white border-slate-200/90 hover:border-slate-300 p-3.5 sm:p-4 flex flex-col justify-between gap-3 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-900 leading-snug break-words">
                            {item.memberName}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                            {item.membershipType || '-'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black ${
                            item.qrStatus === 'AKTIF'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {item.qrStatus === 'AKTIF' ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
                          {item.qrStatus}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs pt-2.5 border-t border-slate-100">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Nomor KTA
                          </p>
                          <p className="font-mono font-bold text-emerald-700 mt-0.5 break-all">
                            {item.ktaNumber || '-'}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Kwarda / Qabilah
                          </p>
                          <p className="text-slate-700 font-medium mt-0.5 break-words">
                            {unitLabel}
                          </p>
                        </div>
                      </div>

                      {canManageQrStatus && (
                        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                          {item.qrStatus === 'AKTIF' ? (
                            <button
                              type="button"
                              disabled={updatingQrMemberId === item.memberId}
                              onClick={() => void handleToggleQrStatus(item, 'NONAKTIF')}
                              className="flex-1 justify-center px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center cursor-pointer disabled:opacity-50"
                            >
                              Nonaktifkan
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingQrMemberId === item.memberId}
                              onClick={() => void handleToggleQrStatus(item, 'AKTIF')}
                              className="flex-1 justify-center px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold inline-flex items-center cursor-pointer disabled:opacity-50"
                            >
                              Aktifkan
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={updatingQrMemberId === item.memberId}
                            onClick={() => void handleRegenerateQrToken(item)}
                            className="flex-1 justify-center px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center cursor-pointer disabled:opacity-50"
                          >
                            Reset Token
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Desktop Table View (xl+) */}
          <div className="hidden xl:block overflow-x-auto p-5 pt-3">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <th className="py-3 px-3">Anggota</th>
                  <th className="py-3 px-3">Nomor KTA</th>
                  <th className="py-3 px-3">Kwarda / Qabilah</th>
                  <th className="py-3 px-3">Status QR</th>
                  {canManageQrStatus && <th className="py-3 px-3 text-right">Kontrol Super Admin</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQrList.length === 0 ? (
                  <tr>
                    <td colSpan={canManageQrStatus ? 5 : 4} className="py-10 text-center text-slate-400 font-bold">
                      Belum ada Kartu Anggota Digital yang diterbitkan.
                    </td>
                  </tr>
                ) : (
                  filteredQrList.map((item) => (
                    <tr key={item.memberId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <p className="font-extrabold text-slate-900">{item.memberName}</p>
                        <p className="text-[10px] text-slate-500">{item.membershipType}</p>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-emerald-700">{item.ktaNumber}</td>
                      <td className="py-3 px-3 text-slate-600">
                        {[item.kwarda, item.qabilah].filter((v) => v && v !== '-').join(' / ') || '-'}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black ${
                            item.qrStatus === 'AKTIF'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {item.qrStatus === 'AKTIF' ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
                          {item.qrStatus}
                        </span>
                      </td>
                      {canManageQrStatus && (
                        <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                          {item.qrStatus === 'AKTIF' ? (
                            <button
                              type="button"
                              disabled={updatingQrMemberId === item.memberId}
                              onClick={() => void handleToggleQrStatus(item, 'NONAKTIF')}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              Nonaktifkan
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingQrMemberId === item.memberId}
                              onClick={() => void handleToggleQrStatus(item, 'AKTIF')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              Aktifkan
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={updatingQrMemberId === item.memberId}
                            onClick={() => void handleRegenerateQrToken(item)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            Reset Token
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subView === 'logs' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center gap-2">
            <Activity size={16} className="text-emerald-600 shrink-0" />
            <h4 className="text-sm font-display font-black text-slate-900">
              Log Aktivitas Pemindaian &amp; Keamanan QR ({scanLogs.length})
            </h4>
          </div>

          {/* Mobile & iPad Card View (< xl) */}
          <div className="block xl:hidden">
            {scanLogs.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-400 font-bold text-xs">
                Belum ada catatan aktivitas pemindaian.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 sm:p-4 bg-slate-50/40">
                {scanLogs.map((log) => (
                  <div
                    key={`log-card-${log.logId}`}
                    className="rounded-2xl border bg-white border-slate-200/90 p-3.5 sm:p-4 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                          log.action === 'CANCEL_CHECKIN'
                            ? 'bg-amber-100 text-amber-800'
                            : log.result === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {log.action} · {log.result}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {formatWibDateTime(log.createdAt)}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                      <div>
                        <p className="font-extrabold text-slate-900 break-words">
                          {log.memberName || '-'}
                        </p>
                        <p className="text-[11px] font-mono text-emerald-700 font-semibold">
                          {log.ktaNumber || '-'}
                        </p>
                      </div>
                      {log.reason && (
                        <p className="text-slate-700 bg-slate-50 rounded-xl px-2.5 py-2 text-[11px] leading-relaxed">
                          {log.reason}
                        </p>
                      )}
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                        <span className="font-bold text-slate-700">
                          Admin: {log.scannerAdminName || '-'}
                        </span>
                        <span className="truncate max-w-full">{log.scannerDevice || '-'}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Desktop Table View (xl+) */}
          <div className="hidden xl:block overflow-x-auto p-5 pt-3">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <th className="py-3 px-3">Waktu</th>
                  <th className="py-3 px-3">Aksi / Hasil</th>
                  <th className="py-3 px-3">Anggota / KTA</th>
                  <th className="py-3 px-3">Keterangan</th>
                  <th className="py-3 px-3">Admin &amp; Perangkat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scanLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400 font-bold">
                      Belum ada catatan aktivitas pemindaian.
                    </td>
                  </tr>
                ) : (
                  scanLogs.map((log) => (
                    <tr key={log.logId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{formatWibDateTime(log.createdAt)}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                            log.action === 'CANCEL_CHECKIN'
                              ? 'bg-amber-100 text-amber-800'
                              : log.result === 'SUCCESS'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {log.action} · {log.result}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-800">{log.memberName || '-'}</p>
                        <p className="text-[10px] font-mono text-slate-500">{log.ktaNumber || '-'}</p>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{log.reason}</td>
                      <td className="py-2.5 px-3 text-slate-500">
                        <p className="font-bold text-slate-700">{log.scannerAdminName || '-'}</p>
                        <p className="text-[10px]">{log.scannerDevice || '-'}</p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Member Detail Modal */}
      {detailRow && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDetailRow(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-sm font-display font-black text-slate-900">Detail Presensi Anggota</h4>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Nama Anggota</span>
                <span className="font-black text-slate-900 text-right">{detailRow.memberName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Nomor KTA</span>
                <span className="font-mono font-black text-emerald-700 text-right">{detailRow.ktaNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Status Akun</span>
                <span className={`font-black text-right ${detailRow.accountMatched ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {detailRow.accountMatched
                    ? detailRow.matchedVia === 'KTA'
                      ? 'Akun HW Terhubung (KTA)'
                      : 'Akun HW Terhubung'
                    : 'Daftar Tanpa Login'}
                </span>
              </div>
              {detailRow.accountMatched && detailRow.memberEmail && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Email Akun</span>
                  <span className="font-semibold text-slate-700 text-right break-all">{detailRow.memberEmail}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Jenis Keanggotaan</span>
                <span className="font-bold text-slate-800 text-right">{detailRow.membershipType}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Kwarda</span>
                <span className="font-bold text-slate-800 text-right">{detailRow.kwarda || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Qabilah / PTMA</span>
                <span className="font-bold text-slate-800 text-right">{detailRow.qabilah || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Status Kehadiran</span>
                <span className="font-black text-emerald-700 text-right">{detailRow.attendanceStatus}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Waktu Presensi</span>
                <span className="font-bold text-slate-800 text-right">{formatWibDateTime(detailRow.checkInTime)}</span>
              </div>
              {detailRow.scannerAdminName && (
                <div className="flex justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-slate-500 font-semibold">Petugas Scanner</span>
                  <span className="font-bold text-slate-700 text-right">{detailRow.scannerAdminName}</span>
                </div>
              )}
              {detailRow.scannerDevice && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Perangkat</span>
                  <span className="text-slate-600 text-right">{detailRow.scannerDevice}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 pt-1">
              {detailRow.attendanceStatus === 'HADIR' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailRow;
                    setDetailRow(null);
                    setCancelReason('');
                    setCancelConfirmRow(target);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserX size={14} /> Batal Hadir
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Cancel Check-In Modal */}
      {cancelConfirmRow && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!cancellingKey) setCancelConfirmRow(null);
          }}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-rose-900">
                <UserX size={19} className="text-rose-600 shrink-0" />
                <h4 className="text-sm font-display font-black">Batalkan Presensi Peserta</h4>
              </div>
              <button
                type="button"
                disabled={Boolean(cancellingKey)}
                onClick={() => setCancelConfirmRow(null)}
                className="p-1.5 rounded-lg text-rose-700/70 hover:text-rose-950 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Status kehadiran peserta berikut akan dikembalikan menjadi{' '}
                <strong className="text-slate-900">BELUM HADIR</strong> dan waktu presensi akan dihapus dari rekap:
              </p>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Nama Peserta</span>
                  <span className="font-black text-slate-900 text-right">{cancelConfirmRow.memberName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Nomor KTA</span>
                  <span className="font-mono font-bold text-emerald-700 text-right">{cancelConfirmRow.ktaNumber || '-'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Waktu Presensi</span>
                  <span className="font-semibold text-slate-700 text-right">{formatWibDateTime(cancelConfirmRow.checkInTime)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700">
                  Alasan Pembatalan <span className="text-slate-400 font-normal">(opsional, tercatat di log audit)</span>
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  maxLength={200}
                  placeholder="Contoh: Salah pencatatan / peserta tidak jadi hadir"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(cancellingKey)}
                onClick={() => setCancelConfirmRow(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={Boolean(cancellingKey)}
                onClick={() => void handleConfirmCancelCheckIn()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {cancellingKey ? <Loader2 size={13} className="animate-spin" /> : <UserX size={13} />}
                Ya, Batal Hadir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Check-In Modal (Tanpa Scan QR — Membaca Peserta Terdaftar + Auto-Match KTA HW Jateng) */}
      {directModalOpen && selectedActivity && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDirectModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm sm:text-base font-display font-black flex items-center gap-2">
                  <UserCheck size={18} /> Presensi Langsung Peserta Terdaftar
                </h4>
                <p className="text-[11px] text-emerald-100 mt-0.5 line-clamp-1">
                  {selectedActivity.namaKegiatan || selectedActivity.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 space-y-2.5 bg-slate-50/70">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[11px] text-emerald-900 leading-relaxed">
                <strong>Otomatis Terhubung Akun Anggota HW:</strong> Peserta yang mendaftar tanpa login namun memiliki/memasukkan <strong>Nomor KTA HW Jateng</strong> yang cocok akan otomatis terekam valid pada riwayat &amp; notifikasi akun Anggota HW.
              </div>
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={directSearch}
                  onChange={(e) => setDirectSearch(e.target.value)}
                  placeholder="Cari nama peserta, Nomor KTA HW Jateng, Kwarda, atau No. HP..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 divide-y divide-slate-100">
              {pendingRegisteredRows.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <CheckCircle2 size={32} className="mx-auto text-emerald-500" />
                  <p className="text-xs font-bold text-slate-600">
                    {directSearch
                      ? 'Tidak ada peserta belum hadir yang cocok dengan pencarian.'
                      : 'Semua peserta terdaftar pada kegiatan ini sudah tercatat HADIR.'}
                  </p>
                </div>
              ) : (
                pendingRegisteredRows.map((row, idx) => {
                  const rowKey = getRowKey(row);
                  const isBusy = checkingInKey === rowKey;
                  const currentKtaVal =
                    directKtaInputs[rowKey] !== undefined
                      ? directKtaInputs[rowKey]
                      : row.ktaNumber && row.ktaNumber !== '-'
                        ? row.ktaNumber
                        : '';
                  const liveKtaMatch = !row.accountMatched && currentKtaVal
                    ? matchMemberForCandidate({ ktaNumber: currentKtaVal })
                    : null;
                  const isRowLinked = Boolean(row.accountMatched || liveKtaMatch);
                  const isKtaLinked = row.matchedVia === 'KTA' || liveKtaMatch?.matchedVia === 'KTA';
                  return (
                    <div key={`${rowKey}-${idx}`} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-black text-slate-900">{row.memberName}</span>
                          {isRowLinked ? (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-100 text-emerald-800"
                              title={
                                isKtaLinked
                                  ? 'Terhubung otomatis melalui kecocokan Nomor KTA'
                                  : 'Terhubung ke akun anggota HW Jawa Tengah'
                              }
                            >
                              <ShieldCheck size={10} />
                              Akun HW Terhubung
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              Daftar Tanpa Login
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {[row.kwarda, row.qabilah].filter((v) => v && v !== '-').join(' · ') || 'HW Jawa Tengah'}
                          {row.noHp ? ` · ${row.noHp}` : ''}
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <label className="text-[10px] font-bold text-slate-500 shrink-0">KTA HW Jateng:</label>
                          <input
                            type="text"
                            value={currentKtaVal}
                            onChange={(e) =>
                              setDirectKtaInputs((prev) => ({ ...prev, [rowKey]: e.target.value }))
                            }
                            placeholder="Opsional / verifikasi No. KTA"
                            className="w-full max-w-[210px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] font-bold text-slate-800 outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDirectCheckIn(row, currentKtaVal)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-xs shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}
                        Catat Hadir
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-500">
                Belum Hadir: <strong className="text-slate-900">{pendingRegisteredRows.length}</strong> peserta
              </span>
              <button
                type="button"
                onClick={() => setDirectModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
      {piagamRow && (() => {
        const act =
          activities.find((a) => String(a.id) === String(piagamRow.eventId)) || selectedActivity;
        return (
          <KegiatanPiagamModal
            participantName={piagamRow.memberName}
            ktaNumber={piagamRow.ktaNumber || ''}
            initialNomorSurat={
              act?.nomorSuratPiagam || act?.nomorPiagam || act?.noSuratPiagam || ''
            }
            initialJenisKegiatan={
              act?.namaKegiatan || act?.title || (piagamRow as any).eventName || ''
            }
            initialTanggalKegiatan={
              act?.tanggal || act?.tanggalPelatihan || act?.startDate || ''
            }
            initialTempatKegiatan={
              act?.lokasi || act?.lokasiPelatihan || act?.location || ''
            }
            initialTemplateUrl={
              act?.piagamTemplateUrl || act?.templatePiagamUrl || act?.linkTemplatePiagam || ''
            }
            onClose={() => setPiagamRow(null)}
            showToast={showToast}
          />
        );
      })()}

      {missingKtaRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setMissingKtaRow(null)}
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
                onClick={() => setMissingKtaRow(null)}
                className="p-1.5 rounded-lg text-amber-800/70 hover:text-amber-950 hover:bg-amber-100 cursor-pointer"
                aria-label="Tutup peringatan KTA"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-sm font-bold text-slate-900">{missingKtaRow.memberName}</p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {MISSING_KTA_PIAGAM_MESSAGE}
              </p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                Bagi anggota yang belum memiliki KTA HW Jateng, silakan mendaftar atau memperbarui
                data melalui{' '}
                <a
                  href={KTA_REGISTRATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-emerald-700 hover:underline break-all"
                >
                  {KTA_REGISTRATION_URL}
                </a>
                .
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMissingKtaRow(null)}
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
