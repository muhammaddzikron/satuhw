import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { EMagazine } from '../../types';
import {
  buildEmagazineCoverCandidates,
  openDrivePdfDocument
} from '../../utils/emagazineUtils';
import { emagazineService } from '../../services/emagazineService';
import { cn } from '../../lib/utils';

const pdfCoverMemoryCache = new Map<string, string>();
const pdfCoverInFlight = new Map<string, Promise<string | null>>();

async function extractCoverFromPdfOnce(magazine: EMagazine): Promise<string | null> {
  const cacheKey = magazine.google_drive_file_id || magazine.id;
  if (!cacheKey) return null;

  const existing = pdfCoverMemoryCache.get(cacheKey);
  if (existing) return existing;

  const pending = pdfCoverInFlight.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<string | null> => {
    let loadingTask: any = null;
    let pdfDoc: any = null;
    const canvas = document.createElement('canvas');
    try {
      const sessionToken = await emagazineService.ensureSessionToken();
      const opened = await openDrivePdfDocument({
        fileId: magazine.google_drive_file_id,
        pdfUrl: magazine.google_drive_url,
        resourceKey: magazine.resource_key,
        magazineId: magazine.id,
        preview: !magazine.is_published,
        sessionToken
      });
      loadingTask = opened.loadingTask;
      pdfDoc = opened.pdfDoc;

      const page1 = await pdfDoc.getPage(1);
      const vp0 = page1.getViewport({ scale: 1 });
      const scale = Math.min(1.6, Math.max(0.35, 360 / Math.max(1, vp0.width)));
      const vp = page1.getViewport({ scale });

      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return null;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page1.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      page1.cleanup();

      let dataUrl = canvas.toDataURL('image/webp', 0.78);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      }
      if (dataUrl && dataUrl.length > 100) {
        pdfCoverMemoryCache.set(cacheKey, dataUrl);
        return dataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      if (pdfDoc) {
        await pdfDoc.cleanup().catch(() => {});
      }
      if (loadingTask) {
        await loadingTask.destroy().catch(() => {});
      }
      pdfCoverInFlight.delete(cacheKey);
    }
  })();

  pdfCoverInFlight.set(cacheKey, task);
  return task;
}

export const WhatsAppShareIcon: React.FC<{ className?: string; size?: number }> = ({
  className,
  size = 16
}) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="currentColor"
    aria-hidden="true"
    className={cn('shrink-0', className)}
  >
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.34.14 11.91c0 2.1.55 4.15 1.59 5.96L0 24l6.3-1.65a11.87 11.87 0 0 0 5.76 1.47h.01c6.57 0 11.92-5.34 11.92-11.91 0-3.18-1.24-6.17-3.47-8.43Zm-8.46 18.33h-.01a9.89 9.89 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.52-5.27c0-5.46 4.45-9.9 9.92-9.9 2.65 0 5.14 1.03 7.01 2.91a9.84 9.84 0 0 1 2.9 7c0 5.46-4.45 9.89-9.92 9.89Zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.08-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.48-1.75-1.65-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51-.17-.01-.37-.01-.57-.01-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
  </svg>
);

interface EmagazineCoverProps {
  magazine: EMagazine;
  className?: string;
  imgClassName?: string;
  enablePdfFallback?: boolean;
  showSpineEffect?: boolean;
  compactFallback?: boolean;
}

export const EmagazineCover: React.FC<EmagazineCoverProps> = ({
  magazine,
  className,
  imgClassName,
  enablePdfFallback = true,
  showSpineEffect = true,
  compactFallback = false
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cacheKey = magazine.google_drive_file_id || magazine.id;

  const baseCandidates = useMemo(
    () => buildEmagazineCoverCandidates(magazine),
    [magazine.cover_url, magazine.google_drive_file_id, magazine.google_drive_url, magazine.resource_key]
  );

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [pdfFallbackSrc, setPdfFallbackSrc] = useState<string | null>(
    () => pdfCoverMemoryCache.get(cacheKey) || null
  );
  const [isVisible, setIsVisible] = useState(false);
  const [pdfTried, setPdfTried] = useState(false);

  useEffect(() => {
    setCandidateIndex(0);
    setLoaded(false);
    setPdfTried(false);
    setPdfFallbackSrc(pdfCoverMemoryCache.get(cacheKey) || null);
  }, [cacheKey, baseCandidates.join('|')]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '160px 0px', threshold: 0.01 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const allHttpFailed = candidateIndex >= baseCandidates.length;
  const activeSrc = !allHttpFailed ? baseCandidates[candidateIndex] : pdfFallbackSrc;

  useEffect(() => {
    if (!enablePdfFallback || !allHttpFailed || pdfFallbackSrc || pdfTried || !isVisible) {
      return;
    }
    let active = true;
    setPdfTried(true);
    void extractCoverFromPdfOnce(magazine).then((url) => {
      if (!active) return;
      if (url) {
        setPdfFallbackSrc(url);
      }
    });
    return () => {
      active = false;
    };
  }, [enablePdfFallback, allHttpFailed, pdfFallbackSrc, pdfTried, isVisible, magazine]);

  const handleImageError = () => {
    setLoaded(false);
    if (!allHttpFailed) {
      setCandidateIndex((prev) => prev + 1);
    } else if (pdfFallbackSrc) {
      setPdfFallbackSrc(null);
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative w-full h-full overflow-hidden bg-slate-100 select-none',
        className
      )}
    >
      {activeSrc ? (
        <>
          {!loaded && (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-slate-200/70 to-slate-100 animate-pulse" />
          )}
          <img
            key={activeSrc}
            src={activeSrc}
            alt={`Sampul ${magazine.title}`}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={handleImageError}
            className={cn(
              'w-full h-full object-cover object-top bg-white transition-all duration-300',
              loaded ? 'opacity-100' : 'opacity-0',
              imgClassName
            )}
          />
        </>
      ) : (
        <div className="w-full h-full flex flex-col justify-between p-3 sm:p-4 bg-gradient-to-br from-emerald-800 via-emerald-900 to-teal-950 text-white relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-amber-400/15 blur-xl pointer-events-none"
          />
          <div className="flex items-center justify-between gap-1.5 relative z-10">
            <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-200/95">
              <BookOpen size={compactFallback ? 10 : 12} />
              {!compactFallback && 'E-Majalah HW'}
            </span>
          </div>

          <div className="relative z-10 my-auto py-1">
            <p
              className={cn(
                'font-display font-extrabold text-white leading-snug line-clamp-3',
                compactFallback ? 'text-[10px]' : 'text-xs sm:text-sm'
              )}
            >
              {magazine.title}
            </p>
          </div>

          {!compactFallback && (
            <div className="relative z-10 pt-2 border-t border-white/15 flex items-center justify-between text-[10px] text-emerald-100/80 font-mono tabular-nums">
              <span>SATU HW</span>
              <span>{magazine.total_pages} Hal</span>
            </div>
          )}
        </div>
      )}

      {showSpineEffect && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/22 via-black/6 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-[3px] w-px bg-white/30"
          />
        </>
      )}
    </div>
  );
};
