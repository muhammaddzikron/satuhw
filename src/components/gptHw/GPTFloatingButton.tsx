import React from 'react';
import { Bot, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface GPTFloatingButtonProps {
  label?: string;
  unreadHint?: boolean;
  isOpen: boolean;
  onClick: () => void;
}

export const GPTFloatingButton: React.FC<GPTFloatingButtonProps> = ({
  label = 'GPT HW',
  unreadHint = false,
  isOpen,
  onClick
}) => {
  if (isOpen) return null;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, scale: 0.85, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.85, y: 16 }}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.96 }}
      aria-label={`Buka asisten AI ${label}`}
      className={cn(
        'fixed z-50 bottom-[76px] right-3.5 md:bottom-6 md:right-6 safe-bottom',
        'group flex items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-2xl',
        'bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600 text-white',
        'shadow-[0_10px_28px_-4px_rgba(13,148,136,0.45)] hover:shadow-[0_14px_34px_-4px_rgba(13,148,136,0.58)]',
        'border border-white/25 cursor-pointer touch-manipulation transition-shadow'
      )}
    >
      <span className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 backdrop-blur-xs ring-1 ring-white/25 shrink-0">
        <Bot size={20} className="text-white" />
        <Sparkles
          size={11}
          className="absolute -top-1 -right-1 text-amber-300 drop-shadow-xs animate-pulse"
        />
        {unreadHint && (
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-teal-700" />
        )}
      </span>
      <div className="text-left leading-tight">
        <span className="block font-display font-bold text-xs tracking-tight text-white">
          {label}
        </span>
        <span className="block text-[10px] font-medium text-emerald-100/95">
          Asisten AI HW
        </span>
      </div>
    </motion.button>
  );
};
