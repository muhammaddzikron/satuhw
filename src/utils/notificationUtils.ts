import { isAdminPortalUser } from './authRoles';
import { getCachedAttendanceNotifications } from '../services/qrAttendanceService';
import { getCachedMaterialSubmissions } from '../services/materialSubmissionService';
import {
  filterDistribusiForOrg,
  filterPengajuanForOrg,
  getCachedEsuratBundle,
} from '../services/esuratService';
import { normalizeEsuratOrgCode } from '../types/esurat';
import { resolveUserOrgAccess } from './kwardaPtmaUtils';

export interface NotificationItem {
  id: string;
  type: 'member' | 'training' | 'upgrade' | 'task' | 'general';
  title: string;
  message: string;
  timestamp: string;
  read?: boolean;
  link?: string;
  actionType?: string;
}

const STORAGE_KEY = 'hw_read_notifications';

export function getReadNotificationIds(userEmailOrId?: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const set = new Set<string>();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) parsed.forEach(id => set.add(String(id)));
    }
    if (userEmailOrId) {
      const safeKey = `hw_read_notifications_${String(userEmailOrId).replace(/[^a-zA-Z0-9]/g, '_')}`;
      const rawUser = localStorage.getItem(safeKey);
      if (rawUser) {
        const parsedUser = JSON.parse(rawUser);
        if (Array.isArray(parsedUser)) parsedUser.forEach(id => set.add(String(id)));
      }
    }
    return Array.from(set);
  } catch {
    return [];
  }
}

export function markNotificationAsRead(id: string, userEmailOrId?: string): void {
  if (typeof window === 'undefined' || !id) return;
  try {
    const current = getReadNotificationIds(userEmailOrId);
    if (!current.includes(id)) {
      const updated = [...current, id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      if (userEmailOrId) {
        const safeKey = `hw_read_notifications_${String(userEmailOrId).replace(/[^a-zA-Z0-9]/g, '_')}`;
        localStorage.setItem(safeKey, JSON.stringify(updated));
      }
      window.dispatchEvent(new CustomEvent('notifications_read_updated', { detail: { id, userEmailOrId } }));
    }
  } catch (e) {
    console.error('Failed to save read notification:', e);
  }
}

export function markAllNotificationsAsRead(ids: string[], userEmailOrId?: string): void {
  if (typeof window === 'undefined' || !Array.isArray(ids) || ids.length === 0) return;
  try {
    const current = getReadNotificationIds(userEmailOrId);
    const updated = Array.from(new Set([...current, ...ids]));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    if (userEmailOrId) {
      const safeKey = `hw_read_notifications_${String(userEmailOrId).replace(/[^a-zA-Z0-9]/g, '_')}`;
      localStorage.setItem(safeKey, JSON.stringify(updated));
    }
    window.dispatchEvent(new CustomEvent('notifications_read_updated', { detail: { ids, userEmailOrId } }));
  } catch (e) {
    console.error('Failed to mark all notifications as read:', e);
  }
}

export function clearReadNotifications(userEmailOrId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    if (userEmailOrId) {
      const safeKey = `hw_read_notifications_${String(userEmailOrId).replace(/[^a-zA-Z0-9]/g, '_')}`;
      localStorage.removeItem(safeKey);
    }
    window.dispatchEvent(new CustomEvent('notifications_read_updated', { detail: { cleared: true } }));
  } catch (e) {
    console.error('Failed to clear read notifications:', e);
  }
}





export function isNotificationRead(id: string, readIds: Set<string>, user?: any): boolean {
  if (readIds.has(id)) return true;
  const userKey = (user?.email || user?.id || '').toLowerCase().trim();
  if (userKey && (readIds.has(`${id}-${userKey}`) || readIds.has(`${id}_${userKey}`))) return true;

  // Flexible matching for training notifications so they never reappear once opened
  if (id.startsWith('user-training-')) {
    if (userKey && (readIds.has(`user-training-${userKey}`) || readIds.has('user-training-all'))) {
      return true;
    }
    const baseId = id.replace(/-approved$|-rejected$|-pending$/, '');
    if (readIds.has(baseId)) return true;
    for (const rid of readIds) {
      if (rid === baseId || (rid.startsWith('user-training-') && (rid.includes(baseId) || id.includes(rid)))) {
        return true;
      }
    }
  }

  if (id.startsWith('admin-training-app-') || id.startsWith('admin-task-app-')) {
    if (readIds.has('admin-training-all') || readIds.has('admin-task-all')) {
      return true;
    }
    const cleanId = id.replace(/[^a-zA-Z0-9]/g, '-');
    for (const rid of readIds) {
      if (rid === cleanId || cleanId.includes(rid) || rid.includes(cleanId)) {
        return true;
      }
    }
  }

  return false;
}

function parseJsonSafe(key: string): any[] {
  if (typeof window === 'undefined') return [];
  try {
    const item = localStorage.getItem(key);
    if (!item) return [];
    const parsed = JSON.parse(item);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseParticipantTasks(item: any): any[] {
  if (!item) return [];
  const raw = item.tugas || item.tasks;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [];
    }
  }
  return [];
}

export function buildAllNotifications(options: {
  user: any;
  adminData?: {
    pendingMembers?: any[];
    pendingTrainingApps?: any[];
    membersWithUpgradeRequests?: any[];
    submittedTaskApps?: any[];
  };
}): NotificationItem[] {
  const { user, adminData } = options;
  const items: NotificationItem[] = [];
  const userKey = user?.email || user?.id || '';
  const readIds = new Set(getReadNotificationIds(userKey));

  const isAdmin = isAdminPortalUser(user);
  const isPelatih = user && (
    (user as any).role === 'pelatih' || 
    (user.roles as any[])?.includes?.('pelatih') ||
    user.role === 'jari1' || 
    user.role === 'jayamatahari1' ||
    user.role === 'jari2' || 
    user.role === 'jayamatahari2'
  );

  // 1. Admin & Trainer Notifications
  if (isAdmin || isPelatih || adminData) {
    let pendingTrainingApps: any[] = [];
    let submittedTaskApps: any[] = [];
    let pendingActivityApps: any[] = [];

    if (adminData) {
      pendingTrainingApps = adminData.pendingTrainingApps || [];
      submittedTaskApps = adminData.submittedTaskApps || [];
    } else {
      const deletedTrainingIds = new Set(
        parseJsonSafe('hw_deleted_training_ids').map((v: any) => String(v || '').trim()).filter(Boolean)
      );
      const rawTrainings = parseJsonSafe('training_applications').length > 0 ? parseJsonSafe('training_applications') : parseJsonSafe('hw_training_applications');
      const trainings = rawTrainings.filter((t: any) => {
        if (!t) return false;
        const s = (t.status || '').toString().toLowerCase().trim();
        if (s === 'deleted') return false;
        if (t.id && deletedTrainingIds.has(String(t.id).trim())) return false;
        return true;
      });
      const activities = parseJsonSafe('activity_applications').length > 0 ? parseJsonSafe('activity_applications') : parseJsonSafe('hw_activity_applications');

      pendingTrainingApps = trainings.filter((t: any) => {
        const s = (t.status || '').toString().toLowerCase().trim();
        return s === 'pending' || s === 'menunggu' || s === 'diproses';
      });

      submittedTaskApps = trainings.filter((t: any) => {
        const tasks = parseParticipantTasks(t);
        const hasUngradedTask = tasks.some((task: any) => {
          const isSubmitted = task.submitted || task.status === 'submitted';
          const isGraded = task.status === 'graded' || (task.nilai !== undefined && task.nilai !== null && task.nilai !== '' && Number(task.nilai) > 0);
          return isSubmitted && !isGraded;
        });
        const hasUngradedPostTest = t.statusPostTest === 'submitted' && (t.postTestScore === undefined || t.postTestScore === null || t.postTestScore === '');
        return hasUngradedTask || hasUngradedPostTest;
      });
      pendingActivityApps = activities.filter((a: any) => a.status === 'pending');
    }

    // 3. Pending Training Applications
    pendingTrainingApps.slice(0, 15).forEach((t: any) => {
      const name = t.nama || t.namaLengkap || 'Peserta';
      const trainingName = t.pelatihanAkanDiikuti || t.trainingName || 'Diklat HW';
      const safeId = t.id || t.email || name;
      items.push({
        id: `admin-training-app-${safeId}`,
        type: 'training',
        title: `Pendaftaran Diklat: ${name}`,
        message: `Pendaftaran ${trainingName} oleh ${name} menunggu konfirmasi administratif.`,
        timestamp: 'Diklat HW',
        link: `/admin?tab=pelatihan&search=${encodeURIComponent(name)}`,
        actionType: 'pelatihan'
      });
    });

    // 5. Submitted Tasks
    submittedTaskApps.slice(0, 15).forEach((t: any) => {
      const name = t.nama || t.namaLengkap || 'Peserta';
      const safeId = t.id || t.email || name;
      items.push({
        id: `admin-task-app-${safeId}`,
        type: 'task',
        title: `Tugas Terkumpul: ${name}`,
        message: `Laporan RTL / penugasan materi mandiri peserta ${name} siap dinilai.`,
        timestamp: 'Penugasan Diklat',
        link: `/admin?tab=tugas&search=${encodeURIComponent(name)}`,
        actionType: 'tugas'
      });
    });

    // 6. Pending Activities
    pendingActivityApps.slice(0, 15).forEach((a: any) => {
      const name = a.nama || a.namaLengkap || 'Peserta';
      const act = a.activityTitle || a.namaKegiatan || 'Kegiatan HW';
      const safeId = a.id || a.email || name;
      items.push({
        id: `admin-activity-app-${safeId}`,
        type: 'general',
        title: `Pendaftaran Kegiatan: ${name}`,
        message: `Peserta ${name} mendaftar kegiatan ${act} menunggu konfirmasi.`,
        timestamp: 'Kegiatan HW',
        link: `/admin?tab=kegiatan&search=${encodeURIComponent(name)}`,
        actionType: 'kegiatan'
      });
    });

    // 7. Pending Member Material Submissions (Kirim Materi)
    const pendingMaterialSubs = getCachedMaterialSubmissions().filter((s) => s.status === 'PENDING');
    pendingMaterialSubs.slice(0, 15).forEach((sub) => {
      items.push({
        id: `admin-material-sub-${sub.id}`,
        type: 'general',
        title: `Materi Baru Menunggu Review: ${sub.judul}`,
        message: `Ada materi baru yang dikirim anggota (${sub.submittedByName}) dan menunggu review.`,
        timestamp: 'Kirim Materi',
        link: '/admin?tab=materi',
        actionType: 'materi'
      });
    });

    // 8. Pending E-Surat Pengajuan from Kwarda/PTMA
    const esuratCache = getCachedEsuratBundle();
    const pendingEsurat = esuratCache.pengajuan.filter((p) => p.status === 'Menunggu Verifikasi');
    pendingEsurat.slice(0, 15).forEach((pg) => {
      items.push({
        id: `admin-esurat-pengajuan-${pg.id}`,
        type: 'general',
        title: `Pengajuan E-Surat Baru: ${pg.perihal}`,
        message: `${pg.org_type} ${pg.org_name} mengajukan ${pg.jenis_surat} (${pg.nomor_pengajuan}).`,
        timestamp: 'E-Surat',
        link: '/admin?tab=e-surat',
        actionType: 'e-surat'
      });
    });
  }

  // 2. Member / Personal Notifications (Only genuinely new status updates)
  if (user) {
    const userEmail = (user.email || '').toLowerCase().trim();
    const userId = user.id || '';

    // Check personal Training applications - only notify on approval / rejection update (ignoring deleted/tombstoned rows)
    const deletedPersonalTrainingIds = new Set(
      parseJsonSafe('hw_deleted_training_ids').map((v: any) => String(v || '').trim()).filter(Boolean)
    );
    const trainings = parseJsonSafe('training_applications').filter((t: any) => {
      if (!t) return false;
      const s = (t.status || '').toString().toLowerCase().trim();
      if (s === 'deleted') return false;
      if (t.id && deletedPersonalTrainingIds.has(String(t.id).trim())) return false;
      return true;
    });
    const myTrainingApps = trainings.filter((t: any) => 
      (userId && (t.userId === userId || t.memberId === userId)) ||
      (userEmail && (t.email || '').toLowerCase().trim() === userEmail)
    );

    myTrainingApps.forEach((tApp: any) => {
      if (tApp.status === 'approved' || tApp.status === 'rejected') {
        const actName = tApp.activityTitle || tApp.trainingName || tApp.pelatihanAkanDiikuti || tApp.namaKegiatan || 'Pelatihan Hizbul Wathan';
        const statusText = tApp.status === 'approved' ? 'Diterima' : 'Perlu Perbaikan';
        const rawId = tApp.id || tApp.activityId || actName;
        const safeId = String(rawId).replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
        items.push({
          id: `user-training-${safeId}-${tApp.status}`,
          type: 'training',
          title: `Status Diklat: ${actName}`,
          message: `Status pendaftaran pelatihan Anda telah ${statusText}.`,
          timestamp: statusText,
          link: '/pelatihan'
        });
      }
    });

    // Personal QR Event Attendance confirmations (strictly scoped to this member only)
    const attendanceNotifs = getCachedAttendanceNotifications(user);
    attendanceNotifs.forEach((attNotif) => {
      const targetMatch =
        (userId && attNotif.memberId === userId) ||
        (userEmail && (attNotif.memberEmail || '').toLowerCase().trim() === userEmail);
      if (!targetMatch) return;
      const itemId = `user-attendance-${attNotif.notificationId}`;
      items.push({
        id: itemId,
        type: 'general',
        title: attNotif.title || 'Alhamdulillah, presensi Anda berhasil!',
        message: attNotif.message,
        timestamp: 'Presensi QR',
        read: attNotif.notificationStatus === 'read',
        link: '/profile#riwayat-presensi'
      });
    });

    // Personal Kirim Materi status notifications (strictly scoped to this member only)
    const myMaterialSubs = getCachedMaterialSubmissions().filter(
      (sub) =>
        (userId && String(sub.submittedById || '').trim() === String(userId).trim()) ||
        (userEmail && String(sub.submittedByEmail || '').toLowerCase().trim() === userEmail)
    );
    myMaterialSubs.slice(0, 15).forEach((sub) => {
      if (sub.status === 'APPROVED') {
        items.push({
          id: `user-material-sub-${sub.id}-APPROVED`,
          type: 'general',
          title: `Materi Disetujui: ${sub.judul}`,
          message:
            'Selamat! Materi Anda telah disetujui oleh Admin dan sekarang sudah tersedia di perpustakaan materi SATU HW JATENG.',
          timestamp: 'Disetujui',
          link: '/materi'
        });
      } else if (sub.status === 'NEEDS_REVISION') {
        items.push({
          id: `user-material-sub-${sub.id}-NEEDS_REVISION-${sub.updatedAt || ''}`,
          type: 'general',
          title: `Perlu Perbaikan: ${sub.judul}`,
          message: sub.adminNotes
            ? `Admin meminta perbaikan untuk materi Anda: ${sub.adminNotes}`
            : 'Materi Anda memerlukan perbaikan dari Admin. Silakan buka Riwayat Kiriman untuk memperbaiki.',
          timestamp: 'Perlu Perbaikan',
          link: '/?kirimMateri=history'
        });
      } else if (sub.status === 'REJECTED') {
        items.push({
          id: `user-material-sub-${sub.id}-REJECTED`,
          type: 'general',
          title: `Materi Ditolak: ${sub.judul}`,
          message: sub.adminNotes
            ? `Materi Anda belum dapat disetujui. Alasan Admin: ${sub.adminNotes}`
            : 'Mohon maaf, materi Anda belum dapat disetujui oleh Admin.',
          timestamp: 'Ditolak',
          link: '/?kirimMateri=history'
        });
      } else if (sub.status === 'PENDING') {
        items.push({
          id: `user-material-sub-${sub.id}-PENDING`,
          type: 'general',
          title: `Materi Terkirim: ${sub.judul}`,
          message:
            'Terima kasih! Materi Anda berhasil dikirim dan sedang menunggu persetujuan Admin.',
          timestamp: 'Menunggu Review',
          link: '/?kirimMateri=history'
        });
      }
    });

    // Check org-scoped E-Surat distributed letters and pengajuan status updates
    const orgAccess = resolveUserOrgAccess(user);
    if (orgAccess.assignedOrg) {
      const org = orgAccess.assignedOrg;
      const normOrgCode = normalizeEsuratOrgCode(org.code);
      const esuratCache = getCachedEsuratBundle();
      const readDistIds = new Set(
        esuratCache.penerima
          .filter((p) => normalizeEsuratOrgCode(p.org_code) === normOrgCode && p.is_read)
          .map((p) => p.distribusi_id)
      );
      const targetedDist = filterDistribusiForOrg(esuratCache.distribusi, org.code, org.type);
      targetedDist.filter((d) => !readDistIds.has(d.id)).slice(0, 10).forEach((d) => {
        items.push({
          id: `org-esurat-dist-${d.id}-${org.code}`,
          type: 'general',
          title: `Surat Baru dari Kwarwil: ${d.judul_surat || d.perihal}`,
          message: `Nomor ${d.nomor_surat} telah didistribusikan ke ${org.type} ${org.name}.`,
          timestamp: 'E-Surat',
          link: '/kwarda-ptma?subtab=e_surat'
        });
      });

      const myOrgPengajuan = filterPengajuanForOrg(esuratCache.pengajuan, org.code);
      myOrgPengajuan
        .filter((pg) => ['Perlu Perbaikan', 'Disetujui', 'Ditolak', 'Surat Terbit', 'Selesai'].includes(pg.status))
        .slice(0, 10)
        .forEach((pg) => {
          items.push({
            id: `org-esurat-status-${pg.id}-${pg.status}`,
            type: 'general',
            title: `Update E-Surat (${pg.status}): ${pg.perihal}`,
            message: pg.nomor_surat_terbit
              ? `Nomor resmi terbit: ${pg.nomor_surat_terbit}`
              : pg.alasan_penolakan || pg.catatan_admin || `Status pengajuan ${pg.nomor_pengajuan} diperbarui menjadi ${pg.status}.`,
            timestamp: pg.status,
            link: '/kwarda-ptma?subtab=e_surat'
          });
        });
    }
  }

  // Attach read status
  return items.map(item => ({
    ...item,
    read: Boolean(item.read) || isNotificationRead(item.id, readIds, user)
  }));
}

export function calculateUnreadCount(options: {
  user: any;
  adminData?: {
    pendingMembers?: any[];
    pendingTrainingApps?: any[];
    membersWithUpgradeRequests?: any[];
    submittedTaskApps?: any[];
  };
}): number {
  const notifications = buildAllNotifications(options);
  return notifications.filter(n => !n.read).length;
}
