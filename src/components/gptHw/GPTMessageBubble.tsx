import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  ExternalLink,
  Globe,
  Newspaper,
  Sparkles,
  User as UserIcon
} from 'lucide-react';
import {
  GptChatMessage,
  GptMateriSourceRef,
  GptWebSourceRef
} from '../../services/gptHw/types';
import { cn } from '../../lib/utils';

function isSafeExternalUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatShortRefDate(raw?: string): string {
  if (!raw) return '';
  try {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(d);
  } catch {
    return '';
  }
}

/**
 * Safe inline formatter supporting [label](https://...), raw URLs, **bold**, *italic*, and `inline code`
 * without ever using raw HTML injection.
 */
function renderInlineSegments(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    const k = `${keyPrefix}-${idx}`;
    const mdLinkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (mdLinkMatch && isSafeExternalUrl(mdLinkMatch[2])) {
      return (
        <a
          key={k}
          href={mdLinkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-teal-700 underline decoration-teal-400/70 hover:text-teal-900 break-all"
        >
          {mdLinkMatch[1]}
        </a>
      );
    }
    if (/^https?:\/\/[^\s<>()]+$/.test(part)) {
      const cleanUrl = part.replace(/[.,;:!?)]+$/, '');
      const trailing = part.slice(cleanUrl.length);
      if (isSafeExternalUrl(cleanUrl)) {
        return (
          <React.Fragment key={k}>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-teal-700 underline decoration-teal-400/70 hover:text-teal-900 break-all"
            >
              {cleanUrl}
            </a>
            {trailing}
          </React.Fragment>
        );
      }
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={k} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={k}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-teal-800 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={k} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={k}>{part}</React.Fragment>;
  });
}

/**
 * Safe structured Markdown block renderer (headings, blockquotes, horizontal rules,
 * paragraphs with line-break awareness, bullet lists, numbered lists, and comparison tables).
 */
function renderSafeMarkdown(content: string): React.ReactNode {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal Rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-2 border-slate-200/90" />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      blocks.push(
        <div
          key={`h-${i}`}
          className={cn(
            'font-display font-bold text-slate-900 mt-2.5 mb-1',
            level === 1 ? 'text-sm' : 'text-[13px]'
          )}
        >
          {renderInlineSegments(text, `hi-${i}`)}
        </div>
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-1.5 pl-3 border-l-2 border-teal-500/80 bg-teal-50/40 rounded-r-lg py-1.5 pr-2 text-xs leading-relaxed text-slate-700 space-y-1"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx}>{renderInlineSegments(ql, `bqi-${i}-${qIdx}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Markdown Table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\s*\|[\s:-]+\|/.test(lines[i + 1])
    ) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(trimmed);
      i += 2; // skip header & separator row
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      blocks.push(
        <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-2.5 py-1.5 font-bold text-slate-700 whitespace-nowrap"
                  >
                    {renderInlineSegments(h, `th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="bg-white">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 align-top">
                      {renderInlineSegments(r[cIdx] || '', `td-${i}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Bullet List
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-4 space-y-1 my-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="text-xs leading-relaxed text-slate-700">
              {renderInlineSegments(item, `uli-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered List
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-4 space-y-1 my-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="text-xs leading-relaxed text-slate-700">
              {renderInlineSegments(item, `oli-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Standard Paragraph (group consecutive plain lines while keeping explicit line breaks crisp)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !(
        lines[i].trim().startsWith('|') &&
        i + 1 < lines.length &&
        /^\s*\|[\s:-]+\|/.test(lines[i + 1])
      )
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${i}`} className="text-xs leading-relaxed text-slate-700 my-1.5">
          {paraLines.map((pl, pIdx) => (
            <React.Fragment key={pIdx}>
              {pIdx > 0 && <br />}
              {renderInlineSegments(pl, `pi-${i}-${pIdx}`)}
            </React.Fragment>
          ))}
        </p>
      );
    }
  }

  return blocks;
}

interface GPTMessageBubbleProps {
  message: GptChatMessage;
  onNavigateSource?: () => void;
}

export const GPTMessageBubble: React.FC<GPTMessageBubbleProps> = ({
  message,
  onNavigateSource
}) => {
  const navigate = useNavigate();
  const isUser = message.role === 'user';

  const handleOpenInternalSource = (src: GptMateriSourceRef) => {
    if (src.sourceType === 'artikel') {
      const targetRoute =
        src.internalRoute && src.internalRoute.startsWith('/artikel/')
          ? src.internalRoute
          : src.slug
            ? `/artikel/${src.slug}`
            : '/artikel';
      navigate(targetRoute);
    } else if (src.internalRoute === '/materi') {
      navigate('/materi', {
        state: {
          selectedMateriId: src.id,
          filter: src.kategori === 'ptma' ? 'kwarda' : src.kategori
        }
      });
    } else {
      navigate(src.internalRoute || '/materi');
    }
    if (onNavigateSource) onNavigateSource();
  };

  if (isUser) {
    return (
      <div className="flex items-start justify-end gap-2">
        <div className="max-w-[82%] bg-gradient-to-br from-emerald-600 to-teal-600 text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 shadow-xs">
          <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
            {message.content}
          </p>
        </div>
        <div className="w-7 h-7 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
          <UserIcon size={14} />
        </div>
      </div>
    );
  }

  const internalSources: GptMateriSourceRef[] = Array.isArray(message.sources)
    ? message.sources.slice(0, 5)
    : [];
  const verifiedWebSources: GptWebSourceRef[] = Array.isArray(message.webSources)
    ? message.webSources.filter((w) => w && isSafeExternalUrl(w.url)).slice(0, 4)
    : [];

  const hasAnyReferences = internalSources.length > 0 || verifiedWebSources.length > 0;

  return (
    <div className="flex items-start gap-2.5">
      <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-600 to-sky-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
        <Bot size={15} />
      </div>
      <div className="max-w-[86%] space-y-2 min-w-0">
        <div className="bg-white border border-slate-200/90 rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-2xs break-words">
          {renderSafeMarkdown(message.content)}
        </div>

        {hasAnyReferences && (
          <div className="space-y-2">
            {/* Referensi Internal SATU HW (Materi Khusus, Manajemen Materi, Artikel & Berita) */}
            {internalSources.length > 0 && (
              <div className="bg-emerald-50/75 border border-emerald-200/80 rounded-xl p-2.5 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                  <BookOpen size={11} />
                  Referensi SATU HW ({internalSources.length})
                </p>
                <div className="space-y-1">
                  {internalSources.map((src) => {
                    const extUrl = isSafeExternalUrl(src.driveUrl)
                      ? src.driveUrl
                      : isSafeExternalUrl(src.linkExternal)
                        ? src.linkExternal
                        : undefined;
                    const isCustomOnly = src.sourceType === 'khusus_gpt';
                    const isArticle = src.sourceType === 'artikel';
                    const pubDate = formatShortRefDate(src.tanggalPublikasi);

                    return (
                      <div
                        key={src.id}
                        className="flex items-center justify-between gap-2 bg-white/95 border border-emerald-100 rounded-lg px-2.5 py-1.5"
                      >
                        {isCustomOnly ? (
                          <div className="min-w-0 flex-1 text-left">
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-800">
                              <Sparkles size={11} className="text-amber-500 shrink-0" />
                              <span className="truncate">{src.judul}</span>
                            </span>
                            <span className="block text-[10px] text-teal-700 truncate">
                              Materi Khusus GPT HW &bull; {src.kategoriLabel}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenInternalSource(src)}
                            className="min-w-0 flex-1 text-left group cursor-pointer"
                          >
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-800 group-hover:text-teal-700">
                              {isArticle ? (
                                <Newspaper size={11} className="text-sky-600 shrink-0" />
                              ) : (
                                <BookOpen size={11} className="text-emerald-600 shrink-0" />
                              )}
                              <span className="truncate">{src.judul}</span>
                            </span>
                            <span className="block text-[10px] text-slate-500 truncate">
                              {isArticle
                                ? `Artikel SATU HW${pubDate ? ` • ${pubDate}` : ''}`
                                : src.kategoriLabel}
                            </span>
                          </button>
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          {!isCustomOnly && (
                            <button
                              type="button"
                              onClick={() => handleOpenInternalSource(src)}
                              title={isArticle ? 'Baca artikel di SATU HW' : 'Lihat materi di SATU HW'}
                              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {isArticle ? 'Baca Artikel' : 'Lihat Materi'}
                              <ArrowUpRight size={11} />
                            </button>
                          )}
                          {extUrl && (
                            <a
                              href={extUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={
                                isCustomOnly
                                  ? 'Buka referensi materi khusus'
                                  : 'Buka dokumen / berkas materi'
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-sky-700 bg-sky-50 hover:bg-sky-100 text-[10px] font-semibold transition-colors whitespace-nowrap"
                            >
                              {isCustomOnly ? 'Buka Referensi' : 'Dokumen'}
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Referensi Internet (Verified Real Google Search Results) */}
            {verifiedWebSources.length > 0 && (
              <div className="bg-sky-50/75 border border-sky-200/80 rounded-xl p-2.5 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-800 flex items-center gap-1">
                  <Globe size={11} />
                  Referensi Internet ({verifiedWebSources.length})
                </p>
                <div className="space-y-1">
                  {verifiedWebSources.map((web, idx) => (
                    <div
                      key={`${web.url}-${idx}`}
                      className="flex items-center justify-between gap-2 bg-white/95 border border-sky-100 rounded-lg px-2.5 py-1.5"
                    >
                      <a
                        href={web.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 text-left group"
                      >
                        <span className="block text-[11px] font-semibold text-slate-800 group-hover:text-sky-700 truncate">
                          {web.title}
                        </span>
                        <span className="block text-[10px] text-slate-500 truncate">
                          {web.siteName}
                        </span>
                      </a>
                      <a
                        href={web.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Kunjungi ${web.siteName}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-sky-800 bg-sky-50 hover:bg-sky-100 text-[10px] font-semibold transition-colors shrink-0 whitespace-nowrap"
                      >
                        Kunjungi Website
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
