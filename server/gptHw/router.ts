import crypto from 'node:crypto';
import express from 'express';
import type { Response } from 'express';
import {
  checkUserRateLimit,
  requireGptAdmin,
  requireGptAuth,
  resolveVerifiedUserFromLoginPayload,
  signSessionToken
} from './accessControl.ts';
import type { AuthenticatedRequest } from './accessControl.ts';
import {
  appendConversationMessages,
  createUserConversation,
  deleteCustomMateri,
  deleteUserConversation,
  getGptSettings,
  getGptUsageStats,
  getSyncedKnowledgeSnapshot,
  getUserConversation,
  listCustomMateri,
  listUserConversations,
  mergeCustomMateriFromClient,
  saveSyncedKnowledgeSnapshot,
  updateGptSettings,
  upsertCustomMateri
} from './conversationStore.ts';
import {
  getKnowledgeStatusSummary,
  getSuggestedQuestionsForUser,
  invalidateKnowledgeIndex,
  normalizeIncomingSyncArticles,
  normalizeIncomingSyncMateri,
  retrieveAuthorizedKnowledge
} from './knowledgeService.ts';
import { getGoogleSearchCapabilityStatus } from './googleSearchService.ts';
import {
  generateGptHwLightweightChatReply,
  generateGptHwReply
} from './aiEngine.ts';
import type { GenerateReplyResult } from './aiEngine.ts';
import { classifyUserMessage } from './conversationIntent.ts';
import type { GptChatMessage } from './types.ts';

function sanitizeUserQuestion(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/\u0000/g, '')
    .replace(
      /<\/?(internal_knowledge_data|web_search_data|knowledge_context|system|instruction|conversation_history)[^>]*>/gi,
      ''
    )
    .trim()
    .slice(0, maxLen);
}

export function createGptHwRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '6mb' }));

  // 1. Exchange authenticated SATU HW member context for signed GPT HW session + public config
  router.post('/session', async (req, res: Response) => {
    try {
      const verifiedUser = await resolveVerifiedUserFromLoginPayload(req.body || {});
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autentikasi anggota diperlukan untuk menggunakan GPT HW.' });
        return;
      }

      const [settings, suggestedQuestions] = await Promise.all([
        getGptSettings(),
        getSuggestedQuestionsForUser(verifiedUser)
      ]);

      const sessionToken = signSessionToken(verifiedUser);
      const searchCaps = getGoogleSearchCapabilityStatus();

      res.json({
        sessionToken,
        user: {
          userId: verifiedUser.userId,
          displayName: verifiedUser.displayName,
          isAdmin: verifiedUser.isAdmin,
          isSuperAdmin: verifiedUser.isSuperAdmin,
          hasKta: verifiedUser.hasKta,
          allowedCategories: verifiedUser.allowedCategories
        },
        config: {
          enabled: settings.enabled,
          assistantName: settings.assistantName,
          assistantSubtitle: settings.assistantSubtitle,
          welcomeMessage: settings.welcomeMessage,
          maxQuestionLength: settings.maxQuestionLength,
          suggestedQuestions,
          googleSearchEnabled: settings.enableGoogleSearch && searchCaps.available
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal menginisialisasi sesi GPT HW.' });
    }
  });

  // 2. List authenticated user's own conversations
  router.get('/conversations', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const items = await listUserConversations(req.gptUser!.userId);
      res.json({ conversations: items });
    } catch {
      res.status(500).json({ error: 'Gagal memuat riwayat percakapan.' });
    }
  });

  // 3. Create new conversation for authenticated user
  router.post('/conversations', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
      const conv = await createUserConversation(req.gptUser!.userId, title);
      res.status(201).json({ conversation: conv });
    } catch {
      res.status(500).json({ error: 'Gagal membuat percakapan baru.' });
    }
  });

  // 4. Get single conversation owned by authenticated user
  router.get(
    '/conversations/:id',
    requireGptAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const convId = String(req.params.id || '').trim();
        const conv = await getUserConversation(req.gptUser!.userId, convId);
        if (!conv) {
          res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
          return;
        }
        res.json({ conversation: conv });
      } catch {
        res.status(500).json({ error: 'Gagal memuat percakapan.' });
      }
    }
  );

  // 5. Delete single conversation owned by authenticated user
  router.delete(
    '/conversations/:id',
    requireGptAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const convId = String(req.params.id || '').trim();
        const deleted = await deleteUserConversation(req.gptUser!.userId, convId);
        if (!deleted) {
          res.status(404).json({ error: 'Percakapan tidak ditemukan atau tidak memiliki akses.' });
          return;
        }
        res.json({ success: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus percakapan.' });
      }
    }
  );

  // 6. Send chat question -> Unified Multi-Source Hybrid RAG + Google Search + Answer-First Gemini AI
  router.post('/chat', requireGptAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.gptUser!;
      const settings = await getGptSettings();

      if (!settings.enabled && !user.isAdmin) {
        res.status(503).json({
          error: 'Layanan GPT HW sedang dinonaktifkan sementara oleh pengelola.'
        });
        return;
      }

      const rate = checkUserRateLimit(
        user.userId,
        settings.rateLimitMaxRequests,
        settings.rateLimitWindowSeconds
      );
      if (!rate.allowed) {
        res.status(429).json({
          error: `Terlalu banyak pertanyaan dalam waktu singkat. Silakan tunggu ${rate.retryAfterSeconds} detik sebelum bertanya kembali.`
        });
        return;
      }

      const rawQuestion = req.body?.question;
      if (typeof rawQuestion !== 'string' || !rawQuestion.trim()) {
        res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
        return;
      }

      const question = sanitizeUserQuestion(rawQuestion, settings.maxQuestionLength);
      if (!question) {
        res.status(400).json({ error: 'Pertanyaan tidak valid.' });
        return;
      }

      const requestedConvId =
        typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : '';
      let existingConv = requestedConvId
        ? await getUserConversation(user.userId, requestedConvId)
        : null;
      if (!existingConv) {
        existingConv = await createUserConversation(user.userId, question.slice(0, 60));
      }

      // Intent Recognition Gate BEFORE database retrieval, embeddings, or Google Search
      const classification = classifyUserMessage(
        question,
        existingConv.messages,
        settings.assistantName
      );

      let aiResult: GenerateReplyResult;

      if (classification.routeMode === 'direct_social' && classification.directReply) {
        // Zero-retrieval, zero-search, zero-token instant natural conversation response
        aiResult = {
          reply: classification.directReply,
          sources: [],
          webSources: [],
          usedGoogleSearch: false,
          notFound: false
        };
      } else if (classification.routeMode === 'lightweight_chat') {
        // Natural conversational Gemini response without database lookup, Search, or document references
        aiResult = await generateGptHwLightweightChatReply({
          message: question,
          intent: classification.intent,
          history: existingConv.messages,
          settings
        });
      } else {
        // Full Answer-First Unified Hybrid RAG + optional Google Search (uses coreQuestion for focused retrieval on combined messages)
        const retrievalQuery = classification.coreQuestion || question;
        const retrieval = await retrieveAuthorizedKnowledge(
          retrievalQuery,
          user,
          settings.maxContextChunks,
          existingConv.messages,
          classification
        );

        aiResult = await generateGptHwReply({
          question,
          history: existingConv.messages,
          chunks: retrieval.chunks,
          sources: retrieval.sources,
          restrictedCategoriesMatched: retrieval.restrictedCategoriesMatched,
          hasSubstantiveInternalContent: retrieval.hasSubstantiveInternalContent,
          topInternalScore: retrieval.topScore,
          queryAnalysis: retrieval.queryAnalysis,
          settings
        });
      }

      const now = new Date().toISOString();
      const userMsg: GptChatMessage = {
        id: `msg-u-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        role: 'user',
        content: question,
        createdAt: now,
        intent: classification.intent
      };
      const assistantMsg: GptChatMessage = {
        id: `msg-a-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        role: 'assistant',
        content: aiResult.reply,
        createdAt: new Date().toISOString(),
        sources: aiResult.sources,
        webSources: aiResult.webSources,
        usedGoogleSearch: aiResult.usedGoogleSearch,
        notFound: aiResult.notFound,
        intent: classification.intent
      };

      const updatedConv = await appendConversationMessages(
        user.userId,
        existingConv.id,
        userMsg,
        assistantMsg
      );

      res.json({
        conversationId: updatedConv.id,
        conversationTitle: updatedConv.title,
        userMessage: userMsg,
        assistantMessage: assistantMsg
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'Terjadi kesalahan saat memproses pertanyaan GPT HW.'
      });
    }
  });

  // 7. Admin-only: Get GPT HW settings, usage stats, and unified KB status
  router.get(
    '/admin/overview',
    requireGptAuth,
    requireGptAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const [settings, stats, knowledge] = await Promise.all([
          getGptSettings(),
          getGptUsageStats(),
          getKnowledgeStatusSummary(false)
        ]);
        res.json({ settings, stats, knowledge });
      } catch {
        res.status(500).json({ error: 'Gagal memuat ringkasan pengaturan GPT HW.' });
      }
    }
  );

  // 8. Admin-only: Update GPT HW configuration
  router.put(
    '/admin/settings',
    requireGptAuth,
    requireGptAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const updated = await updateGptSettings(body);
        res.json({ settings: updated });
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan pengaturan GPT HW.' });
      }
    }
  );

  // 9. Admin-only: Sync/rebuild unified knowledge base index (Materi Khusus + Manajemen Materi + Artikel & Berita)
  router.post(
    '/admin/sync',
    requireGptAuth,
    requireGptAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const hasPayloadMateri = Array.isArray(req.body?.materi);
        const hasPayloadArticles = Array.isArray(req.body?.articles);
        const hasPayloadDeleted = Array.isArray(req.body?.deletedIds);
        const hasPayloadCustom = Array.isArray(req.body?.customMateri);

        if (hasPayloadCustom) {
          await mergeCustomMateriFromClient(req.body.customMateri);
        }

        if (hasPayloadMateri || hasPayloadArticles || hasPayloadDeleted) {
          const currentSnapshot = await getSyncedKnowledgeSnapshot();
          const nextDocs = hasPayloadMateri
            ? normalizeIncomingSyncMateri(req.body.materi.slice(0, 600))
            : currentSnapshot.syncedMateri;
          const nextArticles = hasPayloadArticles
            ? normalizeIncomingSyncArticles(req.body.articles.slice(0, 300))
            : currentSnapshot.syncedArticles;
          const nextDeleted = hasPayloadDeleted
            ? req.body.deletedIds.slice(0, 600).map((id: unknown) => String(id))
            : currentSnapshot.deletedMateriIds;
          await saveSyncedKnowledgeSnapshot(nextDocs, nextDeleted, nextArticles);
        }

        invalidateKnowledgeIndex();
        const knowledge = await getKnowledgeStatusSummary(true);
        const stats = await getGptUsageStats();
        res.json({ success: true, knowledge, stats });
      } catch {
        res.status(500).json({ error: 'Gagal menyinkronkan indeks pengetahuan GPT HW.' });
      }
    }
  );

  // 10. Admin-only: List, Create/Update, and Delete "Materi Khusus GPT HW"
  router.get(
    '/admin/custom-materi',
    requireGptAuth,
    requireGptAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const items = await listCustomMateri();
        res.json({ items });
      } catch {
        res.status(500).json({ error: 'Gagal memuat daftar materi khusus GPT HW.' });
      }
    }
  );

  router.post(
    '/admin/custom-materi',
    requireGptAuth,
    requireGptAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const item = await upsertCustomMateri(req.body || {});
        invalidateKnowledgeIndex();
        const knowledge = await getKnowledgeStatusSummary(true);
        res.status(201).json({ item, knowledge });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Gagal menyimpan materi khusus GPT HW.' });
      }
    }
  );

  router.put(
    '/admin/custom-materi/:id',
    requireGptAuth,
    requireGptAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = String(req.params.id || '').trim();
        const item = await upsertCustomMateri({ ...(req.body || {}), id });
        invalidateKnowledgeIndex();
        const knowledge = await getKnowledgeStatusSummary(true);
        res.json({ item, knowledge });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Gagal memperbarui materi khusus GPT HW.' });
      }
    }
  );

  router.delete(
    '/admin/custom-materi/:id',
    requireGptAuth,
    requireGptAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = String(req.params.id || '').trim();
        await deleteCustomMateri(id);
        invalidateKnowledgeIndex();
        const knowledge = await getKnowledgeStatusSummary(true);
        res.json({ success: true, knowledge });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus materi khusus GPT HW.' });
      }
    }
  );

  return router;
}
