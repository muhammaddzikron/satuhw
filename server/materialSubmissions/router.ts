import express from 'express';
import type { Response } from 'express';
import {
  checkUserRateLimit,
  requireGptAdmin,
  requireGptAuth,
  resolveVerifiedUserFromLoginPayload,
  signSessionToken,
  type AuthenticatedRequest
} from '../gptHw/accessControl.ts';
import {
  ALLOWED_MATERIAL_CATEGORIES,
  DEFAULT_MATERI_COVER_URL,
  generateSubmissionId,
  isSafeCoverImage,
  isSafeHttpUrl,
  isSafeUploadedDocument,
  loadMaterialSubmissionState,
  mergeSubmissionRecords,
  sanitizeText,
  saveMaterialSubmissionState,
  sortSubmissionsNewestFirst,
  withSubmissionLock,
  type MaterialSubmissionRecord
} from './store.ts';

function isSubmissionOwner(record: MaterialSubmissionRecord, req: AuthenticatedRequest): boolean {
  const user = req.gptUser;
  if (!user) return false;
  const uid = String(user.userId || '').trim();
  const email = String(user.email || '').trim().toLowerCase();
  const recId = String(record.submittedById || '').trim();
  const recEmail = String(record.submittedByEmail || '').trim().toLowerCase();
  return Boolean((uid && recId && uid === recId) || (email && recEmail && email === recEmail));
}

function validateSubmissionInput(body: Record<string, unknown>): {
  ok: true;
  data: {
    judul: string;
    kategori: string;
    driveUrl: string;
    uploadedFileUrl: string;
    uploadedFileName: string;
    uploadedFileMime: string;
    konten: string;
    coverImage: string;
    linkExternal: string;
    submittedByNoKta: string;
    submittedByKwarda: string;
    submittedByQabilah: string;
    clientRequestId: string;
  };
} | { ok: false; error: string } {
  const judul = sanitizeText(body.judul, 200);
  if (judul.length < 3) {
    return { ok: false, error: 'Judul Materi / Modul wajib diisi (minimal 3 karakter).' };
  }

  const kategoriRaw = sanitizeText(body.kategori, 40).toLowerCase();
  if (!ALLOWED_MATERIAL_CATEGORIES.has(kategoriRaw)) {
    return { ok: false, error: 'Kategori / Tingkat Materi tidak valid. Gunakan kategori resmi aplikasi.' };
  }

  const driveUrl = sanitizeText(body.driveUrl, 2000);
  const uploadedFileUrl = typeof body.uploadedFileUrl === 'string' ? body.uploadedFileUrl.trim() : '';
  const uploadedFileName = sanitizeText(body.uploadedFileName, 200);
  const uploadedFileMime = sanitizeText(body.uploadedFileMime, 120);

  if (!driveUrl && !uploadedFileUrl) {
    return {
      ok: false,
      error: 'Harap isi Link Google Drive / berkas materi atau unggah file dokumen terlebih dahulu.'
    };
  }

  if (driveUrl && !isSafeHttpUrl(driveUrl)) {
    return {
      ok: false,
      error: 'Format Link Google Drive / berkas materi tidak valid. Pastikan diawali http:// atau https://.'
    };
  }

  if (uploadedFileUrl && !isSafeUploadedDocument(uploadedFileUrl)) {
    return {
      ok: false,
      error: 'Format berkas dokumen tidak didukung atau ukuran file melebihi batas (maksimal ~1MB untuk unggah langsung). Gunakan Link Google Drive untuk berkas berukuran besar.'
    };
  }

  const linkExternal = sanitizeText(body.linkExternal, 2000);
  if (linkExternal && !isSafeHttpUrl(linkExternal)) {
    return {
      ok: false,
      error: 'Format Link Eksternal / Video YouTube tidak valid. Pastikan diawali http:// atau https://.'
    };
  }

  const rawCover = typeof body.coverImage === 'string' ? body.coverImage.trim() : '';
  let coverImage = DEFAULT_MATERI_COVER_URL;
  if (rawCover) {
    if (isSafeCoverImage(rawCover)) {
      coverImage = rawCover;
    } else {
      // Never block submission due to thumbnail/cover failure; fall back safely to official logo
      coverImage = DEFAULT_MATERI_COVER_URL;
    }
  }

  const konten = sanitizeText(body.konten, 10000);
  const submittedByNoKta = sanitizeText(body.submittedByNoKta, 80);
  const submittedByKwarda = sanitizeText(body.submittedByKwarda, 160);
  const submittedByQabilah = sanitizeText(body.submittedByQabilah, 160);
  const clientRequestId = sanitizeText(body.clientRequestId, 120);

  return {
    ok: true,
    data: {
      judul,
      kategori: kategoriRaw,
      driveUrl,
      uploadedFileUrl,
      uploadedFileName,
      uploadedFileMime,
      konten,
      coverImage,
      linkExternal,
      submittedByNoKta,
      submittedByKwarda,
      submittedByQabilah,
      clientRequestId
    }
  };
}

export function createMaterialSubmissionsRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '4mb' }));

  // 1. Issue verified session token for member / admin
  router.post('/session', async (req, res: Response) => {
    try {
      const verified = await resolveVerifiedUserFromLoginPayload((req.body || {}) as Record<string, unknown>);
      if (!verified) {
        res.status(401).json({ error: 'Sesi pengguna tidak valid. Silakan login kembali.' });
        return;
      }
      const token = signSessionToken(verified);
      res.status(200).json({ token, user: verified });
    } catch {
      res.status(500).json({ error: 'Gagal memverifikasi sesi pengiriman materi.' });
    }
  });

  // 2. Get current authenticated member's own submissions only
  router.get('/mine', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await loadMaterialSubmissionState();
      const mine = sortSubmissionsNewestFirst(
        state.submissions.filter((item) => isSubmissionOwner(item, req))
      );
      res.status(200).json({ submissions: mine });
    } catch {
      res.status(500).json({ error: 'Gagal memuat riwayat kiriman materi Anda.' });
    }
  });

  // 3. Submit a new material (always forced to status PENDING on server)
  router.post('/', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.gptUser!;
      const rate = checkUserRateLimit(`material-submit:${user.userId}`, 10, 60);
      if (!rate.allowed) {
        res.status(429).json({
          error: `Terlalu banyak pengiriman dalam waktu singkat. Coba lagi dalam ${rate.retryAfterSeconds} detik.`
        });
        return;
      }

      const validated = validateSubmissionInput((req.body || {}) as Record<string, unknown>);
      if (validated.ok === false) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const lockKey = validated.data.clientRequestId
        ? `create:${user.userId}:${validated.data.clientRequestId}`
        : `create:${user.userId}`;

      const result = await withSubmissionLock(lockKey, async () => {
        const state = await loadMaterialSubmissionState();

        // Double-submit protection via clientRequestId
        if (validated.data.clientRequestId) {
          const dup = state.submissions.find(
            (s) =>
              s.clientRequestId &&
              s.clientRequestId === validated.data.clientRequestId &&
              isSubmissionOwner(s, req)
          );
          if (dup) {
            return { duplicate: true, submission: dup };
          }
        }

        const now = new Date().toISOString();
        const record: MaterialSubmissionRecord = {
          id: generateSubmissionId(),
          judul: validated.data.judul,
          kategori: validated.data.kategori,
          driveUrl: validated.data.driveUrl || undefined,
          uploadedFileUrl: validated.data.uploadedFileUrl || undefined,
          uploadedFileName: validated.data.uploadedFileName || undefined,
          uploadedFileMime: validated.data.uploadedFileMime || undefined,
          konten: validated.data.konten,
          coverImage: validated.data.coverImage,
          linkExternal: validated.data.linkExternal || undefined,
          // Strictly enforce PENDING on server regardless of client payload
          status: 'PENDING',
          submittedById: user.userId,
          submittedByName: user.displayName || 'Anggota HW',
          submittedByEmail: user.email || '',
          submittedByNoKta: validated.data.submittedByNoKta || undefined,
          submittedByKwarda: validated.data.submittedByKwarda || undefined,
          submittedByQabilah: validated.data.submittedByQabilah || undefined,
          submittedAt: now,
          updatedAt: now,
          clientRequestId: validated.data.clientRequestId || undefined,
          statusHistory: [
            {
              status: 'PENDING',
              actorId: user.userId,
              actorName: user.displayName || 'Anggota HW',
              actorRole: 'member',
              note: 'Materi dikirim oleh anggota dan menunggu review Admin.',
              timestamp: now
            }
          ]
        };

        state.submissions = sortSubmissionsNewestFirst([record, ...state.submissions]);
        await saveMaterialSubmissionState(state);
        return { duplicate: false, submission: record };
      });

      res.status(result.duplicate ? 200 : 201).json(result);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan kiriman materi.' });
    }
  });

  // 4. Member revises & resubmits own material when status is NEEDS_REVISION
  router.put('/:id', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.gptUser!;
      const submissionId = sanitizeText(req.params.id, 120);
      if (!submissionId) {
        res.status(400).json({ error: 'ID kiriman materi tidak valid.' });
        return;
      }

      const validated = validateSubmissionInput((req.body || {}) as Record<string, unknown>);
      if (validated.ok === false) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const outcome = await withSubmissionLock(`edit:${submissionId}`, async () => {
        const state = await loadMaterialSubmissionState();
        const idx = state.submissions.findIndex((s) => s.id === submissionId);
        if (idx === -1) {
          return { statusCode: 404, error: 'Data kiriman materi tidak ditemukan.' };
        }
        const existing = state.submissions[idx];
        if (!isSubmissionOwner(existing, req)) {
          return { statusCode: 403, error: 'Anda tidak memiliki akses untuk mengubah kiriman materi ini.' };
        }
        if (existing.status !== 'NEEDS_REVISION') {
          return {
            statusCode: 400,
            error: 'Hanya materi berstatus Perlu Perbaikan yang dapat diperbaiki dan dikirim ulang.'
          };
        }

        const now = new Date().toISOString();
        const updated: MaterialSubmissionRecord = {
          ...existing,
          judul: validated.data.judul,
          kategori: validated.data.kategori,
          driveUrl: validated.data.driveUrl || undefined,
          uploadedFileUrl: validated.data.uploadedFileUrl || undefined,
          uploadedFileName: validated.data.uploadedFileName || undefined,
          uploadedFileMime: validated.data.uploadedFileMime || undefined,
          konten: validated.data.konten,
          coverImage: validated.data.coverImage,
          linkExternal: validated.data.linkExternal || undefined,
          status: 'PENDING',
          updatedAt: now,
          statusHistory: [
            ...(Array.isArray(existing.statusHistory) ? existing.statusHistory : []),
            {
              status: 'PENDING',
              actorId: user.userId,
              actorName: user.displayName || 'Anggota HW',
              actorRole: 'member',
              note: 'Anggota memperbaiki dan mengirim ulang materi untuk ditinjau kembali.',
              timestamp: now
            }
          ]
        };

        state.submissions[idx] = updated;
        state.submissions = sortSubmissionsNewestFirst(state.submissions);
        await saveMaterialSubmissionState(state);
        return { statusCode: 200, submission: updated };
      });

      if ('error' in outcome) {
        res.status(outcome.statusCode).json({ error: outcome.error });
        return;
      }
      res.status(200).json({ submission: outcome.submission });
    } catch {
      res.status(500).json({ error: 'Gagal mengirim ulang perbaikan materi.' });
    }
  });

  // 5. Admin: list all submissions + summary counts
  router.get('/admin', requireGptAuth, requireGptAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await loadMaterialSubmissionState();
      const submissions = sortSubmissionsNewestFirst(state.submissions);
      const counts = {
        total: submissions.length,
        pending: submissions.filter((s) => s.status === 'PENDING').length,
        approved: submissions.filter((s) => s.status === 'APPROVED').length,
        needsRevision: submissions.filter((s) => s.status === 'NEEDS_REVISION').length,
        rejected: submissions.filter((s) => s.status === 'REJECTED').length
      };
      res.status(200).json({ submissions, counts });
    } catch {
      res.status(500).json({ error: 'Gagal memuat daftar materi kiriman anggota.' });
    }
  });

  // 6. Admin: hydrate/merge submissions from Firestore if server restarted on ephemeral storage
  router.post('/admin/sync', requireGptAuth, requireGptAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const incoming = Array.isArray(req.body?.submissions)
        ? (req.body.submissions as MaterialSubmissionRecord[])
        : [];
      const merged = await withSubmissionLock('admin-sync', async () => {
        const state = await loadMaterialSubmissionState();
        state.submissions = mergeSubmissionRecords(state.submissions, incoming);
        await saveMaterialSubmissionState(state);
        return state.submissions;
      });
      res.status(200).json({ submissions: merged });
    } catch {
      res.status(500).json({ error: 'Gagal menyinkronkan antrean materi.' });
    }
  });

  // 7. Admin: review submission (APPROVE / NEEDS_REVISION / REJECT) — strictly idempotent for APPROVE
  router.post(
    '/admin/:id/review',
    requireGptAuth,
    requireGptAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const admin = req.gptUser!;
        const submissionId = sanitizeText(req.params.id, 120);
        const action = sanitizeText(req.body?.action, 32).toUpperCase();
        const adminNotes = sanitizeText(req.body?.adminNotes, 2000);

        if (!submissionId) {
          res.status(400).json({ error: 'ID kiriman materi tidak valid.' });
          return;
        }
        if (!['APPROVE', 'NEEDS_REVISION', 'REJECT'].includes(action)) {
          res.status(400).json({ error: 'Aksi review tidak valid.' });
          return;
        }
        if ((action === 'NEEDS_REVISION' || action === 'REJECT') && adminNotes.length < 3) {
          res.status(400).json({
            error:
              action === 'NEEDS_REVISION'
                ? 'Catatan perbaikan untuk anggota wajib diisi.'
                : 'Alasan penolakan materi wajib diisi.'
          });
          return;
        }

        const outcome = await withSubmissionLock(`review:${submissionId}`, async () => {
          const state = await loadMaterialSubmissionState();
          let idx = state.submissions.findIndex((s) => s.id === submissionId);

          // If submission exists in Firestore but server disk restarted cleanly, accept verified fallback record
          if (idx === -1 && req.body?.fallbackRecord && typeof req.body.fallbackRecord === 'object') {
            const fb = req.body.fallbackRecord as MaterialSubmissionRecord;
            if (fb.id === submissionId && fb.judul && ALLOWED_MATERIAL_CATEGORIES.has(String(fb.kategori || '').toLowerCase())) {
              state.submissions.unshift(fb);
              idx = 0;
            }
          }

          if (idx === -1) {
            return { statusCode: 404, error: 'Data kiriman materi tidak ditemukan.' };
          }

          const existing = state.submissions[idx];

          // Idempotent approval guard: never duplicate catalog publication on repeated clicks
          if (action === 'APPROVE' && existing.status === 'APPROVED') {
            return {
              statusCode: 200,
              alreadyApproved: true,
              submission: existing,
              publishedMateriId: existing.publishedMateriId || `MAT-SUB-${existing.id}`
            };
          }

          const now = new Date().toISOString();
          const nextStatus =
            action === 'APPROVE'
              ? 'APPROVED'
              : action === 'NEEDS_REVISION'
                ? 'NEEDS_REVISION'
                : 'REJECTED';

          const publishedMateriId =
            action === 'APPROVE'
              ? existing.publishedMateriId || `MAT-SUB-${existing.id}`
              : existing.publishedMateriId;

          const updated: MaterialSubmissionRecord = {
            ...existing,
            status: nextStatus,
            reviewedById: admin.userId,
            reviewedByName: admin.displayName || 'Admin HW',
            reviewedAt: now,
            updatedAt: now,
            adminNotes: adminNotes || (action === 'APPROVE' ? 'Disetujui dan dipublikasikan ke katalog materi SATU HW JATENG.' : ''),
            publishedMateriId,
            statusHistory: [
              ...(Array.isArray(existing.statusHistory) ? existing.statusHistory : []),
              {
                status: nextStatus,
                actorId: admin.userId,
                actorName: admin.displayName || 'Admin HW',
                actorRole: 'admin',
                note:
                  adminNotes ||
                  (action === 'APPROVE'
                    ? 'Materi disetujui dan diterbitkan ke perpustakaan materi.'
                    : ''),
                timestamp: now
              }
            ]
          };

          state.submissions[idx] = updated;
          state.submissions = sortSubmissionsNewestFirst(state.submissions);
          await saveMaterialSubmissionState(state);

          return {
            statusCode: 200,
            alreadyApproved: false,
            submission: updated,
            publishedMateriId
          };
        });

        if ('error' in outcome) {
          res.status(outcome.statusCode).json({ error: outcome.error });
          return;
        }
        res.status(200).json(outcome);
      } catch {
        res.status(500).json({ error: 'Gagal memproses keputusan review materi.' });
      }
    }
  );

  return router;
}
