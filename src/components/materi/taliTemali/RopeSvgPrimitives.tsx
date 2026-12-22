import React from 'react';
import {
  BasicConceptItem,
  JeratId,
  RopeCareStepItem,
  RopeConstructionItem,
  RopeMaterialItem,
} from '../../../data/taliTemali/types';

export type RopeColor = 'red' | 'blue' | 'natural' | 'cotton' | 'green' | 'orange';

const ROPE_PALETTE: Record<
  RopeColor,
  {
    outline: string;
    groove: string;
    base: string;
    highlight: string;
    rim: string;
  }
> = {
  red: {
    outline: '#5C130E',
    groove: '#8F1D14',
    base: '#CF3528',
    highlight: '#F07163',
    rim: '#FCD2C9',
  },
  blue: {
    outline: '#102A56',
    groove: '#164285',
    base: '#2265C2',
    highlight: '#63A4F5',
    rim: '#CCE3FE',
  },
  natural: {
    outline: '#4A2B0E',
    groove: '#7F4E1E',
    base: '#BA803E',
    highlight: '#E2B472',
    rim: '#FAE3BE',
  },
  cotton: {
    outline: '#52525B',
    groove: '#94A3B8',
    base: '#E2E0D8',
    highlight: '#F8F7F4',
    rim: '#FFFFFF',
  },
  green: {
    outline: '#0B351E',
    groove: '#135933',
    base: '#1F854D',
    highlight: '#59C283',
    rim: '#C6F6D5',
  },
  orange: {
    outline: '#5E2707',
    groove: '#9A430B',
    base: '#DC6D19',
    highlight: '#F7A955',
    rim: '#FDE1BC',
  },
};

// =============================================================================
// DETERMINISTIC SVG PATH SAMPLER FOR REALISTIC 3D HELICAL TWISTED ROPE STRANDS
// =============================================================================

interface PathSample {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

interface SampledRopeGeometry {
  plyGrooves: string;
  plyHighlights: string;
  startCap?: PathSample;
  endCap?: PathSample;
}

const SAMPLE_CACHE = new Map<string, SampledRopeGeometry>();

function parseSubpathPolylines(d: string): Array<Array<{ x: number; y: number }>> {
  const tokens = d.match(/[MLQCZmlqcz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const polylines: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];
  let cmd = '';
  let i = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const nextNum = () => parseFloat(tokens[i++] || '0');
  const isCommand = (t: string | undefined) => !!t && /^[MLQCZmlqcz]$/.test(t);

  while (i < tokens.length) {
    if (isCommand(tokens[i])) {
      cmd = tokens[i++];
    }

    if (cmd === 'M' || cmd === 'm') {
      if (current.length > 1) polylines.push(current);
      const x = nextNum();
      const y = nextNum();
      cx = cmd === 'm' ? cx + x : x;
      cy = cmd === 'm' ? cy + y : y;
      sx = cx;
      sy = cy;
      current = [{ x: cx, y: cy }];
      cmd = cmd === 'm' ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      const x = nextNum();
      const y = nextNum();
      const nx = cmd === 'l' ? cx + x : x;
      const ny = cmd === 'l' ? cy + y : y;
      const dist = Math.hypot(nx - cx, ny - cy);
      const steps = Math.max(2, Math.ceil(dist / 4));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        current.push({ x: cx + (nx - cx) * t, y: cy + (ny - cy) * t });
      }
      cx = nx;
      cy = ny;
    } else if (cmd === 'Q' || cmd === 'q') {
      const x1r = nextNum();
      const y1r = nextNum();
      const xr = nextNum();
      const yr = nextNum();
      const x1 = cmd === 'q' ? cx + x1r : x1r;
      const y1 = cmd === 'q' ? cy + y1r : y1r;
      const x2 = cmd === 'q' ? cx + xr : xr;
      const y2 = cmd === 'q' ? cy + yr : yr;
      const approxLen = Math.hypot(x1 - cx, y1 - cy) + Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(8, Math.ceil(approxLen / 3.5));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        current.push({
          x: mt * mt * cx + 2 * mt * t * x1 + t * t * x2,
          y: mt * mt * cy + 2 * mt * t * y1 + t * t * y2,
        });
      }
      cx = x2;
      cy = y2;
    } else if (cmd === 'C' || cmd === 'c') {
      const x1r = nextNum();
      const y1r = nextNum();
      const x2r = nextNum();
      const y2r = nextNum();
      const xr = nextNum();
      const yr = nextNum();
      const x1 = cmd === 'c' ? cx + x1r : x1r;
      const y1 = cmd === 'c' ? cy + y1r : y1r;
      const x2 = cmd === 'c' ? cx + x2r : x2r;
      const y2 = cmd === 'c' ? cy + y2r : y2r;
      const x3 = cmd === 'c' ? cx + xr : xr;
      const y3 = cmd === 'c' ? cy + yr : yr;
      const approxLen =
        Math.hypot(x1 - cx, y1 - cy) +
        Math.hypot(x2 - x1, y2 - y1) +
        Math.hypot(x3 - x2, y3 - y2);
      const steps = Math.max(10, Math.ceil(approxLen / 3.5));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        current.push({
          x:
            mt * mt * mt * cx +
            3 * mt * mt * t * x1 +
            3 * mt * t * t * x2 +
            t * t * t * x3,
          y:
            mt * mt * mt * cy +
            3 * mt * mt * t * y1 +
            3 * mt * t * t * y2 +
            t * t * t * y3,
        });
      }
      cx = x3;
      cy = y3;
    } else if (cmd === 'Z' || cmd === 'z') {
      const dist = Math.hypot(sx - cx, sy - cy);
      if (dist > 0.5) {
        const steps = Math.max(2, Math.ceil(dist / 4));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          current.push({ x: cx + (sx - cx) * t, y: cy + (sy - cy) * t });
        }
      }
      cx = sx;
      cy = sy;
      cmd = '';
    } else {
      i++;
    }
  }
  if (current.length > 1) polylines.push(current);
  return polylines;
}

function buildRopeGeometry(d: string, width: number): SampledRopeGeometry {
  const key = `${d}|${width.toFixed(1)}`;
  const cached = SAMPLE_CACHE.get(key);
  if (cached) return cached;

  const polylines = parseSubpathPolylines(d);
  const spacing = Math.max(4.4, width * 0.62);
  const halfW = width * 0.48;
  const slant = width * 0.34;
  const grooveParts: string[] = [];
  const highlightParts: string[] = [];

  let startCap: PathSample | undefined;
  let endCap: PathSample | undefined;

  for (let pIdx = 0; pIdx < polylines.length; pIdx++) {
    const pts = polylines[pIdx];
    const cum: number[] = [0];
    for (let j = 1; j < pts.length; j++) {
      cum.push(cum[j - 1] + Math.hypot(pts[j].x - pts[j - 1].x, pts[j].y - pts[j - 1].y));
    }
    const totalLen = cum[cum.length - 1];
    if (totalLen < 2) continue;

    const sampleAt = (dist: number): PathSample => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      let idx = 1;
      while (idx < cum.length - 1 && cum[idx] < clamped) idx++;
      const segLen = Math.max(0.001, cum[idx] - cum[idx - 1]);
      const localT = (clamped - cum[idx - 1]) / segLen;
      const p0 = pts[idx - 1];
      const p1 = pts[idx];
      const x = p0.x + (p1.x - p0.x) * localT;
      const y = p0.y + (p1.y - p0.y) * localT;
      // Smooth tangent across +/- 2 index neighbors
      const tPrev = pts[Math.max(0, idx - 2)];
      const tNext = pts[Math.min(pts.length - 1, idx + 1)];
      const dx = tNext.x - tPrev.x;
      const dy = tNext.y - tPrev.y;
      const len = Math.hypot(dx, dy) || 1;
      const tx = dx / len;
      const ty = dy / len;
      return { x, y, tx, ty, nx: -ty, ny: tx };
    };

    if (pIdx === 0 && totalLen > width * 1.4) {
      startCap = sampleAt(Math.min(totalLen * 0.2, width * 0.45));
    }
    if (pIdx === polylines.length - 1 && totalLen > width * 1.4) {
      endCap = sampleAt(Math.max(0, totalLen - width * 0.45));
    }

    const startOffset = spacing * 0.55;
    for (let dist = startOffset; dist <= totalLen - spacing * 0.35; dist += spacing) {
      const s = sampleAt(dist);
      // Curved diagonal ply crease across the rope cylinder
      const gx1 = s.x - s.nx * halfW - s.tx * slant;
      const gy1 = s.y - s.ny * halfW - s.ty * slant;
      const gx2 = s.x + s.nx * halfW + s.tx * slant;
      const gy2 = s.y + s.ny * halfW + s.ty * slant;
      const gcx = s.x + s.tx * (slant * 0.28);
      const gcy = s.y + s.ty * (slant * 0.28);

      grooveParts.push(
        `M${gx1.toFixed(1)} ${gy1.toFixed(1)} Q${gcx.toFixed(1)} ${gcy.toFixed(1)} ${gx2.toFixed(1)} ${gy2.toFixed(1)}`
      );

      // Sunlit specular fiber sheen right beside the ply groove
      const hShift = spacing * 0.42;
      const hx = s.x - s.tx * hShift;
      const hy = s.y - s.ty * hShift;
      const hx1 = hx - s.nx * (halfW * 0.55) - s.tx * (slant * 0.55);
      const hy1 = hy - s.ny * (halfW * 0.55) - s.ty * (slant * 0.55);
      const hx2 = hx + s.nx * (halfW * 0.38) + s.tx * (slant * 0.38);
      const hy2 = hy + s.ny * (halfW * 0.38) + s.ty * (slant * 0.38);
      highlightParts.push(
        `M${hx1.toFixed(1)} ${hy1.toFixed(1)} L${hx2.toFixed(1)} ${hy2.toFixed(1)}`
      );
    }
  }

  const result: SampledRopeGeometry = {
    plyGrooves: grooveParts.join(' '),
    plyHighlights: highlightParts.join(' '),
    startCap,
    endCap,
  };
  if (SAMPLE_CACHE.size > 1500) SAMPLE_CACHE.clear();
  SAMPLE_CACHE.set(key, result);
  return result;
}

// =============================================================================
// SHARED SVG DEFINITIONS (3D WOOD GRADIENTS, DROP SHADOWS, ARROWS)
// =============================================================================

export const TechnicalSvgDefs: React.FC<{ prefix?: string }> = ({ prefix = 'tt' }) => (
  <defs>
    {/* Warm natural 3D timber / bamboo cylinder gradients */}
    <linearGradient id={`${prefix}-bamboo-h`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#F0D1A1" />
      <stop offset="28%" stopColor="#D7A467" />
      <stop offset="68%" stopColor="#AE743B" />
      <stop offset="100%" stopColor="#7C4E24" />
    </linearGradient>
    <linearGradient id={`${prefix}-bamboo-v`} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#F0D1A1" />
      <stop offset="28%" stopColor="#D7A467" />
      <stop offset="68%" stopColor="#AE743B" />
      <stop offset="100%" stopColor="#7C4E24" />
    </linearGradient>
    <radialGradient id={`${prefix}-wood-cap`} cx="45%" cy="45%" r="60%">
      <stop offset="0%" stopColor="#F9E7C4" />
      <stop offset="65%" stopColor="#E4BD85" />
      <stop offset="100%" stopColor="#B88247" />
    </radialGradient>

    {/* Subtle architectural grid (used mainly for pioneering blueprint mode) */}
    <pattern id={`${prefix}-grid`} width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#CBD5E1" strokeWidth="0.65" />
    </pattern>

    {/* Soft contact drop shadow for realistic 3D depth */}
    <filter id={`${prefix}-shadow`} x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="#1C1917" floodOpacity="0.24" />
    </filter>

    {/* Directional motion arrows */}
    <marker
      id={`${prefix}-arrow-teal`}
      viewBox="0 0 10 10"
      refX="7.5"
      refY="5"
      markerWidth="6.5"
      markerHeight="6.5"
      orient="auto-start-reverse"
    >
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E" />
    </marker>
    <marker
      id={`${prefix}-arrow-amber`}
      viewBox="0 0 10 10"
      refX="7.5"
      refY="5"
      markerWidth="6.5"
      markerHeight="6.5"
      orient="auto-start-reverse"
    >
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#C2410C" />
    </marker>
    <marker
      id={`${prefix}-arrow-red`}
      viewBox="0 0 10 10"
      refX="7.5"
      refY="5"
      markerWidth="6.5"
      markerHeight="6.5"
      orient="auto-start-reverse"
    >
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#B91C1C" />
    </marker>
  </defs>
);

// =============================================================================
// 3D TWISTED ROPE STROKE (HAND-ILLUSTRATED FIELD GUIDE QUALITY)
// =============================================================================

const WhippedEndBand: React.FC<{ sample: PathSample; width: number }> = ({ sample, width }) => {
  const r = width * 0.52;
  const x1 = sample.x - sample.nx * r;
  const y1 = sample.y - sample.ny * r;
  const x2 = sample.x + sample.nx * r;
  const y2 = sample.y + sample.ny * r;
  const off = width * 0.16;
  return (
    <g strokeLinecap="butt">
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#451A03"
        strokeWidth={width * 0.34}
      />
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#D97706"
        strokeWidth={width * 0.2}
      />
      <line
        x1={x1 - sample.tx * off}
        y1={y1 - sample.ty * off}
        x2={x2 - sample.tx * off}
        y2={y2 - sample.ty * off}
        stroke="#78350F"
        strokeWidth={1.1}
      />
    </g>
  );
};

export const RopeStroke: React.FC<{
  d: string;
  color: RopeColor;
  width?: number;
  halo?: boolean;
  haloColor?: string;
  endCaps?: 'none' | 'both' | 'start' | 'end';
}> = ({ d, color, width = 11.5, halo = true, endCaps = 'none' }) => {
  const p = ROPE_PALETTE[color];
  const geom = buildRopeGeometry(d, width);

  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {/* Realistic 3D cast contact shadow when crossing OVER lower strands or posts */}
      {halo && (
        <path
          d={d}
          stroke="#1C1917"
          strokeWidth={width + 4.8}
          opacity={0.2}
          transform="translate(0.5, 2.2)"
        />
      )}
      {/* Crisp hand-inked dark contour */}
      <path d={d} stroke={p.outline} strokeWidth={width + 2.5} />
      {/* Deep shaded lower edge of rope cylinder */}
      <path d={d} stroke={p.groove} strokeWidth={width} />
      {/* Main lit rope body slightly shifted toward top-left light source */}
      <path
        d={d}
        stroke={p.base}
        strokeWidth={width * 0.86}
        transform="translate(-0.5, -0.7)"
      />
      {/* Warm specular cylindrical highlight ridge */}
      <path
        d={d}
        stroke={p.highlight}
        strokeWidth={Math.max(2.2, width * 0.38)}
        transform="translate(-0.9, -1.25)"
        opacity={0.78}
      />
      {/* Diagonal helical twisted rope ply creases */}
      {geom.plyGrooves && (
        <path
          d={geom.plyGrooves}
          stroke={p.outline}
          strokeWidth={Math.max(1.25, width * 0.145)}
          opacity={0.68}
          strokeLinecap="round"
        />
      )}
      {/* Specular twisted fiber highlights between creases */}
      {geom.plyHighlights && (
        <path
          d={geom.plyHighlights}
          stroke={p.rim}
          strokeWidth={Math.max(1.1, width * 0.135)}
          opacity={0.6}
          strokeLinecap="round"
        />
      )}
      {/* Optional whipped/taped rope ends */}
      {(endCaps === 'both' || endCaps === 'start') && geom.startCap && (
        <WhippedEndBand sample={geom.startCap} width={width} />
      )}
      {(endCaps === 'both' || endCaps === 'end') && geom.endCap && (
        <WhippedEndBand sample={geom.endCap} width={width} />
      )}
    </g>
  );
};

// =============================================================================
// 3D NATURAL WOODEN POST / BAMBOO POLE WITH GRAIN & END-GRAIN RINGS
// =============================================================================

export const BambooPole: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness?: number;
  prefix?: string;
  nodes?: number[];
  showEndCap?: boolean;
}> = ({
  x1,
  y1,
  x2,
  y2,
  thickness = 22,
  prefix = 'tt',
  nodes = [0.28, 0.72],
  showEndCap = true,
}) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const isMoreVertical = Math.abs(dy) > Math.abs(dx);
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const halfT = thickness * 0.5;
  const showWoodGrain = thickness >= 14 && len >= 36;

  // Determine top/cut cap position (top of vertical post, or right end of horizontal beam)
  const capX = isMoreVertical ? (y1 <= y2 ? x1 : x2) : x2 >= x1 ? x2 : x1;
  const capY = isMoreVertical ? (y1 <= y2 ? y1 : y2) : x2 >= x1 ? y2 : y1;

  return (
    <g>
      {/* Ground drop shadow */}
      <line
        x1={x1 + 1.5}
        y1={y1 + 3}
        x2={x2 + 1.5}
        y2={y2 + 3}
        stroke="#1C1917"
        strokeWidth={thickness + 3}
        strokeLinecap="round"
        opacity={0.14}
      />
      {/* Hand-inked dark sepia contour */}
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#4A2A10"
        strokeWidth={thickness + 2.8}
        strokeLinecap="round"
      />
      {/* 3D shaded wood cylinder */}
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={`url(#${prefix}-bamboo-${isMoreVertical ? 'v' : 'h'})`}
        strokeWidth={thickness}
        strokeLinecap="round"
      />
      {/* Fine longitudinal wood-grain streaks */}
      {showWoodGrain && (
        <g stroke="#5C3415" strokeLinecap="round" opacity={0.28}>
          <line
            x1={x1 + ux * 8 - nx * (halfT * 0.45)}
            y1={y1 + uy * 8 - ny * (halfT * 0.45)}
            x2={x2 - ux * 10 - nx * (halfT * 0.45)}
            y2={y2 - uy * 10 - ny * (halfT * 0.45)}
            strokeWidth={1.1}
          />
          <line
            x1={x1 + ux * 14 + nx * (halfT * 0.12)}
            y1={y1 + uy * 14 + ny * (halfT * 0.12)}
            x2={x2 - ux * 14 + nx * (halfT * 0.12)}
            y2={y2 - uy * 14 + ny * (halfT * 0.12)}
            strokeWidth={0.95}
          />
          <line
            x1={x1 + ux * 10 + nx * (halfT * 0.52)}
            y1={y1 + uy * 10 + ny * (halfT * 0.52)}
            x2={x2 - ux * 8 + nx * (halfT * 0.52)}
            y2={y2 - uy * 8 + ny * (halfT * 0.52)}
            strokeWidth={1.15}
          />
        </g>
      )}
      {/* Bamboo joint rings (subtle natural rings when nodes supplied) */}
      {nodes.map((t, idx) => {
        const px = x1 + dx * t;
        const py = y1 + dy * t;
        return (
          <g key={idx}>
            <line
              x1={px - nx * (halfT * 0.96)}
              y1={py - ny * (halfT * 0.96)}
              x2={px + nx * (halfT * 0.96)}
              y2={py + ny * (halfT * 0.96)}
              stroke="#5C3415"
              strokeWidth={1.8}
              opacity={0.45}
            />
            <line
              x1={px + ux * 2 - nx * (halfT * 0.85)}
              y1={py + uy * 2 - ny * (halfT * 0.85)}
              x2={px + ux * 2 + nx * (halfT * 0.85)}
              y2={py + uy * 2 + ny * (halfT * 0.85)}
              stroke="#FEF3C7"
              strokeWidth={1}
              opacity={0.5}
            />
          </g>
        );
      })}
      {/* 3D Cut End-Grain Cap (elliptical heartwood with concentric rings) */}
      {showEndCap && thickness >= 15 && len >= 34 && (
        <g
          transform={`translate(${capX.toFixed(1)}, ${capY.toFixed(1)}) rotate(${(
            (Math.atan2(dy, dx) * 180) / Math.PI
          ).toFixed(1)})`}
        >
          <ellipse
            cx={0}
            cy={0}
            rx={thickness * 0.26}
            ry={halfT * 0.98}
            fill={`url(#${prefix}-wood-cap)`}
            stroke="#4A2A10"
            strokeWidth={1.5}
          />
          <ellipse
            cx={0}
            cy={0}
            rx={thickness * 0.14}
            ry={halfT * 0.56}
            fill="none"
            stroke="#925A28"
            strokeWidth={0.95}
            opacity={0.65}
          />
          <ellipse
            cx={0}
            cy={0}
            rx={thickness * 0.05}
            ry={halfT * 0.22}
            fill="#925A28"
            opacity={0.55}
          />
        </g>
      )}
    </g>
  );
};

// =============================================================================
// CRISP DIRECTIONAL MOTION ARROW (WITH WHITE HALO FOR MAXIMUM CLARITY)
// =============================================================================

export const MotionArrow: React.FC<{
  d: string;
  variant?: 'teal' | 'amber' | 'red';
  prefix?: string;
}> = ({ d, variant = 'teal', prefix = 'tt' }) => {
  const strokeColor =
    variant === 'amber' ? '#C2410C' : variant === 'red' ? '#B91C1C' : '#0F766E';
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#FCFBF7" strokeWidth={5.2} opacity={0.92} />
      <path
        d={d}
        stroke={strokeColor}
        strokeWidth={2.5}
        strokeDasharray="6 3.5"
        markerEnd={`url(#${prefix}-arrow-${variant})`}
      />
    </g>
  );
};

// =============================================================================
// 1. BASIC CONCEPTS ILLUSTRATIONS (Tali, Simpul, Ikatan, Jerat)
// =============================================================================

export const BasicConceptIllustration: React.FC<{ conceptId: BasicConceptItem['id'] }> = ({
  conceptId,
}) => {
  const prefix = `bc-${conceptId}`;
  return (
    <svg
      viewBox="0 0 340 200"
      className="w-full h-full"
      role="img"
      aria-label={`Ilustrasi ${conceptId}`}
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="340" height="200" fill="#FCFBF7" />

      {conceptId === 'tali' && (
        <g>
          {/* Coiled scout rope on left */}
          <RopeStroke
            d="M 52 94 C 52 54, 148 54, 148 94 C 148 134, 52 134, 52 94"
            color="natural"
            width={11.5}
            halo={false}
          />
          <RopeStroke
            d="M 65 94 C 65 65, 135 65, 135 94 C 135 123, 65 123, 65 94"
            color="natural"
            width={10.5}
          />
          <RopeStroke d="M 94 52 L 94 138" color="natural" width={9.5} />
          <RopeStroke d="M 105 52 L 105 138" color="natural" width={9.5} />
          <text x="100" y="168" textAnchor="middle" fontSize="11" fontWeight="700" fill="#44403C">
            Gulungan Tali Kepanduan
          </text>

          {/* Natural vs Synthetic samples on right */}
          <RopeStroke
            d="M 186 64 C 224 50, 260 76, 308 60"
            color="natural"
            width={12.5}
            halo={false}
            endCaps="both"
          />
          <text x="247" y="90" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#78350F">
            Serat Alami (Rami / Kapas)
          </text>
          <RopeStroke
            d="M 186 122 C 224 110, 260 134, 308 118"
            color="blue"
            width={11.5}
            halo={false}
            endCaps="both"
          />
          <RopeStroke
            d="M 186 142 C 224 132, 260 152, 308 138"
            color="red"
            width={9}
            halo={false}
            endCaps="both"
          />
          <text x="247" y="170" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1E3A8A">
            Serat Sintetis (Nilon / Paracord)
          </text>
        </g>
      )}

      {conceptId === 'simpul' && (
        <g>
          {/* Textbook Reef Knot with organic curved interlocking bights */}
          {/* Blue right bight under-layer */}
          <RopeStroke
            d="M 306 78 L 222 78 C 194 78, 178 124, 152 124"
            color="blue"
            width={13}
            halo={false}
            endCaps="start"
          />
          <RopeStroke
            d="M 306 124 L 222 124 C 198 124, 186 106, 178 96"
            color="blue"
            width={13}
            halo={false}
            endCaps="start"
          />
          {/* Red left bight curving OVER top & UNDER bottom */}
          <RopeStroke
            d="M 34 78 L 118 78 C 148 78, 162 124, 196 124 C 216 124, 218 78, 194 78"
            color="red"
            width={13}
            endCaps="start"
          />
          <RopeStroke
            d="M 34 124 L 118 124 C 142 124, 154 78, 194 78"
            color="red"
            width={13}
            endCaps="start"
          />
          {/* Blue top-right locking over red bottom */}
          <RopeStroke
            d="M 192 78 C 176 78, 166 102, 152 124"
            color="blue"
            width={13}
          />
          <RopeStroke
            d="M 146 124 C 128 124, 128 78, 150 78"
            color="blue"
            width={13}
          />
          <text x="72" y="54" textAnchor="middle" fontSize="11" fontWeight="700" fill="#991B1B">
            Tali A (Merah)
          </text>
          <text x="268" y="54" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1E40AF">
            Tali B (Biru)
          </text>
          <text x="170" y="172" textAnchor="middle" fontSize="11" fontWeight="700" fill="#44403C">
            Simpul Mati — Pertemuan Tali dengan Tali
          </text>
        </g>
      )}

      {conceptId === 'ikatan' && (
        <g>
          <BambooPole x1={170} y1={22} x2={170} y2={166} thickness={24} prefix={prefix} />
          <BambooPole x1={48} y1={96} x2={292} y2={96} thickness={24} prefix={prefix} />
          {/* Wrapping turns */}
          <RopeStroke d="M 144 74 C 140 94, 140 100, 144 120" color="red" width={7.5} />
          <RopeStroke d="M 152 74 C 148 94, 148 100, 152 120" color="red" width={7.5} />
          <RopeStroke d="M 188 74 C 192 94, 192 100, 188 120" color="red" width={7.5} />
          <RopeStroke d="M 196 74 C 200 94, 200 100, 196 120" color="red" width={7.5} />
          {/* Frapping */}
          <RopeStroke d="M 140 88 Q 170 96, 200 88" color="blue" width={7} />
          <RopeStroke d="M 140 104 Q 170 112, 200 104" color="blue" width={7} />
          <text x="170" y="188" textAnchor="middle" fontSize="11" fontWeight="700" fill="#44403C">
            Ikatan Palang — Menyatukan Dua Batang Bambu (90°)
          </text>
        </g>
      )}

      {conceptId === 'jerat' && (
        <g>
          <BambooPole x1={108} y1={26} x2={108} y2={156} thickness={26} prefix={prefix} />
          {/* Back of loop */}
          <RopeStroke
            d="M 92 78 C 68 78, 68 114, 92 114 L 180 114 C 204 114, 204 78, 180 78 Z"
            color="red"
            width={10.5}
            halo={false}
          />
          {/* Pole top over back of loop */}
          <BambooPole
            x1={108}
            y1={26}
            x2={108}
            y2={76}
            thickness={26}
            prefix={prefix}
            nodes={[]}
          />
          {/* Front loop strand over pole */}
          <RopeStroke d="M 90 114 L 180 114" color="red" width={10.5} />
          {/* Sliding blue collar + standing part */}
          <RopeStroke d="M 186 73 L 186 119" color="blue" width={10.5} />
          <RopeStroke d="M 196 73 L 196 119" color="blue" width={10.5} />
          <RopeStroke d="M 200 96 L 310 96" color="blue" width={11} endCaps="end" />
          <MotionArrow d="M 226 74 L 292 74" variant="teal" prefix={prefix} />
          <text x="258" y="64" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
            Tarik (mengecil)
          </text>
          <text x="170" y="184" textAnchor="middle" fontSize="11" fontWeight="700" fill="#44403C">
            Lingkaran Dapat Disesuaikan pada Tongkat Latihan
          </text>
        </g>
      )}
    </svg>
  );
};

// =============================================================================
// 2. ROPE MATERIALS (8 TYPES)
// =============================================================================

export const RopeMaterialIllustration: React.FC<{ materialId: RopeMaterialItem['id'] }> = ({
  materialId,
}) => {
  const config: Record<
    RopeMaterialItem['id'],
    { color: RopeColor; label: string; style: 'twisted' | 'braided' | 'paracord' }
  > = {
    kapas: { color: 'cotton', label: 'Serat Kapas Lembut & Mudah Disimpul', style: 'twisted' },
    rami: { color: 'natural', label: 'Serat Rami Alami Bertekstur Kesat', style: 'twisted' },
    sisal: { color: 'orange', label: 'Serat Agave Sisal Kuat & Kaku', style: 'twisted' },
    'sabut-kelapa': { color: 'natural', label: 'Serat Sabut Kelapa Tahan Lembap', style: 'twisted' },
    nilon: { color: 'blue', label: 'Serat Nilon Sintetis Kuat & Elastis', style: 'braided' },
    polyester: { color: 'green', label: 'Serat Polyester Tahan Sinar UV & Air', style: 'braided' },
    polypropylene: { color: 'orange', label: 'Polypropylene Ringan & Mengapung', style: 'twisted' },
    paracord: { color: 'green', label: 'Selubung Anyam + 7 Untaian Inti', style: 'paracord' },
  };
  const c = config[materialId];

  return (
    <svg
      viewBox="0 0 280 116"
      className="w-full h-full"
      role="img"
      aria-label={`Ilustrasi ${materialId}`}
    >
      <rect width="280" height="116" fill="#FCFBF7" />
      {c.style === 'twisted' && (
        <RopeStroke
          d="M 24 54 C 86 34, 194 74, 256 52"
          color={c.color}
          width={20}
          halo={false}
          endCaps="both"
        />
      )}
      {c.style === 'braided' && (
        <g>
          <RopeStroke
            d="M 24 54 C 90 42, 190 66, 256 54"
            color={c.color}
            width={19}
            halo={false}
            endCaps="both"
          />
          <path
            d="M 32 54 C 92 44, 188 64, 248 54"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeDasharray="4 6"
            opacity={0.45}
          />
        </g>
      )}
      {c.style === 'paracord' && (
        <g>
          <RopeStroke
            d="M 22 54 L 176 54"
            color="green"
            width={19}
            halo={false}
            endCaps="start"
          />
          {[-20, -13, -6, 0, 6, 13, 20].map((dy, i) => (
            <g key={i}>
              <path
                d={`M 180 54 Q 214 ${54 + dy * 0.55} 254 ${54 + dy}`}
                fill="none"
                stroke="#475569"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d={`M 180 54 Q 214 ${54 + dy * 0.55} 254 ${54 + dy}`}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
      )}
      <text x="140" y="102" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
        {c.label}
      </text>
    </svg>
  );
};

// =============================================================================
// 3. ROPE CONSTRUCTIONS (3 TYPES)
// =============================================================================

export const RopeConstructionIllustration: React.FC<{
  constructionId: RopeConstructionItem['id'];
}> = ({ constructionId }) => (
  <svg
    viewBox="0 0 290 130"
    className="w-full h-full"
    role="img"
    aria-label={`Konstruksi ${constructionId}`}
  >
    <rect width="290" height="130" fill="#FCFBF7" />
    {constructionId === 'pilin' && (
      <g>
        <RopeStroke
          d="M 22 54 Q 54 28, 86 54 Q 118 80, 150 54 Q 182 28, 210 54"
          color="red"
          width={9.5}
          halo={false}
        />
        <RopeStroke
          d="M 22 64 Q 54 88, 86 64 Q 118 38, 150 64 Q 182 88, 210 64"
          color="blue"
          width={9.5}
        />
        <RopeStroke
          d="M 22 59 Q 54 59, 86 59 Q 118 59, 150 59 Q 182 59, 210 59"
          color="natural"
          width={9.5}
        />
        <RopeStroke d="M 210 54 Q 236 34, 268 30" color="red" width={7.5} halo={false} />
        <RopeStroke d="M 210 59 L 268 59" color="natural" width={7.5} halo={false} />
        <RopeStroke d="M 210 64 Q 236 84, 268 88" color="blue" width={7.5} halo={false} />
        <text x="145" y="116" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
          3 Untaian Dipilin Saling Mengunci (Twisted)
        </text>
      </g>
    )}
    {constructionId === 'anyam' && (
      <g>
        <rect
          x="26"
          y="40"
          width="238"
          height="36"
          rx="18"
          fill="#E0EEFF"
          stroke="#102A56"
          strokeWidth="2.4"
        />
        {[38, 64, 90, 116, 142, 168, 194, 220].map((x) => (
          <g key={x}>
            <path
              d={`M ${x} 43 L ${x + 24} 73`}
              stroke="#2265C2"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d={`M ${x + 24} 43 L ${x} 73`}
              stroke="#CF3528"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </g>
        ))}
        <text x="145" y="110" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
          Jalinan Silang Rapat Tanpa Melintir (Braided)
        </text>
      </g>
    )}
    {constructionId === 'kernmantle' && (
      <g>
        <RopeStroke d="M 26 58 L 166 58" color="green" width={32} halo={false} />
        <rect
          x="170"
          y="45"
          width="92"
          height="26"
          rx="6"
          fill="#EFF6FF"
          stroke="#102A56"
          strokeWidth="2"
        />
        <path
          d="M 176 52 L 256 52 M 176 58 L 256 58 M 176 64 L 256 64"
          stroke="#2265C2"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <text x="96" y="24" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#065F46">
          Selubung (Mantle)
        </text>
        <text x="216" y="24" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1E3A8A">
          Inti (Kern)
        </text>
        <text x="145" y="112" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
          Inti Penahan Beban + Selubung Pelindung
        </text>
      </g>
    )}
  </svg>
);

// =============================================================================
// 4. ROPE ANATOMY (5 LABELED PARTS)
// =============================================================================

export const RopeAnatomyIllustration: React.FC = () => {
  const prefix = 'anat';
  return (
    <svg
      viewBox="0 0 640 245"
      className="w-full h-full"
      role="img"
      aria-label="Ilustrasi berlabel 5 bagian utama tali"
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="640" height="245" fill="#FCFBF7" />

      {/* Standing Part + Bight (Blue) */}
      <RopeStroke d="M 24 162 L 154 162" color="blue" width={11.5} halo={false} endCaps="start" />
      <RopeStroke
        d="M 154 162 L 176 162 C 204 162, 204 76, 234 76 C 264 76, 264 162, 294 162"
        color="blue"
        width={11.5}
        halo={false}
      />

      {/* Loop with unmistakable over/under crossing (Red) */}
      <RopeStroke
        d="M 294 162 L 352 162 C 398 162, 398 80, 356 80 C 314 80, 314 162, 366 162 L 434 162"
        color="red"
        width={11.5}
        halo={false}
      />
      <RopeStroke d="M 332 148 C 344 160, 358 162, 378 162" color="red" width={11.5} />

      {/* Turn around 3D wooden post */}
      <BambooPole x1={524} y1={46} x2={524} y2={208} thickness={24} prefix={prefix} />
      <RopeStroke
        d="M 434 162 L 508 162 C 546 162, 546 132, 512 132 C 482 132, 482 104, 516 104 L 604 104"
        color="red"
        width={11.5}
        endCaps="end"
      />
      <BambooPole
        x1={524}
        y1={134}
        x2={524}
        y2={156}
        thickness={24}
        prefix={prefix}
        nodes={[]}
        showEndCap={false}
      />
      <RopeStroke d="M 504 132 C 520 132, 536 132, 542 124" color="red" width={11.5} />

      {/* Crisp Callout Labels 1-5 */}
      {[
        { x: 586, y: 70, num: '1', label: 'Ujung Kerja', sub: 'Working End', lx: 598, ly: 98 },
        { x: 96, y: 204, num: '2', label: 'Bagian Utama', sub: 'Standing Part', lx: 96, ly: 170 },
        { x: 234, y: 36, num: '3', label: 'Lengkungan', sub: 'Bight (tanpa silang)', lx: 234, ly: 68 },
        { x: 356, y: 36, num: '4', label: 'Lingkaran', sub: 'Loop (bersilang)', lx: 356, ly: 72 },
        { x: 524, y: 24, num: '5', label: 'Lilitan', sub: 'Turn (pada tongkat)', lx: 524, ly: 98 },
      ].map((pt) => (
        <g key={pt.num}>
          <line
            x1={pt.x}
            y1={pt.y + 14}
            x2={pt.lx}
            y2={pt.ly}
            stroke="#0F766E"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <circle cx={pt.x - 42} cy={pt.y} r="10.5" fill="#0F766E" />
          <text
            x={pt.x - 42}
            y={pt.y + 4}
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="800"
            fill="#FFFFFF"
          >
            {pt.num}
          </text>
          <text x={pt.x - 27} y={pt.y - 1} fontSize="10.5" fontWeight="800" fill="#1C1917">
            {pt.label}
          </text>
          <text x={pt.x - 27} y={pt.y + 11} fontSize="9" fontWeight="600" fill="#57534E">
            {pt.sub}
          </text>
        </g>
      ))}
    </svg>
  );
};

// =============================================================================
// 5. JERAT LESSONS (5 SAFE INANIMATE-OBJECT ILLUSTRATIONS)
// =============================================================================

export const JeratIllustration: React.FC<{ jeratId: JeratId }> = ({ jeratId }) => {
  const prefix = `jr-${jeratId}`;
  return (
    <svg
      viewBox="0 0 360 196"
      className="w-full h-full"
      role="img"
      aria-label={`Ilustrasi ${jeratId}`}
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="360" height="196" fill="#FCFBF7" />

      {jeratId === 'jerat-sederhana' && (
        <g>
          <BambooPole x1={112} y1={24} x2={112} y2={158} thickness={28} prefix={prefix} />
          <RopeStroke
            d="M 94 76 C 68 76, 68 116, 94 116 L 186 116 C 210 116, 210 76, 186 76 Z"
            color="red"
            width={11}
            halo={false}
          />
          <BambooPole x1={112} y1={24} x2={112} y2={76} thickness={28} prefix={prefix} nodes={[]} />
          <RopeStroke d="M 92 116 L 186 116" color="red" width={11} />
          <RopeStroke d="M 192 71 L 192 121" color="blue" width={11} />
          <RopeStroke d="M 202 96 L 326 96" color="blue" width={11.5} endCaps="end" />
          <MotionArrow d="M 234 74 L 304 74" variant="teal" prefix={prefix} />
          <text x="268" y="62" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
            Tarik → Kolong Merapat
          </text>
          <text x="180" y="182" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
            Demonstrasi pada Tongkat Kayu Latihan (Benda Mati)
          </text>
        </g>
      )}

      {jeratId === 'lingkaran-disesuaikan' && (
        <g>
          {/* Cross-section of 3 natural wooden sticks */}
          {[
            { cx: 108, cy: 82 },
            { cx: 136, cy: 94 },
            { cx: 104, cy: 112 },
          ].map((log, i) => (
            <g key={i}>
              <circle
                cx={log.cx}
                cy={log.cy}
                r={17}
                fill={`url(#${prefix}-wood-cap)`}
                stroke="#4A2A10"
                strokeWidth="2.4"
              />
              <circle
                cx={log.cx}
                cy={log.cy}
                r={9.5}
                fill="none"
                stroke="#925A28"
                strokeWidth="1.1"
                opacity={0.65}
              />
            </g>
          ))}
          <RopeStroke
            d="M 84 96 C 84 52, 160 52, 160 96 C 160 138, 84 138, 84 96"
            color="red"
            width={10}
            halo={false}
          />
          <RopeStroke d="M 160 96 L 210 96" color="red" width={10} />
          <RopeStroke d="M 210 80 L 210 112 M 220 80 L 220 112" color="blue" width={10} />
          <RopeStroke d="M 224 96 L 328 96" color="blue" width={10.5} endCaps="end" />
          <MotionArrow d="M 184 66 L 246 66" variant="amber" prefix={prefix} />
          <MotionArrow d="M 246 126 L 184 126" variant="teal" prefix={prefix} />
          <text x="215" y="56" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#B45309">
            Longgar
          </text>
          <text x="215" y="143" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F766E">
            Kencang
          </text>
          <text x="180" y="182" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
            Lingkaran Disesuaikan pada Bundelan Kayu / Matras
          </text>
        </g>
      )}

      {jeratId === 'jerat-lepas' && (
        <g>
          <BambooPole x1={108} y1={24} x2={108} y2={156} thickness={26} prefix={prefix} />
          <RopeStroke
            d="M 92 74 C 68 74, 68 112, 92 112 L 178 112"
            color="blue"
            width={10.5}
            halo={false}
          />
          <BambooPole x1={108} y1={24} x2={108} y2={74} thickness={26} prefix={prefix} nodes={[]} />
          <RopeStroke d="M 90 112 L 320 112" color="blue" width={10.5} endCaps="end" />
          {/* Slipped quick-release red bight */}
          <RopeStroke d="M 176 72 L 176 118" color="red" width={10.5} />
          <RopeStroke d="M 178 90 C 222 72, 228 112, 182 104" color="red" width={10.5} />
          <RopeStroke d="M 188 104 L 290 140" color="red" width={10.5} endCaps="end" />
          <MotionArrow d="M 244 144 L 302 158" variant="red" prefix={prefix} />
          <text x="278" y="132" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#B91C1C">
            Tarik 1x → Lepas
          </text>
          <text x="180" y="184" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
            Jerat Lepas Cepat (Slipped Hitch) pada Tiang Sementara
          </text>
        </g>
      )}

      {jeratId === 'perbedaan-lingkaran' && (
        <g>
          {/* Left: Adjustable */}
          <rect x="14" y="16" width="158" height="162" rx="14" fill="#FFF7ED" stroke="#FDBA74" strokeWidth="1.5" />
          <text x="93" y="36" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#9A3412">
            Jerat (Lingkaran Geser)
          </text>
          <RopeStroke
            d="M 48 96 C 48 62, 118 62, 118 96 C 118 128, 48 128, 48 96"
            color="orange"
            width={9.5}
            halo={false}
          />
          <RopeStroke d="M 118 82 L 118 110" color="blue" width={9.5} />
          <RopeStroke d="M 126 96 L 160 96" color="blue" width={9.5} endCaps="end" />
          <MotionArrow d="M 78 52 L 116 52" variant="amber" prefix={prefix} />
          <text x="93" y="162" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#9A3412">
            Ukuran berubah saat ditarik
          </text>

          {/* Right: Fixed Loop */}
          <rect x="188" y="16" width="158" height="162" rx="14" fill="#ECFDF5" stroke="#6EE7B7" strokeWidth="1.5" />
          <text x="267" y="36" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#065F46">
            Lingkar Tetap (Simpul Tiang)
          </text>
          <RopeStroke
            d="M 220 96 C 220 62, 290 62, 290 96 C 290 128, 220 128, 220 96"
            color="green"
            width={9.5}
            halo={false}
          />
          <RopeStroke
            d="M 284 82 C 304 82, 304 110, 284 110 C 272 110, 272 82, 284 82"
            color="green"
            width={9}
          />
          <RopeStroke d="M 302 96 L 336 96" color="blue" width={9.5} endCaps="end" />
          <text x="267" y="162" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#065F46">
            Diameter tetap terkunci
          </text>
        </g>
      )}

      {jeratId === 'pengatur-ketegangan-tenda' && (
        <g>
          <polygon points="16,22 108,22 16,120" fill="#059669" opacity={0.18} stroke="#059669" strokeWidth="2" />
          <text x="48" y="54" fontSize="10.5" fontWeight="800" fill="#065F46">Tenda</text>
          <line x1="16" y1="162" x2="344" y2="162" stroke="#A8A29E" strokeWidth="2" strokeDasharray="4 4" />
          <BambooPole x1={314} y1={104} x2={290} y2={170} thickness={15} prefix={prefix} nodes={[]} />
          <RopeStroke
            d="M 88 42 L 300 130 C 314 136, 304 150, 290 142 L 184 96"
            color="blue"
            width={9}
            halo={false}
          />
          <RopeStroke d="M 190 84 L 182 106 M 201 89 L 193 111 M 174 78 L 166 100" color="red" width={8.5} />
          <MotionArrow d="M 156 64 L 220 90" variant="teal" prefix={prefix} />
          <text x="214" y="56" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
            Geser naik/turun atur tegangan
          </text>
          <text x="312" y="94" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#78350F">
            Pasak 45°
          </text>
        </g>
      )}
    </svg>
  );
};

// =============================================================================
// 6. ROPE CARE (5 STEPS)
// =============================================================================

export const RopeCareIllustration: React.FC<{ stepId: RopeCareStepItem['id'] }> = ({ stepId }) => {
  const prefix = `rc-${stepId}`;
  return (
    <svg
      viewBox="0 0 250 124"
      className="w-full h-full"
      role="img"
      aria-label={`Perawatan ${stepId}`}
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="250" height="124" fill="#FCFBF7" />
      {stepId === 'menggulung' && (
        <g>
          <RopeStroke
            d="M 76 60 C 40 24, 40 96, 76 60 C 112 24, 138 24, 174 60 C 210 96, 210 24, 174 60 C 138 96, 112 96, 76 60"
            color="natural"
            width={9.5}
            halo={false}
          />
          <RopeStroke d="M 120 36 L 120 84 M 130 36 L 130 84" color="red" width={8.5} />
          <text x="125" y="112" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
            Gulungan Angka Delapan
          </text>
        </g>
      )}
      {stepId === 'membersihkan' && (
        <g>
          <RopeStroke
            d="M 28 62 C 82 44, 168 80, 222 60"
            color="blue"
            width={12}
            halo={false}
            endCaps="both"
          />
          {[74, 124, 174].map((x) => (
            <path key={x} d={`M ${x} 20 C ${x - 6} 34, ${x + 6} 34, ${x} 20`} fill="#38BDF8" />
          ))}
          <text x="125" y="110" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
            Bilas Air Bersih &amp; Sikat Halus
          </text>
        </g>
      )}
      {stepId === 'mengeringkan' && (
        <g>
          <BambooPole x1={24} y1={32} x2={226} y2={32} thickness={13} prefix={prefix} nodes={[]} />
          {[58, 98, 138, 178].map((x) => (
            <RopeStroke
              key={x}
              d={`M ${x} 32 L ${x} 76 C ${x} 90, ${x + 24} 90, ${x + 24} 76 L ${x + 24} 32`}
              color="natural"
              width={7.5}
              halo={false}
            />
          ))}
          <text x="125" y="112" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
            Anginkan di Tempat Teduh
          </text>
        </g>
      )}
      {stepId === 'menyimpan' && (
        <g>
          <rect x="64" y="22" width="122" height="70" rx="14" fill="#ECFDF5" stroke="#059669" strokeWidth="2.4" />
          <RopeStroke
            d="M 86 58 C 86 38, 164 38, 164 58 C 164 78, 86 78, 86 58"
            color="natural"
            width={9}
            halo={false}
          />
          <text x="125" y="112" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#44403C">
            Wadah Kering &amp; Sejuk
          </text>
        </g>
      )}
      {stepId === 'memeriksa' && (
        <g>
          <RopeStroke d="M 24 60 L 116 60" color="natural" width={12} halo={false} />
          <RopeStroke d="M 138 60 L 226 60" color="natural" width={12} halo={false} />
          <path d="M 116 54 L 138 66 M 116 66 L 138 54 M 120 50 L 132 70" stroke="#DC2626" strokeWidth="2.5" />
          <circle cx="127" cy="60" r="22" fill="none" stroke="#DC2626" strokeWidth="2.4" strokeDasharray="4 3" />
          <text x="125" y="112" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#B91C1C">
            Cek Serat Aus Sebelum Dipakai
          </text>
        </g>
      )}
    </svg>
  );
};
