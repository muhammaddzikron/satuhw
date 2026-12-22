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
  { outline: string; base: string; highlight: string; stripe: string }
> = {
  red: {
    outline: '#7F1D1D',
    base: '#DC2626',
    highlight: '#F87171',
    stripe: '#FCA5A5',
  },
  blue: {
    outline: '#1E3A8A',
    base: '#2563EB',
    highlight: '#60A5FA',
    stripe: '#93C5FD',
  },
  natural: {
    outline: '#713F12',
    base: '#B47B38',
    highlight: '#D9A760',
    stripe: '#FDE68A',
  },
  cotton: {
    outline: '#64748B',
    base: '#E2E8F0',
    highlight: '#FFFFFF',
    stripe: '#CBD5E1',
  },
  green: {
    outline: '#064E3B',
    base: '#059669',
    highlight: '#34D399',
    stripe: '#A7F3D0',
  },
  orange: {
    outline: '#9A3412',
    base: '#EA580C',
    highlight: '#FB923C',
    stripe: '#FED7AA',
  },
};

export const TechnicalSvgDefs: React.FC<{ prefix?: string }> = ({ prefix = 'tt' }) => (
  <defs>
    <linearGradient id={`${prefix}-bamboo-h`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#D4A36A" />
      <stop offset="35%" stopColor="#B87A3D" />
      <stop offset="75%" stopColor="#8C5320" />
      <stop offset="100%" stopColor="#6B3C14" />
    </linearGradient>
    <linearGradient id={`${prefix}-bamboo-v`} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#D4A36A" />
      <stop offset="35%" stopColor="#B87A3D" />
      <stop offset="75%" stopColor="#8C5320" />
      <stop offset="100%" stopColor="#6B3C14" />
    </linearGradient>
    <pattern id={`${prefix}-grid`} width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#E2E8F0" strokeWidth="0.7" />
    </pattern>
    <marker
      id={`${prefix}-arrow-teal`}
      viewBox="0 0 10 10"
      refX="7"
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
      refX="7"
      refY="5"
      markerWidth="6.5"
      markerHeight="6.5"
      orient="auto-start-reverse"
    >
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
    </marker>
    <marker
      id={`${prefix}-arrow-red`}
      viewBox="0 0 10 10"
      refX="7"
      refY="5"
      markerWidth="6.5"
      markerHeight="6.5"
      orient="auto-start-reverse"
    >
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
    </marker>
  </defs>
);

export const RopeStroke: React.FC<{
  d: string;
  color: RopeColor;
  width?: number;
  halo?: boolean;
  haloColor?: string;
}> = ({ d, color, width = 9.5, halo = true, haloColor = '#F8FAFC' }) => {
  const p = ROPE_PALETTE[color];
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {halo && <path d={d} stroke={haloColor} strokeWidth={width + 5.5} />}
      <path d={d} stroke={p.outline} strokeWidth={width + 2.4} />
      <path d={d} stroke={p.base} strokeWidth={width} />
      <path
        d={d}
        stroke={p.stripe}
        strokeWidth={Math.max(2, width * 0.32)}
        strokeDasharray={`${width * 0.55} ${width * 0.72}`}
        opacity={0.75}
      />
    </g>
  );
};

export const BambooPole: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness?: number;
  prefix?: string;
  nodes?: number[];
}> = ({ x1, y1, x2, y2, thickness = 18, prefix = 'tt', nodes = [0.28, 0.72] }) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const isMoreVertical = Math.abs(dy) > Math.abs(dx);
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (thickness * 0.52);
  const ny = (dx / len) * (thickness * 0.52);

  return (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#5C3415"
        strokeWidth={thickness + 3}
        strokeLinecap="round"
      />
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={`url(#${prefix}-bamboo-${isMoreVertical ? 'v' : 'h'})`}
        strokeWidth={thickness}
        strokeLinecap="round"
      />
      {nodes.map((t, idx) => {
        const px = x1 + dx * t;
        const py = y1 + dy * t;
        return (
          <g key={idx}>
            <line
              x1={px - nx}
              y1={py - ny}
              x2={px + nx}
              y2={py + ny}
              stroke="#5C3415"
              strokeWidth={2.2}
              opacity={0.7}
            />
            <line
              x1={px - nx * 0.9}
              y1={py - ny * 0.9}
              x2={px + nx * 0.9}
              y2={py + ny * 0.9}
              stroke="#FDE68A"
              strokeWidth={1}
              opacity={0.45}
            />
          </g>
        );
      })}
    </g>
  );
};

export const MotionArrow: React.FC<{
  d: string;
  variant?: 'teal' | 'amber' | 'red';
  prefix?: string;
}> = ({ d, variant = 'teal', prefix = 'tt' }) => {
  const strokeColor =
    variant === 'amber' ? '#D97706' : variant === 'red' ? '#DC2626' : '#0F766E';
  return (
    <path
      d={d}
      fill="none"
      stroke={strokeColor}
      strokeWidth={2.4}
      strokeDasharray="5 3.5"
      strokeLinecap="round"
      markerEnd={`url(#${prefix}-arrow-${variant})`}
    />
  );
};

export const BasicConceptIllustration: React.FC<{ conceptId: BasicConceptItem['id'] }> = ({
  conceptId,
}) => {
  const prefix = `bc-${conceptId}`;
  return (
    <svg viewBox="0 0 320 190" className="w-full h-full" role="img" aria-label={`Ilustrasi ${conceptId}`}>
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="320" height="190" fill="#F8FAFC" />
      <rect width="320" height="190" fill={`url(#${prefix}-grid)`} opacity={0.55} />

      {conceptId === 'tali' && (
        <g>
          {/* Coiled scout rope (left) */}
          <ellipse cx="92" cy="96" rx="52" ry="30" fill="none" stroke="#713F12" strokeWidth="14" />
          <ellipse cx="92" cy="96" rx="52" ry="30" fill="none" stroke="#B47B38" strokeWidth="10" />
          <ellipse cx="92" cy="96" rx="40" ry="22" fill="none" stroke="#713F12" strokeWidth="13" />
          <ellipse cx="92" cy="96" rx="40" ry="22" fill="none" stroke="#C68B45" strokeWidth="9.5" />
          <ellipse cx="92" cy="96" rx="28" ry="15" fill="none" stroke="#713F12" strokeWidth="11" />
          <ellipse cx="92" cy="96" rx="28" ry="15" fill="none" stroke="#D4A36A" strokeWidth="8" />
          {/* Binding wrap */}
          <RopeStroke d="M 92 60 L 92 132" color="natural" width={8} halo={false} />
          <text x="92" y="158" textAnchor="middle" fontSize="11" fontWeight="700" fill="#334155">
            Gulungan Tali Kepanduan
          </text>

          {/* Natural vs Synthetic samples (right) */}
          <RopeStroke d="M 180 62 C 215 52, 245 72, 288 60" color="natural" width={11} halo={false} />
          <text x="234" y="84" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#78350F">
            Serat Alami (Rami / Kapas)
          </text>
          <RopeStroke d="M 180 116 C 215 106, 245 126, 288 114" color="blue" width={10} halo={false} />
          <RopeStroke d="M 180 132 C 215 122, 245 142, 288 130" color="red" width={7.5} halo={false} />
          <text x="234" y="158" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1E3A8A">
            Serat Sintetis (Nilon / Paracord)
          </text>
        </g>
      )}

      {conceptId === 'simpul' && (
        <g>
          {/* Reef Knot with red left rope and blue right rope */}
          <RopeStroke d="M 30 76 L 112 76 C 142 76, 142 118, 112 118 L 30 118" color="red" width={11} halo={false} />
          {/* Blue under-segments */}
          <RopeStroke d="M 290 76 L 208 76 C 178 76, 178 118, 208 118 L 290 118" color="blue" width={11} halo={false} />
          {/* Interlocking crossings accurately over/under */}
          <RopeStroke d="M 124 76 C 148 76, 154 118, 184 118" color="red" width={11} />
          <RopeStroke d="M 196 76 C 172 76, 166 118, 136 118" color="blue" width={11} />
          <RopeStroke d="M 118 118 C 138 118, 144 108, 150 97" color="red" width={11} />
          <text x="58" y="56" fontSize="10.5" fontWeight="700" fill="#B91C1C">Tali A (Merah)</text>
          <text x="198" y="56" fontSize="10.5" fontWeight="700" fill="#1D4ED8">Tali B (Biru)</text>
          <text x="160" y="160" textAnchor="middle" fontSize="11" fontWeight="700" fill="#334155">
            Simpul Mati (Reef Knot) — Pertemuan Tali dengan Tali
          </text>
        </g>
      )}

      {conceptId === 'ikatan' && (
        <g>
          <BambooPole x1={160} y1={20} x2={160} y2={168} thickness={22} prefix={prefix} />
          <BambooPole x1={55} y1={94} x2={265} y2={94} thickness={22} prefix={prefix} />
          {/* Square lashing wraps */}
          <RopeStroke d="M 134 72 L 186 72" color="red" width={6.5} />
          <RopeStroke d="M 134 116 L 186 116" color="red" width={6.5} />
          <RopeStroke d="M 138 66 L 138 122" color="red" width={6.5} />
          <RopeStroke d="M 145 66 L 145 122" color="red" width={6.5} />
          <RopeStroke d="M 175 66 L 175 122" color="red" width={6.5} />
          <RopeStroke d="M 182 66 L 182 122" color="red" width={6.5} />
          {/* Frapping */}
          <RopeStroke d="M 130 84 L 190 84" color="blue" width={6} />
          <RopeStroke d="M 130 104 L 190 104" color="blue" width={6} />
          <text x="160" y="182" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            Ikatan Palang — Menyatukan Dua Batang Bambu (90°)
          </text>
        </g>
      )}

      {conceptId === 'jerat' && (
        <g>
          {/* Inanimate wooden practice post */}
          <BambooPole x1={105} y1={28} x2={105} y2={156} thickness={24} prefix={prefix} />
          {/* Adjustable loop around post */}
          <RopeStroke d="M 92 78 C 72 78, 72 110, 92 110 L 170 110 C 194 110, 194 78, 170 78 Z" color="red" width={9} halo={false} />
          <BambooPole x1={105} y1={28} x2={105} y2={78} thickness={24} prefix={prefix} nodes={[0.5]} />
          {/* Sliding knot collar */}
          <RopeStroke d="M 172 72 L 172 116" color="blue" width={9} />
          <RopeStroke d="M 180 72 L 180 116" color="blue" width={9} />
          <RopeStroke d="M 184 94 L 285 94" color="blue" width={9.5} />
          <MotionArrow d="M 215 76 L 265 76" variant="teal" prefix={prefix} />
          <MotionArrow d="M 155 62 L 125 62" variant="amber" prefix={prefix} />
          <text x="242" y="68" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
            Tarik (mengecil)
          </text>
          <text x="160" y="176" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            Lingkaran Dapat Disesuaikan pada Tongkat Latihan
          </text>
        </g>
      )}
    </svg>
  );
};

export const RopeMaterialIllustration: React.FC<{ materialId: RopeMaterialItem['id'] }> = ({
  materialId,
}) => {
  const palette: Record<
    RopeMaterialItem['id'],
    { bg: string; stroke: string; fill: string; highlight: string; label: string; style: 'twisted' | 'braided' | 'paracord' }
  > = {
    kapas: { bg: '#F8FAFC', stroke: '#94A3B8', fill: '#F1F5F9', highlight: '#FFFFFF', label: 'Serat Kapas Lembut', style: 'twisted' },
    rami: { bg: '#FEFCE8', stroke: '#713F12', fill: '#B47B38', highlight: '#E5B976', label: 'Serat Rami Kasar', style: 'twisted' },
    sisal: { bg: '#FEFCE8', stroke: '#854D0E', fill: '#D6B676', highlight: '#FEF08A', label: 'Serat Agave Sisal', style: 'twisted' },
    'sabut-kelapa': { bg: '#FFF7ED', stroke: '#7C2D12', fill: '#9A4B22', highlight: '#D97745', label: 'Sabut Kelapa Alami', style: 'twisted' },
    nilon: { bg: '#EFF6FF', stroke: '#1E3A8A', fill: '#2563EB', highlight: '#93C5FD', label: 'Sintetis Elastis', style: 'braided' },
    polyester: { bg: '#ECFDF5', stroke: '#065F46', fill: '#059669', highlight: '#6EE7B7', label: 'Tahan UV & Air', style: 'braided' },
    polypropylene: { bg: '#FFF7ED', stroke: '#9A3412', fill: '#F97316', highlight: '#FDBA74', label: 'Ringan & Mengapung', style: 'twisted' },
    paracord: { bg: '#F0FDF4', stroke: '#14532D', fill: '#15803D', highlight: '#86EFAC', label: 'Selubung + 7 Inti', style: 'paracord' },
  };

  const c = palette[materialId];

  return (
    <svg viewBox="0 0 260 110" className="w-full h-full" role="img" aria-label={`Ilustrasi ${materialId}`}>
      <rect width="260" height="110" fill={c.bg} />
      {c.style === 'twisted' && (
        <g>
          <path d="M 18 54 C 70 36, 190 72, 242 52" fill="none" stroke={c.stroke} strokeWidth="24" strokeLinecap="round" />
          <path d="M 18 54 C 70 36, 190 72, 242 52" fill="none" stroke={c.fill} strokeWidth="20" strokeLinecap="round" />
          <path d="M 18 54 C 70 36, 190 72, 242 52" fill="none" stroke={c.highlight} strokeWidth="7" strokeDasharray="8 12" strokeLinecap="round" />
          <path d="M 18 54 C 70 36, 190 72, 242 52" fill="none" stroke={c.stroke} strokeWidth="2" strokeDasharray="3 17" strokeLinecap="round" opacity={0.65} />
        </g>
      )}
      {c.style === 'braided' && (
        <g>
          <path d="M 18 54 C 75 44, 185 64, 242 54" fill="none" stroke={c.stroke} strokeWidth="22" strokeLinecap="round" />
          <path d="M 18 54 C 75 44, 185 64, 242 54" fill="none" stroke={c.fill} strokeWidth="18" strokeLinecap="round" />
          <path d="M 22 48 L 238 48" fill="none" stroke={c.highlight} strokeWidth="3" strokeDasharray="6 6" opacity={0.85} />
          <path d="M 22 58 L 238 58" fill="none" stroke={c.highlight} strokeWidth="3" strokeDasharray="6 6" strokeDashoffset="6" opacity={0.85} />
        </g>
      )}
      {c.style === 'paracord' && (
        <g>
          {/* Outer woven sheath */}
          <path d="M 18 54 L 165 54" fill="none" stroke={c.stroke} strokeWidth="22" strokeLinecap="round" />
          <path d="M 18 54 L 165 54" fill="none" stroke={c.fill} strokeWidth="18" strokeLinecap="round" />
          <path d="M 24 54 L 160 54" fill="none" stroke={c.highlight} strokeWidth="5" strokeDasharray="5 5" opacity={0.75} />
          {/* 7 inner white core strands fanned out */}
          {[-18, -12, -6, 0, 6, 12, 18].map((dy, i) => (
            <path
              key={i}
              d={`M 168 54 Q 202 ${54 + dy * 0.6} 240 ${54 + dy}`}
              fill="none"
              stroke="#475569"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          ))}
          {[-18, -12, -6, 0, 6, 12, 18].map((dy, i) => (
            <path
              key={`w-${i}`}
              d={`M 168 54 Q 202 ${54 + dy * 0.6} 240 ${54 + dy}`}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          ))}
        </g>
      )}
      <text x="130" y="96" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
        {c.label}
      </text>
    </svg>
  );
};

export const RopeConstructionIllustration: React.FC<{
  constructionId: RopeConstructionItem['id'];
}> = ({ constructionId }) => {
  return (
    <svg viewBox="0 0 280 125" className="w-full h-full" role="img" aria-label={`Konstruksi ${constructionId}`}>
      <rect width="280" height="125" fill="#F8FAFC" />
      {constructionId === 'pilin' && (
        <g>
          {/* 3-strand twisted rope */}
          <RopeStroke d="M 22 52 Q 52 28, 82 52 T 142 52 T 202 52" color="red" width={9} halo={false} />
          <RopeStroke d="M 22 62 Q 52 86, 82 62 T 142 62 T 202 62" color="blue" width={9} />
          <RopeStroke d="M 22 57 Q 52 57, 82 57 T 142 57 T 202 57" color="natural" width={9} />
          {/* 3 separated strands on right */}
          <RopeStroke d="M 202 52 Q 228 32, 258 28" color="red" width={7} halo={false} />
          <RopeStroke d="M 202 57 L 258 57" color="natural" width={7} halo={false} />
          <RopeStroke d="M 202 62 Q 228 82, 258 86" color="blue" width={7} halo={false} />
          <text x="140" y="112" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            3 Untaian Dipilin Saling Mengunci (Twisted)
          </text>
        </g>
      )}
      {constructionId === 'anyam' && (
        <g>
          <rect x="24" y="40" width="232" height="34" rx="17" fill="#DBEAFE" stroke="#1E3A8A" strokeWidth="2.5" />
          {[36, 62, 88, 114, 140, 166, 192, 218].map((x) => (
            <g key={x}>
              <path d={`M ${x} 42 L ${x + 22} 72`} stroke="#2563EB" strokeWidth="5.5" strokeLinecap="round" />
              <path d={`M ${x + 22} 42 L ${x} 72`} stroke="#DC2626" strokeWidth="5.5" strokeLinecap="round" />
            </g>
          ))}
          <text x="140" y="106" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            Jalinan Silang Rapat Tanpa Melintir (Braided)
          </text>
        </g>
      )}
      {constructionId === 'kernmantle' && (
        <g>
          {/* Outer sheath (Mantle) */}
          <rect x="24" y="34" width="145" height="44" rx="14" fill="#059669" stroke="#064E3B" strokeWidth="2.5" />
          <path d="M 34 46 L 158 46 M 34 56 L 158 56 M 34 66 L 158 66" stroke="#A7F3D0" strokeWidth="3" strokeDasharray="7 5" />
          {/* Inner core (Kern) exposed */}
          <rect x="169" y="42" width="84" height="28" rx="6" fill="#EFF6FF" stroke="#1E3A8A" strokeWidth="2" />
          <path d="M 173 49 L 248 49 M 173 56 L 248 56 M 173 63 L 248 63" stroke="#2563EB" strokeWidth="3.2" />
          <text x="96" y="24" textAnchor="middle" fontSize="10" fontWeight="700" fill="#065F46">Selubung (Mantle)</text>
          <text x="212" y="24" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1E3A8A">Inti (Kern)</text>
          <text x="140" y="106" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            Inti Penahan Beban + Selubung Pelindung
          </text>
        </g>
      )}
    </svg>
  );
};

export const RopeAnatomyIllustration: React.FC = () => {
  const prefix = 'anat';
  return (
    <svg viewBox="0 0 640 240" className="w-full h-full" role="img" aria-label="Ilustrasi berlabel 5 bagian utama tali">
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="640" height="240" fill="#F8FAFC" />
      <rect width="640" height="240" fill={`url(#${prefix}-grid)`} opacity={0.55} />

      {/* 1 & 2: Standing Part + Working End + Bight + Loop */}
      <RopeStroke d="M 28 158 L 150 158" color="blue" width={10} halo={false} />
      {/* 3: Bight (U shape without crossing) */}
      <RopeStroke d="M 150 158 L 175 158 C 202 158, 202 72, 232 72 C 262 72, 262 158, 290 158" color="blue" width={10} halo={false} />
      {/* 4: Loop (with over/under crossing) */}
      <RopeStroke d="M 290 158 L 350 158 C 398 158, 398 76, 355 76 C 314 76, 314 158, 365 158 L 430 158" color="red" width={10} />
      {/* Highlight over-crossing on loop */}
      <RopeStroke d="M 332 146 C 344 156, 356 158, 376 158" color="red" width={10} />

      {/* 5: Turn around bamboo pole on right */}
      <BambooPole x1={525} y1={42} x2={525} y2={200} thickness={22} prefix={prefix} />
      <RopeStroke d="M 430 158 L 512 158 C 546 158, 546 130, 514 130 C 482 130, 482 104, 516 104 L 598 104" color="red" width={10} />
      {/* Redraw pole center to make back-of-pole pass accurate */}
      <BambooPole x1={525} y1={134} x2={525} y2={154} thickness={22} prefix={prefix} nodes={[]} />
      <RopeStroke d="M 505 130 C 520 130, 535 130, 540 124" color="red" width={10} />

      {/* Callout badges 1-5 */}
      {[
        { x: 598, y: 74, num: '1', label: 'Ujung Kerja', sub: 'Working End', lx: 598, ly: 100 },
        { x: 88, y: 196, num: '2', label: 'Bagian Utama', sub: 'Standing Part', lx: 88, ly: 164 },
        { x: 232, y: 38, num: '3', label: 'Lengkungan', sub: 'Bight (tanpa silang)', lx: 232, ly: 66 },
        { x: 356, y: 38, num: '4', label: 'Lingkaran', sub: 'Loop (bersilang)', lx: 356, ly: 70 },
        { x: 525, y: 26, num: '5', label: 'Lilitan', sub: 'Turn (pada tongkat)', lx: 525, ly: 98 },
      ].map((pt) => (
        <g key={pt.num}>
          <line x1={pt.x} y1={pt.y + 12} x2={pt.lx} y2={pt.ly} stroke="#0F766E" strokeWidth="1.5" strokeDasharray="3 3" />
          <circle cx={pt.x - 42} cy={pt.y} r="10.5" fill="#0F766E" />
          <text x={pt.x - 42} y={pt.y + 4} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#FFFFFF">
            {pt.num}
          </text>
          <text x={pt.x - 27} y={pt.y - 1} fontSize="10.5" fontWeight="800" fill="#0F172A">
            {pt.label}
          </text>
          <text x={pt.x - 27} y={pt.y + 11} fontSize="9" fontWeight="600" fill="#64748B">
            {pt.sub}
          </text>
        </g>
      ))}
    </svg>
  );
};

export const JeratIllustration: React.FC<{ jeratId: JeratId }> = ({ jeratId }) => {
  const prefix = `jr-${jeratId}`;
  return (
    <svg viewBox="0 0 360 190" className="w-full h-full" role="img" aria-label={`Ilustrasi ${jeratId}`}>
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="360" height="190" fill="#F8FAFC" />
      <rect width="360" height="190" fill={`url(#${prefix}-grid)`} opacity={0.55} />

      {jeratId === 'jerat-sederhana' && (
        <g>
          <BambooPole x1={115} y1={24} x2={115} y2={162} thickness={26} prefix={prefix} />
          <RopeStroke d="M 98 76 C 74 76, 74 114, 98 114 L 184 114 C 206 114, 206 76, 184 76 Z" color="red" width={9.5} halo={false} />
          <BambooPole x1={115} y1={24} x2={115} y2={76} thickness={26} prefix={prefix} nodes={[0.5]} />
          <RopeStroke d="M 192 72 L 192 118" color="blue" width={9.5} />
          <RopeStroke d="M 200 95 L 325 95" color="blue" width={9.5} />
          <MotionArrow d="M 235 76 L 302 76" variant="teal" prefix={prefix} />
          <text x="268" y="66" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
            Tarik → Kolong Merapat
          </text>
          <text x="180" y="178" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            Demonstrasi pada Tongkat Kayu Latihan (Benda Mati)
          </text>
        </g>
      )}

      {jeratId === 'lingkaran-disesuaikan' && (
        <g>
          {/* Bundle of 3 wooden sticks */}
          <circle cx="110" cy="84" r="16" fill="#C68B45" stroke="#5C3415" strokeWidth="2.5" />
          <circle cx="136" cy="94" r="16" fill="#B47B38" stroke="#5C3415" strokeWidth="2.5" />
          <circle cx="106" cy="112" r="16" fill="#A0652A" stroke="#5C3415" strokeWidth="2.5" />
          <RopeStroke d="M 88 96 C 88 54, 158 54, 158 96 C 158 136, 88 136, 88 96" color="red" width={8.5} halo={false} />
          <RopeStroke d="M 158 96 L 210 96" color="red" width={8.5} />
          <RopeStroke d="M 210 82 L 210 110 M 220 82 L 220 110" color="blue" width={8.5} />
          <RopeStroke d="M 224 96 L 325 96" color="blue" width={8.5} />
          <MotionArrow d="M 185 68 L 245 68" variant="amber" prefix={prefix} />
          <MotionArrow d="M 245 124 L 185 124" variant="teal" prefix={prefix} />
          <text x="215" y="58" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#B45309">Longgar</text>
          <text x="215" y="140" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F766E">Kencang</text>
          <text x="180" y="176" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            Lingkaran Disesuaikan pada Bundelan Kayu / Matras
          </text>
        </g>
      )}

      {jeratId === 'jerat-lepas' && (
        <g>
          <BambooPole x1={110} y1={24} x2={110} y2={160} thickness={24} prefix={prefix} />
          <RopeStroke d="M 94 74 C 72 74, 72 110, 94 110 L 178 110" color="blue" width={9} halo={false} />
          <BambooPole x1={110} y1={24} x2={110} y2={74} thickness={24} prefix={prefix} nodes={[0.5]} />
          {/* Slipped bight release */}
          <RopeStroke d="M 176 74 L 176 116" color="red" width={9} />
          <RopeStroke d="M 178 90 C 218 74, 224 112, 182 104" color="red" width={9} />
          <RopeStroke d="M 178 110 L 315 110" color="blue" width={9} />
          <RopeStroke d="M 188 104 L 285 138" color="red" width={9} />
          <MotionArrow d="M 245 142 L 298 156" variant="red" prefix={prefix} />
          <text x="276" y="132" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#DC2626">
            Tarik 1x → Lepas
          </text>
          <text x="180" y="178" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
            Jerat Lepas Cepat (Slipped Hitch) pada Tiang Sementara
          </text>
        </g>
      )}

      {jeratId === 'perbedaan-lingkaran' && (
        <g>
          {/* Left: Adjustable */}
          <rect x="14" y="16" width="158" height="156" rx="12" fill="#FFF7ED" stroke="#FDBA74" strokeWidth="1.5" />
          <text x="93" y="34" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#9A3412">
            Jerat (Lingkaran Geser)
          </text>
          <RopeStroke d="M 52 94 C 52 62, 118 62, 118 94 C 118 124, 52 124, 52 94" color="orange" width={8} halo={false} />
          <RopeStroke d="M 118 82 L 118 108 M 126 94 L 160 94" color="blue" width={8} />
          <MotionArrow d="M 85 52 L 114 52" variant="amber" prefix={prefix} />
          <text x="93" y="156" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#9A3412">
            Ukuran berubah saat ditarik
          </text>

          {/* Right: Fixed Loop (Bowline) */}
          <rect x="188" y="16" width="158" height="156" rx="12" fill="#ECFDF5" stroke="#6EE7B7" strokeWidth="1.5" />
          <text x="267" y="34" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#065F46">
            Lingkar Tetap (Simpul Tiang)
          </text>
          <RopeStroke d="M 224 94 C 224 62, 290 62, 290 94 C 290 124, 224 124, 224 94" color="green" width={8} halo={false} />
          <circle cx="294" cy="94" r="10" fill="none" stroke="#064E3B" strokeWidth="4.5" />
          <RopeStroke d="M 304 94 L 336 94" color="blue" width={8} />
          <text x="267" y="156" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#065F46">
            Diameter tetap terkunci
          </text>
        </g>
      )}

      {jeratId === 'pengatur-ketegangan-tenda' && (
        <g>
          {/* Tent corner top left */}
          <polygon points="16,24 106,24 16,118" fill="#059669" opacity={0.22} stroke="#059669" strokeWidth="2" />
          <text x="48" y="56" fontSize="10" fontWeight="800" fill="#065F46">Tenda</text>
          {/* Ground line + angled tent stake */}
          <line x1="16" y1="158" x2="344" y2="158" stroke="#94A3B8" strokeWidth="2" strokeDasharray="4 4" />
          <BambooPole x1={314} y1={104} x2={292} y2={166} thickness={13} prefix={prefix} nodes={[]} />
          {/* Guyline with Taut-Line Hitch */}
          <RopeStroke d="M 88 42 L 302 128 C 314 134, 304 148, 290 140 L 186 96" color="blue" width={8} halo={false} />
          {/* Sliding Taut-Line Hitch coils */}
          <RopeStroke d="M 192 84 L 184 104 M 202 88 L 194 108 M 176 78 L 168 98" color="red" width={7.5} />
          <MotionArrow d="M 160 66 L 218 88" variant="teal" prefix={prefix} />
          <text x="218" y="66" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F766E">
            Geser naik/turun atur tegangan
          </text>
          <text x="310" y="96" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#78350F">
            Pasak 45°
          </text>
        </g>
      )}
    </svg>
  );
};

export const RopeCareIllustration: React.FC<{ stepId: RopeCareStepItem['id'] }> = ({ stepId }) => {
  const prefix = `rc-${stepId}`;
  return (
    <svg viewBox="0 0 240 120" className="w-full h-full" role="img" aria-label={`Perawatan ${stepId}`}>
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="240" height="120" fill="#F8FAFC" />
      {stepId === 'menggulung' && (
        <g>
          {/* Figure-8 coil */}
          <RopeStroke
            d="M 76 60 C 44 26, 44 94, 76 60 C 108 26, 132 26, 164 60 C 196 94, 196 26, 164 60 C 132 94, 108 94, 76 60"
            color="natural"
            width={8}
            halo={false}
          />
          <RopeStroke d="M 116 38 L 116 82 M 124 38 L 124 82" color="red" width={7} />
          <text x="120" y="108" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
            Gulungan Angka Delapan
          </text>
        </g>
      )}
      {stepId === 'membersihkan' && (
        <g>
          <RopeStroke d="M 32 62 C 80 44, 160 80, 208 60" color="blue" width={10} halo={false} />
          {[72, 118, 162].map((x) => (
            <path key={x} d={`M ${x} 22 C ${x - 6} 34, ${x + 6} 34, ${x} 22`} fill="#38BDF8" />
          ))}
          <text x="120" y="106" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
            Bilas Air Bersih &amp; Sikat Halus
          </text>
        </g>
      )}
      {stepId === 'mengeringkan' && (
        <g>
          <BambooPole x1={26} y1={32} x2={214} y2={32} thickness={10} prefix={prefix} nodes={[]} />
          {[62, 100, 138, 176].map((x) => (
            <RopeStroke key={x} d={`M ${x} 32 L ${x} 76 C ${x} 90, ${x + 22} 90, ${x + 22} 76 L ${x + 22} 32`} color="natural" width={6.5} halo={false} />
          ))}
          <text x="120" y="108" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
            Anginkan di Tempat Teduh
          </text>
        </g>
      )}
      {stepId === 'menyimpan' && (
        <g>
          <rect x="64" y="24" width="112" height="66" rx="12" fill="#ECFDF5" stroke="#059669" strokeWidth="2.5" />
          <ellipse cx="120" cy="58" rx="34" ry="18" fill="none" stroke="#B47B38" strokeWidth="8" />
          <text x="120" y="108" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
            Wadah Kering &amp; Sejuk
          </text>
        </g>
      )}
      {stepId === 'memeriksa' && (
        <g>
          <RopeStroke d="M 24 60 L 114 60" color="natural" width={10} halo={false} />
          <RopeStroke d="M 134 60 L 216 60" color="natural" width={10} halo={false} />
          {/* Frayed zone */}
          <path d="M 114 55 L 134 65 M 114 65 L 134 55 M 118 52 L 128 68" stroke="#DC2626" strokeWidth="2.5" />
          <circle cx="124" cy="60" r="22" fill="none" stroke="#DC2626" strokeWidth="2.5" strokeDasharray="4 3" />
          <text x="120" y="108" textAnchor="middle" fontSize="10" fontWeight="700" fill="#B91C1C">
            Cek Serat Aus Sebelum Dipakai
          </text>
        </g>
      )}
    </svg>
  );
};
