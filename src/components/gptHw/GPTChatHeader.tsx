import React from 'react';
import { Bot, History, Minus, Plus, Sparkles, X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface GPTChatHeaderProps {
  title: string;
  subtitle: string;
  showHistory: boolean;
  onToggleHistory: () => void;
  onNewChat: () => void;
  onMinimize: () => void;
  onClose: () => void;
}

export const GPTChatHeader: React.FC<GPTChatHeaderProps> = ({
  title,
  subtitle,
  showHistory,
  onToggleHistory,
  onNewChat,
  onMinimize,
  onClose
}) => {
  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3 bg-gradient-to-r from-emerald-700 via-teal-700 to-sky-700 text-white shrink-0 border-b border-white/15">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
          <Bot size={19} className="text-white" />
          <Sparkles size={10} className="absolute -top-1 -right-1 text-amber-300" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="font-display font-bold text-sm text-white truncate">
              {title}
            </h3>
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-[9px] font-semibold text-emerald-100 shrink-0"
              title="AI Aktif"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
              Aktif
            </span>
          </div>
          <p className="text-[10px] leading-snug text-sky-100/95 line-clamp-2 mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleHistory}
          title="Riwayat Percakapan"
          aria-label="Riwayat Percakapan"
          className={cn(
            'p-1.5 rounded-lg transition-colors cursor-pointer',
            showHistory ? 'bg-white/25 text-white' : 'text-white/80 hover:text-white hover:bg-white/15'
          )}
        >
          <History size={16} />
        </button>
        <button
          type="button"
          onClick={onNewChat}
          title="Percakapan Baru"
          aria-label="Percakapan Baru"
          className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          onClick={onMinimize}
          title="Sembunyikan (Minimize)"
          aria-label="Sembunyikan"
          className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Tutup Jendela Chat"
          aria-label="Tutup"
          className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-rose-500/80 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};
