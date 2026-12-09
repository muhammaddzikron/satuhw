import React from 'react';
import { Bot } from 'lucide-react';

export const GPTTypingIndicator: React.FC<{ assistantName?: string }> = ({
  assistantName = 'GPT HW'
}) => {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-600 to-sky-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
        <Bot size={15} />
      </div>
      <div className="bg-white border border-slate-200/90 rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-2xs flex items-center gap-2">
        <div className="flex items-center gap-1" aria-hidden="true">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-bounce [animation-delay:-0.25s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-bounce [animation-delay:-0.12s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce" />
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          {assistantName} sedang membaca materi &amp; menyusun jawaban...
        </span>
      </div>
    </div>
  );
};
