import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpenCheck,
  Bot,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2
} from 'lucide-react';
import {
  GptChatMessage,
  GptConversationSummary
} from '../../services/gptHw/types';
import { GPTMessageBubble } from './GPTMessageBubble';
import { GPTTypingIndicator } from './GPTTypingIndicator';
import { cn } from '../../lib/utils';

interface GPTMessageListProps {
  assistantName: string;
  welcomeMessage: string;
  suggestedQuestions: string[];
  messages: GptChatMessage[];
  isSending: boolean;
  isLoadingConversation: boolean;
  errorMessage: string | null;
  showHistory: boolean;
  conversations: GptConversationSummary[];
  activeConversationId: string | null;
  onSelectSuggestion: (question: string) => void;
  onSelectConversation: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => Promise<void>;
  onStartNewChat: () => void;
  onCloseHistory: () => void;
  onNavigateSource?: () => void;
  onDismissError: () => void;
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return '';
  }
}

export const GPTMessageList: React.FC<GPTMessageListProps> = ({
  assistantName,
  welcomeMessage,
  suggestedQuestions,
  messages,
  isSending,
  isLoadingConversation,
  errorMessage,
  showHistory,
  conversations,
  activeConversationId,
  onSelectSuggestion,
  onSelectConversation,
  onDeleteConversation,
  onStartNewChat,
  onCloseHistory,
  onNavigateSource,
  onDismissError
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!showHistory) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isSending, showHistory]);

  if (showHistory) {
    return (
      <div className="flex-1 overflow-y-auto bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCloseHistory}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
              aria-label="Kembali ke obrolan"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h4 className="text-xs font-bold text-slate-900">Riwayat Percakapan</h4>
              <p className="text-[10px] text-slate-500">Hanya terlihat oleh akun Anda</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onStartNewChat();
              onCloseHistory();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <Plus size={13} />
            Obrolan Baru
          </button>
        </div>

        {conversations.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-slate-200/70 text-slate-500 flex items-center justify-center mx-auto">
              <MessageSquare size={20} />
            </div>
            <p className="text-xs font-semibold text-slate-700">Belum ada riwayat percakapan</p>
            <p className="text-[11px] text-slate-500 max-w-[230px] mx-auto">
              Mulai bertanya tentang materi Hizbul Wathan untuk menyimpan riwayat belajar Anda.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {conversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isConfirming = confirmDeleteId === conv.id;
              const isDeleting = deletingId === conv.id;

              return (
                <div
                  key={conv.id}
                  className={cn(
                    'rounded-2xl border p-3 transition-colors bg-white',
                    isActive
                      ? 'border-teal-400 ring-1 ring-teal-400/40 bg-teal-50/30'
                      : 'border-slate-200/80 hover:border-teal-300'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onCloseHistory();
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-800 line-clamp-1">
                        {conv.title || 'Percakapan Baru'}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {conv.messageCount} pesan &bull; {formatShortDate(conv.updatedAt)}
                      </p>
                    </button>

                    {isConfirming ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={async () => {
                            setDeletingId(conv.id);
                            try {
                              await onDeleteConversation(conv.id);
                            } finally {
                              setDeletingId(null);
                              setConfirmDeleteId(null);
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isDeleting ? '...' : 'Hapus'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(conv.id)}
                        title="Hapus percakapan"
                        aria-label="Hapus percakapan"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/75 p-3.5 space-y-3.5">
      {isLoadingConversation ? (
        <div className="py-14 text-center space-y-2">
          <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-500 font-medium">Memuat percakapan...</p>
        </div>
      ) : messages.length === 0 ? (
        <div className="space-y-3.5 py-1">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Bot size={18} />
              </div>
              <div>
                <p className="font-display font-bold text-xs text-slate-900 flex items-center gap-1">
                  {assistantName}
                  <Sparkles size={12} className="text-amber-500" />
                </p>
                <p className="text-[10px] font-medium text-teal-700 flex items-center gap-1">
                  <BookOpenCheck size={11} />
                  Pustaka Materi, Artikel &amp; Pencarian HW
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
              {welcomeMessage}
            </p>
          </div>

          {suggestedQuestions.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                Contoh Pertanyaan
              </p>
              <div className="space-y-1.5">
                {suggestedQuestions.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSelectSuggestion(q)}
                    className="w-full text-left px-3 py-2.5 rounded-xl bg-white hover:bg-emerald-50/80 border border-slate-200/90 hover:border-teal-300 text-xs font-medium text-slate-700 hover:text-teal-900 transition-colors cursor-pointer flex items-center justify-between gap-2 shadow-2xs"
                  >
                    <span className="line-clamp-2">{q}</span>
                    <Sparkles size={13} className="text-teal-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {messages.map((msg) => (
            <GPTMessageBubble
              key={msg.id}
              message={msg}
              onNavigateSource={onNavigateSource}
            />
          ))}
          {isSending && <GPTTypingIndicator assistantName={assistantName} />}
        </>
      )}

      {errorMessage && (
        <div className="flex items-start justify-between gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5 text-rose-800">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600" />
            <p className="text-[11px] leading-relaxed font-medium break-words">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-[10px] font-bold text-rose-700 hover:underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
};
