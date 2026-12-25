import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageFlip } from 'page-flip';
import type * as PdfJsTypes from 'pdfjs-dist';
import {
  AlertTriangle,
  BookOpen,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns2,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { EMagazine } from '../../types';
import { emagazineService } from '../../services/emagazineService';
import {
  buildEmagazineWhatsappUrl,
  classifyEmagazineError,
  openDrivePdfDocument,
  type EMagazineFriendlyError
} from '../../utils/emagazineUtils';
import { EmagazineCover, WhatsAppShareIcon } from './EmagazineCover';
import { cn } from '../../lib/utils';

interface FlipbookReaderModalProps {
  magazine: EMagazine | null;
  isPreview?: boolean;
  onClose: () => void;
}

const MAX_ZOOM = 2.25;
const MIN_ZOOM = 0.75;
const ZOOM_STEP = 0.25;
const RENDER_BUFFER_RADIUS = 3;
const EVICT_DISTANCE = 8;

function getVisibleSpreadPages(page: number, total: number, isPortrait: boolean): number[] {
  const safePage = Math.max(1, Math.min(total, page));
  if (isPortrait || safePage === 1 || total <= 1) {
    return [safePage];
  }
  const left = safePage % 2 === 0 ? safePage : safePage - 1;
  const right = Math.min(total, left + 1);
  return right > left ? [left, right] : [left];
}

export const FlipbookReaderModal: React.FC<FlipbookReaderModalProps> = ({
  magazine,
  isPreview = false,
  onClose
}) => {
  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const bookMountRef = useRef<HTMLDivElement | null>(null);
  const thumbScrollRef = useRef<HTMLDivElement | null>(null);

  const pageFlipRef = useRef<PageFlip | null>(null);
  const pdfDocRef = useRef<PdfJsTypes.PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<PdfJsTypes.PDFDocumentLoadingTask | null>(null);
  const pageElementsRef = useRef<HTMLDivElement[]>([]);
  const renderedZoomRef = useRef<Map<number, number>>(new Map());
  const inFlightPagesRef = useRef<Map<number, Promise<void>>>(new Map());
  const activeRenderTasksRef = useRef<Map<number, PdfJsTypes.RenderTask>>(new Map());
  const pageFlipSizeKeyRef = useRef<string>('');
  const zoomRef = useRef<number>(1);
  const currentPageRef = useRef<number>(1);

  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [error, setError] = useState<EMagazineFriendlyError | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [totalPages, setTotalPages] = useState<number>(magazine?.total_pages || 1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [jumpInput, setJumpInput] = useState<string>('1');
  const [pageRatio, setPageRatio] = useState<number>(magazine?.cover_aspect_ratio || 0.707);

  const [zoom, setZoom] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'auto' | 'single' | 'spread'>('auto');
  const [showThumbnails, setShowThumbnails] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight - 130 : 680
  });

  const [thumbnailUrls, setThumbnailUrls] = useState<Record<number, string>>({});
  const thumbInFlightRef = useRef<Set<number>>(new Set());
  const thumbQueueRef = useRef<number[]>([]);
  const thumbWorkerRunningRef = useRef<boolean>(false);
  const thumbUrlsRef = useRef<Record<number, string>>({});

  zoomRef.current = zoom;
  currentPageRef.current = currentPage;
  thumbUrlsRef.current = thumbnailUrls;

  // 1. Lock body scroll & restore exact scroll position on close
  useEffect(() => {
    if (!magazine) return;
    const prevScrollY = window.scrollY;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'contain';

    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overscrollBehavior = prevOverscroll;
      window.scrollTo({ top: prevScrollY, behavior: 'instant' as ScrollBehavior });
    };
  }, [magazine]);

  // 2. Escape, Arrow, and Zoom keyboard shortcuts
  useEffect(() => {
    if (!magazine) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (e.key === 'Escape') {
        e.preventDefault();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onClose();
        return;
      }
      if (isInput) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        pageFlipRef.current?.flipNext('bottom');
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        pageFlipRef.current?.flipPrev('bottom');
      } else if (e.key === 'Home') {
        e.preventDefault();
        pageFlipRef.current?.flip(0, 'top');
      } else if (e.key === 'End') {
        e.preventDefault();
        if (totalPages > 0) pageFlipRef.current?.flip(totalPages - 1, 'bottom');
      } else if ((e.key === '+' || e.key === '=') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))));
      } else if (e.key === '-' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))));
      } else if (e.key === '0' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [magazine, onClose, totalPages]);

  // 3. Measure stage viewport dynamically with debounce to avoid PageFlip rebuild thrashing
  useEffect(() => {
    let timer: number | null = null;
    const applySize = () => {
      let nextW = window.innerWidth;
      let nextH = Math.max(320, window.innerHeight - 136);
      if (stageViewportRef.current) {
        const rect = stageViewportRef.current.getBoundingClientRect();
        if (rect.width > 120 && rect.height > 120) {
          nextW = Math.round(rect.width);
          nextH = Math.round(rect.height);
        }
      }
      setStageSize((prev) => {
        if (Math.abs(prev.width - nextW) <= 8 && Math.abs(prev.height - nextH) <= 8) {
          return prev;
        }
        return { width: nextW, height: nextH };
      });
    };

    const scheduleSize = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(applySize, 140);
    };

    applySize();
    const ro = typeof ResizeObserver !== 'undefined' && stageViewportRef.current
      ? new ResizeObserver(scheduleSize)
      : null;
    if (ro && stageViewportRef.current) ro.observe(stageViewportRef.current);
    window.addEventListener('resize', scheduleSize);
    window.addEventListener('orientationchange', scheduleSize);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleSize);
      window.removeEventListener('orientationchange', scheduleSize);
    };
  }, [showThumbnails]);

  // Ctrl/Cmd + mouse wheel zoom on reading stage
  useEffect(() => {
    const el = stageViewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const canUseSpread = stageSize.width >= 768;

  const layoutMetrics = useMemo(() => {
    const padX = stageSize.width < 640 ? 16 : 96;
    const padY = stageSize.height < 520 ? 16 : 32;
    const availW = Math.max(240, stageSize.width - padX);
    const availH = Math.max(260, stageSize.height - padY);

    const autoPortrait = stageSize.width < 768 || stageSize.width < stageSize.height * 0.92;
    const isPortraitMode =
      !canUseSpread
        ? true
        : viewMode === 'single'
          ? true
          : viewMode === 'spread'
            ? false
            : autoPortrait;
    const safeRatio = Math.max(0.45, Math.min(1.45, pageRatio || 0.707));

    let singleW: number;
    let singleH: number;

    if (isPortraitMode) {
      singleW = Math.min(availW, availH * safeRatio);
      singleH = singleW / safeRatio;
    } else {
      const maxSpreadW = availW;
      singleW = Math.min(maxSpreadW / 2, availH * safeRatio);
      singleH = singleW / safeRatio;
    }

    const finalSingleW = Math.max(200, Math.floor(singleW));
    const finalSingleH = Math.max(260, Math.floor(singleH));
    return {
      isPortraitMode,
      singleW: finalSingleW,
      singleH: finalSingleH,
      spreadW: isPortraitMode ? finalSingleW : finalSingleW * 2
    };
  }, [stageSize, pageRatio, viewMode, canUseSpread]);

  const renderPageIntoSlot = useCallback(
    async (pageNum: number, singleW: number, forceUpgrade = false) => {
      const pdfDoc = pdfDocRef.current;
      if (!pdfDoc) return;
      if (pageNum < 1 || pageNum > pdfDoc.numPages) return;

      const currentZoomBoost = zoomRef.current > 1.15 ? Math.min(zoomRef.current, 2.0) : 1.15;
      const existingZoom = renderedZoomRef.current.get(pageNum);
      if (existingZoom !== undefined && (!forceUpgrade || existingZoom >= currentZoomBoost - 0.05)) {
        return;
      }

      if (!forceUpgrade && inFlightPagesRef.current.has(pageNum)) {
        return inFlightPagesRef.current.get(pageNum);
      }

      // Cancel any prior render task on this page before starting a fresh high-res render
      const priorTask = activeRenderTasksRef.current.get(pageNum);
      if (priorTask) {
        try {
          priorTask.cancel();
        } catch {
          // ignore
        }
        activeRenderTasksRef.current.delete(pageNum);
      }

      const slotEl = pageElementsRef.current[pageNum - 1];
      if (!slotEl) return;

      const taskPromise = (async () => {
        const setSlotStatus = (text: string, isRetryableError = false) => {
          const placeholder = slotEl.querySelector('.emag-page-loading') as HTMLElement | null;
          if (!placeholder) return;
          placeholder.style.display = 'flex';
          placeholder.style.opacity = '1';
          const label = placeholder.querySelector('.emag-page-loading-label');
          if (label) label.textContent = text;
          const existingBtn = placeholder.querySelector('.emag-page-retry-btn');
          if (existingBtn) existingBtn.remove();
          if (isRetryableError) {
            placeholder.classList.remove('pointer-events-none');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
              'emag-page-retry-btn mt-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs cursor-pointer';
            btn.textContent = 'Muat Ulang Halaman';
            btn.onclick = (ev) => {
              ev.stopPropagation();
              placeholder.classList.add('pointer-events-none');
              btn.remove();
              setSlotStatus(`MEMUAT HALAMAN ${pageNum}...`, false);
              renderedZoomRef.current.delete(pageNum);
              void renderPageIntoSlot(pageNum, singleW, true);
            };
            placeholder.appendChild(btn);
          } else {
            placeholder.classList.add('pointer-events-none');
          }
        };

        const attemptRender = async () => {
          const page = await pdfDoc.getPage(pageNum);
          if (pdfDocRef.current !== pdfDoc) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
          const desiredPxW = Math.max(480, Math.round(singleW * dpr * currentZoomBoost));
          const scale = Math.min(3.2, Math.max(0.5, desiredPxW / Math.max(1, baseViewport.width)));
          const viewport = page.getViewport({ scale });

          // Render onto a fresh canvas then swap atomically to avoid flicker & PDF.js concurrent-canvas errors
          const nextCanvas = document.createElement('canvas');
          nextCanvas.className =
            'emag-page-canvas absolute inset-0 w-full h-full block object-contain bg-white select-none z-[1]';
          nextCanvas.width = Math.max(1, Math.floor(viewport.width));
          nextCanvas.height = Math.max(1, Math.floor(viewport.height));

          const ctx = nextCanvas.getContext('2d', { alpha: false });
          if (!ctx) return;

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);

          const renderTask = page.render({
            canvasContext: ctx,
            viewport,
            canvas: nextCanvas
          });
          activeRenderTasksRef.current.set(pageNum, renderTask);

          await renderTask.promise;

          if (pdfDocRef.current !== pdfDoc || pageElementsRef.current[pageNum - 1] !== slotEl) {
            nextCanvas.width = 0;
            nextCanvas.height = 0;
            return;
          }

          const prevCanvas = slotEl.querySelector('canvas.emag-page-canvas') as HTMLCanvasElement | null;
          if (prevCanvas) {
            prevCanvas.replaceWith(nextCanvas);
            prevCanvas.width = 0;
            prevCanvas.height = 0;
          } else {
            slotEl.appendChild(nextCanvas);
          }

          renderedZoomRef.current.set(pageNum, currentZoomBoost);

          const placeholder = slotEl.querySelector('.emag-page-loading') as HTMLElement | null;
          if (placeholder) {
            placeholder.style.opacity = '0';
            placeholder.style.display = 'none';
          }
          page.cleanup();
        };

        try {
          await attemptRender();
        } catch (err: any) {
          if (err?.name === 'RenderingCancelledException') {
            return;
          }
          // One automatic retry after a brief delay for transient range/network blips
          if (pdfDocRef.current === pdfDoc && pageElementsRef.current[pageNum - 1] === slotEl) {
            try {
              await new Promise((r) => window.setTimeout(r, 450));
              if (pdfDocRef.current === pdfDoc && pageElementsRef.current[pageNum - 1] === slotEl) {
                await attemptRender();
                return;
              }
            } catch (retryErr: any) {
              if (retryErr?.name !== 'RenderingCancelledException') {
                console.warn(`[E-Majalah] Gagal merender halaman ${pageNum}:`, retryErr);
                setSlotStatus(`Halaman ${pageNum} gagal dimuat`, true);
              }
            }
          }
        } finally {
          activeRenderTasksRef.current.delete(pageNum);
          if (inFlightPagesRef.current.get(pageNum) === taskPromise) {
            inFlightPagesRef.current.delete(pageNum);
          }
        }
      })();

      inFlightPagesRef.current.set(pageNum, taskPromise);
      return taskPromise;
    },
    []
  );

  const cleanupDistantPages = useCallback((centerPage: number) => {
    for (const renderedPage of Array.from<number>(renderedZoomRef.current.keys())) {
      if (Math.abs(renderedPage - centerPage) > EVICT_DISTANCE) {
        const slotEl = pageElementsRef.current[renderedPage - 1];
        const canvas = slotEl?.querySelector('canvas.emag-page-canvas') as HTMLCanvasElement | null;
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          canvas.remove();
        }
        const placeholder = slotEl?.querySelector('.emag-page-loading') as HTMLElement | null;
        if (placeholder) {
          placeholder.style.display = 'flex';
          placeholder.style.opacity = '1';
        }
        renderedZoomRef.current.delete(renderedPage);
      }
    }
  }, []);

  const renderVisibleWindow = useCallback(
    (centerPage: number) => {
      const pdfDoc = pdfDocRef.current;
      if (!pdfDoc) return;
      const maxP = pdfDoc.numPages;
      const start = Math.max(1, centerPage - RENDER_BUFFER_RADIUS);
      const end = Math.min(maxP, centerPage + RENDER_BUFFER_RADIUS);

      const primaryPages = getVisibleSpreadPages(centerPage, maxP, layoutMetrics.isPortraitMode);
      const primarySet = new Set(primaryPages);
      const bufferPages: number[] = [];
      for (let offset = 0; offset <= RENDER_BUFFER_RADIUS; offset++) {
        if (centerPage + offset <= end && !primarySet.has(centerPage + offset)) {
          bufferPages.push(centerPage + offset);
        }
        if (offset > 0 && centerPage - offset >= start && !primarySet.has(centerPage - offset)) {
          bufferPages.push(centerPage - offset);
        }
      }

      const runOrdered = async () => {
        // Render visible spread first so current page(s) appear immediately without competing with prefetch requests
        await Promise.all(primaryPages.map((p) => renderPageIntoSlot(p, layoutMetrics.singleW, false)));
        for (const p of bufferPages) {
          if (pdfDocRef.current !== pdfDoc) return;
          await renderPageIntoSlot(p, layoutMetrics.singleW, false);
        }
      };

      void runOrdered();
      cleanupDistantPages(centerPage);
    },
    [cleanupDistantPages, layoutMetrics.isPortraitMode, layoutMetrics.singleW, renderPageIntoSlot]
  );

  // Re-render visible spread crisply when zoomed in
  useEffect(() => {
    if (!pdfDocRef.current || loading || error) return;
    if (zoom <= 1.15) return;
    const timer = window.setTimeout(() => {
      const visible = getVisibleSpreadPages(currentPage, totalPages, layoutMetrics.isPortraitMode);
      for (const p of visible) {
        void renderPageIntoSlot(p, layoutMetrics.singleW, true);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [zoom, currentPage, totalPages, layoutMetrics.isPortraitMode, layoutMetrics.singleW, loading, error, renderPageIntoSlot]);

  // 4. Load PDF document (local asset or Drive Proxy) + initialize metadata
  useEffect(() => {
    if (!magazine) return;
    const abortCtrl = new AbortController();
    let cancelled = false;

    const cleanupPdfAndFlip = async () => {
      for (const task of activeRenderTasksRef.current.values()) {
        try {
          task.cancel();
        } catch {
          // ignore
        }
      }
      activeRenderTasksRef.current.clear();
      inFlightPagesRef.current.clear();
      renderedZoomRef.current.clear();
      thumbQueueRef.current = [];
      thumbInFlightRef.current.clear();
      thumbWorkerRunningRef.current = false;

      if (pageFlipRef.current) {
        try {
          pageFlipRef.current.destroy();
        } catch {
          // ignore
        }
        pageFlipRef.current = null;
      }
      pageFlipSizeKeyRef.current = '';

      for (const el of pageElementsRef.current) {
        const canvas = el.querySelector('canvas.emag-page-canvas') as HTMLCanvasElement | null;
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
      pageElementsRef.current = [];

      if (bookMountRef.current) {
        bookMountRef.current.innerHTML = '';
      }

      if (pdfDocRef.current) {
        try {
          await pdfDocRef.current.cleanup();
        } catch {
          // ignore
        }
        pdfDocRef.current = null;
      }

      if (loadingTaskRef.current) {
        try {
          await loadingTaskRef.current.destroy();
        } catch {
          // ignore
        }
        loadingTaskRef.current = null;
      }
    };

    const bootReader = async () => {
      setLoading(true);
      setLoadProgress(0);
      setError(null);
      setCurrentPage(1);
      setJumpInput('1');
      setZoom(1);
      setThumbnailUrls({});
      thumbInFlightRef.current.clear();
      thumbQueueRef.current = [];

      await cleanupPdfAndFlip();
      if (cancelled) return;

      try {
        const sessionToken = await emagazineService.ensureSessionToken();
        const { loadingTask, pdfDoc } = await openDrivePdfDocument({
          fileId: magazine.google_drive_file_id,
          pdfUrl: magazine.google_drive_url,
          resourceKey: magazine.resource_key,
          magazineId: magazine.id,
          preview: isPreview || !magazine.is_published,
          sessionToken,
          signal: abortCtrl.signal,
          onProgress: (pct) => {
            if (!cancelled) setLoadProgress(pct);
          }
        });

        loadingTaskRef.current = loadingTask;
        if (cancelled) {
          await pdfDoc.cleanup().catch(() => {});
          await loadingTask.destroy().catch(() => {});
          return;
        }

        pdfDocRef.current = pdfDoc;
        const count = Math.max(1, Number(pdfDoc.numPages || 1));
        setTotalPages(count);

        const page1 = await pdfDoc.getPage(1);
        const vp1 = page1.getViewport({ scale: 1 });
        if (vp1.width > 0 && vp1.height > 0) {
          setPageRatio(Number((vp1.width / vp1.height).toFixed(4)));
        }

        setLoading(false);

        if (!isPreview && magazine.is_published) {
          void emagazineService.incrementViewCount(magazine);
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        const friendly = (err as EMagazineFriendlyError)?.title
          ? (err as EMagazineFriendlyError)
          : classifyEmagazineError(err);
        setError(friendly);
        setLoading(false);
      }
    };

    void bootReader();

    return () => {
      cancelled = true;
      abortCtrl.abort();
      void cleanupPdfAndFlip();
    };
  }, [magazine, isPreview, retryNonce]);

  // 5. Mount or rebuild StPageFlip instance when PDF is loaded or container geometry changes
  useEffect(() => {
    const pdfDoc = pdfDocRef.current;
    const mountEl = bookMountRef.current;
    if (loading || error || !pdfDoc || !mountEl) return;

    const sizeKey = `${layoutMetrics.singleW}x${layoutMetrics.singleH}:${layoutMetrics.isPortraitMode ? 'P' : 'L'}:${totalPages}`;
    if (pageFlipSizeKeyRef.current === sizeKey && pageFlipRef.current) {
      return;
    }

    const preservePageIdx = Math.max(0, Math.min(totalPages - 1, currentPageRef.current - 1));

    for (const task of activeRenderTasksRef.current.values()) {
      try {
        task.cancel();
      } catch {
        // ignore
      }
    }
    activeRenderTasksRef.current.clear();
    inFlightPagesRef.current.clear();
    renderedZoomRef.current.clear();

    if (pageFlipRef.current) {
      try {
        pageFlipRef.current.destroy();
      } catch {
        // ignore
      }
      pageFlipRef.current = null;
    }

    mountEl.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'emag-flipbook-container select-none';
    mountEl.appendChild(wrapper);

    const slots: HTMLDivElement[] = [];
    for (let i = 1; i <= totalPages; i++) {
      const pageEl = document.createElement('div');
      const isHardCover = i === 1 || (i === totalPages && totalPages > 1);
      pageEl.className =
        'emag-page relative bg-white overflow-hidden shadow-[inset_0_0_24px_rgba(15,23,42,0.06)]';
      pageEl.setAttribute('data-density', isHardCover ? 'hard' : 'soft');
      pageEl.style.width = `${layoutMetrics.singleW}px`;
      pageEl.style.height = `${layoutMetrics.singleH}px`;

      const placeholder = document.createElement('div');
      placeholder.className =
        'emag-page-loading absolute inset-0 z-[2] flex flex-col items-center justify-center gap-2 bg-slate-50 text-slate-400 transition-opacity duration-200 pointer-events-none';
      const label = document.createElement('span');
      label.className = 'emag-page-loading-label text-[11px] font-mono tabular-nums font-semibold tracking-wider text-slate-400';
      label.textContent = `HALAMAN ${i}`;
      placeholder.appendChild(label);
      pageEl.appendChild(placeholder);

      const spineShadow = document.createElement('div');
      spineShadow.className =
        'pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-slate-950/10 to-transparent opacity-60 z-10';
      pageEl.appendChild(spineShadow);

      wrapper.appendChild(pageEl);
      slots.push(pageEl);
    }
    pageElementsRef.current = slots;

    try {
      const flip = new PageFlip(wrapper, {
        width: layoutMetrics.singleW,
        height: layoutMetrics.singleH,
        size: 'fixed',
        minWidth: 200,
        maxWidth: 1600,
        minHeight: 240,
        maxHeight: 2000,
        startPage: preservePageIdx,
        drawShadow: true,
        flippingTime: 600,
        usePortrait: layoutMetrics.isPortraitMode,
        startZIndex: 10,
        autoSize: false,
        maxShadowOpacity: 0.48,
        showCover: true,
        mobileScrollSupport: false,
        swipeDistance: 24,
        clickEventForward: true,
        useMouseEvents: true,
        showPageCorners: true,
        disableFlipByClick: false
      });

      flip.loadFromHTML(slots);
      flip.on('flip', (e: any) => {
        const nextIdx = Number(e?.data ?? 0);
        const nextPage = Math.max(1, Math.min(totalPages, nextIdx + 1));
        setCurrentPage(nextPage);
        setJumpInput(String(nextPage));
      });

      pageFlipRef.current = flip;
      pageFlipSizeKeyRef.current = sizeKey;

      renderVisibleWindow(preservePageIdx + 1);
    } catch (err) {
      setError(classifyEmagazineError(err));
    }
  }, [loading, error, layoutMetrics, totalPages, renderVisibleWindow]);

  useEffect(() => {
    if (!loading && !error && pdfDocRef.current && pageElementsRef.current.length > 0) {
      renderVisibleWindow(currentPage);
    }
  }, [currentPage, loading, error, renderVisibleWindow]);

  // 6. Lazy-render thumbnails via IntersectionObserver so 300-page books open instantly
  useEffect(() => {
    if (!showThumbnails || !pdfDocRef.current || loading || error) return;
    const container = thumbScrollRef.current;
    if (!container) return;

    let cancelled = false;
    const pdfDoc = pdfDocRef.current;

    const drainQueue = async () => {
      if (thumbWorkerRunningRef.current) return;
      thumbWorkerRunningRef.current = true;
      try {
        while (!cancelled && thumbQueueRef.current.length > 0) {
          const p = thumbQueueRef.current.shift()!;
          if (thumbUrlsRef.current[p] || thumbInFlightRef.current.has(p)) continue;
          thumbInFlightRef.current.add(p);
          try {
            const page = await pdfDoc.getPage(p);
            if (cancelled || pdfDocRef.current !== pdfDoc) {
              page.cleanup();
              break;
            }
            const vp0 = page.getViewport({ scale: 1 });
            const scale = Math.min(0.42, 108 / Math.max(1, vp0.width));
            const vp = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.floor(vp.width));
            canvas.height = Math.max(1, Math.floor(vp.height));
            const ctx = canvas.getContext('2d', { alpha: false });
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
              const url = canvas.toDataURL('image/jpeg', 0.7);
              if (!cancelled && pdfDocRef.current === pdfDoc) {
                setThumbnailUrls((prev) => ({ ...prev, [p]: url }));
              }
            }
            canvas.width = 0;
            canvas.height = 0;
            page.cleanup();
            // Yield briefly so reading page turns remain smooth
            await new Promise((r) => window.setTimeout(r, 12));
          } catch {
            // skip failed thumbnail gently
          } finally {
            thumbInFlightRef.current.delete(p);
          }
        }
      } finally {
        thumbWorkerRunningRef.current = false;
      }
    };

    const enqueuePage = (p: number) => {
      if (p < 1 || p > totalPages) return;
      if (thumbUrlsRef.current[p] || thumbInFlightRef.current.has(p)) return;
      if (!thumbQueueRef.current.includes(p)) {
        thumbQueueRef.current.push(p);
      }
      void drainQueue();
    };

    // Scroll active page thumbnail into view gently when drawer opens
    const activeBtn = container.querySelector(`[data-thumb-page="${currentPageRef.current}"]`) as HTMLElement | null;
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    }

    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const pageAttr = Number((entry.target as HTMLElement).dataset.thumbPage || 0);
            if (pageAttr > 0) enqueuePage(pageAttr);
          }
        },
        {
          root: container,
          rootMargin: '260px 0px',
          threshold: 0.01
        }
      );

      const items = container.querySelectorAll('[data-thumb-page]');
      items.forEach((el) => io.observe(el));

      return () => {
        cancelled = true;
        thumbQueueRef.current = [];
        io.disconnect();
      };
    }

    // Fallback for environments without IntersectionObserver: render around currentPage
    const fallbackStart = Math.max(1, currentPageRef.current - 6);
    const fallbackEnd = Math.min(totalPages, currentPageRef.current + 12);
    for (let p = fallbackStart; p <= fallbackEnd; p++) {
      enqueuePage(p);
    }

    return () => {
      cancelled = true;
      thumbQueueRef.current = [];
    };
  }, [showThumbnails, totalPages, loading, error]);

  if (!magazine) return null;

  const handleGoFirst = () => {
    pageFlipRef.current?.flip(0, 'top');
  };

  const handleGoPrev = () => {
    pageFlipRef.current?.flipPrev('bottom');
  };

  const handleGoNext = () => {
    pageFlipRef.current?.flipNext('bottom');
  };

  const handleGoLast = () => {
    if (totalPages > 0) {
      pageFlipRef.current?.flip(totalPages - 1, 'bottom');
    }
  };

  const handleJumpToPage = (targetPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, Math.floor(targetPage)));
    setJumpInput(String(clamped));
    if (!pageFlipRef.current) return;
    if (Math.abs(clamped - currentPage) <= 4) {
      pageFlipRef.current.flip(clamped - 1, 'bottom');
    } else {
      pageFlipRef.current.turnToPage(clamped - 1);
    }
    setCurrentPage(clamped);
  };

  const handleJumpFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpInput);
    if (Number.isFinite(num)) {
      handleJumpToPage(num);
    } else {
      setJumpInput(String(currentPage));
    }
  };

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && modalRootRef.current?.requestFullscreen) {
        await modalRootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if browser denies fullscreen
    }
  };

  const visibleSpreadPages = getVisibleSpreadPages(currentPage, totalPages, layoutMetrics.isPortraitMode);
  const spreadLabel =
    visibleSpreadPages.length > 1
      ? `${visibleSpreadPages[0]}–${visibleSpreadPages[1]} / ${totalPages}`
      : `${visibleSpreadPages[0]} / ${totalPages}`;

  const scaledBookW = Math.ceil(layoutMetrics.spreadW * zoom);
  const scaledBookH = Math.ceil(layoutMetrics.singleH * zoom);
  const whatsappShareUrl = buildEmagazineWhatsappUrl(magazine);

  // Visually center single front cover (page 1) and single back cover (even totalPages) when in 2-page spread mode
  const coverCenterShiftPercent =
    !layoutMetrics.isPortraitMode && zoom <= 1.01 && totalPages > 1
      ? currentPage === 1
        ? -25
        : currentPage === totalPages && totalPages % 2 === 0
          ? 25
          : 0
      : 0;

  return (
    <div
      ref={modalRootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Pembaca E-Majalah: ${magazine.title}`}
      className="fixed inset-0 z-[120] flex flex-col bg-slate-950/95 backdrop-blur-md text-slate-100 select-none"
    >
      {/* Top Minimalist Reader Header */}
      <header className="shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 h-14 bg-slate-950/90 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
            <BookOpen size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-white truncate">
                {magazine.title}
              </h2>
              {isPreview && (
                <span className="shrink-0 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                  Pratinjau Admin
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
              Halaman {spreadLabel} · {Math.round(zoom * 100)}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {magazine.is_published && (
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`Bagikan "${magazine.title}" ke WhatsApp`}
              aria-label={`Bagikan ${magazine.title} ke WhatsApp`}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg bg-[#25D366]/20 hover:bg-[#25D366] border border-[#25D366]/45 text-[#4ADE80] hover:text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <WhatsAppShareIcon size={15} />
              <span className="hidden md:inline">WhatsApp</span>
            </a>
          )}

          {canUseSpread && (
            <button
              type="button"
              onClick={() =>
                setViewMode((prev) =>
                  prev === 'auto'
                    ? layoutMetrics.isPortraitMode
                      ? 'spread'
                      : 'single'
                    : prev === 'single'
                      ? 'spread'
                      : 'single'
                )
              }
              disabled={loading || Boolean(error)}
              title={layoutMetrics.isPortraitMode ? 'Ubah ke Tampilan 2 Halaman' : 'Ubah ke Tampilan 1 Halaman'}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              {layoutMetrics.isPortraitMode ? <Columns2 size={15} /> : <BookOpenText size={15} />}
              <span className="hidden lg:inline">
                {layoutMetrics.isPortraitMode ? '2 Halaman' : '1 Halaman'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowThumbnails((prev) => !prev)}
            disabled={loading || Boolean(error)}
            title="Daftar Halaman (Thumbnail)"
            className={cn(
              'inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap',
              showThumbnails
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-white/8 hover:bg-white/15 text-slate-200 border-white/15'
            )}
          >
            <LayoutGrid size={15} />
            <span className="hidden md:inline">Halaman</span>
          </button>

          {typeof document !== 'undefined' && document.fullscreenEnabled && (
            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pembaca E-Majalah"
            title="Tutup (Esc)"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-100 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <X size={16} />
            <span className="hidden sm:inline">Tutup</span>
          </button>
        </div>
      </header>

      {/* Center Book Reading Stage */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {!loading && !error && (
          <>
            <button
              type="button"
              onClick={handleGoPrev}
              disabled={currentPage <= 1}
              aria-label="Halaman Sebelumnya"
              title="Halaman Sebelumnya (Panah Kiri)"
              className="hidden sm:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-14 rounded-2xl bg-slate-900/75 hover:bg-emerald-600/90 border border-white/15 text-white shadow-lg backdrop-blur-xs transition-all cursor-pointer disabled:opacity-20 disabled:pointer-events-none"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              onClick={handleGoNext}
              disabled={currentPage >= totalPages}
              aria-label="Halaman Berikutnya"
              title="Halaman Berikutnya (Panah Kanan)"
              className={cn(
                'hidden sm:flex items-center justify-center absolute top-1/2 -translate-y-1/2 z-30 w-10 h-14 rounded-2xl bg-slate-900/75 hover:bg-emerald-600/90 border border-white/15 text-white shadow-lg backdrop-blur-xs transition-all cursor-pointer disabled:opacity-20 disabled:pointer-events-none',
                showThumbnails ? 'right-[190px] md:right-[236px]' : 'right-3'
              )}
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}

        <div
          ref={stageViewportRef}
          className={cn(
            'flex-1 min-w-0 min-h-0 flex p-2 sm:p-5',
            zoom > 1.01 ? 'overflow-auto' : 'overflow-hidden items-center justify-center'
          )}
        >
          {loading && (
            <div className="m-auto flex flex-col items-center justify-center gap-4 p-6 text-center max-w-sm">
              <div className="relative w-28 aspect-[3/4] rounded-xl overflow-hidden ring-1 ring-white/20 shadow-2xl">
                <EmagazineCover magazine={magazine} enablePdfFallback={false} compactFallback />
                <div className="absolute inset-0 bg-slate-950/40 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-slate-950/75 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                    <Loader2 size={20} className="animate-spin" />
                  </div>
                </div>
              </div>
              <div className="space-y-1.5 w-full">
                <p className="text-sm font-bold text-white">
                  Menyiapkan E-Majalah{loadProgress > 0 && loadProgress < 100 ? ` (${loadProgress}%)` : '...'}
                </p>
                <p className="text-xs text-slate-400">
                  Memuat dokumen PDF dan menyusun efek halaman flipbook.
                </p>
                {loadProgress > 0 && (
                  <div className="w-48 mx-auto h-1.5 rounded-full bg-white/10 overflow-hidden mt-2">
                    <div
                      className="h-full bg-emerald-400 rounded-full transition-all duration-200"
                      style={{ width: `${Math.min(100, loadProgress)}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="m-auto max-w-md w-full rounded-2xl bg-slate-900/95 border border-rose-500/35 p-6 text-center space-y-4 shadow-2xl">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-300">
                <AlertTriangle size={24} />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-white">{error.title}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{error.message}</p>
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <RefreshCw size={14} />
                  Coba Lagi
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          <div
            className={cn(
              'shrink-0 m-auto',
              loading || error ? 'hidden' : 'relative'
            )}
            style={
              zoom > 1.01
                ? {
                    width: `${scaledBookW}px`,
                    height: `${scaledBookH}px`
                  }
                : undefined
            }
          >
            <div
              className="transition-transform duration-300 ease-out"
              style={{
                transform: `translateX(${coverCenterShiftPercent}%) scale(${zoom})`,
                transformOrigin: zoom > 1.01 ? 'top left' : 'center center'
              }}
            >
              <div
                ref={bookMountRef}
                className="drop-shadow-[0_24px_55px_rgba(0,0,0,0.65)]"
              />
            </div>
          </div>
        </div>

        {/* Collapsible Page Thumbnails Side Drawer */}
        {showThumbnails && !loading && !error && (
          <aside
            aria-label="Thumbnail Halaman"
            className="w-44 sm:w-56 shrink-0 bg-slate-900/95 border-l border-white/10 flex flex-col min-h-0"
          >
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/10">
              <span className="text-xs font-bold text-slate-200">Semua Halaman</span>
              <button
                type="button"
                onClick={() => setShowThumbnails(false)}
                className="p-1 rounded-md hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Tutup panel halaman"
              >
                <X size={14} />
              </button>
            </div>
            <div
              ref={thumbScrollRef}
              className="flex-1 overflow-y-auto p-2.5 grid grid-cols-2 gap-2 content-start"
            >
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => {
                const isActive = visibleSpreadPages.includes(pageNum);
                const thumbSrc = thumbnailUrls[pageNum];
                return (
                  <button
                    key={pageNum}
                    type="button"
                    data-thumb-page={pageNum}
                    onClick={() => handleJumpToPage(pageNum)}
                    className={cn(
                      'group flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer text-left',
                      isActive
                        ? 'bg-emerald-500/20 border-emerald-400 ring-1 ring-emerald-400/60'
                        : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/25'
                    )}
                  >
                    <div
                      className="w-full rounded-lg overflow-hidden bg-slate-800 flex items-center justify-center"
                      style={{ aspectRatio: String(pageRatio || 0.707) }}
                    >
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={`Halaman ${pageNum}`}
                          className="w-full h-full object-contain bg-white"
                          loading="lazy"
                        />
                      ) : (
                        <span className="text-[10px] font-mono text-slate-500">{pageNum}</span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono tabular-nums font-semibold text-slate-300">
                      Hal. {pageNum}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Minimalist Control Bar */}
      <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 py-2.5 bg-slate-950/90 border-t border-white/10">
        <div className="flex items-center gap-1 sm:gap-1.5 mx-auto sm:mx-0">
          <button
            type="button"
            onClick={handleGoFirst}
            disabled={loading || Boolean(error) || currentPage <= 1}
            title="Halaman Pertama"
            aria-label="Halaman Pertama"
            className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ChevronsLeft size={16} />
          </button>
          <button
            type="button"
            onClick={handleGoPrev}
            disabled={loading || Boolean(error) || currentPage <= 1}
            title="Halaman Sebelumnya"
            aria-label="Halaman Sebelumnya"
            className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>

          <form onSubmit={handleJumpFormSubmit} className="flex items-center gap-1.5 px-2">
            <input
              type="number"
              min={1}
              max={totalPages}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              onBlur={() => {
                const n = Number(jumpInput);
                if (Number.isFinite(n) && n !== currentPage) handleJumpToPage(n);
                else setJumpInput(String(currentPage));
              }}
              aria-label="Lompat ke halaman"
              className="w-12 h-8 rounded-lg bg-slate-900 border border-white/15 text-center text-xs font-mono tabular-nums font-bold text-white focus:outline-none focus:border-emerald-400"
            />
            <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
              / {totalPages}
            </span>
          </form>

          <button
            type="button"
            onClick={handleGoNext}
            disabled={loading || Boolean(error) || currentPage >= totalPages}
            title="Halaman Berikutnya"
            aria-label="Halaman Berikutnya"
            className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={handleGoLast}
            disabled={loading || Boolean(error) || currentPage >= totalPages}
            title="Halaman Terakhir"
            aria-label="Halaman Terakhir"
            className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ChevronsRight size={16} />
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 mx-auto sm:mx-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
            disabled={loading || Boolean(error) || zoom <= MIN_ZOOM}
            title="Perkecil"
            aria-label="Perkecil"
            className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ZoomOut size={15} />
          </button>
          <span className="min-w-[48px] text-center text-xs font-mono tabular-nums font-semibold text-slate-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
            disabled={loading || Boolean(error) || zoom >= MAX_ZOOM}
            title="Perbesar"
            aria-label="Perbesar"
            className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            disabled={loading || Boolean(error) || zoom === 1}
            title="Reset Zoom"
            aria-label="Reset Zoom"
            className="h-9 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 inline-flex items-center gap-1 text-xs font-semibold text-slate-200 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <RotateCcw size={13} />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
