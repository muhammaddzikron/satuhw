import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Binary,
  Calculator,
  Compass,
  Eye,
  FileCode2,
  FlaskConical,
  Footprints,
  Grid2x2,
  Grid3x3,
  Hash,
  Image as ImageIcon,
  KeyRound,
  Lightbulb,
  MoveHorizontal,
  Pause,
  Play,
  RefreshCw,
  Shapes,
  Shuffle,
  Sparkles,
  Sprout,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  BoxGlyphSpec,
  CAHAYA_MAP,
  GAMBAR_MAP,
  ISYARAT_TUBUH_SIGNS,
  JEJAK_SIGNS,
  KOORDINAT_GRIDS,
  KOTAK1_MAP,
  KOTAK2_MAP,
  KOTAK3_MAP,
  LightPulse,
  PELUIT_MAP,
  PIGPEN_MAP,
  RUMPUT_MAP,
} from '../../utils/sandi/mappings';
import { SandiConversionResult, SandiId, SandiOptions } from '../../utils/sandi/types';

export const SandiIcon: React.FC<{ id: SandiId; size?: number; className?: string }> = ({
  id,
  size = 18,
  className,
}) => {
  const props = { size, strokeWidth: 2, className };
  switch (id) {
    case 'az':
      return <ArrowLeftRight {...props} />;
    case 'caesar':
      return <KeyRound {...props} />;
    case 'terbalik':
      return <RefreshCw {...props} />;
    case 'angka':
      return <Hash {...props} />;
    case 'geser':
      return <MoveHorizontal {...props} />;
    case 'nomor':
      return <Binary {...props} />;
    case 'kotak1':
      return <Grid2x2 {...props} />;
    case 'kotak2':
      return <Grid3x3 {...props} />;
    case 'kotak3':
      return <Shapes {...props} />;
    case 'pigpen':
      return <FileCode2 {...props} />;
    case 'simbol':
      return <Sparkles {...props} />;
    case 'rumput':
      return <Sprout {...props} />;
    case 'gambar':
      return <ImageIcon {...props} />;
    case 'cermin':
      return <Eye {...props} />;
    case 'baca':
      return <Shuffle {...props} />;
    case 'koordinat':
      return <Compass {...props} />;
    case 'matematika':
      return <Calculator {...props} />;
    case 'kimia':
      return <FlaskConical {...props} />;
    case 'jejak':
      return <Footprints {...props} />;
    case 'isyarat_tubuh':
      return <UserCheck {...props} />;
    case 'peluit':
      return <Volume2 {...props} />;
    case 'cahaya':
      return <Lightbulb {...props} />;
  }
};

export const BoxGlyphSvg: React.FC<{
  spec: BoxGlyphSpec;
  size?: number;
  strokeClassName?: string;
}> = ({ spec, size = 38, strokeClassName = 'text-emerald-900' }) => {
  const renderShape = () => {
    switch (spec.shape) {
      case 'grid-tl':
        return <path d="M 32 8 L 32 32 L 8 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'grid-tc':
        return <path d="M 8 8 L 8 32 L 32 32 L 32 8" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'grid-tr':
        return <path d="M 8 8 L 8 32 L 32 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'grid-ml':
        return <path d="M 8 8 L 32 8 L 32 32 L 8 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'grid-mc':
        return <rect x="8" y="8" width="24" height="24" rx="1.5" fill="none" stroke="currentColor" strokeWidth="3.2" />;
      case 'grid-mr':
        return <path d="M 32 8 L 8 8 L 8 32 L 32 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'grid-bl':
        return <path d="M 8 8 L 32 8 L 32 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'grid-bc':
        return <path d="M 8 32 L 8 8 L 32 8 L 32 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'grid-br':
        return <path d="M 32 8 L 8 8 L 8 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'x-top':
        return <path d="M 7 10 L 20 31 L 33 10" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'x-bottom':
        return <path d="M 7 30 L 20 9 L 33 30" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'x-left':
        return <path d="M 10 7 L 31 20 L 10 33" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'x-right':
        return <path d="M 30 7 L 9 20 L 30 33" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'diamond-t':
        return <path d="M 8 28 L 20 8 L 32 28 Z" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />;
      case 'diamond-b':
        return <path d="M 8 12 L 20 32 L 32 12 Z" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />;
      case 'diamond-l':
        return <path d="M 28 8 L 8 20 L 28 32 Z" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />;
      case 'diamond-r':
        return <path d="M 12 8 L 32 20 L 12 32 Z" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />;
      case 'inner-tl':
        return (
          <>
            <path d="M 8 32 L 8 8 L 32 8" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 14 26 L 14 14 L 26 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'inner-tr':
        return (
          <>
            <path d="M 8 8 L 32 8 L 32 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 14 14 L 26 14 L 26 26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'inner-br':
        return (
          <>
            <path d="M 32 8 L 32 32 L 8 32" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 26 14 L 26 26 L 14 26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'inner-bl':
        return (
          <>
            <path d="M 32 32 L 8 32 L 8 8" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 26 26 L 14 26 L 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
    }
  };

  const renderDots = () => {
    if (spec.dots === 0) return null;
    if (spec.dots === 1) {
      let cx = 20;
      let cy = 20;
      if (spec.shape === 'x-top' || spec.shape === 'diamond-b') cy = 18;
      if (spec.shape === 'x-bottom' || spec.shape === 'diamond-t') cy = 22;
      if (spec.shape === 'x-left' || spec.shape === 'diamond-r') cx = 18;
      if (spec.shape === 'x-right' || spec.shape === 'diamond-l') cx = 22;
      return <circle cx={cx} cy={cy} r="3.2" fill="currentColor" />;
    }
    return (
      <>
        <circle cx="15.5" cy="20" r="2.7" fill="currentColor" />
        <circle cx="24.5" cy="20" r="2.7" fill="currentColor" />
      </>
    );
  };

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={cn('shrink-0', strokeClassName)} aria-label={spec.desc}>
      {renderShape()}
      {renderDots()}
    </svg>
  );
};

export const RumputGlyphSvg: React.FC<{
  pattern: string;
  height?: number;
  className?: string;
}> = ({ pattern, height = 38, className = 'text-emerald-700' }) => {
  const blades = pattern.split('');
  const bladeWidth = 12;
  const padX = 4;
  const width = Math.max(28, padX * 2 + blades.length * bladeWidth);
  const baseY = 34;

  let path = `M 2 ${baseY} L ${padX} ${baseY}`;
  blades.forEach((b, i) => {
    const startX = padX + i * bladeWidth;
    const midX = startX + bladeWidth / 2;
    const endX = startX + bladeWidth;
    const peakY = b === 't' ? 6 : 21;
    path += ` L ${midX} ${peakY} L ${endX} ${baseY}`;
  });
  path += ` L ${width - 2} ${baseY}`;

  return (
    <svg width={(width / 40) * height} height={height} viewBox={`0 0 ${width} 40`} className={cn('shrink-0', className)} aria-label={`Pola rumput ${pattern}`}>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const GambarIconSvg: React.FC<{
  letter: string;
  size?: number;
  className?: string;
}> = ({ letter, size = 34, className = 'text-teal-800' }) => {
  const upper = letter.toUpperCase();
  const renderIcon = () => {
    switch (upper) {
      case 'A':
        return (
          <>
            <path d="M20 6 C25 14 29 18 27 25 C25 30 15 30 13 25 C11 19 16 14 20 6 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M10 34 L30 28 M10 28 L30 34" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </>
        );
      case 'B':
        return <polygon points="20,5 24,15 35,15 26,22 29,33 20,26 11,33 14,22 5,15 16,15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />;
      case 'C':
        return (
          <>
            <path d="M9 12 H26 V26 C26 30 22 33 17.5 33 C13 33 9 30 9 26 Z" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <path d="M26 15 H30 C32 15 33 17 33 19.5 C33 22 32 24 30 24 H26" fill="none" stroke="currentColor" strokeWidth="2.5" />
          </>
        );
      case 'D':
        return (
          <>
            <path d="M9 31 C9 15 20 8 32 8 C32 20 25 31 9 31 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M9 31 L24 16" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          </>
        );
      case 'E':
        return <path d="M5 18 Q12 9 20 18 Q28 9 35 18 Q27 20 20 28 Q13 20 5 18 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />;
      case 'F':
        return (
          <>
            <path d="M6 28 H34" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M12 28 A8 8 0 0 1 28 28" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <path d="M20 10 V15 M10 15 L13 18 M30 15 L27 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </>
        );
      case 'G':
        return (
          <>
            <path d="M5 32 L17 11 L26 25 L30 19 L36 32 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M13 18 L17 20 L21 18" fill="none" stroke="currentColor" strokeWidth="2" />
          </>
        );
      case 'H':
        return (
          <>
            <path d="M11 22 H29 C32 22 34 19.5 34 17 C34 14.5 31.5 12.5 29 13 C28 9 24 7 20 7 C16 7 13 9.5 12.5 13 C9.5 13.5 7 15.5 7 18 C7 20.5 9 22 11 22 Z" fill="none" stroke="currentColor" strokeWidth="2.3" />
            <path d="M13 27 L11 33 M20 27 L18 33 M27 27 L25 33" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </>
        );
      case 'I':
        return (
          <>
            <path d="M7 20 Q16 9 28 20 Q16 31 7 20 Z" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path d="M28 20 L35 13 V27 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
            <circle cx="13" cy="19" r="1.8" fill="currentColor" />
          </>
        );
      case 'J':
        return (
          <>
            <circle cx="20" cy="9" r="3" fill="none" stroke="currentColor" strokeWidth="2.3" />
            <path d="M20 12 V33 M13 17 H27 M10 25 C10 31 15 33 20 33 C25 33 30 31 30 25" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </>
        );
      case 'K':
        return (
          <>
            <circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <polygon points="20,10 24,20 20,30 16,20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          </>
        );
      case 'L':
        return (
          <>
            <path d="M15 9 H25 M13 13 H27 L25 31 H15 Z M11 31 H29" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="20" cy="22" r="2.5" fill="currentColor" />
          </>
        );
      case 'M':
        return (
          <>
            <circle cx="20" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <path d="M20 6 V9 M20 31 V34 M6 20 H9 M31 20 H34 M10 10 L12.5 12.5 M27.5 27.5 L30 30 M30 10 L27.5 12.5 M12.5 27.5 L10 30" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          </>
        );
      case 'N':
        return (
          <>
            <path d="M20 6 C24 11 25 14 20 18 C15 14 16 11 20 6 Z" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path d="M15 19 H25 L22 34 H18 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
          </>
        );
      case 'O':
        return (
          <>
            <path d="M6 16 Q11 10 16 16 T26 16 T35 16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M6 26 Q11 20 16 26 T26 26 T35 26" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </>
        );
      case 'P':
        return (
          <>
            <path d="M20 6 L11 18 H16 L9 27 H31 L24 18 H29 Z" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
            <path d="M20 27 V34" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'Q':
        return (
          <>
            <path d="M20 7 V11 M10 22 C10 14 15 11 20 11 C25 11 30 14 30 22 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M11 22 V33 H29 V22" fill="none" stroke="currentColor" strokeWidth="2.4" />
          </>
        );
      case 'R':
        return (
          <>
            <rect x="10" y="12" width="20" height="21" rx="4" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path d="M15 12 V9 C15 7.5 17 7 20 7 C23 7 25 7.5 25 9 V12 M14 23 H26" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          </>
        );
      case 'S':
        return <path d="M26 9 C18 9 12 15 12 22 C12 29 18 33 26 32 C20 30 18 26 18 21 C18 15 21 11 26 9 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />;
      case 'T':
        return (
          <>
            <path d="M6 32 L20 9 L34 32 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M20 21 L15 32 M20 21 L25 32" stroke="currentColor" strokeWidth="2.2" />
          </>
        );
      case 'U':
        return <path d="M10 12 C10 24 14 30 20 30 C26 30 30 24 30 12 M15 12 C15 20 17 24 20 24 C23 24 25 20 25 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />;
      case 'V':
        return (
          <>
            <path d="M7 19 L20 8 L33 19" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 18 V32 H29 V18" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path d="M17 32 V24 H23 V32" fill="none" stroke="currentColor" strokeWidth="2.2" />
          </>
        );
      case 'W':
        return (
          <>
            <path d="M16 7 H24 V12 L28 16 V32 H12 V16 L16 12 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M12 22 H28" stroke="currentColor" strokeWidth="2" />
          </>
        );
      case 'X':
        return (
          <>
            <path d="M9 9 L31 31 M31 9 L9 31" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <circle cx="20" cy="20" r="3" fill="currentColor" />
          </>
        );
      case 'Y':
        return (
          <>
            <circle cx="15" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <circle cx="25" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="2.4" />
          </>
        );
      case 'Z':
      default:
        return <path d="M23 6 L11 21 H20 L17 34 L29 19 H20 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />;
    }
  };

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={cn('shrink-0', className)} aria-label={GAMBAR_MAP[upper]?.label || upper}>
      {renderIcon()}
    </svg>
  );
};

export const JejakSignSvg: React.FC<{ id: string; size?: number; className?: string }> = ({
  id,
  size = 44,
  className = 'text-emerald-900',
}) => {
  const renderSign = () => {
    switch (id) {
      case 'terus':
        return <path d="M8 24 H38 M30 15 L39 24 L30 33" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'kanan':
        return <path d="M14 38 V20 H36 M28 12 L37 20 L28 28" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'kiri':
        return <path d="M34 38 V20 H12 M20 12 L11 20 L20 28" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />;
      case 'berhenti':
        return <path d="M12 12 L36 36 M36 12 L12 36" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />;
      case 'bahaya':
        return (
          <>
            <path d="M24 8 L40 38 H8 Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
            <path d="M24 19 V28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <circle cx="24" cy="33" r="2" fill="currentColor" />
          </>
        );
      case 'berkumpul':
        return (
          <>
            <circle cx="24" cy="24" r="14" fill="none" stroke="currentColor" strokeWidth="3.2" />
            <circle cx="24" cy="24" r="4" fill="currentColor" />
          </>
        );
      case 'kembali':
        return (
          <>
            <path d="M34 24 A11 11 0 1 1 24 13 H34" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M28 7 L35 13 L28 19" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'pesan':
        return (
          <>
            <rect x="10" y="13" width="20" height="20" rx="2" fill="none" stroke="currentColor" strokeWidth="3" />
            <path d="M30 23 H40 M35 18 L40 23 L35 28" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'air_baik':
        return (
          <>
            <path d="M8 18 Q14 12 20 18 T32 18 T42 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M8 29 Q14 23 20 29 T32 29 T42 29" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'air_buruk':
        return (
          <>
            <path d="M8 20 Q16 14 24 20 T40 20" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M8 30 Q16 24 24 30 T40 30" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M14 10 L34 38 M34 10 L14 38" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'kemah':
        return (
          <>
            <path d="M8 37 L24 10 L40 37 Z" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M24 24 L19 37 M24 24 L29 37" stroke="currentColor" strokeWidth="2.4" />
          </>
        );
      case 'tunggu':
      default:
        return <path d="M17 11 V37 M31 11 V37" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />;
    }
  };

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={cn('shrink-0', className)}>
      {renderSign()}
    </svg>
  );
};

export const IsyaratTubuhSvg: React.FC<{ id: string; size?: number; className?: string }> = ({
  id,
  size = 46,
  className = 'text-teal-900',
}) => {
  const renderArms = () => {
    switch (id) {
      case 'kumpul':
        return (
          <>
            <path d="M24 20 L16 27" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M24 20 L31 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M25 6 A6 6 0 1 1 35 9" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2" />
          </>
        );
      case 'berhenti':
        return (
          <>
            <path d="M24 20 L16 28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M24 20 L34 14 V8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="34" cy="7" r="2.6" fill="currentColor" />
          </>
        );
      case 'maju':
        return (
          <>
            <path d="M24 20 L16 27" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M24 20 L37 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M34 13 L40 18 L34 23" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'mundur':
        return (
          <>
            <path d="M24 20 L11 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M24 20 L31 27" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M14 13 L8 18 L14 23" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );
      case 'merunduk':
        return (
          <>
            <path d="M24 22 L13 26 L13 31 M24 22 L35 26 L35 31" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M13 33 L10 30 M13 33 L16 30 M35 33 L32 30 M35 33 L38 30" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'arah_kanan':
        return (
          <>
            <path d="M24 20 L17 28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M24 20 H40" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
          </>
        );
      case 'arah_kiri':
        return (
          <>
            <path d="M24 20 H8" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M24 20 L31 28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'bahaya':
        return <path d="M24 20 L15 6 M24 20 L33 6 M18 8 L30 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />;
      case 'bersaf':
        return <path d="M8 20 H40" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />;
      case 'berbanjar':
        return <path d="M24 20 L36 16 M24 23 L36 21" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />;
      case 'lingkaran':
        return <path d="M24 20 C11 18 11 6 24 6 C37 6 37 18 24 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />;
      case 'bubar':
      default:
        return <path d="M24 20 L12 31 M24 20 L36 31" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />;
    }
  };

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={cn('shrink-0', className)}>
      <circle cx="24" cy="13" r="4.2" fill="currentColor" />
      <path d="M24 17 V31 M24 31 L18 43 M24 31 L30 43" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      {renderArms()}
    </svg>
  );
};

export const PeluitVisualPlayer: React.FC<{ letters: string[] }> = ({ letters }) => {
  const [playing, setPlaying] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const cancelRef = useRef(false);
  const runIdRef = useRef(0);

  const validItems = letters.filter((c) => c === ' ' || Boolean(PELUIT_MAP[c]));
  const itemsKey = validItems.join('');

  useEffect(() => {
    cancelRef.current = true;
    runIdRef.current += 1;
    setPlaying(false);
    setActiveIdx(-1);
    return () => {
      cancelRef.current = true;
      runIdRef.current += 1;
    };
  }, [itemsKey]);

  const playWhistle = async () => {
    if (playing) {
      cancelRef.current = true;
      runIdRef.current += 1;
      setPlaying(false);
      setActiveIdx(-1);
      return;
    }
    if (validItems.length === 0) return;

    const currentRun = ++runIdRef.current;
    cancelRef.current = false;
    setPlaying(true);

    let ctx: AudioContext | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    } catch {
      ctx = null;
    }

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const beep = async (durationMs: number) => {
      if (ctx) {
        try {
          if (ctx.state === 'suspended') await ctx.resume();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 2650;
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          await sleep(durationMs);
          osc.stop();
          return;
        } catch {
          // Fallback to visual timing
        }
      }
      await sleep(durationMs);
    };

    for (let i = 0; i < validItems.length; i++) {
      if (cancelRef.current || runIdRef.current !== currentRun) break;
      setActiveIdx(i);
      const ch = validItems[i];
      if (ch === ' ') {
        await sleep(550);
        continue;
      }
      const spec = PELUIT_MAP[ch];
      if (!spec) continue;
      for (const p of spec.pulses) {
        if (cancelRef.current || runIdRef.current !== currentRun) break;
        await beep(p === 'L' ? 420 : 140);
        await sleep(110);
      }
      await sleep(280);
    }

    if (ctx) {
      try {
        await ctx.close();
      } catch {}
    }
    if (runIdRef.current === currentRun) {
      setPlaying(false);
      setActiveIdx(-1);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">
          Visual Pola Bunyi Peluit (▬ = Panjang / 5, ● = Pendek / 1)
        </span>
        <button
          type="button"
          onClick={playWhistle}
          className={cn(
            'inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer',
            playing ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-emerald-700 hover:bg-emerald-800 text-white'
          )}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          <span>{playing ? 'Hentikan Bunyi' : 'Putar Simulasi Peluit'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {validItems.map((ch, idx) => {
          if (ch === ' ') {
            return <div key={`sp-${idx}`} className="w-4 h-10 flex items-center justify-center text-slate-300 font-bold">/</div>;
          }
          const spec = PELUIT_MAP[ch];
          if (!spec) return null;
          const isAct = activeIdx === idx;
          return (
            <div
              key={`${ch}-${idx}`}
              className={cn(
                'px-2.5 py-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all',
                isAct ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 scale-105' : 'bg-white border-slate-200'
              )}
            >
              <div className="flex items-end gap-1 h-6">
                {spec.pulses.map((p, pi) => (
                  <span
                    key={pi}
                    className={cn('rounded-full transition-colors', p === 'L' ? 'w-5 h-2.5 bg-emerald-700' : 'w-2.5 h-2.5 bg-sky-600')}
                    title={p === 'L' ? 'Tiupan Panjang (5)' : 'Tiupan Pendek (1)'}
                  />
                ))}
              </div>
              <span className="text-[10px] font-mono text-slate-500">{spec.textCode}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CahayaSimulator: React.FC<{ letters: string[] }> = ({ letters }) => {
  const [playing, setPlaying] = useState(false);
  const [activeLetterIdx, setActiveLetterIdx] = useState(-1);
  const [activePulse, setActivePulse] = useState<LightPulse | null>(null);
  const cancelRef = useRef(false);
  const runIdRef = useRef(0);

  const validItems = letters.filter((c) => c === ' ' || Boolean(CAHAYA_MAP[c]));
  const itemsKey = validItems.join('');

  useEffect(() => {
    cancelRef.current = true;
    runIdRef.current += 1;
    setPlaying(false);
    setActiveLetterIdx(-1);
    setActivePulse(null);
    return () => {
      cancelRef.current = true;
      runIdRef.current += 1;
    };
  }, [itemsKey]);

  const toggleSim = async () => {
    if (playing) {
      cancelRef.current = true;
      runIdRef.current += 1;
      setPlaying(false);
      setActiveLetterIdx(-1);
      setActivePulse(null);
      return;
    }
    if (validItems.length === 0) return;

    const currentRun = ++runIdRef.current;
    cancelRef.current = false;
    setPlaying(true);
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    for (let i = 0; i < validItems.length; i++) {
      if (cancelRef.current || runIdRef.current !== currentRun) break;
      setActiveLetterIdx(i);
      const ch = validItems[i];
      if (ch === ' ') {
        setActivePulse(null);
        await sleep(550);
        continue;
      }
      const spec = CAHAYA_MAP[ch];
      if (!spec) continue;
      for (const p of spec.pulses) {
        if (cancelRef.current || runIdRef.current !== currentRun) break;
        setActivePulse(p);
        const dur = p === 'K' ? 220 : p === 'S' ? 480 : 820;
        await sleep(dur);
        if (cancelRef.current || runIdRef.current !== currentRun) break;
        setActivePulse(null);
        await sleep(160);
      }
      await sleep(350);
    }

    if (runIdRef.current === currentRun) {
      setPlaying(false);
      setActiveLetterIdx(-1);
      setActivePulse(null);
    }
  };

  const lampLabel =
    activePulse === 'K'
      ? 'Kedip Cepat (○)'
      : activePulse === 'S'
      ? 'Nyala Sedang (◉)'
      : activePulse === 'T'
      ? 'Sorot Panjang (☀)'
      : playing
      ? 'Jeda Gelap'
      : 'Siap Simulasi';

  return (
    <div className="space-y-4">
      <div className="bg-slate-950 text-white rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 border border-slate-800">
        <div className="flex items-center gap-4">
          <div
            className={cn(
              'w-16 h-16 rounded-full flex items-center justify-center border-2 transition-all duration-150 shrink-0',
              activePulse === 'T'
                ? 'bg-amber-300 border-amber-100 text-slate-950 shadow-[0_0_38px_rgba(252,211,77,0.95)] scale-105'
                : activePulse === 'S'
                ? 'bg-sky-300 border-sky-100 text-slate-950 shadow-[0_0_26px_rgba(125,211,252,0.85)]'
                : activePulse === 'K'
                ? 'bg-emerald-300 border-emerald-100 text-slate-950 shadow-[0_0_18px_rgba(110,231,183,0.8)]'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            )}
          >
            <Lightbulb size={28} />
          </div>
          <div>
            <div className="text-xs text-slate-400">Simulasi Lampu Senter (Non-Morse)</div>
            <div className="text-base font-display font-bold text-white">{lampLabel}</div>
            <div className="text-xs text-slate-400 mt-0.5">
              ○ Cepat · ◉ Sedang · ☀ Sorot Panjang (3 kedipan per huruf)
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleSim}
          className={cn(
            'inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            playing ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
          )}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
          <span>{playing ? 'Hentikan Lampu' : 'Jalankan Simulasi'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {validItems.map((ch, idx) => {
          if (ch === ' ') {
            return <div key={`c-sp-${idx}`} className="w-4 text-center text-slate-300 font-bold">/</div>;
          }
          const spec = CAHAYA_MAP[ch];
          if (!spec) return null;
          const isAct = activeLetterIdx === idx;
          return (
            <div
              key={`${ch}-${idx}`}
              className={cn(
                'px-2.5 py-1.5 rounded-xl border text-center transition-all',
                isAct ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/25' : 'bg-white border-slate-200'
              )}
            >
              <div className="text-sm tracking-wider text-slate-900">{spec.visualCode}</div>
              <div className="text-[10px] font-mono text-slate-500">{spec.textCode}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const SandiVisualOutput: React.FC<{
  id: SandiId;
  inputText: string;
  result: SandiConversionResult;
  options?: SandiOptions;
  compact?: boolean;
  onRemoveFieldSign?: (index: number) => void;
}> = ({ id, inputText, result, options, compact = false, onRemoveFieldSign }) => {
  const [mirrorReflected, setMirrorReflected] = useState(false);

  if (id === 'kotak1' || id === 'kotak2' || id === 'kotak3' || id === 'pigpen') {
    const map =
      id === 'kotak1' ? KOTAK1_MAP : id === 'kotak2' ? KOTAK2_MAP : id === 'kotak3' ? KOTAK3_MAP : PIGPEN_MAP;
    const items = result.normalizedLetters.slice(0, compact ? 28 : 200);
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((ch, idx) => {
          if (ch === ' ') {
            return <div key={`sp-${idx}`} className={compact ? 'w-3' : 'w-5'} aria-hidden="true" />;
          }
          const spec = map[ch];
          if (!spec) return null;
          return (
            <div
              key={`${ch}-${idx}`}
              className={cn('rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center', compact ? 'p-1' : 'p-1.5')}
              title={spec.desc}
            >
              <BoxGlyphSvg spec={spec} size={compact ? 26 : 36} />
            </div>
          );
        })}
      </div>
    );
  }

  if (id === 'rumput') {
    const items = result.normalizedLetters.slice(0, compact ? 20 : 140);
    return (
      <div className="flex flex-wrap items-end gap-1 bg-emerald-50/50 border border-emerald-200/70 rounded-2xl p-3 sm:p-4">
        {items.map((ch, idx) => {
          if (ch === ' ') {
            return <div key={`rsp-${idx}`} className="w-5 border-b-2 border-dashed border-emerald-300 mb-1.5" />;
          }
          const spec = RUMPUT_MAP[ch];
          if (!spec) return null;
          return (
            <div key={`${ch}-${idx}`} className="flex flex-col items-center" title={spec.label}>
              <RumputGlyphSvg pattern={spec.pattern} height={compact ? 28 : 38} />
            </div>
          );
        })}
      </div>
    );
  }

  if (id === 'gambar') {
    const items = result.normalizedLetters.slice(0, compact ? 16 : 120);
    return (
      <div className="flex flex-wrap items-center gap-2">
        {items.map((ch, idx) => {
          if (ch === ' ') {
            return <div key={`gsp-${idx}`} className="w-3 h-10 border-r border-dashed border-slate-300" />;
          }
          const spec = GAMBAR_MAP[ch];
          if (!spec) return null;
          return (
            <div
              key={`${ch}-${idx}`}
              className={cn('rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center text-center', compact ? 'p-1.5 w-14' : 'p-2 w-18')}
            >
              <GambarIconSvg letter={ch} size={compact ? 24 : 32} />
              {!compact && <span className="text-[10px] font-medium text-slate-600 mt-1 truncate max-w-full">{spec.label}</span>}
            </div>
          );
        })}
      </div>
    );
  }

  if (id === 'cermin') {
    const isReverseMode = options?.cerminMode === 'balik_baris';
    const displayText = isReverseMode
      ? mirrorReflected
        ? inputText
        : result.output
      : inputText || result.output;
    return (
      <div className="space-y-3">
        <div className="bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white rounded-2xl p-5 sm:p-6 overflow-x-auto">
          <div
            className={cn(
              'font-display font-bold text-xl sm:text-2xl tracking-wider whitespace-pre-wrap transition-transform duration-300',
              !isReverseMode && !mirrorReflected && 'scale-x-[-1] text-right select-none'
            )}
          >
            {displayText}
          </div>
        </div>
        {!compact && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-50/70 border border-sky-200/70 rounded-xl px-4 py-3">
            <p className="text-xs text-slate-700 leading-relaxed">
              {isReverseMode ? (
                <>
                  <strong>Mode Balik Baris:</strong> Urutan huruf per baris dibalik dari kanan ke kiri tanpa membalik bentuk optik huruf.
                </>
              ) : (
                <>
                  <strong>Panduan Cermin:</strong> Hadapkan layar ke cermin datar di sisi samping, atau tekan tombol di samping untuk memantulkan optik secara langsung.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setMirrorReflected((prev) => !prev)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isReverseMode
                ? mirrorReflected
                  ? 'Tampilkan Balik Baris'
                  : 'Lihat Teks Asli'
                : mirrorReflected
                ? 'Tampilkan Mode Cermin'
                : 'Pantulkan Cermin'}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (id === 'baca' && result.matrix && result.matrix.length > 0 && !compact) {
    return (
      <div className="space-y-3">
        <div className="bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white rounded-2xl p-5 font-mono text-base whitespace-pre-wrap break-all tracking-wider">
          {result.output}
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 overflow-x-auto">
          <div className="text-xs font-semibold text-slate-600 mb-2">
            Visualisasi Matriks Pola Baca ({options?.bacaPattern || 'zigzag'})
          </div>
          <div className="inline-grid gap-1" style={{ gridTemplateColumns: `repeat(${result.matrix[0].length}, minmax(28px, 1fr))` }}>
            {result.matrix.flatMap((row, r) =>
              row.map((cell, c) => (
                <div
                  key={`${r}-${c}`}
                  className={cn(
                    'w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold border',
                    cell ? 'bg-white border-emerald-300 text-emerald-900' : 'bg-slate-100/70 border-slate-200/60 text-slate-300'
                  )}
                >
                  {cell || '·'}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (id === 'koordinat' && !compact) {
    const size = options?.koordinatSize || '5x6';
    const grid = KOORDINAT_GRIDS[size];
    const activeSet = new Set(result.normalizedLetters);
    return (
      <div className="space-y-3">
        <div className="bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white rounded-2xl p-5 font-mono text-base whitespace-pre-wrap break-words tracking-wider">
          {result.output}
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 overflow-x-auto">
          <div className="text-xs font-semibold text-slate-700 mb-2">
            Tabel Koordinat Aktif ({grid.label})
          </div>
          <table className="text-xs border-collapse w-full max-w-md">
            <thead>
              <tr>
                <th className="p-1.5 text-slate-400 font-mono">B\K</th>
                {Array.from({ length: grid.cols }, (_, ci) => (
                  <th key={ci} className="p-1.5 font-mono font-bold text-teal-800 bg-teal-50/70 border border-slate-200">
                    {ci + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.cells.map((row, rIdx) => (
                <tr key={rIdx}>
                  <th className="p-1.5 font-mono font-bold text-teal-800 bg-teal-50/70 border border-slate-200">
                    {rIdx + 1}
                  </th>
                  {row.map((cell, cIdx) => {
                    const hit = cell === 'I/J' ? activeSet.has('I') || activeSet.has('J') : activeSet.has(cell);
                    return (
                      <td
                        key={cIdx}
                        className={cn(
                          'p-1.5 text-center font-mono font-bold border border-slate-200 transition-colors',
                          hit ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700'
                        )}
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (id === 'jejak' || id === 'isyarat_tubuh') {
    const catalog = id === 'jejak' ? JEJAK_SIGNS : ISYARAT_TUBUH_SIGNS;
    const byCode = Object.fromEntries(catalog.map((s) => [s.code, s]));
    const items = result.normalizedLetters.map((c) => byCode[c]).filter(Boolean);
    return (
      <div className="flex flex-wrap items-center gap-2.5">
        {items.map((item, idx) => (
          <div
            key={`${item.code}-${idx}`}
            className="relative bg-white border border-slate-200 rounded-2xl p-3 flex flex-col items-center text-center w-28 sm:w-32 shadow-xs"
          >
            {!compact && onRemoveFieldSign && (
              <button
                type="button"
                onClick={() => onRemoveFieldSign(idx)}
                aria-label={`Hapus tanda ${item.label}`}
                title="Hapus tanda ini"
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
            {id === 'jejak' ? <JejakSignSvg id={item.id} size={40} /> : <IsyaratTubuhSvg id={item.id} size={42} />}
            <span className="text-xs font-bold text-slate-900 mt-1.5 leading-tight">{item.label}</span>
            {!compact && <span className="text-[11px] text-slate-500 mt-0.5 leading-snug">{item.meaning}</span>}
          </div>
        ))}
      </div>
    );
  }

  if (id === 'peluit' && !compact) {
    return <PeluitVisualPlayer letters={result.normalizedLetters} />;
  }

  if (id === 'cahaya' && !compact) {
    return <CahayaSimulator letters={result.normalizedLetters} />;
  }

  return (
    <div
      className={cn(
        'w-full rounded-2xl font-mono whitespace-pre-wrap break-words leading-relaxed tracking-wider',
        compact
          ? 'bg-slate-900 text-emerald-100 p-3 text-xs'
          : 'bg-gradient-to-br from-slate-900 via-teal-950 to-sky-950 text-white p-5 sm:p-6 text-base sm:text-lg shadow-md'
      )}
    >
      {result.output}
    </div>
  );
};
