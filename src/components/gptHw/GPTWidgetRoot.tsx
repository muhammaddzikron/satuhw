import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { useAuthStore } from '../../store/useAuthStore';
import { sheetsService } from '../../services/sheetsService';
import { gptConversationService } from '../../services/gptHw/gptConversationService';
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

  const initGptSession = useCallback(async () => {
    if (!isAuthenticated || !user) return;
    try {
      const trainingApps = await sheetsService.getTrainingApplications().catch(() => []);
      const state = await gptConversationService.initSession(
        user,
        token,
        Array.isArray(trainingApps) ? (trainingApps as Array<Record<string, unknown>>) : []
      );
      setSessionState(state);
    } catch (err) {
      console.warn('[GPT HW] Session init deferred:', err);
    }
  }, [isAuthenticated, user, token]);

  // Reset completely on logout; initialize session on login
  useEffect(() => {
    if (!isAuthenticated || !user) {
      gptConversationService.clearSession();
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
    if (!gptConversationService.hasSessionForUser(user.id)) {
      await initGptSession();
    }
    return gptConversationService.hasSessionForUser(user.id);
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
        throw new Error('Sesi GPT HW belum siap. Silakan coba beberapa saat lagi.');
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
    sessionState?.config.assistantSubtitle || 'Asisten Pengetahuan Hizbul Wathan';
  const welcomeMessage =
    sessionState?.config.welcomeMessage ||
    'Assalamu’alaikum! Saya GPT HW, asisten pengetahuan digital SATU HW. Silakan ajukan pertanyaan seputar materi kepanduan, pelatihan, atau kurikulum Hizbul Wathan yang tersedia untuk akun Anda.';
  const maxQuestionLength = sessionState?.config.maxQuestionLength || 800;
  const suggestedQuestions = sessionState?.config.suggestedQuestions || [
    'Apa tujuan dan prinsip dasar Gerakan Kepanduan Hizbul Wathan?',
    'Jelaskan materi kepanduan Umum yang tersedia di SATU HW',
    'Buat ringkasan atau latihan soal dari materi yang dapat saya akses'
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
