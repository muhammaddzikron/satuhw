import React, { useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { cn } from '../../lib/utils';

interface GPTChatInputProps {
  disabled?: boolean;
  isSending: boolean;
  maxLength: number;
  onSend: (text: string) => void;
}

export const GPTChatInput: React.FC<GPTChatInputProps> = ({
  disabled = false,
  isSending,
  maxLength,
  onSend
}) => {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const trimmed = value.trim();
  const canSend = !disabled && !isSending && trimmed.length > 0;

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  };

  const handleSubmit = () => {
    if (!canSend) return;
    onSend(trimmed);
    setValue('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const showCounter = value.length >= Math.floor(maxLength * 0.75);

  return (
    <div className="bg-white border-t border-slate-200/90 px-3 pt-2.5 pb-2.5 shrink-0">
      <div className="flex items-end gap-2 bg-slate-50 border border-slate-200 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/15 rounded-2xl px-3 py-2 transition-all">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          maxLength={maxLength}
          disabled={disabled}
          onChange={(e) => {
            setValue(e.target.value);
            adjustHeight();
          }}
          onKeyDown={handleKeyDown}
          placeholder="Tanyakan sesuatu tentang Hizbul Wathan..."
          aria-label="Tanyakan sesuatu tentang Hizbul Wathan"
          className="flex-1 bg-transparent resize-none border-0 outline-none text-xs text-slate-800 placeholder:text-slate-400 leading-relaxed max-h-[108px] py-1"
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSend}
          aria-label="Kirim pertanyaan"
          className={cn(
            'w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all',
            canSend
              ? 'bg-gradient-to-br from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-xs cursor-pointer active:scale-95'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          )}
        >
          <Send size={14} />
        </button>
      </div>
      <div className="flex items-center justify-between mt-1.5 px-1">
        <p className="text-[9px] text-slate-400">
          Enter kirim &bull; Shift+Enter baris baru
        </p>
        {showCounter && (
          <p className="text-[9px] font-medium text-slate-400">
            {value.length}/{maxLength}
          </p>
        )}
      </div>
    </div>
  );
};
