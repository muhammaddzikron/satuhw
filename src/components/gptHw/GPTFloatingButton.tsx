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
      title={`${label} — Asisten AI HW`}
      aria-label={`Buka asisten AI ${label}`}
      className={cn(
        'fixed z-40 right-3 bottom-[76px] md:right-4 md:bottom-[88px] 2xl:right-5 2xl:bottom-5 safe-bottom',
        'group flex items-center justify-center gap-2 p-2 2xl:pl-2.5 2xl:pr-3.5 2xl:py-2 rounded-2xl',
        'bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600 text-white',
        'shadow-[0_8px_24px_-4px_rgba(13,148,136,0.42)] hover:shadow-[0_12px_30px_-4px_rgba(13,148,136,0.55)]',
        'border border-white/25 cursor-pointer touch-manipulation transition-shadow'
      )}
    >
      <span className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 backdrop-blur-xs ring-1 ring-white/25 shrink-0">
        <Bot size={19} className="text-white" />
        <Sparkles
          size={10}
          className="absolute -top-1 -right-1 text-amber-300 drop-shadow-xs"
        />
        {unreadHint && (
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-teal-700" />
        )}
      </span>
      <div className="hidden 2xl:block text-left leading-tight">
        <span className="block font-display font-bold text-xs tracking-tight text-white">
          {label}
        </span>
        <span className="block text-[10px] font-medium text-emerald-100/95">
          Asisten AI
        </span>
      </div>
    </motion.button>
  );
};
