import React from 'react';
import { KnotId } from '../../../data/taliTemali/types';
import {
  BambooPole,
  MotionArrow,
  RopeStroke,
  TechnicalSvgDefs,
} from './RopeSvgPrimitives';

interface KnotStepIllustrationProps {
  knotId: KnotId;
  /** 1-based step index, or 'final' for the showcase completed knot view */
  step: number | 'final';
  className?: string;
}

/**
 * Clean non-overlapping floating tag placed in open canvas space for step guidance only.
 */
const StepNote: React.FC<{ x: number; y: number; text: string; color?: string; align?: 'start' | 'middle' | 'end' }> = ({
  x,
  y,
  text,
  color = '#44403C',
  align = 'middle',
}) => (
  <text
    x={x}
    y={y}
    textAnchor={align}
    fontSize="10.5"
    fontWeight="700"
    fill={color}
    stroke="#FCFBF7"
    strokeWidth="3.5"
    paintOrder="stroke"
  >
    {text}
  </text>
);

/**
 * Field-guide quality 3D twisted-rope vector illustrations for all 20 scouting knots.
 * - Clean archival studio background (#FCFBF7) with zero grid clutter
 * - True 3D helical twisted ropes with realistic cast contact shadows at OVER crossings
 * - 3D natural wood posts with longitudinal grain & concentric end-grain top rings
 * - Generous safe margins (viewBox 360x225) so artwork never collides with edges or controls
 */
export const KnotStepIllustration: React.FC<KnotStepIllustrationProps> = ({
  knotId,
  step,
  className = 'w-full h-full',
}) => {
  const prefix = `kn-${knotId}-${step}`;
  const isFinal = step === 'final';
  const s = isFinal ? 99 : step;

  const renderContent = () => {
    switch (knotId) {
      // =======================================================================
      // 1. SIMPUL MATI (Reef / Square Knot)
      // =======================================================================
      case 'simpul-mati':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 34 114 L 154 114" color="red" width={14} halo={false} endCaps="both" />
              <RopeStroke d="M 326 114 L 206 114" color="blue" width={14} halo={false} endCaps="both" />
              <MotionArrow d="M 126 88 Q 180 68, 224 92" variant="teal" prefix={prefix} />
              <StepNote x={94} y={148} text="Tali Kiri (Merah)" color="#991B1B" />
              <StepNote x={266} y={148} text="Tali Kanan (Biru)" color="#1E40AF" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 318 142 C 254 142, 198 118, 128 74" color="blue" width={13.5} halo={false} endCaps="both" />
              <RopeStroke d="M 42 142 C 106 142, 162 118, 232 74" color="red" width={13.5} endCaps="both" />
              <MotionArrow d="M 226 60 Q 180 42, 152 72" variant="amber" prefix={prefix} />
              <StepNote x={180} y={182} text="Kiri (Merah) di atas Kanan (Biru)" color="#44403C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 318 148 C 252 148, 212 134, 184 116" color="blue" width={13.5} halo={false} endCaps="start" />
              <RopeStroke d="M 42 148 C 108 148, 148 134, 180 112 C 204 94, 196 76, 152 68" color="red" width={13.5} endCaps="both" />
              <RopeStroke d="M 184 116 C 154 96, 166 76, 218 68" color="blue" width={13.5} endCaps="end" />
              <MotionArrow d="M 140 52 Q 180 34, 220 52" variant="teal" prefix={prefix} />
              <StepNote x={180} y={188} text="Lilitan pertama — siap silang kedua" color="#0F766E" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke d="M 320 150 C 248 150, 216 134, 186 118" color="blue" width={13.5} halo={false} endCaps="start" />
              <RopeStroke d="M 40 150 C 112 150, 146 134, 178 116 C 206 98, 200 72, 144 68" color="red" width={13.5} endCaps="both" />
              <RopeStroke d="M 186 118 C 158 100, 164 66, 224 72 C 248 76, 204 94, 168 94" color="blue" width={13.5} endCaps="end" />
              <MotionArrow d="M 176 50 Q 146 62, 162 86" variant="amber" prefix={prefix} />
              <StepNote x={180} y={188} text="Silang kedua berlawanan: Kanan di atas Kiri" color="#C2410C" />
            </g>
          );
        if (s === 5)
          return (
            <g>
              {/* Semi-open interlocking Reef Knot */}
              <RopeStroke d="M 326 86 L 238 86 C 202 86, 192 140, 160 140" color="blue" width={13.5} halo={false} endCaps="start" />
              <RopeStroke d="M 326 140 L 238 140 C 212 140, 198 122, 188 106" color="blue" width={13.5} halo={false} endCaps="start" />
              <RopeStroke d="M 34 86 L 122 86 C 158 86, 170 140, 204 140 C 228 140, 228 86, 202 86" color="red" width={13.5} endCaps="start" />
              <RopeStroke d="M 34 140 L 122 140 C 150 140, 164 86, 202 86" color="red" width={13.5} endCaps="start" />
              <RopeStroke d="M 196 86 C 178 86, 168 114, 152 140" color="blue" width={13.5} />
              <RopeStroke d="M 152 140 C 132 140, 132 86, 156 86" color="blue" width={13.5} />
              <MotionArrow d="M 88 64 L 46 64" variant="teal" prefix={prefix} />
              <MotionArrow d="M 272 64 L 314 64" variant="teal" prefix={prefix} />
              <StepNote x={180} y={184} text="Tarik serentak kedua pasang tali" color="#0F766E" />
            </g>
          );
        // Final & Step 6: Gorgeous textbook Reef Knot (interlocking red & blue bights)
        return (
          <g>
            {/* Under-passes of Blue right bight */}
            <RopeStroke d="M 326 88 L 234 88 C 204 88, 192 138, 158 138" color="blue" width={14.5} halo={false} endCaps="start" />
            <RopeStroke d="M 326 138 L 234 138 C 208 138, 196 122, 186 106" color="blue" width={14.5} halo={false} endCaps="start" />
            {/* Red left bight sweeping cleanly through */}
            <RopeStroke d="M 34 88 L 124 88 C 156 88, 168 138, 202 138 C 226 138, 226 88, 202 88" color="red" width={14.5} endCaps="start" />
            <RopeStroke d="M 34 138 L 124 138 C 148 138, 162 88, 202 88" color="red" width={14.5} endCaps="start" />
            {/* Blue OVER-crossings locking the red bight */}
            <RopeStroke d="M 196 88 C 178 88, 168 114, 154 138" color="blue" width={14.5} />
            <RopeStroke d="M 154 138 C 132 138, 132 88, 156 88" color="blue" width={14.5} />
            {!isFinal && <StepNote x={180} y={184} text="Kedua ujung sejajar simetris & datar" color="#0F766E" />}
          </g>
        );

      // =======================================================================
      // 2. SIMPUL HIDUP (Slip Knot)
      // =======================================================================
      case 'simpul-hidup':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 38 128 C 100 128, 152 128, 180 128" color="blue" width={13.5} halo={false} endCaps="start" />
              <RopeStroke d="M 180 128 C 222 128, 274 128, 322 128" color="red" width={13.5} halo={false} endCaps="end" />
              <MotionArrow d="M 224 106 C 224 62, 146 62, 146 106" variant="teal" prefix={prefix} />
              <StepNote x={180} y={168} text="Bentuk lingkaran awal (loop) di tengah tali" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 38 136 L 178 136 C 224 136, 224 64, 174 64 C 126 64, 126 136, 172 136" color="blue" width={13.5} halo={false} endCaps="start" />
              <RopeStroke d="M 164 136 L 322 136" color="red" width={13.5} endCaps="end" />
              <MotionArrow d="M 262 118 Q 214 94, 182 96" variant="amber" prefix={prefix} />
              <StepNote x={180} y={178} text="Lipat tali merah (bight) menuju kolong" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 38 136 L 174 136 C 216 136, 216 70, 172 70 C 130 70, 130 136, 172 136" color="blue" width={13.5} halo={false} endCaps="start" />
              {/* Red bight tucked through blue loop */}
              <RopeStroke d="M 176 92 C 186 44, 258 44, 254 96 C 250 136, 206 136, 176 136 L 320 136" color="red" width={13.5} endCaps="end" />
              {/* Blue front edge OVER red */}
              <RopeStroke d="M 142 122 C 154 136, 174 136, 186 124" color="blue" width={13.5} />
              <MotionArrow d="M 220 52 L 220 30" variant="teal" prefix={prefix} />
              <StepNote x={180} y={182} text="Masukkan lengkungan merah melalui lubang" color="#0F766E" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke d="M 38 136 L 146 136" color="blue" width={13.5} halo={false} endCaps="start" />
              <RopeStroke d="M 152 134 C 136 102, 166 86, 184 114 C 192 128, 172 152, 152 134" color="blue" width={13.5} />
              <RopeStroke d="M 172 104 C 174 44, 258 44, 256 98 C 254 134, 206 136, 178 136 L 322 136" color="red" width={13.5} endCaps="end" />
              <RopeStroke d="M 150 112 C 160 132, 176 138, 184 124" color="blue" width={13.5} />
              <MotionArrow d="M 104 116 L 56 116" variant="teal" prefix={prefix} />
              <MotionArrow d="M 218 46 L 218 26" variant="teal" prefix={prefix} />
              <StepNote x={180} y={182} text="Rapatkan kerah simpul — ujung merah tetap bebas" color="#0F766E" />
            </g>
          );
        // Final & Step 5: Clean 3D Slip Knot with wide open sliding loop
        return (
          <g>
            {/* Standing blue rope + tight collar */}
            <RopeStroke d="M 34 138 L 154 138" color="blue" width={14} halo={false} endCaps="start" />
            {/* Large sliding red loop arching upward */}
            <RopeStroke
              d="M 164 116 C 160 44, 260 44, 258 100 C 256 138, 204 138, 174 138 L 324 138"
              color="red"
              width={14}
              halo={false}
              endCaps="end"
            />
            {/* Blue gripping collar wrapping cleanly around the base of red loop */}
            <RopeStroke
              d="M 150 138 C 142 104, 174 92, 186 116 C 194 134, 174 160, 154 148 C 144 142, 146 126, 158 122"
              color="blue"
              width={14}
            />
            {/* Red strand passing under collar then exiting cleanly */}
            <RopeStroke d="M 176 138 L 324 138" color="red" width={14} endCaps="end" />
            <MotionArrow d="M 274 160 L 324 160" variant="red" prefix={prefix} />
            {!isFinal && <StepNote x={286} y={184} text="Tarik merah → lepas seketika" color="#B91C1C" />}
          </g>
        );

      // =======================================================================
      // 3. SIMPUL PANGKAL (Clove Hitch on vertical 3D wood post)
      // =======================================================================
      case 'simpul-pangkal':
        if (s === 1)
          return (
            <g>
              <BambooPole x1={180} y1={28} x2={180} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 52 128 L 214 128" color="blue" width={13.5} endCaps="start" />
              <MotionArrow d="M 218 114 Q 252 94, 212 80" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Lingkarkan tali dari depan ke belakang tiang" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 148 90 C 148 76, 212 76, 212 90" color="red" width={13} halo={false} />
              <BambooPole x1={180} y1={28} x2={180} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 52 132 L 208 132" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 208 132 C 218 126, 214 114, 152 94" color="red" width={13.5} />
              <MotionArrow d="M 142 94 Q 112 104, 146 116" variant="amber" prefix={prefix} />
              <StepNote x={180} y={214} text="Silangkan diagonal di depan tiang" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 148 82 C 148 68, 212 68, 212 82" color="red" width={13} halo={false} />
              <BambooPole x1={180} y1={28} x2={180} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 52 134 L 208 134" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 152 90 L 210 90" color="red" width={13.5} />
              <RopeStroke d="M 152 134 L 208 90" color="red" width={13.5} />
              <MotionArrow d="M 224 88 Q 256 106, 224 122" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Bawa melingkar kedua kalinya ke belakang tiang" color="#0F766E" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <BambooPole x1={180} y1={28} x2={180} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 52 136 L 206 136" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 154 88 L 288 88" color="red" width={13.5} endCaps="end" />
              <RopeStroke d="M 154 136 L 206 88" color="red" width={13.5} />
              <MotionArrow d="M 262 72 Q 214 70, 198 102" variant="red" prefix={prefix} />
              <StepNote x={180} y={214} text="Selipkan ujung merah di bawah jembatan silang" color="#B91C1C" />
            </g>
          );
        if (s === 5)
          return (
            <g>
              <BambooPole x1={180} y1={28} x2={180} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 52 136 L 206 136" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 154 90 L 304 90" color="red" width={13.5} endCaps="end" />
              <RopeStroke d="M 154 136 L 206 90" color="red" width={13.5} />
              <MotionArrow d="M 102 158 L 56 158" variant="teal" prefix={prefix} />
              <MotionArrow d="M 258 68 L 304 68" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Tarik kedua ujung berlawanan hingga menjepit" color="#0F766E" />
            </g>
          );
        // Final & Step 6: Textbook Clove Hitch around 3D wood post (like #11 in reference!)
        return (
          <g>
            {/* Back wrap edges peeking slightly behind cylinder */}
            <RopeStroke d="M 148 92 C 144 82, 216 82, 212 92" color="red" width={13} halo={false} />
            <RopeStroke d="M 148 134 C 144 144, 216 144, 212 134" color="blue" width={13} halo={false} />
            {/* 3D Wooden Post with concentric end-grain top cap */}
            <BambooPole x1={180} y1={32} x2={180} y2={196} thickness={48} prefix={prefix} nodes={[]} />
            {/* Bottom horizontal wrap (blue standing part) */}
            <RopeStroke d="M 42 136 L 208 136" color="blue" width={14} endCaps="start" />
            {/* Top horizontal wrap (red working end exiting right) */}
            <RopeStroke d="M 152 92 L 318 92" color="red" width={14} endCaps="end" />
            {/* Iconic diagonal locking bridge crossing OVER both horizontal turns */}
            <RopeStroke d="M 150 136 C 170 120, 192 106, 210 92" color="red" width={14} />
          </g>
        );

      // =======================================================================
      // 4. SIMPUL JANGKAR (Cow Hitch / Lark's Head on horizontal 3D wood pole)
      // =======================================================================
      case 'simpul-jangkar':
        if (s === 1)
          return (
            <g>
              <BambooPole x1={42} y1={82} x2={318} y2={82} thickness={36} prefix={prefix} nodes={[0.25, 0.78]} />
              <RopeStroke d="M 164 190 L 164 146 C 164 128, 196 128, 196 146 L 196 190" color="red" width={13} halo={false} endCaps="both" />
              <MotionArrow d="M 180 124 L 180 48" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Lipat tali (bight), bawa melewati atas tongkat" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 164 176 L 164 46 C 164 34, 196 34, 196 46 L 196 176" color="red" width={13} halo={false} />
              <BambooPole x1={42} y1={82} x2={318} y2={82} thickness={36} prefix={prefix} nodes={[0.25, 0.78]} />
              <RopeStroke d="M 164 62 L 164 180" color="blue" width={13} endCaps="end" />
              <RopeStroke d="M 196 62 L 196 180" color="blue" width={13} endCaps="end" />
              <MotionArrow d="M 224 58 Q 248 96, 216 122" variant="amber" prefix={prefix} />
              <StepNote x={180} y={214} text="Tarik puncak lengkungan ke belakang lalu ke bawah" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <BambooPole x1={42} y1={74} x2={318} y2={74} thickness={36} prefix={prefix} nodes={[0.25, 0.78]} />
              <RopeStroke d="M 156 54 L 156 112" color="red" width={13} />
              <RopeStroke d="M 204 54 L 204 112" color="red" width={13} />
              <RopeStroke d="M 152 114 L 208 114" color="red" width={13} />
              <RopeStroke d="M 172 114 L 172 184" color="blue" width={13} endCaps="end" />
              <RopeStroke d="M 188 114 L 188 184" color="blue" width={13} endCaps="end" />
              <MotionArrow d="M 180 124 L 180 176" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Masukkan kedua ujung menembus kolong depan" color="#0F766E" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <BambooPole x1={42} y1={74} x2={318} y2={74} thickness={36} prefix={prefix} nodes={[0.25, 0.78]} />
              <RopeStroke d="M 154 54 L 154 114" color="red" width={13.5} />
              <RopeStroke d="M 206 54 L 206 114" color="red" width={13.5} />
              <RopeStroke d="M 171 114 L 171 186" color="blue" width={13.5} endCaps="end" />
              <RopeStroke d="M 189 114 L 189 186" color="blue" width={13.5} endCaps="end" />
              <RopeStroke d="M 148 114 L 212 114" color="red" width={13.5} />
              <MotionArrow d="M 140 144 L 140 186" variant="teal" prefix={prefix} />
              <MotionArrow d="M 220 144 L 220 186" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Tarik kedua kaki serentak ke bawah" color="#0F766E" />
            </g>
          );
        // Final & Step 5: Crisp textbook Cow Hitch on horizontal 3D wood beam
        return (
          <g>
            {/* Top loop peeks behind horizontal beam */}
            <RopeStroke d="M 152 58 C 152 44, 208 44, 208 58" color="red" width={13.5} halo={false} />
            <BambooPole x1={40} y1={76} x2={320} y2={76} thickness={38} prefix={prefix} nodes={[0.22, 0.78]} />
            {/* Vertical wraps hugging front of beam */}
            <RopeStroke d="M 152 55 L 152 114" color="red" width={14} />
            <RopeStroke d="M 208 55 L 208 114" color="red" width={14} />
            {/* Parallel hanging blue legs */}
            <RopeStroke d="M 170 112 L 170 198" color="blue" width={14} endCaps="end" />
            <RopeStroke d="M 190 112 L 190 198" color="blue" width={14} endCaps="end" />
            {/* Horizontal locking collar bar crossing OVER both hanging legs */}
            <RopeStroke d="M 146 114 C 166 118, 194 118, 214 114" color="red" width={14} />
          </g>
        );

      // =======================================================================
      // 5. SIMPUL ANYAM (Sheet Bend — thick blue bight + thin red working rope)
      // =======================================================================
      case 'simpul-anyam':
        if (s === 1)
          return (
            <g>
              <RopeStroke
                d="M 46 84 L 148 84 C 188 84, 188 144, 148 144 L 46 144"
                color="blue"
                width={16}
                halo={false}
                endCaps="both"
              />
              <RopeStroke d="M 320 144 L 238 144" color="red" width={11} halo={false} endCaps="both" />
              <MotionArrow d="M 232 132 Q 198 114, 166 114" variant="teal" prefix={prefix} />
              <StepNote x={102} y={182} text="Tali Besar (Biru) — Bight" color="#1E40AF" />
              <StepNote x={274} y={182} text="Tali Kecil (Merah)" color="#991B1B" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke
                d="M 46 86 L 154 86 C 194 86, 194 144, 154 144 L 46 144"
                color="blue"
                width={16}
                halo={false}
                endCaps="both"
              />
              {/* Red coming up through the bight */}
              <RopeStroke d="M 320 144 L 222 144 C 186 144, 168 128, 168 108 L 168 74" color="red" width={11} endCaps="both" />
              <RopeStroke d="M 142 144 C 168 144, 182 134, 186 122" color="blue" width={16} />
              <MotionArrow d="M 168 64 Q 144 46, 134 74" variant="amber" prefix={prefix} />
              <StepNote x={180} y={190} text="Masukkan tali merah dari bawah menembus lengkungan" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              {/* Red behind blue legs */}
              <RopeStroke d="M 150 66 L 150 158" color="red" width={11} halo={false} />
              <RopeStroke
                d="M 46 86 L 158 86 C 198 86, 198 144, 158 144 L 46 144"
                color="blue"
                width={16}
                endCaps="both"
              />
              <RopeStroke d="M 320 144 L 216 144 C 182 144, 168 118, 154 68" color="red" width={11} endCaps="start" />
              <MotionArrow d="M 144 162 Q 168 176, 184 150" variant="teal" prefix={prefix} />
              <StepNote x={180} y={200} text="Lingkarkan merah ke belakang kedua sisi tali biru" color="#0F766E" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke
                d="M 46 86 L 158 86 C 198 86, 198 144, 158 144 L 46 144"
                color="blue"
                width={16}
                halo={false}
                endCaps="both"
              />
              {/* Red wrapping around front & tucking under its own standing part */}
              <RopeStroke
                d="M 320 144 L 214 144 C 180 144, 174 70, 152 70 C 132 70, 134 156, 162 156 C 178 156, 184 114, 132 114"
                color="red"
                width={11}
                endCaps="both"
              />
              {/* Red standing leg crossing OVER its own tucked working end */}
              <RopeStroke d="M 218 144 C 186 144, 174 126, 168 98" color="red" width={11} />
              <MotionArrow d="M 148 114 L 112 114" variant="red" prefix={prefix} />
              <StepNote x={180} y={196} text="Selipkan ujung merah di bawah talinya sendiri" color="#B91C1C" />
            </g>
          );
        if (s === 5)
          return (
            <g>
              <RopeStroke
                d="M 46 88 L 160 88 C 196 88, 196 142, 160 142 L 46 142"
                color="blue"
                width={16}
                halo={false}
                endCaps="both"
              />
              <RopeStroke
                d="M 320 142 L 212 142 C 182 142, 174 74, 154 74 C 138 74, 138 152, 162 152 C 176 152, 178 114, 122 114"
                color="red"
                width={11}
                endCaps="both"
              />
              <RopeStroke d="M 216 142 C 186 142, 174 122, 168 96" color="red" width={11} />
              <MotionArrow d="M 92 64 L 52 64" variant="teal" prefix={prefix} />
              <MotionArrow d="M 264 166 L 314 166" variant="teal" prefix={prefix} />
              <StepNote x={180} y={196} text="Pastikan kedua ujung bebas berada di sisi sama" color="#0F766E" />
            </g>
          );
        // Final & Step 6: Textbook Sheet Bend (thick blue bight + crisp locking red wrap)
        return (
          <g>
            {/* Thick blue bight */}
            <RopeStroke
              d="M 38 88 L 162 88 C 200 88, 200 142, 162 142 L 38 142"
              color="blue"
              width={16.5}
              halo={false}
              endCaps="both"
            />
            {/* Red wrap behind top & bottom of blue bight, then tucked cleanly left */}
            <RopeStroke d="M 148 74 C 134 74, 134 152, 158 152" color="red" width={11.5} halo={false} />
            <RopeStroke d="M 158 152 C 172 152, 174 114, 114 114" color="red" width={11.5} endCaps="end" />
            {/* Blue top leg OVER the tucked segment */}
            <RopeStroke d="M 116 88 L 166 88" color="blue" width={16.5} />
            {/* Red front collar curving OVER blue bight & pinning its own tucked end */}
            <RopeStroke
              d="M 322 142 L 214 142 C 184 142, 178 74, 150 74"
              color="red"
              width={11.5}
              endCaps="start"
            />
          </g>
        );

      // =======================================================================
      // 6. SIMPUL TIANG (Bowline — fixed non-slip loop)
      // =======================================================================
      case 'simpul-tiang':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 180 28 L 180 80 C 180 112, 224 112, 224 88 C 224 66, 174 68, 174 100 L 174 142" color="blue" width={13} halo={false} endCaps="start" />
              <RopeStroke d="M 174 142 C 174 188, 250 188, 266 154" color="red" width={13} halo={false} endCaps="end" />
              <RopeStroke d="M 180 68 C 180 86, 180 96, 180 110" color="blue" width={13} />
              <StepNote x={112} y={88} text="Lubang kecil" color="#1E40AF" />
              <StepNote x={180} y={208} text="Buat lingkaran kecil pada bagian utama" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 180 24 L 180 84 C 180 110, 224 110, 224 88 C 224 68, 174 70, 174 102" color="blue" width={13} halo={false} endCaps="start" />
              <RopeStroke d="M 174 102 C 132 126, 128 192, 184 192 C 242 192, 248 144, 214 118" color="red" width={13} halo={false} endCaps="end" />
              <MotionArrow d="M 210 112 L 200 88" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Bentuk besar kolong utama di bawah" color="#0F766E" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 180 24 L 180 84 C 180 110, 224 110, 224 88 C 224 68, 174 70, 174 102" color="blue" width={13} halo={false} endCaps="start" />
              <RopeStroke d="M 174 102 C 132 126, 128 190, 184 190 C 242 190, 244 128, 200 86 L 200 54" color="red" width={13} endCaps="end" />
              <MotionArrow d="M 200 46 Q 178 30, 154 50" variant="amber" prefix={prefix} />
              <StepNote x={180} y={214} text="Ujung merah masuk lubang dari bawah ke atas" color="#C2410C" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              {/* Red passes behind standing blue tree */}
              <RopeStroke d="M 200 56 C 194 42, 152 44, 154 68" color="red" width={13} halo={false} />
              <RopeStroke d="M 180 22 L 180 86 C 180 112, 224 112, 224 88 C 224 68, 174 70, 174 102" color="blue" width={13} endCaps="start" />
              <RopeStroke d="M 174 102 C 132 126, 128 190, 184 190 C 242 190, 242 128, 200 84 L 200 56" color="red" width={13} />
              <MotionArrow d="M 152 74 Q 162 96, 190 92" variant="red" prefix={prefix} />
              <StepNote x={180} y={214} text="Mengitari belakang batang utama (pohon)" color="#B91C1C" />
            </g>
          );
        if (s === 5)
          return (
            <g>
              <RopeStroke d="M 196 54 C 184 44, 152 46, 154 70" color="red" width={13} halo={false} />
              <RopeStroke d="M 180 22 L 180 88 C 180 112, 224 112, 224 88 C 224 68, 174 70, 174 102" color="blue" width={13} endCaps="start" />
              <RopeStroke d="M 174 102 C 130 126, 128 192, 184 192 C 242 192, 242 128, 200 86 L 198 56" color="red" width={13} />
              <RopeStroke d="M 154 70 C 166 84, 198 84, 192 122" color="red" width={13} endCaps="end" />
              <MotionArrow d="M 196 128 L 196 154" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Masuk kembali ke lubang dari atas ke bawah" color="#0F766E" />
            </g>
          );
        // Final & Step 6: Textbook Bowline (clear fixed bottom loop + iconic collar)
        return (
          <g>
            {/* Red bight behind standing blue part */}
            <RopeStroke d="M 198 62 C 194 46, 152 46, 154 68" color="red" width={13.5} halo={false} />
            {/* Blue standing part entering from top + forming the locking collar */}
            <RopeStroke
              d="M 180 20 L 180 88 C 180 114, 222 114, 222 90 C 222 68, 172 70, 172 104"
              color="blue"
              width={13.5}
              endCaps="start"
            />
            {/* Big crisp fixed bottom loop */}
            <RopeStroke
              d="M 172 104 C 122 124, 122 198, 184 198 C 246 198, 246 128, 198 86 L 198 62"
              color="red"
              width={13.5}
            />
            {/* Red collar wrap around back + tucked down inside loop */}
            <RopeStroke d="M 154 68 C 164 84, 194 82, 192 132" color="red" width={13.5} endCaps="end" />
            {/* Blue lower rim pinning the tuck */}
            <RopeStroke d="M 180 104 C 194 114, 214 110, 220 94" color="blue" width={13.5} />
          </g>
        );

      // =======================================================================
      // 7. SIMPUL DELAPAN (Figure-Eight Knot — like #2 in reference!)
      // =======================================================================
      case 'simpul-delapan':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 48 134 C 138 134, 146 68, 206 68 C 254 68, 266 130, 226 146" color="blue" width={14} halo={false} endCaps="both" />
              <MotionArrow d="M 222 152 Q 178 164, 146 134" variant="teal" prefix={prefix} />
              <StepNote x={180} y={194} text="Bentuk lengkungan awal di dekat ujung tali" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 46 128 L 160 128 C 186 128, 194 64, 232 64 C 272 64, 272 138, 226 138" color="blue" width={14} halo={false} endCaps="start" />
              <RopeStroke d="M 226 138 C 196 138, 174 128, 128 106" color="red" width={14} endCaps="end" />
              <MotionArrow d="M 122 96 Q 112 66, 152 68" variant="amber" prefix={prefix} />
              <StepNote x={180} y={190} text="Silangkan ujung merah di atas batang utama" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 124 112 C 100 94, 106 58, 156 64" color="red" width={14} halo={false} />
              <RopeStroke d="M 46 128 L 164 128 C 190 128, 198 66, 234 66 C 274 66, 274 140, 224 140" color="blue" width={14} endCaps="start" />
              <RopeStroke d="M 224 140 C 192 140, 168 134, 124 112" color="red" width={14} />
              <MotionArrow d="M 164 66 L 214 96" variant="red" prefix={prefix} />
              <StepNote x={180} y={192} text="Putar ke belakang lalu arahkan masuk ke lingkaran" color="#B91C1C" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke d="M 44 122 L 106 122 C 138 122, 166 154, 206 154 C 254 154, 266 72, 214 72 C 176 72, 158 148, 122 148" color="blue" width={14} halo={false} endCaps="start" />
              <RopeStroke d="M 122 148 C 84 148, 84 74, 134 74 C 166 74, 184 118, 220 120 L 306 120" color="red" width={14} endCaps="end" />
              <MotionArrow d="M 272 96 L 316 96" variant="teal" prefix={prefix} />
              <StepNote x={180} y={192} text="Masukkan ujung melalui lubang & tarik merata" color="#0F766E" />
            </g>
          );
        // Final & Step 5: Iconic horizontal 3D Figure-Eight Knot (mirrors #2 in user's reference!)
        return (
          <g>
            {/* Left lobe + standing entry */}
            <RopeStroke
              d="M 38 124 L 110 124 C 138 124, 164 158, 206 158 C 256 158, 266 72, 212 72 C 178 72, 164 110, 146 134"
              color="blue"
              width={15}
              halo={false}
              endCaps="start"
            />
            {/* Right loop crossing cleanly OVER then tucking under */}
            <RopeStroke
              d="M 146 134 C 132 152, 92 154, 92 112 C 92 70, 136 68, 162 84 C 186 100, 198 122, 232 122 L 322 122"
              color="blue"
              width={15}
              endCaps="end"
            />
            {/* Re-layer the over-crossing at center-left for exact Figure-8 alternating weave */}
            <RopeStroke d="M 104 124 C 134 124, 154 146, 178 154" color="blue" width={15} />
            {/* Re-layer right collar over the exiting tail */}
            <RopeStroke d="M 244 82 C 260 98, 256 136, 228 152" color="blue" width={15} />
          </g>
        );

      // =======================================================================
      // 8. SIMPUL UJUNG TALI (Overhand Knot — like #1 in reference!)
      // =======================================================================
      case 'simpul-ujung-tali':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 46 116 L 314 116" color="orange" width={15} halo={false} endCaps="both" />
              <MotionArrow d="M 250 96 C 216 56, 144 56, 114 96" variant="teal" prefix={prefix} />
              <StepNote x={180} y={168} text="Siapkan ujung tali untuk membuat lingkaran" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 46 134 L 180 134 C 232 134, 232 62, 180 62 C 128 62, 128 134, 180 134" color="orange" width={14.5} halo={false} endCaps="start" />
              <RopeStroke d="M 176 134 L 314 134" color="orange" width={14.5} endCaps="end" />
              <MotionArrow d="M 262 114 Q 214 92, 180 96" variant="amber" prefix={prefix} />
              <StepNote x={180} y={184} text="Bentuk satu lingkaran silang" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 46 136 L 144 136 C 124 94, 152 62, 184 62 C 222 62, 236 108, 208 134" color="orange" width={14.5} halo={false} endCaps="start" />
              <RopeStroke d="M 208 134 C 194 148, 174 146, 166 124 C 158 102, 186 92, 224 108 L 306 130" color="orange" width={14.5} endCaps="end" />
              <RopeStroke d="M 142 134 C 166 136, 188 136, 204 136" color="orange" width={14.5} />
              <MotionArrow d="M 256 96 L 302 108" variant="teal" prefix={prefix} />
              <StepNote x={180} y={188} text="Masukkan ujung melalui lubang lalu tarik kencang" color="#0F766E" />
            </g>
          );
        // Final & Step 4: Crisp pretzel Overhand Knot (mirrors #1 in user's reference!)
        return (
          <g>
            {/* Back left curve & standing tail */}
            <RopeStroke
              d="M 44 128 L 122 128 C 148 128, 168 72, 202 72 C 242 72, 246 144, 198 144 C 166 144, 148 120, 134 102"
              color="orange"
              width={15.5}
              halo={false}
              endCaps="start"
            />
            {/* Front arching bight OVER left & tucking out right */}
            <RopeStroke
              d="M 134 102 C 118 78, 148 68, 174 86 C 196 102, 212 128, 246 128 L 316 128"
              color="orange"
              width={15.5}
              endCaps="end"
            />
            {/* Right rim crossing OVER exiting tail */}
            <RopeStroke d="M 226 84 C 244 102, 236 138, 204 144" color="orange" width={15.5} />
          </g>
        );

      // =======================================================================
      // 9. SIMPUL TAMBAT (Timber Hitch on vertical 3D wood post)
      // =======================================================================
      case 'simpul-tambat':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 144 114 C 144 96, 224 96, 224 114" color="blue" width={13.5} halo={false} />
              <BambooPole x1={184} y1={28} x2={184} y2={196} thickness={48} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 42 114 L 158 114" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 212 114 C 242 114, 250 132, 218 144" color="red" width={13.5} endCaps="end" />
              <MotionArrow d="M 206 148 L 128 148" variant="teal" prefix={prefix} />
              <StepNote x={180} y={214} text="Lingkarkan tali mengelilingi batang kayu" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <BambooPole x1={184} y1={28} x2={184} y2={196} thickness={48} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 42 114 L 210 114" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 158 114 C 134 114, 134 142, 168 142 L 222 142" color="red" width={13.5} endCaps="end" />
              <MotionArrow d="M 228 142 Q 252 124, 228 104" variant="amber" prefix={prefix} />
              <StepNote x={180} y={214} text="Silangkan ujung merah ke bawah bagian utama" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <BambooPole x1={184} y1={28} x2={184} y2={196} thickness={48} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 42 114 L 154 114" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 152 114 C 152 94, 216 94, 216 114 C 216 134, 152 134, 152 114" color="blue" width={13} halo={false} />
              <RopeStroke d="M 164 102 L 176 128" color="red" width={10.5} />
              <RopeStroke d="M 182 102 L 194 128" color="red" width={10.5} />
              <MotionArrow d="M 204 94 Q 222 112, 206 136" variant="red" prefix={prefix} />
              <StepNote x={180} y={214} text="Lilitkan ujung merah mengitari dirinya sendiri" color="#B91C1C" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <BambooPole x1={184} y1={28} x2={184} y2={196} thickness={48} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 42 114 L 158 114" color="blue" width={13.5} endCaps="start" />
              <RopeStroke d="M 158 114 L 214 114" color="blue" width={13} />
              <RopeStroke d="M 160 100 L 172 130" color="red" width={10.5} />
              <RopeStroke d="M 176 100 L 188 130" color="red" width={10.5} />
              <RopeStroke d="M 192 100 L 204 130" color="red" width={10.5} />
              <StepNote x={180} y={214} text="Rapikan minimal 3 lilitan sejajar di sisi kayu" color="#0F766E" />
            </g>
          );
        // Final & Step 5: Textbook Timber Hitch with 3 crisp spiral coils gripping wood post
        return (
          <g>
            {/* Back wrap behind wood post */}
            <RopeStroke d="M 154 114 C 150 96, 224 96, 220 114" color="blue" width={13.5} halo={false} />
            <BambooPole x1={188} y1={30} x2={188} y2={196} thickness={50} prefix={prefix} nodes={[]} />
            {/* Standing blue rope pulling left */}
            <RopeStroke d="M 40 116 L 160 116" color="blue" width={14.5} endCaps="start" />
            {/* Collar hugging front of wood post */}
            <RopeStroke d="M 156 116 L 216 116" color="blue" width={14} />
            {/* 3 distinct red spiral tuck coils pinned tightly against the bark */}
            <RopeStroke d="M 162 100 C 166 112, 170 124, 174 134" color="red" width={11} />
            <RopeStroke d="M 178 100 C 182 112, 186 124, 190 134" color="red" width={11} />
            <RopeStroke d="M 194 100 C 198 112, 202 124, 206 134" color="red" width={11} />
            <MotionArrow d="M 110 92 L 54 92" variant="teal" prefix={prefix} />
          </g>
        );

      // =======================================================================
      // 10. SIMPUL DUA SETENGAH LILIT (Two Half Hitches — like #12 in reference!)
      // =======================================================================
      case 'simpul-dua-setengah-lilit':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 68 108 C 68 88, 128 88, 128 108" color="blue" width={13.5} halo={false} />
              <BambooPole x1={98} y1={28} x2={98} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 122 108 L 318 108" color="blue" width={13.5} endCaps="end" />
              <RopeStroke d="M 74 114 L 194 136" color="red" width={13} endCaps="end" />
              <MotionArrow d="M 186 148 Q 214 136, 198 94" variant="teal" prefix={prefix} />
              <StepNote x={218} y={188} text="Lingkarkan tali pada tiang kayu" color="#44403C" />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <BambooPole x1={98} y1={28} x2={98} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 74 112 L 318 112" color="blue" width={13.5} endCaps="end" />
              {/* First half hitch forming */}
              <RopeStroke d="M 122 112 C 148 112, 162 146, 184 146 C 204 146, 204 82, 178 82 C 160 82, 160 124, 182 140" color="red" width={12.5} endCaps="end" />
              <MotionArrow d="M 192 146 L 230 146" variant="amber" prefix={prefix} />
              <StepNote x={218} y={188} text="Buat setengah lilitan pertama" color="#C2410C" />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <BambooPole x1={98} y1={28} x2={98} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 74 112 L 318 112" color="blue" width={13.5} endCaps="end" />
              <RopeStroke d="M 168 88 C 184 88, 184 136, 168 136 C 154 136, 154 88, 168 88" color="red" width={12.5} />
              <RopeStroke d="M 176 132 L 246 132" color="red" width={12.5} endCaps="end" />
              <MotionArrow d="M 224 148 Q 252 126, 232 88" variant="teal" prefix={prefix} />
              <StepNote x={218} y={188} text="Rapatkan lilitan pertama, siap lilitan kedua" color="#0F766E" />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <BambooPole x1={98} y1={28} x2={98} y2={196} thickness={44} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 74 112 L 318 112" color="blue" width={13.5} endCaps="end" />
              <RopeStroke d="M 164 88 C 178 88, 178 136, 164 136 C 150 136, 150 88, 164 88" color="red" width={12.5} />
              <RopeStroke d="M 204 88 C 218 88, 218 136, 204 136 C 190 136, 190 88, 204 88" color="red" width={12.5} />
              <RopeStroke d="M 212 132 L 266 150" color="red" width={12.5} endCaps="end" />
              <StepNote x={218} y={188} text="Buat setengah lilitan kedua searah" color="#B91C1C" />
            </g>
          );
        // Final & Step 5: Textbook Round Turn & Two Half Hitches on 3D wood post
        return (
          <g>
            {/* Back wrap behind wood post */}
            <RopeStroke d="M 68 104 C 66 90, 130 90, 128 104" color="blue" width={13.5} halo={false} />
            <BambooPole x1={98} y1={30} x2={98} y2={196} thickness={46} prefix={prefix} nodes={[]} />
            {/* Round turn front + standing line going right */}
            <RopeStroke d="M 72 106 L 126 106" color="blue" width={14} />
            <RopeStroke d="M 72 122 L 322 122" color="blue" width={14} endCaps="end" />
            {/* Hitch 1 & Hitch 2 neatly side-by-side */}
            <RopeStroke d="M 122 106 C 142 106, 152 94, 164 94 C 178 94, 178 144, 164 144 C 150 144, 150 96, 164 96" color="red" width={12.5} />
            <RopeStroke d="M 196 94 C 210 94, 210 144, 196 144 C 182 144, 182 96, 196 96" color="red" width={12.5} />
            <RopeStroke d="M 204 142 L 258 156" color="red" width={12.5} endCaps="end" />
          </g>
        );

      // =======================================================================
      // 11. SIMPUL ANYAM BERGANDA (Double Sheet Bend)
      // =======================================================================
      case 'simpul-anyam-berganda':
        if (s <= 3)
          return (
            <g>
              <RopeStroke
                d="M 40 88 L 160 88 C 200 88, 200 142, 160 142 L 40 142"
                color="blue"
                width={16}
                halo={false}
                endCaps="both"
              />
              <RopeStroke
                d={
                  s === 1
                    ? 'M 320 142 L 240 142'
                    : s === 2
                    ? 'M 320 142 L 214 142 C 186 142, 170 116, 170 76'
                    : 'M 320 142 L 214 142 C 184 142, 176 74, 154 74 C 138 74, 138 152, 164 152'
                }
                color="red"
                width={11}
                endCaps="both"
              />
              <MotionArrow
                d={s === 1 ? 'M 232 132 L 182 116' : s === 2 ? 'M 170 66 Q 146 50, 140 78' : 'M 168 164 Q 142 174, 128 148'}
                variant="amber"
                prefix={prefix}
              />
              <StepNote
                x={180}
                y={194}
                text={s === 1 ? 'Buat lengkungan pada tali biru' : s === 2 ? 'Tali merah masuk dari bawah' : 'Buat lilitan pertama mengelilingi bight'}
              />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke
                d="M 40 88 L 164 88 C 202 88, 202 142, 164 142 L 40 142"
                color="blue"
                width={16}
                halo={false}
                endCaps="both"
              />
              <RopeStroke d="M 164 74 C 148 74, 148 152, 168 152" color="red" width={11} />
              <RopeStroke d="M 142 74 C 126 74, 126 152, 148 152" color="red" width={11} />
              <RopeStroke d="M 320 142 L 216 142 C 188 142, 182 74, 164 74" color="red" width={11} endCaps="start" />
              {s === 5 && <RopeStroke d="M 148 152 C 166 152, 170 114, 102 114" color="red" width={11} endCaps="end" />}
              <MotionArrow
                d={s === 4 ? 'M 134 62 Q 112 78, 124 114' : 'M 122 114 L 84 114'}
                variant="teal"
                prefix={prefix}
              />
              <StepNote
                x={180}
                y={194}
                text={s === 4 ? 'Tambahkan lilitan kedua sejajar di sampingnya' : 'Kunci ujung merah di bawah kedua lilitan'}
                color="#0F766E"
              />
            </g>
          );
        // Final & Step 6: Textbook Double Sheet Bend (2 crisp parallel red coils around thick blue bight)
        return (
          <g>
            <RopeStroke
              d="M 36 88 L 166 88 C 204 88, 204 142, 166 142 L 36 142"
              color="blue"
              width={16.5}
              halo={false}
              endCaps="both"
            />
            {/* Two parallel red coils around bight + tucked exit */}
            <RopeStroke d="M 140 74 C 124 74, 124 154, 144 154 C 160 154, 164 114, 96 114" color="red" width={11} endCaps="end" />
            <RopeStroke d="M 162 74 C 146 74, 146 154, 166 154" color="red" width={11} />
            <RopeStroke d="M 102 88 L 168 88" color="blue" width={16.5} />
            <RopeStroke d="M 324 142 L 218 142 C 188 142, 182 74, 160 74" color="red" width={11} endCaps="start" />
            <RopeStroke d="M 140 74 C 148 92, 146 130, 140 152" color="red" width={11} />
          </g>
        );

      // =======================================================================
      // 12. SIMPUL DELAPAN GANDA (Figure-Eight on a Bight)
      // =======================================================================
      case 'simpul-delapan-ganda':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 46 102 L 244 102 C 282 102, 282 132, 244 132 L 46 132" color="blue" width={12} halo={false} endCaps="both" />
              <MotionArrow d="M 276 90 Q 248 52, 206 72" variant="teal" prefix={prefix} />
              <StepNote x={180} y={178} text="Lipat tali menjadi dua untai sejajar (bight)" color="#44403C" />
            </g>
          );
        if (s === 2 || s === 3)
          return (
            <g>
              <RopeStroke d="M 44 128 L 164 128 C 206 128, 224 66, 266 66 C 306 66, 306 144, 256 144 L 154 144" color="blue" width={11} halo={false} endCaps="start" />
              <RopeStroke d="M 44 142 L 164 142 C 206 142, 224 80, 266 80 C 292 80, 292 130, 256 130 L 154 130" color="red" width={11} />
              <MotionArrow d={s === 2 ? 'M 150 136 Q 118 96, 166 72' : 'M 166 72 L 234 102'} variant="amber" prefix={prefix} />
              <StepNote
                x={180}
                y={192}
                text={s === 2 ? 'Buat putaran angka 8 dengan untai ganda' : 'Putar puncak lengkungan ke belakang batang ganda'}
                color="#C2410C"
              />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke d="M 38 112 L 130 112 C 166 112, 184 156, 222 156 C 254 156, 254 74, 214 74 C 178 74, 166 120, 134 120" color="blue" width={11} halo={false} endCaps="start" />
              <RopeStroke d="M 38 126 L 130 126 C 164 126, 184 142, 222 142 C 242 142, 242 88, 214 88" color="red" width={11} />
              {/* Emerging fixed bight loop on right */}
              <RopeStroke d="M 224 98 C 266 78, 326 84, 326 118 C 326 152, 266 156, 224 134" color="red" width={11.5} />
              <MotionArrow d="M 278 118 L 318 118" variant="teal" prefix={prefix} />
              <StepNote x={180} y={194} text="Masukkan puncak lengkungan menembus lubang" color="#0F766E" />
            </g>
          );
        // Final & Step 5: Crisp parallel-dressed Figure-Eight on a Bight
        return (
          <g>
            {/* Parallel standing legs left */}
            <RopeStroke d="M 34 104 L 112 104" color="blue" width={11.5} halo={false} endCaps="start" />
            <RopeStroke d="M 34 122 L 112 122" color="red" width={11.5} halo={false} endCaps="start" />
            {/* Fixed loop on right */}
            <RopeStroke
              d="M 226 98 C 268 72, 328 76, 328 114 C 328 152, 268 156, 226 130"
              color="red"
              width={12.5}
              halo={false}
            />
            {/* Twin figure-8 body */}
            <RopeStroke
              d="M 108 104 C 142 104, 164 154, 206 154 C 244 154, 246 76, 204 76 C 170 76, 152 134, 114 134"
              color="blue"
              width={11.5}
            />
            <RopeStroke
              d="M 108 122 C 136 122, 158 142, 202 142 C 232 142, 232 88, 202 88 C 172 88, 158 104, 114 104"
              color="red"
              width={11.5}
            />
            {/* Clean collar over right exit */}
            <RopeStroke d="M 218 82 C 236 96, 236 134, 218 148" color="blue" width={11.5} />
          </g>
        );

      // =======================================================================
      // 13. SIMPUL KEMBAR (Fisherman's Knot)
      // =======================================================================
      case 'simpul-kembar':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 38 96 L 268 96" color="red" width={13} halo={false} endCaps="both" />
              <RopeStroke d="M 322 132 L 92 132" color="blue" width={13} halo={false} endCaps="both" />
              <StepNote x={180} y={178} text="Sejajarkan dua ujung tali berlawanan arah" color="#44403C" />
            </g>
          );
        if (s === 2 || s === 3)
          return (
            <g>
              <RopeStroke d="M 38 114 L 222 114" color="red" width={13} halo={false} endCaps="start" />
              <RopeStroke d="M 322 114 L 116 114" color="blue" width={13} halo={false} endCaps="both" />
              {/* Red overhand knot around blue */}
              <RopeStroke d="M 222 86 C 244 86, 244 142, 222 142 C 202 142, 202 86, 222 86" color="red" width={12.5} />
              <RopeStroke d="M 222 142 L 252 142" color="red" width={12.5} endCaps="end" />
              <StepNote
                x={180}
                y={184}
                text={s === 2 ? 'Buat simpul ujung merah melingkari tali biru' : 'Kencangkan simpul pertama pada tali biru'}
                color="#991B1B"
              />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 38 114 L 236 114" color="red" width={13} halo={false} endCaps="start" />
              <RopeStroke d="M 322 114 L 124 114" color="blue" width={13} halo={false} endCaps="start" />
              <RopeStroke d="M 226 88 C 244 88, 244 140, 226 140 C 208 140, 208 88, 226 88" color="red" width={12.5} />
              <RopeStroke d="M 134 88 C 152 88, 152 140, 134 140 C 116 140, 116 88, 134 88" color="blue" width={12.5} />
              <MotionArrow d="M 90 92 L 50 92" variant="teal" prefix={prefix} />
              <MotionArrow d="M 270 92 L 310 92" variant="teal" prefix={prefix} />
              <StepNote x={180} y={186} text="Buat simpul biru pada tali merah lalu tarik mendekat" color="#0F766E" />
            </g>
          );
        // Final & Step 6: Two opposing knots seated snugly together
        return (
          <g>
            <RopeStroke d="M 34 114 L 172 114" color="red" width={14} halo={false} endCaps="start" />
            <RopeStroke d="M 326 114 L 188 114" color="blue" width={14} halo={false} endCaps="start" />
            {/* Left Blue Overhand */}
            <RopeStroke d="M 158 84 C 178 84, 178 144, 158 144 C 138 144, 138 84, 158 84" color="blue" width={13} />
            <RopeStroke d="M 148 144 L 116 154" color="blue" width={12} endCaps="end" />
            {/* Right Red Overhand */}
            <RopeStroke d="M 202 84 C 222 84, 222 144, 202 144 C 182 144, 182 84, 202 84" color="red" width={13} />
            <RopeStroke d="M 212 84 L 244 74" color="red" width={12} endCaps="end" />
          </g>
        );

      // =======================================================================
      // 14. SIMPUL NELAYAN GANDA (Double Fisherman's Knot)
      // =======================================================================
      case 'simpul-nelayan-ganda':
        if (s <= 3)
          return (
            <g>
              <RopeStroke d="M 38 114 L 256 114" color="red" width={12.5} halo={false} endCaps="start" />
              <RopeStroke d="M 322 114 L 106 114" color="blue" width={12.5} halo={false} endCaps="both" />
              {s >= 2 && (
                <g>
                  <RopeStroke d="M 218 84 L 236 144" color="red" width={11.5} />
                  <RopeStroke d="M 238 84 L 218 144" color="red" width={11.5} />
                </g>
              )}
              {s === 3 && <MotionArrow d="M 248 144 L 204 114" variant="amber" prefix={prefix} />}
              <StepNote
                x={180}
                y={186}
                text={
                  s === 1
                    ? 'Sejajarkan dua ujung lebih panjang'
                    : s === 2
                    ? 'Buat 2 lilitan silang (X) merah mengelilingi biru'
                    : 'Masukkan ujung merah menembus kedua lilitan'
                }
              />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 38 114 L 240 114" color="red" width={12.5} halo={false} endCaps="start" />
              <RopeStroke d="M 322 114 L 120 114" color="blue" width={12.5} halo={false} endCaps="start" />
              <RopeStroke d="M 216 84 L 236 144" color="red" width={11.5} />
              <RopeStroke d="M 236 84 L 216 144" color="red" width={11.5} />
              <RopeStroke d="M 124 84 L 144 144" color="blue" width={11.5} />
              <RopeStroke d="M 144 84 L 124 144" color="blue" width={11.5} />
              <MotionArrow d="M 88 92 L 48 92" variant="teal" prefix={prefix} />
              <MotionArrow d="M 272 92 L 312 92" variant="teal" prefix={prefix} />
              <StepNote x={180} y={186} text="Ulangi 2 lilitan biru pada tali merah lalu rapatkan" color="#0F766E" />
            </g>
          );
        // Final & Step 6: Twin compact X-pattern barrel knots locked together
        return (
          <g>
            <RopeStroke d="M 32 114 L 178 114" color="red" width={13.5} halo={false} endCaps="start" />
            <RopeStroke d="M 328 114 L 182 114" color="blue" width={13.5} halo={false} endCaps="start" />
            {/* Left Blue Double-Wrap Barrel (X face) */}
            <RopeStroke d="M 136 84 L 166 144" color="blue" width={12} />
            <RopeStroke d="M 150 84 L 178 144" color="blue" width={12} />
            <RopeStroke d="M 168 84 L 136 144" color="blue" width={12} />
            {/* Right Red Double-Wrap Barrel (X face) */}
            <RopeStroke d="M 192 84 L 222 144" color="red" width={12} />
            <RopeStroke d="M 206 84 L 234 144" color="red" width={12} />
            <RopeStroke d="M 224 84 L 192 144" color="red" width={12} />
          </g>
        );

      // =======================================================================
      // 15. SIMPUL ERAT (Sheepshank)
      // =======================================================================
      case 'simpul-erat':
        if (s === 1)
          return (
            <g>
              <RopeStroke
                d="M 42 82 L 244 82 C 270 82, 270 114, 244 114 L 116 114 C 90 114, 90 146, 116 146 L 318 146"
                color="red"
                width={12.5}
                halo={false}
                endCaps="both"
              />
              <StepNote x={180} y={190} text="Lipat tali membentuk pola huruf S / Z (3 jalur sejajar)" color="#44403C" />
            </g>
          );
        if (s === 2 || s === 3)
          return (
            <g>
              <RopeStroke
                d="M 38 114 L 96 114 M 114 84 L 246 84 C 272 84, 272 114, 246 114 L 114 114 C 88 114, 88 144, 114 144 L 318 144"
                color="red"
                width={12}
                halo={false}
              />
              <RopeStroke d="M 98 86 C 114 86, 114 142, 98 142 C 82 142, 82 86, 98 86" color="blue" width={12} />
              <MotionArrow d="M 102 62 L 102 82" variant="teal" prefix={prefix} />
              <StepNote x={180} y={190} text="Kunci lengkungan kiri dengan setengah lilitan" color="#0F766E" />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 108 86 L 252 86 M 108 114 L 252 114 M 108 142 L 252 142" color="red" width={11.5} halo={false} />
              <RopeStroke d="M 36 114 L 98 114" color="blue" width={12.5} halo={false} endCaps="start" />
              <RopeStroke d="M 262 114 L 324 114" color="blue" width={12.5} halo={false} endCaps="end" />
              <RopeStroke d="M 102 84 C 118 84, 118 144, 102 144 C 86 144, 86 84, 102 84" color="blue" width={12} />
              <RopeStroke d="M 258 84 C 274 84, 274 144, 258 144 C 242 144, 242 84, 258 84" color="blue" width={12} />
              <MotionArrow d="M 258 62 L 258 82" variant="amber" prefix={prefix} />
              <StepNote x={180} y={190} text="Kunci lengkungan kanan dengan setengah lilitan" color="#C2410C" />
            </g>
          );
        // Final & Step 6: Crisp Sheepshank with 3 taut parallel inner strands & twin blue collars
        return (
          <g>
            {/* Three taut parallel shortened strands */}
            <RopeStroke d="M 110 86 L 250 86" color="red" width={12} halo={false} />
            <RopeStroke d="M 110 114 L 250 114" color="red" width={12} halo={false} />
            <RopeStroke d="M 110 142 L 250 142" color="red" width={12} halo={false} />
            {/* End bight ears */}
            <RopeStroke d="M 112 86 C 84 86, 84 142, 112 142" color="red" width={12} halo={false} />
            <RopeStroke d="M 248 86 C 276 86, 276 142, 248 142" color="red" width={12} halo={false} />
            {/* Standing lines + twin blue half-hitch locking collars */}
            <RopeStroke d="M 32 114 L 96 114" color="blue" width={13} halo={false} endCaps="start" />
            <RopeStroke d="M 264 114 L 328 114" color="blue" width={13} halo={false} endCaps="end" />
            <RopeStroke d="M 106 82 C 122 82, 122 146, 106 146 C 92 146, 92 82, 106 82" color="blue" width={12.5} />
            <RopeStroke d="M 254 82 C 270 82, 270 146, 254 146 C 240 146, 240 82, 254 82" color="blue" width={12.5} />
          </g>
        );

      // =======================================================================
      // 16. SIMPUL KURSI (Bowline on a Bight — twin fixed loops)
      // =======================================================================
      case 'simpul-kursi':
        if (s <= 3)
          return (
            <g>
              <RopeStroke d="M 172 24 L 172 152 C 172 184, 214 184, 214 152 L 214 100" color="blue" width={11} halo={false} endCaps="start" />
              <RopeStroke d="M 188 24 L 188 148 C 188 172, 224 172, 224 144" color="red" width={11} halo={false} endCaps="start" />
              {s >= 2 && (
                <RopeStroke d="M 156 88 C 156 62, 212 62, 212 88 C 212 114, 156 114, 156 88" color="blue" width={11} />
              )}
              <MotionArrow d={s === 1 ? 'M 196 172 L 196 112' : 'M 198 104 L 198 54'} variant="teal" prefix={prefix} />
              <StepNote
                x={180}
                y={208}
                text={s === 1 ? 'Lipat tali membentuk bight panjang' : s === 2 ? 'Buat lubang kecil dengan untai ganda' : 'Masukkan puncak lengkungan dari bawah ke atas'}
              />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 172 24 L 172 96 M 188 24 L 188 96" color="blue" width={11} halo={false} />
              <RopeStroke d="M 168 104 C 98 112, 92 188, 156 188 C 184 188, 184 134, 174 106" color="red" width={12} halo={false} />
              <RopeStroke d="M 192 104 C 262 112, 268 188, 204 188 C 176 188, 176 134, 186 106" color="red" width={12} halo={false} />
              <RopeStroke d="M 148 98 C 166 114, 194 114, 212 98" color="blue" width={12} />
              <MotionArrow d={s === 4 ? 'M 180 54 L 180 144' : 'M 180 144 L 180 86'} variant="amber" prefix={prefix} />
              <StepNote
                x={180}
                y={212}
                text={s === 4 ? 'Buka puncak bight dan selubungkan ke bawah kedua kolong' : 'Tarik puncak naik mengunci leher simpul'}
                color="#C2410C"
              />
            </g>
          );
        // Final & Step 6: Symmetric twin fixed loops with central blue collar
        return (
          <g>
            {/* Twin top standing legs */}
            <RopeStroke d="M 171 20 L 171 84" color="blue" width={11.5} halo={false} endCaps="start" />
            <RopeStroke d="M 189 20 L 189 84" color="blue" width={11.5} halo={false} endCaps="start" />
            {/* Left & Right symmetric fixed loops */}
            <RopeStroke d="M 170 98 C 88 102, 86 194, 152 194 C 184 194, 184 132, 174 100" color="red" width={12.5} halo={false} />
            <RopeStroke d="M 190 98 C 272 102, 274 194, 208 194 C 176 194, 176 132, 186 100" color="red" width={12.5} halo={false} />
            {/* Locking central collar */}
            <RopeStroke d="M 152 78 C 152 112, 208 112, 208 78 C 208 58, 152 58, 152 78" color="blue" width={12} />
            <RopeStroke d="M 156 98 L 204 98" color="red" width={11.5} />
          </g>
        );

      // =======================================================================
      // 17. SIMPUL PENGATUR TENDA (Taut-Line Hitch on angled tent stake)
      // =======================================================================
      case 'simpul-pengatur-tenda':
        if (s <= 3)
          return (
            <g>
              <BambooPole x1={302} y1={52} x2={276} y2={184} thickness={22} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 38 96 L 288 96 C 314 96, 314 134, 286 134 L 186 134" color="blue" width={12.5} halo={false} endCaps="start" />
              {s >= 2 && <RopeStroke d="M 186 84 L 186 136" color="red" width={11} />}
              {s >= 3 && <RopeStroke d="M 170 84 L 170 136" color="red" width={11} />}
              <MotionArrow d={s === 1 ? 'M 256 148 L 194 148' : 'M 178 68 Q 160 72, 166 106'} variant="teal" prefix={prefix} />
              <StepNote
                x={168}
                y={196}
                text={s === 1 ? 'Lingkarkan tali mengelilingi pasak tenda' : s === 2 ? 'Buat lilitan pertama di dalam kolong' : 'Tambahkan lilitan kedua sejajar di dalam kolong'}
              />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <BambooPole x1={302} y1={52} x2={276} y2={184} thickness={22} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 38 98 L 288 98 C 314 98, 314 136, 286 136 L 184 136" color="blue" width={12.5} halo={false} endCaps="start" />
              <RopeStroke d="M 184 84 L 184 136" color="red" width={11} />
              <RopeStroke d="M 168 84 L 168 136" color="red" width={11} />
              <RopeStroke d="M 168 84 L 140 84 C 132 84, 132 116, 142 116" color="red" width={11} endCaps="end" />
              <MotionArrow d="M 122 100 L 94 100" variant="amber" prefix={prefix} />
              <StepNote
                x={168}
                y={196}
                text={s === 4 ? 'Bawa ujung merah melangkah keluar di atas lilitan' : 'Buat 1 setengah lilitan pengunci di luar'}
                color="#C2410C"
              />
            </g>
          );
        // Final & Step 6: Textbook Taut-Line Hitch gripping tent guyline + angled 3D stake
        return (
          <g>
            {/* Ground reference line */}
            <line x1={236} y1={174} x2={334} y2={174} stroke="#A8A29E" strokeWidth={1.8} strokeDasharray="5 4" />
            <BambooPole x1={304} y1={48} x2={276} y2={186} thickness={22} prefix={prefix} nodes={[]} />
            <RopeStroke d="M 34 98 L 290 98 C 314 98, 314 138, 286 138 L 194 138" color="blue" width={13} halo={false} endCaps="start" />
            {/* 2 inner friction turns + 1 outer locking half hitch */}
            <RopeStroke d="M 192 84 L 192 138" color="red" width={11.5} />
            <RopeStroke d="M 176 84 L 176 138" color="red" width={11.5} />
            <RopeStroke d="M 148 84 L 148 118" color="red" width={11.5} />
            <RopeStroke d="M 176 84 C 164 78, 156 78, 148 84" color="red" width={11.5} />
            <RopeStroke d="M 148 118 L 116 128" color="red" width={11} endCaps="end" />
            <MotionArrow d="M 126 62 L 198 62" variant="teal" prefix={prefix} />
            {!isFinal && <StepNote x={164} y={48} text="Geser atur tegangan tali tenda" color="#0F766E" />}
          </g>
        );

      // =======================================================================
      // 18. SIMPUL PRUSIK (Prusik Knot — 3-wrap friction hitch on main rope)
      // =======================================================================
      case 'simpul-prusik':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 34 78 L 326 78" color="blue" width={17} halo={false} endCaps="both" />
              <RopeStroke d="M 148 122 C 148 188, 212 188, 212 122 C 212 104, 148 104, 148 122" color="red" width={9.5} halo={false} />
              <MotionArrow d="M 180 104 L 180 48" variant="teal" prefix={prefix} />
              <StepNote x={180} y={208} text="Siapkan tali utama (biru) & lingkaran prusik (merah)" color="#44403C" />
            </g>
          );
        if (s >= 2 && s <= 5) {
          const wraps = s === 2 ? 1 : s === 3 ? 2 : 3;
          const xs = wraps === 1 ? [154, 206] : wraps === 2 ? [144, 160, 200, 216] : [134, 148, 162, 198, 212, 226];
          return (
            <g>
              <RopeStroke d="M 34 86 L 326 86" color="blue" width={17} halo={false} endCaps="both" />
              {xs.map((x) => (
                <RopeStroke key={x} d={`M ${x} 66 L ${x} 106`} color="red" width={9.5} />
              ))}
              {/* Hanging bottom loop */}
              <RopeStroke d="M 170 108 L 170 170 C 170 186, 190 186, 190 170 L 190 108" color="red" width={9.5} />
              <RopeStroke d="M 126 108 L 234 108" color="red" width={10} />
              <StepNote
                x={180}
                y={208}
                text={
                  s === 2
                    ? 'Lilitan pertama (seperti Simpul Jangkar)'
                    : s === 3
                    ? 'Tambahkan lilitan kedua di bagian dalam'
                    : s === 4
                    ? 'Tambahkan lilitan ketiga sejajar'
                    : 'Susun seluruh 3 pasang lilitan rapi tanpa tumpang tindih'
                }
                color="#0F766E"
              />
            </g>
          );
        }
        // Final & Step 6: Crisp 3-wrap Prusik Knot around thick horizontal blue main rope
        return (
          <g>
            {/* Top peeks behind main blue rope */}
            {[132, 146, 160, 200, 214, 228].map((x) => (
              <RopeStroke key={`b-${x}`} d={`M ${x} 64 L ${x} 76`} color="red" width={9.5} halo={false} />
            ))}
            {/* Thick blue main rope */}
            <RopeStroke d="M 32 86 L 328 86" color="blue" width={18} halo={false} endCaps="both" />
            {/* 3 symmetrical red wraps hugging front of main rope */}
            {[132, 146, 160, 200, 214, 228].map((x) => (
              <RopeStroke key={`f-${x}`} d={`M ${x} 66 L ${x} 108`} color="red" width={10} />
            ))}
            {/* Hanging Prusik loop below */}
            <RopeStroke d="M 168 108 L 168 182 C 168 202, 192 202, 192 182 L 192 108" color="red" width={10} />
            {/* Bridge locking collar */}
            <RopeStroke d="M 124 110 C 156 114, 204 114, 236 110" color="red" width={10.5} />
          </g>
        );

      // =======================================================================
      // 19. SIMPUL RANTAI (Chain Sinnet — braided quick-release chain)
      // =======================================================================
      case 'simpul-rantai': {
        const count = s === 1 ? 1 : s === 2 ? 2 : s === 3 ? 3 : s === 4 ? 4 : 5;
        const startX = 66;
        const gap = 46;
        return (
          <g>
            <RopeStroke d="M 30 112 L 66 112" color="blue" width={12.5} halo={false} endCaps="start" />
            {Array.from({ length: count }).map((_, idx) => {
              const x = startX + idx * gap;
              return (
                <g key={idx}>
                  <RopeStroke
                    d={`M ${x} 112 C ${x + 12} 76, ${x + 42} 76, ${x + 50} 112 C ${x + 42} 148, ${x + 12} 148, ${x} 112`}
                    color={idx % 2 === 0 ? 'red' : 'blue'}
                    width={11.5}
                  />
                </g>
              );
            })}
            {/* Final locking tail */}
            <RopeStroke
              d={`M ${startX + count * gap - 6} 112 L ${Math.min(330, startX + count * gap + 42)} 112`}
              color="red"
              width={12}
              endCaps="end"
            />
            {!isFinal && (
              <>
                <MotionArrow
                  d={`M ${startX + count * gap - 22} 74 Q ${startX + count * gap + 8} 60, ${startX + count * gap + 22} 92`}
                  variant="teal"
                  prefix={prefix}
                />
                <StepNote
                  x={180}
                  y={186}
                  text={
                    s === 1
                      ? 'Awali dengan Simpul Hidup (Slip Knot)'
                      : s < 5
                      ? `Tarik lengkungan baru melalui kolong (${count} mata rantai)`
                      : 'Kunci mata rantai terakhir agar tidak terurai'
                  }
                  color="#0F766E"
                />
              </>
            )}
          </g>
        );
      }

      // =======================================================================
      // 20. SIMPUL TURKI (Turk's Head Knot — 3-lead woven ring / woggle)
      // =======================================================================
      case 'simpul-turki':
        if (s <= 2)
          return (
            <g>
              <RopeStroke d="M 106 112 C 106 54, 254 54, 254 112 C 254 170, 106 170, 106 112" color="blue" width={13} halo={false} />
              {s === 2 && (
                <RopeStroke d="M 124 76 C 172 134, 188 134, 236 76" color="red" width={13} />
              )}
              <MotionArrow d="M 180 42 Q 248 48, 266 96" variant="teal" prefix={prefix} />
              <StepNote
                x={180}
                y={204}
                text={s === 1 ? 'Lilitkan tali membentuk 2 putaran silang' : 'Bentuk pola atas-bawah pertama pada persilangan'}
              />
            </g>
          );
        if (s === 3 || s === 4)
          return (
            <g>
              <RopeStroke d="M 106 112 C 106 52, 254 52, 254 112 C 254 172, 106 172, 106 112" color="blue" width={12.5} halo={false} />
              <RopeStroke d="M 122 76 C 172 136, 188 136, 238 76" color="red" width={12.5} />
              <RopeStroke d="M 122 148 C 172 88, 188 88, 238 148" color="red" width={12.5} />
              {s === 4 && (
                <RopeStroke d="M 152 60 C 180 112, 180 112, 152 164" color="blue" width={12.5} />
              )}
              <StepNote
                x={180}
                y={204}
                text={s === 3 ? 'Putar ke sisi belakang membentuk lengkungan balik' : 'Anyam bergantian atas-bawah mengelilingi cincin'}
                color="#0F766E"
              />
            </g>
          );
        // Final & Steps 5–6: Woven decorative 3D Turk's Head Woggle Ring
        return (
          <g>
            {/* Outer braided ring base */}
            <RopeStroke d="M 98 112 C 98 44, 262 44, 262 112 C 262 180, 98 180, 98 112" color="natural" width={13.5} halo={false} />
            {/* Inner woven ring */}
            <RopeStroke d="M 124 112 C 124 68, 236 68, 236 112 C 236 156, 124 156, 124 112" color="red" width={12} />
            {/* Alternating basketweave over-under diagonal braids */}
            <RopeStroke d="M 118 76 C 154 110, 166 114, 154 152" color="natural" width={12} />
            <RopeStroke d="M 242 76 C 206 110, 194 114, 206 152" color="natural" width={12} />
            <RopeStroke d="M 148 64 C 176 92, 184 92, 212 64" color="red" width={11.5} />
            <RopeStroke d="M 148 160 C 176 132, 184 132, 212 160" color="red" width={11.5} />
            {!isFinal && (
              <StepNote
                x={180}
                y={208}
                text={s === 5 ? 'Gandakan alur anyaman sejajar (2–3 lapis)' : 'Rapikan tegangan & sembunyikan ujung di dalam'}
                color="#0F766E"
              />
            )}
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 360 225"
      className={className}
      role="img"
      aria-label={`Ilustrasi ${knotId} ${step === 'final' ? 'hasil akhir' : `langkah ${step}`}`}
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="360" height="225" fill="#FCFBF7" />
      {renderContent()}
    </svg>
  );
};
