import React, { useState } from 'react';
import { Check, Copy, MessageCircle, Send, Share2 } from 'lucide-react';
import { Article } from '../../types';
import { buildSocialShareLinks } from '../../utils/articleUtils';

interface ArticleShareButtonsProps {
  article: Article;
  compact?: boolean;
  onCopied?: () => void;
}

export const ArticleShareButtons: React.FC<ArticleShareButtonsProps> = ({
  article,
  compact = false,
  onCopied
}) => {
  const [copied, setCopied] = useState(false);
  const links = buildSocialShareLinks(article);
  const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(links.url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = links.url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    if (onCopied) onCopied();
    setTimeout(() => setCopied(false), 2200);
  };

  const handleNativeShare = async () => {
    if (!supportsNativeShare) return;
    try {
      await navigator.share({
        title: article.meta_title || article.judul,
        text: article.meta_description || article.cuplikan,
        url: links.url
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const btnBase = compact
    ? 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer'
    : 'inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={links.whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className={`${btnBase} bg-emerald-600 hover:bg-emerald-700 text-white`}
        title="Bagikan ke WhatsApp"
      >
        <MessageCircle size={15} />
        <span>WhatsApp</span>
      </a>

      <a
        href={links.facebook}
        target="_blank"
        rel="noopener noreferrer"
        className={`${btnBase} bg-blue-600 hover:bg-blue-700 text-white`}
        title="Bagikan ke Facebook"
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
          <path d="M13.5 9H16V6h-2.5C11.57 6 10 7.57 10 9.5V11H8v3h2v7h3v-7h2.5l.5-3H13V9.5c0-.28.22-.5.5-.5z" />
        </svg>
        <span>Facebook</span>
      </a>

      <a
        href={links.telegram}
        target="_blank"
        rel="noopener noreferrer"
        className={`${btnBase} bg-sky-600 hover:bg-sky-700 text-white`}
        title="Bagikan ke Telegram"
      >
        <Send size={14} />
        <span>Telegram</span>
      </a>

      <a
        href={links.twitter}
        target="_blank"
        rel="noopener noreferrer"
        className={`${btnBase} bg-slate-900 hover:bg-slate-800 text-white`}
        title="Bagikan ke X (Twitter)"
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
        <span>X</span>
      </a>

      <button
        type="button"
        onClick={handleCopyLink}
        className={`${btnBase} bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200`}
        title="Salin Link Artikel"
      >
        {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
        <span>{copied ? 'Link Tersalin' : 'Salin Link'}</span>
      </button>

      {supportsNativeShare && (
        <button
          type="button"
          onClick={handleNativeShare}
          className={`${btnBase} bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200`}
          title="Bagikan via Perangkat"
        >
          <Share2 size={14} />
          <span>Bagikan</span>
        </button>
      )}
    </div>
  );
};
