import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Move, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { PROFILE_DRIVE_FOLDER_ID, uploadBase64ImageToDrive } from '../../utils/imageUploadUtils';

interface PhotoCropModalProps {
  imageSrc: string;
  nameHint?: string;
  onCancel: () => void;
  onComplete: (result: { url: string; isDriveUrl: boolean; warning?: string }) => void;
}

const CROP_VIEWPORT_SIZE = 280;
const OUTPUT_SIZE = 600;

export const PhotoCropModal: React.FC<PhotoCropModalProps> = ({
  imageSrc,
  nameHint,
  onCancel,
  onComplete,
}) => {
  const [imgDimensions, setImgDimensions] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      setImgDimensions({
        width: img.naturalWidth || img.width || 600,
        height: img.naturalHeight || img.height || 600,
      });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.onerror = () => {
      setErrorMsg('Gagal memuat pratinjau gambar. Pastikan file gambar tidak rusak.');
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Compute base cover dimensions so the photo always fills the 1:1 square crop box
  const baseScale = imgDimensions
    ? Math.max(CROP_VIEWPORT_SIZE / imgDimensions.width, CROP_VIEWPORT_SIZE / imgDimensions.height)
    : 1;
  const renderedWidth = imgDimensions ? imgDimensions.width * baseScale * zoom : CROP_VIEWPORT_SIZE;
  const renderedHeight = imgDimensions ? imgDimensions.height * baseScale * zoom : CROP_VIEWPORT_SIZE;

  const clampOffset = (x: number, y: number, nextZoom = zoom) => {
    if (!imgDimensions) return { x: 0, y: 0 };
    const w = imgDimensions.width * baseScale * nextZoom;
    const h = imgDimensions.height * baseScale * nextZoom;
    const maxX = Math.max(0, (w - CROP_VIEWPORT_SIZE) / 2);
    const maxY = Math.max(0, (h - CROP_VIEWPORT_SIZE) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    setOffset((curr) => clampOffset(curr.x, curr.y, clampedZoom));
  };

  const handleApplyAndUpload = async () => {
    const img = loadedImageRef.current;
    if (!img || !imgDimensions) {
      setErrorMsg('Gambar belum siap diproses.');
      return;
    }

    setErrorMsg('');
    setUploading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Kanvas browser tidak tersedia.');

      // Clean white backdrop for transparent PNG/WebP before JPEG export
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const scaleFactor = OUTPUT_SIZE / CROP_VIEWPORT_SIZE;
      const drawW = renderedWidth * scaleFactor;
      const drawH = renderedHeight * scaleFactor;
      const drawX = (OUTPUT_SIZE - drawW) / 2 + offset.x * scaleFactor;
      const drawY = (OUTPUT_SIZE - drawH) / 2 + offset.y * scaleFactor;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.86);

      const uploaded = await uploadBase64ImageToDrive(croppedDataUrl, {
        prefix: 'Pengurus',
        folder: 'Profil',
        folderId: PROFILE_DRIVE_FOLDER_ID,
        nameHint: nameHint || 'Pengurus_HW',
        maxDim: OUTPUT_SIZE,
        quality: 0.86,
      });

      if (uploaded.isDriveUrl) {
        onComplete({ url: uploaded.previewUrl || uploaded.url, isDriveUrl: true });
      } else {
        onComplete({
          url: uploaded.previewUrl || croppedDataUrl,
          isDriveUrl: false,
          warning: uploaded.error || 'Foto disimpan sementara secara lokal karena Google Drive belum merespons.',
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses dan mengunggah foto.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sesuaikan Foto Profil 1:1"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-display font-bold text-slate-900">
              Sesuaikan Posisi Foto (Rasio 1:1)
            </h3>
            <p className="text-xs text-slate-500">
              Geser foto untuk mengatur titik fokus wajah, lalu atur zoom.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={uploading}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Tutup crop foto"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Interactive 1:1 Crop Box with Circular Avatar Guide */}
          <div className="flex flex-col items-center gap-3">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: CROP_VIEWPORT_SIZE, height: CROP_VIEWPORT_SIZE }}
              className="relative overflow-hidden rounded-2xl bg-slate-900 select-none touch-none cursor-grab active:cursor-grabbing border border-slate-200 shadow-inner"
            >
              {imgDimensions && (
                <img
                  src={imageSrc}
                  alt="Pratinjau crop"
                  draggable={false}
                  style={{
                    width: renderedWidth,
                    height: renderedHeight,
                    transform: `translate(${(CROP_VIEWPORT_SIZE - renderedWidth) / 2 + offset.x}px, ${(CROP_VIEWPORT_SIZE - renderedHeight) / 2 + offset.y}px)`,
                  }}
                  className="pointer-events-none max-w-none block"
                />
              )}
              {/* Circular avatar guide overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-white/80 rounded-full shadow-[0_0_0_999px_rgba(15,23,42,0.45)]"
              />
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Move size={13} className="text-emerald-600" />
              <span>Seret gambar di dalam lingkaran untuk menyesuaikan posisi</span>
            </div>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-3 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              disabled={zoom <= 1 || uploading}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-white disabled:opacity-40 cursor-pointer"
              aria-label="Perkecil zoom"
            >
              <ZoomOut size={16} />
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
              disabled={uploading}
              aria-label="Tingkat perbesaran foto"
              className="flex-1 accent-emerald-600 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              disabled={zoom >= 3 || uploading}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-white disabled:opacity-40 cursor-pointer"
              aria-label="Perbesar zoom"
            >
              <ZoomIn size={16} />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-600 w-11 text-right">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              disabled={uploading}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer"
              title="Reset posisi"
              aria-label="Reset posisi foto"
            >
              <RotateCcw size={15} />
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={uploading}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleApplyAndUpload}
            disabled={uploading || !imgDimensions}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {uploading ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Mengunggah Foto...</span>
              </>
            ) : (
              <>
                <Check size={14} />
                <span>Gunakan Foto</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
