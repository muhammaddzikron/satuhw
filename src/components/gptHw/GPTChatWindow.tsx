import React from 'react';
import { motion } from 'motion/react';
import { GptChatMessage, GptConversationSummary } from '../../services/gptHw/types';
import { GPTChatHeader } from './GPTChatHeader';
import { GPTMessageList } from './GPTMessageList';
import { GPTChatInput } from './GPTChatInput';

interface GPTChatWindowProps {
  assistantName: string;
  assistantSubtitle: string;
  welcomeMessage: string;
  maxQuestionLength: number;
  suggestedQuestions: string[];
  messages: GptChatMessage[];
  isSending: boolean;
  isLoadingConversation: boolean;
  errorMessage: string | null;
  showHistory: boolean;
  conversations: GptConversationSummary[];
  activeConversationId: string | null;
  onToggleHistory: () => void;
  onCloseHistory: () => void;
  onNewChat: () => void;
  onMinimize: () => void;
  onClose: () => void;
  onSend: (text: string) => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => Promise<void>;
  onDismissError: () => void;
}

export const GPTChatWindow: React.FC<GPTChatWindowProps> = ({
  assistantName,
  assistantSubtitle,
  welcomeMessage,
  maxQuestionLength,
  suggestedQuestions,
  messages,
  isSending,
  isLoadingConversation,
  errorMessage,
  showHistory,
  conversations,
  activeConversationId,
  onToggleHistory,
  onCloseHistory,
  onNewChat,
  onMinimize,
  onClose,
  onSend,
  onSelectConversation,
  onDeleteConversation,
  onDismissError
}) => {
  return (
    <motion.section
      role="dialog"
      aria-label={`Asisten AI ${assistantName}`}
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.96 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="fixed z-50 inset-x-2.5 bottom-[74px] top-16 md:inset-auto md:bottom-[88px] md:right-4 2xl:bottom-5 2xl:right-5 md:w-[404px] md:h-[580px] md:max-h-[calc(100vh-7.5rem)] 2xl:max-h-[calc(100vh-5.5rem)] flex flex-col bg-white rounded-2xl md:rounded-3xl shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)] border border-slate-200/90 overflow-hidden"
    >
      <GPTChatHeader
        title={assistantName}
        subtitle={assistantSubtitle}
        showHistory={showHistory}
        onToggleHistory={onToggleHistory}
        onNewChat={onNewChat}
        onMinimize={onMinimize}
        onClose={onClose}
      />

      <GPTMessageList
        assistantName={assistantName}
        welcomeMessage={welcomeMessage}
        suggestedQuestions={suggestedQuestions}
        messages={messages}
        isSending={isSending}
        isLoadingConversation={isLoadingConversation}
        errorMessage={errorMessage}
        showHistory={showHistory}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectSuggestion={(q) => onSend(q)}
        onSelectConversation={onSelectConversation}
        onDeleteConversation={onDeleteConversation}
        onStartNewChat={onNewChat}
        onCloseHistory={onCloseHistory}
        onNavigateSource={onMinimize}
        onDismissError={onDismissError}
      />

      <GPTChatInput
        isSending={isSending}
        maxLength={maxQuestionLength}
        onSend={onSend}
      />
    </motion.section>
  );
};
