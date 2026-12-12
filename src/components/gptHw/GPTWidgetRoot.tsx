import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { useAuthStore } from '../../store/useAuthStore';
import { sheetsService } from '../../services/sheetsService';
import { gptConversationService } from '../../services/gptHw/gptConversationService';
import { GPTKnowledgeService } from '../../services/gptHw/gptKnowledgeService';
import {
  GptChatMessage,
  GptConversationSummary,
  GptSessionState
} from '../../services/gptHw/types';
import { GPTFloatingButton } from './GPTFloatingButton';
import { GPTChatWindow } from './GPTChatWindow';

const AUTH_HIDDEN_ROUTES = ['/login', '/register'];

export const GPTWidgetRoot: React.FC = () => {
  const { isAuthenticated, user, token } = useAuthStore();
  const location = useLocation();

  const [sessionState, setSessionState] = useState<GptSessionState | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [conversations, setConversations] = useState<GptConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<GptChatMessage[]>([]);

  const [isSending, setIsSending] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inFlightInitRef = useRef<Promise<boolean> | null>(null);
  const lastInitErrorRef = useRef<string | null>(null);

  const getCachedTrainingApps = (): Array<Record<string, unknown>> => {
    try {
      const raw = localStorage.getItem('training_applications');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const initGptSession = useCallback(async (): Promise<boolean> => {
    if (!isAuthenticated || !user) return false;
    if (inFlightInitRef.current) {
      return await inFlightInitRef.current;
    }

    const promise = (async () => {
      try {
        lastInitErrorRef.current = null;
        const cachedApps = getCachedTrainingApps();
        // Do not let remote Google Apps Script calls block GPT HW session initialization
        const trainingApps = await Promise.race([
          sheetsService.getTrainingApplications().catch(() => cachedApps),
          new Promise<Array<Record<string, unknown>>>((resolve) =>
            setTimeout(() => resolve(cachedApps), 1200)
          )
        ]);
        const state = await gptConversationService.initSession(
          user,
          token,
          Array.isArray(trainingApps) ? (trainingApps as Array<Record<string, unknown>>) : cachedApps
        );
        setSessionState(state);
        return true;
      } catch (err: any) {
        lastInitErrorRef.current = err?.message || 'Gagal menyiapkan sesi GPT HW.';
        console.warn('[GPT HW] Session init deferred:', err);
        return false;
      } finally {
        inFlightInitRef.current = null;
      }
    })();

    inFlightInitRef.current = promise;
    return await promise;
  }, [isAuthenticated, user, token]);

  // Reset completely on logout; initialize session on login
  useEffect(() => {
    if (!isAuthenticated || !user) {
      gptConversationService.clearSession();
      inFlightInitRef.current = null;
      lastInitErrorRef.current = null;
      setSessionState(null);
      setIsOpen(false);
      setShowHistory(false);
      setConversations([]);
      setActiveConversationId(null);
      setMessages([]);
      setErrorMessage(null);
      return;
    }

    initGptSession();
  }, [isAuthenticated, user?.id, initGptSession]);

  // Refresh config live when Admin updates GPT HW settings
  useEffect(() => {
    const handleSettingsUpdated = () => {
      if (isAuthenticated && user) {
        initGptSession();
      }
    };
    window.addEventListener('gpt_hw_settings_updated', handleSettingsUpdated);
    return () => window.removeEventListener('gpt_hw_settings_updated', handleSettingsUpdated);
  }, [isAuthenticated, user, initGptSession]);

  // Auto-sync published articles to GPT HW knowledge index when an Admin publishes/edits/deletes an article
  useEffect(() => {
    if (!isAuthenticated || !user || !sessionState?.user?.isAdmin) return;
    let timer: number | undefined;
    const handleArticlesUpdated = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        GPTKnowledgeService.syncKnowledgeIndex(user, token).catch(() => {});
      }, 600);
    };
    window.addEventListener('articles_updated', handleArticlesUpdated);
    return () => {
      window.removeEventListener('articles_updated', handleArticlesUpdated);
      if (timer) window.clearTimeout(timer);
    };
  }, [isAuthenticated, user, token, sessionState?.user?.isAdmin]);

  const loadConversations = useCallback(async () => {
    try {
      const list = await gptConversationService.listConversations();
      setConversations(list);
    } catch {
      // Non-blocking
    }
  }, []);

  const ensureSessionReady = useCallback(async () => {
    if (!user) return false;
    if (gptConversationService.hasSessionForUser(user.id, user.email)) {
      return true;
    }
    const ok = await initGptSession();
    return ok && gptConversationService.hasSessionForUser(user.id, user.email);
  }, [user, initGptSession]);

  const handleOpenWidget = async () => {
    setIsOpen(true);
    setErrorMessage(null);
    const ready = await ensureSessionReady();
    if (ready) {
      loadConversations();
    }
  };

  const handleToggleHistory = async () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next) {
      const ready = await ensureSessionReady();
      if (ready) loadConversations();
    }
  };

  const handleSelectConversation = async (conversationId: string) => {
    setIsLoadingConversation(true);
    setErrorMessage(null);
    try {
      const conv = await gptConversationService.getConversation(conversationId);
      setActiveConversationId(conv.id);
      setMessages(Array.isArray(conv.messages) ? conv.messages : []);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal membuka riwayat percakapan.');
    } finally {
      setIsLoadingConversation(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    try {
      await gptConversationService.deleteConversation(conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal menghapus percakapan.');
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setShowHistory(false);
    setErrorMessage(null);
  };

  const handleSendMessage = async (question: string) => {
    if (isSending) return;
    setErrorMessage(null);
    setShowHistory(false);

    const optimisticUserMsg: GptChatMessage = {
      id: `temp-u-${Date.now()}`,
      role: 'user',
      content: question,
      createdAt: new Date().toISOString()
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setIsSending(true);

    try {
      const ready = await ensureSessionReady();
      if (!ready) {
        throw new Error(
          lastInitErrorRef.current || 'Sesi GPT HW belum siap. Silakan coba beberapa saat lagi.'
        );
      }

      const result = await gptConversationService.sendMessage({
        question,
        conversationId: activeConversationId
      });

      setActiveConversationId(result.conversationId);
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== optimisticUserMsg.id);
        return [...withoutTemp, result.userMessage, result.assistantMessage];
      });
      loadConversations();
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      setErrorMessage(err?.message || 'Gagal memproses pertanyaan. Silakan coba lagi.');
    } finally {
      setIsSending(false);
    }
  };

  // Strict visibility rule: ONLY show for authenticated members & hide on login/register pages
  if (!isAuthenticated || !user) return null;
  if (AUTH_HIDDEN_ROUTES.includes(location.pathname)) return null;

  // Respect admin enable/disable toggle (Admins can still preview even when disabled for general members)
  const isEnabledForCurrentUser =
    sessionState === null ? true : sessionState.config.enabled || sessionState.user.isAdmin;
  if (!isEnabledForCurrentUser) return null;

  const assistantName = sessionState?.config.assistantName || 'GPT HW';
  const assistantSubtitle =
    sessionState?.config.assistantSubtitle ||
    'Asisten Sahabat HW yang menjadi teman belajar, bertanya, dan mencari referensi materi Hizbul Wathan.';
  const welcomeMessage =
    sessionState?.config.welcomeMessage ||
    'Halo! Saya GPT HW (Asisten Sahabat HW).\n\nTanyakan apa saja seputar Hizbul Wathan — mulai dari pengertian, sejarah, Janji & Undang-Undang Pandu HW, hingga materi pelatihan dari database GPT HW dan Manajemen Materi SATU HW.';
  const maxQuestionLength = sessionState?.config.maxQuestionLength || 800;
  const suggestedQuestions = sessionState?.config.suggestedQuestions || [
    'Apa itu Hizbul Wathan?',
    'Apa isi Undang-Undang Pandu HW?',
    'Apa saja materi Jaya Melati 1?',
    'Jelaskan perbedaan Jaya Melati 1 dan Jaya Melati 2'
  ];

  return (
    <>
      <AnimatePresence>
        {!isOpen && (
          <GPTFloatingButton
            key="gpt-hw-fab"
            label={assistantName}
            unreadHint={messages.length > 0}
            isOpen={isOpen}
            onClick={handleOpenWidget}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <GPTChatWindow
            key="gpt-hw-window"
            assistantName={assistantName}
            assistantSubtitle={assistantSubtitle}
            welcomeMessage={welcomeMessage}
            maxQuestionLength={maxQuestionLength}
            suggestedQuestions={suggestedQuestions}
            messages={messages}
            isSending={isSending}
            isLoadingConversation={isLoadingConversation}
            errorMessage={errorMessage}
            showHistory={showHistory}
            conversations={conversations}
            activeConversationId={activeConversationId}
            onToggleHistory={handleToggleHistory}
            onCloseHistory={() => setShowHistory(false)}
            onNewChat={handleNewChat}
            onMinimize={() => setIsOpen(false)}
            onClose={() => {
              setIsOpen(false);
              setShowHistory(false);
            }}
            onSend={handleSendMessage}
            onSelectConversation={handleSelectConversation}
            onDeleteConversation={handleDeleteConversation}
            onDismissError={() => setErrorMessage(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
};
