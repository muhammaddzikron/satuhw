import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Keyboard,
  Loader2,
  QrCode,
  RefreshCw,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
  XCircle
} from 'lucide-react';
import { qrAttendanceService, type ScanQrAttendanceResponse } from '../../services/qrAttendanceService';

interface AdminQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activity: any | null;
  onAttendanceRecorded?: (result: ScanQrAttendanceResponse) => void;
}

interface CameraOption {
  id: string;
  label: string;
}

function playFeedbackBeep(kind: 'success' | 'error'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.setValueAtTime(220, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.32);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
  } catch {
    // Ignore audio context block on silent devices
  }
}

function formatWibTime(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta'
    }).format(d) + ' WIB'
  );
}

export const AdminQrScannerModal: React.FC<AdminQrScannerModalProps> = ({
  isOpen,
  onClose,
  activity,
  onAttendanceRecorded
}) => {
  const scannerRegionId = 'satuhw-qr-scanner-viewport';
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);
  const lastScannedRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });

  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isScanning, setIsScanning] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<ScanQrAttendanceResponse | null>(null);
  const [recentScans, setRecentScans] = useState<ScanQrAttendanceResponse[]>([]);
  const [manualToken, setManualToken] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);

  const stopScanner = useCallback(async () => {
    const inst = scannerRef.current;
    if (!inst) {
      setIsScanning(false);
      return;
    }
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // ignore stop errors when already stopped
    }
    try {
      inst.clear();
    } catch {
      // ignore clear errors
    }
    scannerRef.current = null;
    setIsScanning(false);
  }, []);

  const handleDecodedQr = useCallback(
    async (decodedText: string, source: 'camera' | 'manual' = 'camera') => {
      if (!activity?.id) return;
      const cleanToken = String(decodedText || '').trim();
      if (!cleanToken) return;

      const now = Date.now();
      if (
        source === 'camera' &&
        lastScannedRef.current.token === cleanToken &&
        now - lastScannedRef.current.at < 2600
      ) {
        return;
      }
      if (processingRef.current) return;

      processingRef.current = true;
      lastScannedRef.current = { token: cleanToken, at: now };
      setIsSubmitting(true);

      try {
        const res = await qrAttendanceService.scanEventQr({
          qrToken: cleanToken,
          eventId: String(activity.id),
          event: {
            id: activity.id,
            namaKegiatan: activity.namaKegiatan || activity.title || 'Kegiatan HW Jateng',
            tanggal: activity.tanggal || '',
            lokasi: activity.lokasi || '',
            status: activity.status || 'Buka'
          },
          scannerDevice:
            source === 'manual'
              ? 'Input Manual / Handheld Scanner Admin'
              : `${navigator.userAgent.includes('Mobile') ? 'Kamera Smartphone' : 'Kamera Desktop'} (${facingMode === 'environment' ? 'Belakang' : 'Depan'})`
        });

        setLastResult(res);
        setRecentScans((prev) => [res, ...prev].slice(0, 15));
        if (soundEnabled) {
          playFeedbackBeep(res.ok ? 'success' : 'error');
        }
        if (res.ok && onAttendanceRecorded) {
          onAttendanceRecorded(res);
        }
      } catch (err: any) {
        const fallback: ScanQrAttendanceResponse = {
          ok: false,
          code: 'INVALID_INPUT',
          title: 'GAGAL MEMPROSES SCAN',
          message: err?.message || 'Periksa koneksi internet dan coba pindai kembali.'
        };
        setLastResult(fallback);
        if (soundEnabled) playFeedbackBeep('error');
      } finally {
        setIsSubmitting(false);
        processingRef.current = false;
      }
    },
    [activity, facingMode, onAttendanceRecorded, soundEnabled]
  );

  const startScanner = useCallback(
    async (overrideCameraId?: string, overrideFacing?: 'environment' | 'user') => {
      setCameraError(null);
      setIsStartingCamera(true);
      await stopScanner();

      try {
        const available = await Html5Qrcode.getCameras().catch(() => []);
        if (Array.isArray(available) && available.length > 0) {
          setCameras(available.map((c, idx) => ({ id: c.id, label: c.label || `Kamera ${idx + 1}` })));
        }

        const scanner = new Html5Qrcode(scannerRegionId, { verbose: false });
        scannerRef.current = scanner;

        const targetFacing = overrideFacing || facingMode;
        const cameraConfig: string | MediaTrackConstraints = overrideCameraId
          ? overrideCameraId
          : selectedCameraId && available.some((c) => c.id === selectedCameraId)
            ? selectedCameraId
            : { facingMode: targetFacing };

        await scanner.start(
          cameraConfig,
          {
            fps: 12
          },
          (decodedText) => {
            void handleDecodedQr(decodedText, 'camera');
          },
          () => {
            // Normal frame without QR detected
          }
        );

        setIsScanning(true);
      } catch (err: any) {
        const msg = String(err?.message || err || '');
        if (/permission|denied|notallowed/i.test(msg)) {
          setCameraError('Izin kamera ditolak oleh browser. Aktifkan izin kamera pada perangkat Anda lalu klik Mulai Scan.');
        } else if (/notfound|no camera|device/i.test(msg)) {
          setCameraError('Kamera tidak ditemukan pada perangkat ini. Anda tetap dapat menggunakan Input Token / Handheld QR Scanner.');
          setShowManualInput(true);
        } else {
          setCameraError(`Kamera belum dapat dijalankan: ${msg || 'Pastikan kamera tidak sedang dipakai aplikasi lain.'}`);
        }
        await stopScanner();
      } finally {
        setIsStartingCamera(false);
      }
    },
    [facingMode, handleDecodedQr, selectedCameraId, stopScanner]
  );

  useEffect(() => {
    if (!isOpen) {
      void stopScanner();
      setLastResult(null);
      setCameraError(null);
      setManualToken('');
      return;
    }

    const timer = window.setTimeout(() => {
      void startScanner();
    }, 200);

    return () => {
      window.clearTimeout(timer);
      void stopScanner();
    };
  }, [isOpen, activity?.id]);

  const handleToggleFacing = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    setSelectedCameraId('');
    if (isScanning) {
      await startScanner('', nextFacing);
    }
  };

  const handleSelectCamera = async (camId: string) => {
    setSelectedCameraId(camId);
    if (isScanning) {
      await startScanner(camId);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualToken.trim() || isSubmitting) return;
    await handleDecodedQr(manualToken.trim(), 'manual');
    setManualToken('');
  };

  if (!isOpen || !activity || typeof document === 'undefined') return null;

  const successCount = recentScans.filter((r) => r.ok).length;

  const modal = (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
      onClick={() => {
        void stopScanner();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Scan Presensi QR Code Kegiatan"
    >
      <div
        className="bg-white rounded-3xl sm:rounded-[2rem] max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-800 to-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/25 border border-emerald-300/40 flex items-center justify-center shrink-0">
              <QrCode size={20} className="text-emerald-200" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                  Scan Presensi QR HW Jateng
                </span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${isScanning ? 'bg-emerald-500/30 text-emerald-100 border border-emerald-300/40' : 'bg-white/15 text-slate-200'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isScanning ? 'bg-emerald-300 animate-pulse' : 'bg-slate-400'}`} />
                  {isScanning ? 'Kamera Aktif' : 'Kamera Siaga'}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-display font-black truncate mt-0.5">
                {activity.namaKegiatan || activity.title}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {activity.tanggal || '-'} · {activity.lokasi || '-'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              title={soundEnabled ? 'Matikan suara beep' : 'Aktifkan suara beep'}
            >
              {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
            <button
              type="button"
              onClick={() => {
                void stopScanner();
                onClose();
              }}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              aria-label="Tutup scanner"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-3 sm:p-6 max-h-[85vh] overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          {/* Left: Camera Viewport & Controls */}
          <div className="lg:col-span-6 space-y-3.5">
            <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950 border-2 border-slate-800 aspect-square w-full mx-auto flex items-center justify-center">
              <div id={scannerRegionId} className="w-full h-full" />

              {isScanning && !isStartingCamera && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative w-[80%] aspect-square rounded-2xl shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]">
                    <span className="absolute -top-0.5 -left-0.5 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-xl" />
                    <span className="absolute -top-0.5 -right-0.5 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-xl" />
                    <span className="absolute -bottom-0.5 -left-0.5 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-xl" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-xl" />
                  </div>
                </div>
              )}

              {!isScanning && !isStartingCamera && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <CameraOff size={40} className="text-slate-500" />
                  <p className="text-xs font-bold text-slate-200">
                    {cameraError || 'Kamera scanner sedang berhenti.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startScanner()}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera size={15} /> Mulai Scan Kamera
                  </button>
                </div>
              )}

              {isStartingCamera && (
                <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center gap-2 text-emerald-200">
                  <Loader2 size={30} className="animate-spin" />
                  <p className="text-xs font-bold">Mengaktifkan kamera perangkat...</p>
                </div>
              )}

              {isSubmitting && (
                <div className="absolute inset-x-4 bottom-4 py-2.5 px-3 rounded-2xl bg-slate-900/90 border border-emerald-400/40 text-white text-xs font-bold flex items-center justify-center gap-2">
                  <Loader2 size={14} className="animate-spin text-emerald-300" />
                  <span>Memvalidasi QR Code ke server...</span>
                </div>
              )}
            </div>

            {/* Camera Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {isScanning ? (
                <button
                  type="button"
                  onClick={() => void stopScanner()}
                  className="flex-1 py-2.5 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CameraOff size={15} /> Stop Scan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScanner()}
                  disabled={isStartingCamera}
                  className="flex-1 py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Camera size={15} /> Mulai Scan
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleToggleFacing()}
                className="py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                title="Ganti kamera depan / belakang"
              >
                <SwitchCamera size={15} />
                <span>{facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowManualInput((prev) => !prev)}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${showManualInput ? 'bg-teal-50 border-teal-300 text-teal-800' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                title="Input token QR manual / scanner USB"
              >
                <Keyboard size={15} />
              </button>
            </div>

            {/* Desktop camera picker if multiple cameras detected */}
            {cameras.length > 1 && (
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-bold text-slate-500 shrink-0">Perangkat Kamera:</label>
                <select
                  value={selectedCameraId}
                  onChange={(e) => void handleSelectCamera(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="">Otomatis ({facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'})</option>
                  {cameras.map((cam) => (
                    <option key={cam.id} value={cam.id}>
                      {cam.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Handheld USB QR Scanner / Manual Token Fallback */}
            {showManualInput && (
              <form onSubmit={handleManualSubmit} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="text-[11px] font-extrabold text-slate-700 block">
                  Scanner USB / Input Token QR Manual
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                    placeholder="Tempel atau scan token HWJTG-..."
                    className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || !manualToken.trim()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
                  >
                    Validasi
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Right: Realtime Validation Result + Recent Session Scans */}
          <div className="lg:col-span-6 space-y-4">
            {/* Result Card */}
            {lastResult ? (
              lastResult.ok ? (
                <div className="p-5 rounded-3xl bg-emerald-50 border-2 border-emerald-400 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-800">
                      <CheckCircle2 size={24} className="text-emerald-600 shrink-0" />
                      <span className="text-sm sm:text-base font-display font-black tracking-tight">
                        {lastResult.title || 'PRESENSI BERHASIL'}
                      </span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black tracking-wider">
                      HADIR
                    </span>
                  </div>

                  <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Nama Anggota</span>
                      <span className="font-black text-slate-900 text-right">{lastResult.member?.memberName || '-'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Nomor KTA</span>
                      <span className="font-mono font-black text-emerald-700 text-right">{lastResult.member?.ktaNumber || '-'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Kwarda / Qabilah</span>
                      <span className="font-bold text-slate-700 text-right">
                        {[lastResult.member?.kwarda, lastResult.member?.qabilah].filter((v) => v && v !== '-').join(' · ') || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Kegiatan</span>
                      <span className="font-bold text-slate-800 text-right">{lastResult.event?.eventName || activity.namaKegiatan}</span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1 border-t border-slate-100">
                      <span className="text-slate-500 font-semibold">Waktu Kehadiran</span>
                      <span className="font-black text-emerald-700 text-right">
                        {formatWibTime(lastResult.attendance?.checkInTime)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`p-5 rounded-3xl border-2 space-y-3 ${
                    lastResult.code === 'ALREADY_CHECKED_IN'
                      ? 'bg-amber-50 border-amber-400'
                      : 'bg-rose-50 border-rose-400'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {lastResult.code === 'ALREADY_CHECKED_IN' ? (
                      <AlertTriangle size={24} className="text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle size={24} className="text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <h4
                        className={`text-sm sm:text-base font-display font-black leading-snug ${
                          lastResult.code === 'ALREADY_CHECKED_IN' ? 'text-amber-950' : 'text-rose-950'
                        }`}
                      >
                        {lastResult.title}
                      </h4>
                      <p
                        className={`text-xs font-semibold leading-relaxed ${
                          lastResult.code === 'ALREADY_CHECKED_IN' ? 'text-amber-900' : 'text-rose-800'
                        }`}
                      >
                        {lastResult.message}
                      </p>
                    </div>
                  </div>

                  {lastResult.member && (
                    <div className="bg-white/90 rounded-2xl p-3.5 border border-black/5 space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 font-semibold">Nama Anggota</span>
                        <span className="font-black text-slate-900 text-right">{lastResult.member.memberName}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 font-semibold">Nomor KTA</span>
                        <span className="font-mono font-bold text-slate-700 text-right">{lastResult.member.ktaNumber}</span>
                      </div>
                      {lastResult.previousCheckInTime && (
                        <div className="flex justify-between gap-2 pt-1 border-t border-slate-100">
                          <span className="text-amber-700 font-bold">Presensi Sebelumnya</span>
                          <span className="font-black text-amber-800 text-right">
                            {formatWibTime(lastResult.previousCheckInTime)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="p-6 rounded-3xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
                <QrCode size={32} className="mx-auto text-emerald-600/70" />
                <p className="text-xs font-extrabold text-slate-700">Arahkan Kamera ke QR Code Kartu Anggota Digital</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Sistem akan otomatis memvalidasi keaslian QR Code, status KTA aktif, dan mencegah presensi ganda secara realtime.
                </p>
              </div>
            )}

            {/* Recent Session Scans */}
            <div className="bg-slate-50 rounded-3xl border border-slate-200/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Log Scan Sesi Ini ({successCount} Berhasil)
                </h4>
                {recentScans.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRecentScans([])}
                    className="text-[11px] font-bold text-slate-400 hover:text-slate-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw size={12} /> Bersihkan
                  </button>
                )}
              </div>

              {recentScans.length === 0 ? (
                <p className="text-[11px] text-slate-400 text-center py-4">
                  Belum ada anggota dipindai pada sesi ini.
                </p>
              ) : (
                <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                  {recentScans.map((item, idx) => (
                    <div
                      key={`${item.code}-${idx}`}
                      className={`p-2.5 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
                        item.ok
                          ? 'bg-white border-emerald-200'
                          : item.code === 'ALREADY_CHECKED_IN'
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-rose-50/70 border-rose-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-slate-900 truncate">
                          {item.member?.memberName || item.title}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate inline-flex items-center gap-1">
                          <Clock size={10} />
                          {item.ok
                            ? `${item.member?.ktaNumber || '-'} · ${formatWibTime(item.attendance?.checkInTime)}`
                            : item.title}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 ${
                          item.ok
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.code === 'ALREADY_CHECKED_IN'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {item.ok ? 'HADIR' : item.code === 'ALREADY_CHECKED_IN' ? 'GANDA' : 'DITOLAK'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};
