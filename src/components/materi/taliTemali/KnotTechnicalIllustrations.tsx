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
 * Technical vector illustrations for all 20 scouting knots.
 * - Distinct topology per knot (no duplicate visuals across knots)
 * - Consistent viewBox (320x200) and angle across every step of a knot
 * - Red (#DC2626) & Blue (#2563EB) ropes to clearly separate strands/working ends
 * - Natural brown bamboo (#8C5320-#D4A36A) for hitches on poles/stakes
 * - Crisp white crossing halos to preserve exact OVER / UNDER strand order
 * - Directional arrows illustrating each step's exact rope motion
 */
export const KnotStepIllustration: React.FC<KnotStepIllustrationProps> = ({
  knotId,
  step,
  className = 'w-full h-full',
}) => {
  const prefix = `kn-${knotId}-${step}`;
  const s = step === 'final' ? 99 : step;

  const renderContent = () => {
    switch (knotId) {
      // 1. SIMPUL MATI (Reef Knot)
      case 'simpul-mati':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 32 100 L 136 100" color="red" width={11} halo={false} />
              <RopeStroke d="M 288 100 L 184 100" color="blue" width={11} halo={false} />
              <MotionArrow d="M 118 76 Q 158 64, 190 82" variant="teal" prefix={prefix} />
              <text x="72" y="132" fontSize="10" fontWeight="700" fill="#B91C1C">Ujung Kiri (Merah)</text>
              <text x="190" y="132" fontSize="10" fontWeight="700" fill="#1D4ED8">Ujung Kanan (Biru)</text>
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 288 128 C 228 128, 198 108, 126 66" color="blue" width={11} halo={false} />
              <RopeStroke d="M 32 128 C 92 128, 122 108, 194 66" color="red" width={11} />
              <MotionArrow d="M 164 62 Q 198 76, 174 108" variant="amber" prefix={prefix} />
              <text x="160" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Merah menyilang DI ATAS Biru
              </text>
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 288 134 C 228 134, 194 112, 160 112 C 126 112, 124 88, 92 64" color="blue" width={11} halo={false} />
              <RopeStroke d="M 32 134 C 92 134, 128 112, 160 100 C 188 90, 196 118, 224 64" color="red" width={11} />
              <MotionArrow d="M 218 58 Q 160 32, 108 58" variant="teal" prefix={prefix} />
              <text x="160" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Setengah simpul pertama terbentuk
              </text>
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke d="M 32 142 C 92 142, 126 118, 160 118 C 194 118, 198 92, 128 54" color="red" width={11} halo={false} />
              <RopeStroke d="M 288 142 C 228 142, 194 118, 160 118 C 126 118, 122 92, 192 54" color="blue" width={11} halo={false} />
              {/* Second crossing: red (from right) over blue */}
              <RopeStroke d="M 192 86 C 176 74, 152 62, 128 54" color="red" width={11} />
              <MotionArrow d="M 122 52 Q 108 82, 156 84" variant="amber" prefix={prefix} />
              <text x="160" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Silangkan balik: Kanan (Merah) di atas Kiri (Biru)
              </text>
            </g>
          );
        if (s === 5)
          return (
            <g>
              <RopeStroke d="M 30 78 L 116 78 C 154 78, 154 128, 116 128 L 30 128" color="red" width={11} halo={false} />
              <RopeStroke d="M 290 78 L 204 78 C 166 78, 166 128, 204 128 L 290 128" color="blue" width={11} halo={false} />
              <RopeStroke d="M 126 78 C 154 78, 158 128, 194 128" color="red" width={11} />
              <RopeStroke d="M 194 78 C 166 78, 162 128, 126 128" color="blue" width={11} />
              <MotionArrow d="M 78 58 L 36 58" variant="teal" prefix={prefix} />
              <MotionArrow d="M 242 58 L 284 58" variant="teal" prefix={prefix} />
            </g>
          );
        // Step 6 & Final
        return (
          <g>
            <RopeStroke d="M 26 84 L 116 84 C 148 84, 148 122, 116 122 L 26 122" color="red" width={12} halo={false} />
            <RopeStroke d="M 294 84 L 204 84 C 172 84, 172 122, 204 122 L 294 122" color="blue" width={12} halo={false} />
            <RopeStroke d="M 124 84 C 150 84, 154 122, 188 122" color="red" width={12} />
            <RopeStroke d="M 196 84 C 170 84, 166 122, 132 122" color="blue" width={12} />
            <RopeStroke d="M 112 122 C 132 122, 138 112, 144 103" color="red" width={12} />
            <text x="160" y="168" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Simpul Mati Simetris &amp; Datar (Reef Knot)
            </text>
          </g>
        );

      // 2. SIMPUL HIDUP (Slip Knot)
      case 'simpul-hidup':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 32 104 L 160 104" color="blue" width={11} halo={false} />
              <RopeStroke d="M 160 104 L 288 104" color="red" width={11} halo={false} />
              <MotionArrow d="M 254 88 C 218 46, 158 54, 142 94" variant="teal" prefix={prefix} />
              <text x="86" y="134" fontSize="10" fontWeight="700" fill="#1D4ED8">Bagian Utama</text>
              <text x="200" y="134" fontSize="10" fontWeight="700" fill="#B91C1C">Ujung Kerja</text>
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 32 122 L 154 122 C 204 122, 204 54, 152 54 C 102 54, 102 122, 168 122" color="blue" width={11} halo={false} />
              <RopeStroke d="M 152 122 L 268 122" color="red" width={11} />
              <MotionArrow d="M 244 106 Q 214 82, 186 98" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 32 126 L 146 126 C 194 126, 194 56, 146 56 C 98 56, 98 126, 162 126" color="blue" width={11} halo={false} />
              <RopeStroke d="M 156 126 L 208 126 C 244 126, 244 92, 208 92 L 266 92" color="red" width={11} />
              <MotionArrow d="M 222 80 Q 186 58, 154 84" variant="teal" prefix={prefix} />
              <text x="234" y="148" textAnchor="middle" fontSize="10" fontWeight="700" fill="#B91C1C">Lengkungan (Bight)</text>
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke d="M 32 132 L 140 132 C 180 132, 180 68, 140 68 C 100 68, 100 132, 152 132" color="blue" width={11} halo={false} />
              {/* Bight pulled up through loop */}
              <RopeStroke d="M 148 132 C 134 94, 154 34, 184 38 C 210 42, 192 98, 174 128 L 274 128" color="red" width={11} />
              <RopeStroke d="M 106 102 C 110 124, 128 132, 154 132" color="blue" width={11} />
              <MotionArrow d="M 184 30 L 210 20" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {/* Final Slip Knot */}
            <RopeStroke d="M 28 126 L 142 126" color="blue" width={11} halo={false} />
            {/* Adjustable loop */}
            <RopeStroke d="M 164 114 C 136 52, 196 28, 224 68 C 242 94, 212 122, 172 124" color="red" width={11} halo={false} />
            {/* Collar knot */}
            <RopeStroke d="M 146 104 C 166 100, 174 140, 150 140 C 132 140, 134 110, 160 112" color="blue" width={11} />
            <RopeStroke d="M 168 126 L 292 126" color="red" width={11} />
            <MotionArrow d="M 244 146 L 288 146" variant="red" prefix={prefix} />
            <text x="160" y="176" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Tarik Ujung Merah untuk Melepas Seketika
            </text>
          </g>
        );

      // 3. SIMPUL PANGKAL (Clove Hitch)
      case 'simpul-pangkal':
        if (s === 1)
          return (
            <g>
              <BambooPole x1={160} y1={18} x2={160} y2={182} thickness={34} prefix={prefix} />
              <RopeStroke d="M 52 126 L 236 126" color="red" width={10.5} />
              <MotionArrow d="M 232 114 C 254 90, 212 72, 184 82" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <BambooPole x1={160} y1={18} x2={160} y2={182} thickness={34} prefix={prefix} />
              <RopeStroke d="M 48 134 L 182 118" color="blue" width={10.5} />
              <RopeStroke d="M 140 94 L 244 86" color="red" width={10.5} />
              <MotionArrow d="M 234 74 C 192 52, 126 68, 124 98" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <BambooPole x1={160} y1={18} x2={160} y2={182} thickness={34} prefix={prefix} />
              <RopeStroke d="M 48 136 L 182 124" color="blue" width={10.5} />
              {/* Diagonal cross over */}
              <RopeStroke d="M 136 90 L 186 126" color="red" width={10.5} />
              <RopeStroke d="M 136 72 L 246 72" color="red" width={10.5} />
              <MotionArrow d="M 238 88 C 216 112, 182 112, 168 98" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <BambooPole x1={160} y1={18} x2={160} y2={182} thickness={34} prefix={prefix} />
              <RopeStroke d="M 52 132 L 184 126" color="blue" width={10.5} />
              <RopeStroke d="M 136 80 L 184 74" color="red" width={10.5} />
              {/* Tucking working end under diagonal crossing */}
              <RopeStroke d="M 184 98 L 268 78" color="red" width={10.5} />
              <RopeStroke d="M 136 122 L 186 80" color="red" width={10.5} />
              <MotionArrow d="M 204 94 L 262 72" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 5)
          return (
            <g>
              <BambooPole x1={160} y1={18} x2={160} y2={182} thickness={34} prefix={prefix} />
              <RopeStroke d="M 46 126 L 182 120" color="blue" width={11} />
              <RopeStroke d="M 138 86 L 274 80" color="red" width={11} />
              <RopeStroke d="M 136 118 L 184 82" color="red" width={11} />
              <MotionArrow d="M 92 146 L 44 146" variant="teal" prefix={prefix} />
              <MotionArrow d="M 228 60 L 276 60" variant="teal" prefix={prefix} />
            </g>
          );
        // Step 6 & Final
        return (
          <g>
            <BambooPole x1={160} y1={18} x2={160} y2={182} thickness={34} prefix={prefix} />
            <RopeStroke d="M 42 122 L 182 118" color="blue" width={11.5} />
            <RopeStroke d="M 138 86 L 278 82" color="red" width={11.5} />
            <RopeStroke d="M 136 116 L 184 82" color="red" width={11.5} />
            <text x="160" y="192" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              Silang Diagonal Mengunci Kedua Lilitan (Clove Hitch)
            </text>
          </g>
        );

      // 4. SIMPUL JANGKAR (Cow Hitch)
      case 'simpul-jangkar':
        if (s === 1)
          return (
            <g>
              <BambooPole x1={40} y1={72} x2={280} y2={72} thickness={28} prefix={prefix} />
              <RopeStroke d="M 132 178 L 132 108 C 132 82, 188 82, 188 108 L 188 178" color="red" width={10.5} halo={false} />
              <MotionArrow d="M 160 80 L 160 36" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 132 178 L 132 42 C 132 22, 188 22, 188 42 L 188 178" color="blue" width={10.5} halo={false} />
              <BambooPole x1={40} y1={76} x2={280} y2={76} thickness={28} prefix={prefix} />
              <MotionArrow d="M 160 30 C 206 30, 206 106, 174 114" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <BambooPole x1={40} y1={72} x2={280} y2={72} thickness={28} prefix={prefix} />
              <RopeStroke d="M 134 54 L 134 116 C 134 134, 186 134, 186 116 L 186 54" color="red" width={10.5} />
              <RopeStroke d="M 142 150 L 142 186 M 178 150 L 178 186" color="blue" width={10.5} halo={false} />
              <MotionArrow d="M 160 174 L 160 116" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <BambooPole x1={40} y1={68} x2={280} y2={68} thickness={28} prefix={prefix} />
              <RopeStroke d="M 136 52 L 136 108" color="red" width={10.5} />
              <RopeStroke d="M 184 52 L 184 108" color="red" width={10.5} />
              <RopeStroke d="M 148 92 L 148 182 M 172 92 L 172 182" color="blue" width={10.5} />
              <RopeStroke d="M 126 108 L 194 108" color="red" width={10.5} />
              <MotionArrow d="M 160 132 L 160 176" variant="amber" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <BambooPole x1={38} y1={66} x2={282} y2={66} thickness={28} prefix={prefix} />
            <RopeStroke d="M 138 50 L 138 96" color="red" width={11} />
            <RopeStroke d="M 182 50 L 182 96" color="red" width={11} />
            <RopeStroke d="M 150 96 L 150 172" color="blue" width={11} />
            <RopeStroke d="M 170 96 L 170 172" color="blue" width={11} />
            <RopeStroke d="M 130 96 L 190 96" color="red" width={11} />
            <text x="160" y="190" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              Simpul Jangkar Simetris (Cow Hitch)
            </text>
          </g>
        );

      // 5. SIMPUL ANYAM (Sheet Bend)
      case 'simpul-anyam':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 28 74 L 142 74 C 186 74, 186 130, 142 130 L 28 130" color="blue" width={14} halo={false} />
              <RopeStroke d="M 292 140 L 222 140" color="red" width={8.5} halo={false} />
              <MotionArrow d="M 226 124 Q 186 106, 152 102" variant="teal" prefix={prefix} />
              <text x="86" y="54" fontSize="10" fontWeight="700" fill="#1D4ED8">Tali Besar (Biru)</text>
              <text x="218" y="164" fontSize="10" fontWeight="700" fill="#B91C1C">Tali Kecil (Merah)</text>
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 28 74 L 146 74 C 188 74, 188 130, 146 130 L 28 130" color="blue" width={14} halo={false} />
              <RopeStroke d="M 292 144 L 160 144 C 138 144, 136 118, 146 98" color="red" width={8.5} />
              <RopeStroke d="M 138 130 L 164 130" color="blue" width={14} />
              <MotionArrow d="M 148 92 C 136 52, 198 44, 204 82" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 148 98 C 148 54, 198 54, 198 102 C 198 144, 146 146, 140 120" color="red" width={8.5} halo={false} />
              <RopeStroke d="M 28 74 L 146 74 C 188 74, 188 130, 146 130 L 28 130" color="blue" width={14} />
              <RopeStroke d="M 292 144 L 154 144 C 138 144, 138 118, 146 98" color="red" width={8.5} />
              <MotionArrow d="M 196 116 L 152 104" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 4)
          return (
            <g>
              <RopeStroke d="M 28 74 L 146 74 C 188 74, 188 130, 146 130 L 28 130" color="blue" width={14} halo={false} />
              <RopeStroke d="M 144 60 L 144 146" color="red" width={8.5} />
              <RopeStroke d="M 292 134 L 176 134 C 154 134, 152 106, 160 88" color="red" width={8.5} />
              <RopeStroke d="M 122 102 L 204 102" color="red" width={8.5} />
              <MotionArrow d="M 132 88 L 100 88" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 5)
          return (
            <g>
              <RopeStroke d="M 28 76 L 148 76 C 186 76, 186 128, 148 128 L 76 128" color="blue" width={14} halo={false} />
              <RopeStroke d="M 146 62 L 146 144" color="red" width={8.5} />
              <RopeStroke d="M 292 128 L 166 128 C 154 128, 154 88, 166 88" color="red" width={8.5} />
              <RopeStroke d="M 146 104 L 96 104" color="red" width={8.5} />
              <circle cx="84" cy="128" r="10" fill="none" stroke="#0F766E" strokeWidth="2" strokeDasharray="3 2" />
              <circle cx="96" cy="104" r="10" fill="none" stroke="#0F766E" strokeWidth="2" strokeDasharray="3 2" />
              <text x="160" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
                Kedua ujung bebas di sisi yang sama
              </text>
            </g>
          );
        return (
          <g>
            <RopeStroke d="M 26 82 L 146 82 C 182 82, 182 122, 146 122 L 74 122" color="blue" width={14} halo={false} />
            <RopeStroke d="M 148 66 L 148 138" color="red" width={9} />
            <RopeStroke d="M 294 122 L 168 122 C 156 122, 156 96, 168 96" color="red" width={9} />
            <RopeStroke d="M 152 102 L 96 102" color="red" width={9} />
            <RopeStroke d="M 142 74 L 142 132" color="red" width={9} />
            <text x="160" y="176" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Simpul Anyam Rapat (Sheet Bend)
            </text>
          </g>
        );

      // 6. SIMPUL ANYAM BERGANDA (Double Sheet Bend)
      case 'simpul-anyam-berganda':
        if (s <= 3)
          return (
            <g>
              <RopeStroke d="M 26 76 L 146 76 C 192 76, 192 128, 146 128 L 54 128" color="blue" width={14} halo={false} />
              <RopeStroke d="M 146 62 L 146 142" color="red" width={8.5} />
              <RopeStroke d="M 294 128 L 166 128 C 154 128, 154 92, 168 92" color="red" width={8.5} />
              <MotionArrow d="M 164 60 C 122 36, 118 148, 134 148" variant="amber" prefix={prefix} />
              <text x="160" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Tahap {s}: Buat lilitan pertama mengelilingi lengkungan biru
              </text>
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 26 76 L 152 76 C 196 76, 196 128, 152 128 L 54 128" color="blue" width={14} halo={false} />
              <RopeStroke d="M 154 62 L 154 142" color="red" width={8.5} />
              <RopeStroke d="M 136 62 L 136 142" color="red" width={8.5} />
              <RopeStroke d="M 294 128 L 172 128" color="red" width={8.5} />
              <RopeStroke d="M 160 102 L 94 102" color="red" width={8.5} />
              <MotionArrow d="M 122 102 L 88 102" variant="teal" prefix={prefix} />
              <text x="160" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Tambahkan lilitan kedua sejajar lalu kunci di bawah tali merah
              </text>
            </g>
          );
        return (
          <g>
            <RopeStroke d="M 24 82 L 154 82 C 192 82, 192 122, 154 122 L 64 122" color="blue" width={14} halo={false} />
            <RopeStroke d="M 154 66 L 154 138" color="red" width={8.5} />
            <RopeStroke d="M 138 66 L 138 138" color="red" width={8.5} />
            <RopeStroke d="M 160 102 L 92 102" color="red" width={8.5} />
            <RopeStroke d="M 154 66 L 154 106 M 138 66 L 138 106" color="red" width={8.5} />
            <RopeStroke d="M 296 122 L 174 122" color="red" width={8.5} />
            <text x="160" y="176" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Dua Lilitan Sejajar Rapat (Double Sheet Bend)
            </text>
          </g>
        );

      // 7. SIMPUL TIANG (Bowline)
      case 'simpul-tiang':
        if (s === 1 || s === 2)
          return (
            <g>
              <RopeStroke d="M 142 22 L 142 84 C 142 124, 198 124, 198 84 C 198 48, 142 48, 142 96 L 142 136" color="blue" width={10.5} halo={false} />
              <RopeStroke d="M 142 136 C 142 178, 224 178, 224 134" color="red" width={10.5} />
              <MotionArrow d="M 224 126 Q 210 92, 172 86" variant="teal" prefix={prefix} />
              <text x="230" y="76" fontSize="9.5" fontWeight="700" fill="#1D4ED8">Lubang Kecil</text>
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 142 22 L 142 84 C 142 122, 196 122, 196 84 C 196 50, 142 50, 142 96 L 142 138" color="blue" width={10.5} halo={false} />
              <RopeStroke d="M 142 138 C 142 178, 222 178, 222 132 C 222 104, 174 102, 168 72" color="red" width={10.5} />
              <MotionArrow d="M 168 62 C 166 30, 118 30, 118 62" variant="amber" prefix={prefix} />
              <text x="160" y="192" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">
                Ujung merah naik menembus lubang dari bawah
              </text>
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 142 22 L 142 84 C 142 122, 196 122, 196 84 C 196 50, 142 50, 142 96 L 142 138" color="blue" width={10.5} halo={false} />
              <RopeStroke d="M 168 72 C 168 38, 120 38, 120 56 C 120 72, 164 68, 170 96" color="red" width={10.5} />
              <RopeStroke d="M 142 22 L 142 68" color="blue" width={10.5} />
              <RopeStroke d="M 142 138 C 142 178, 222 178, 222 132 C 222 104, 174 102, 168 72" color="red" width={10.5} />
              <MotionArrow d="M 176 82 L 184 114" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {/* Final Bowline */}
            <RopeStroke d="M 152 18 L 152 72" color="blue" width={11} halo={false} />
            <RopeStroke d="M 146 112 C 110 118, 110 176, 164 176 C 218 176, 218 118, 180 112" color="red" width={11} halo={false} />
            {/* Collar */}
            <RopeStroke d="M 134 72 C 134 108, 190 108, 190 72 C 190 52, 134 52, 134 72" color="blue" width={11} />
            <RopeStroke d="M 164 64 L 164 126" color="red" width={11} />
            <RopeStroke d="M 176 64 L 176 126" color="red" width={11} />
            <RopeStroke d="M 134 86 C 154 96, 178 96, 190 84" color="blue" width={11} />
            <text x="160" y="194" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              Lingkaran Tetap Tidak Menyempit (Bowline)
            </text>
          </g>
        );

      // 8. SIMPUL DELAPAN (Figure Eight Knot)
      case 'simpul-delapan':
        if (s === 1 || s === 2)
          return (
            <g>
              <RopeStroke d="M 40 132 L 156 132 C 206 132, 206 64, 152 64 C 102 64, 118 116, 158 144" color="blue" width={11} halo={false} />
              <RopeStroke d="M 140 120 L 204 152" color="red" width={11} />
              <MotionArrow d="M 206 144 C 244 122, 240 72, 198 76" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 3 || s === 4)
          return (
            <g>
              <RopeStroke d="M 40 122 L 116 122 C 156 122, 156 66, 196 66 C 234 66, 234 128, 194 128 C 166 128, 162 88, 126 88" color="blue" width={11} halo={false} />
              <RopeStroke d="M 126 88 C 102 88, 102 128, 134 128 L 164 128" color="red" width={11} />
              <MotionArrow d="M 148 114 L 122 146" variant="amber" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {/* Completed Figure 8 */}
            <RopeStroke d="M 32 104 L 106 104 C 148 104, 154 58, 194 58 C 232 58, 232 138, 194 138 C 154 138, 148 64, 108 64 C 76 64, 76 138, 112 138 L 156 138" color="blue" width={12} halo={false} />
            <RopeStroke d="M 192 98 L 286 98" color="red" width={12} />
            <RopeStroke d="M 144 96 C 156 76, 174 58, 194 58" color="blue" width={12} />
            <RopeStroke d="M 108 64 C 134 64, 148 92, 160 116" color="red" width={12} />
            <text x="160" y="178" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Bentuk Angka 8 Simetris (Figure Eight Knot)
            </text>
          </g>
        );

      // 9. SIMPUL DELAPAN GANDA (Figure Eight on a Bight)
      case 'simpul-delapan-ganda':
        if (s === 1 || s === 2)
          return (
            <g>
              <RopeStroke d="M 36 86 L 236 86 C 266 86, 266 116, 236 116 L 36 116" color="blue" width={9.5} halo={false} />
              <RopeStroke d="M 176 86 L 236 86 C 266 86, 266 116, 236 116 L 176 116" color="red" width={9.5} halo={false} />
              <MotionArrow d="M 248 74 C 216 32, 134 36, 126 76" variant="teal" prefix={prefix} />
              <text x="160" y="162" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Lipat menjadi lengkungan ganda (bight)
              </text>
            </g>
          );
        if (s === 3 || s === 4)
          return (
            <g>
              <RopeStroke d="M 34 114 L 118 114 C 158 114, 162 62, 198 62 C 232 62, 232 128, 192 128" color="blue" width={9} halo={false} />
              <RopeStroke d="M 34 126 L 118 126 C 166 126, 170 74, 200 74 C 224 74, 224 116, 194 116" color="red" width={9} />
              <MotionArrow d="M 190 122 L 146 92" variant="amber" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {/* Completed Figure 8 on a Bight */}
            <RopeStroke d="M 26 94 L 106 94 M 26 108 L 106 108" color="blue" width={9} halo={false} />
            {/* Fixed loop on right */}
            <RopeStroke d="M 206 84 C 284 56, 284 148, 206 120" color="red" width={10} halo={false} />
            {/* Double 8 body */}
            <RopeStroke d="M 102 90 C 134 52, 176 52, 208 86 M 102 106 C 134 68, 176 68, 208 102" color="blue" width={9} />
            <RopeStroke d="M 102 114 C 134 148, 176 148, 208 114 M 116 74 C 148 108, 168 124, 204 122" color="red" width={9} />
            <text x="160" y="178" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Lingkaran Tetap Ganda (Figure Eight on a Bight)
            </text>
          </g>
        );

      // 10. SIMPUL KEMBAR (Fisherman's Knot)
      case 'simpul-kembar':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 28 84 L 240 84" color="red" width={10} halo={false} />
              <RopeStroke d="M 292 116 L 80 116" color="blue" width={10} halo={false} />
              <MotionArrow d="M 234 72 C 254 96, 232 134, 206 128" variant="amber" prefix={prefix} />
              <MotionArrow d="M 86 128 C 66 104, 88 66, 114 72" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 2 || s === 3)
          return (
            <g>
              <RopeStroke d="M 28 96 L 204 96" color="red" width={10} halo={false} />
              <RopeStroke d="M 292 108 L 80 108" color="blue" width={10} halo={false} />
              {/* Overhand knot of red around blue */}
              <RopeStroke d="M 204 96 C 224 72, 242 132, 212 132 C 194 132, 194 80, 224 84" color="red" width={10} />
              <MotionArrow d="M 86 122 C 66 96, 88 66, 114 72" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 28 100 L 220 100" color="red" width={10} halo={false} />
              <RopeStroke d="M 292 108 L 100 108" color="blue" width={10} halo={false} />
              <RopeStroke d="M 204 82 C 224 76, 228 128, 204 128 C 188 128, 190 86, 214 86" color="red" width={10} />
              <RopeStroke d="M 116 126 C 96 132, 92 80, 116 80 C 132 80, 130 122, 106 122" color="blue" width={10} />
              <MotionArrow d="M 64 78 L 28 78" variant="teal" prefix={prefix} />
              <MotionArrow d="M 256 78 L 292 78" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {/* Completed Fisherman's Knot pulled together */}
            <RopeStroke d="M 24 102 L 136 102" color="red" width={10.5} halo={false} />
            <RopeStroke d="M 296 102 L 184 102" color="blue" width={10.5} halo={false} />
            <RopeStroke d="M 134 80 C 154 80, 154 124, 134 124 C 118 124, 118 80, 134 80" color="blue" width={10.5} />
            <RopeStroke d="M 186 80 C 166 80, 166 124, 186 124 C 202 124, 202 80, 186 80" color="red" width={10.5} />
            <text x="160" y="168" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Dua Simpul Bertemu Rapat (Fisherman&apos;s Knot)
            </text>
          </g>
        );

      // 11. SIMPUL NELAYAN GANDA (Double Fisherman's Knot)
      case 'simpul-nelayan-ganda':
        if (s <= 3)
          return (
            <g>
              <RopeStroke d="M 26 96 L 194 96" color="red" width={9.5} halo={false} />
              <RopeStroke d="M 294 106 L 76 106" color="blue" width={9.5} halo={false} />
              {/* Double wrap X of red around blue */}
              <RopeStroke d="M 194 82 L 222 126 M 222 82 L 194 126" color="red" width={9.5} />
              <MotionArrow d="M 236 96 L 204 96" variant="amber" prefix={prefix} />
              <text x="160" y="166" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Buat 2 lilitan menyilang X pada sisi pertama
              </text>
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 26 100 L 210 100" color="red" width={9.5} halo={false} />
              <RopeStroke d="M 294 104 L 110 104" color="blue" width={9.5} halo={false} />
              <RopeStroke d="M 196 80 L 224 124 M 224 80 L 196 124" color="red" width={9.5} />
              <RopeStroke d="M 96 80 L 124 124 M 124 80 L 96 124" color="blue" width={9.5} />
              <MotionArrow d="M 68 72 L 30 72" variant="teal" prefix={prefix} />
              <MotionArrow d="M 252 72 L 290 72" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <RopeStroke d="M 24 102 L 124 102" color="red" width={10} halo={false} />
            <RopeStroke d="M 296 102 L 196 102" color="blue" width={10} halo={false} />
            <RopeStroke d="M 122 80 L 154 124 M 154 80 L 122 124" color="blue" width={10} />
            <RopeStroke d="M 166 80 L 198 124 M 198 80 L 166 124" color="red" width={10} />
            <text x="160" y="168" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Pola Dua X Simetris (Double Fisherman&apos;s Knot)
            </text>
          </g>
        );

      // 12. SIMPUL TAMBAT (Timber Hitch)
      case 'simpul-tambat':
        if (s === 1 || s === 2)
          return (
            <g>
              <BambooPole x1={124} y1={22} x2={124} y2={178} thickness={36} prefix={prefix} />
              <RopeStroke d="M 142 98 L 288 98" color="blue" width={10} />
              <RopeStroke d="M 104 98 C 86 98, 86 128, 124 128 L 204 128" color="red" width={10} />
              <MotionArrow d="M 204 114 C 218 82, 184 78, 174 110" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 3 || s === 4)
          return (
            <g>
              <BambooPole x1={120} y1={22} x2={120} y2={178} thickness={36} prefix={prefix} />
              <RopeStroke d="M 138 98 L 290 98" color="blue" width={10} />
              <RopeStroke d="M 102 98 C 84 98, 84 126, 120 126 L 194 126" color="red" width={10} />
              {/* 3 twists around itself */}
              <RopeStroke d="M 146 116 L 154 136 M 162 116 L 170 136 M 178 116 L 186 136" color="red" width={9} />
              <MotionArrow d="M 222 80 L 278 80" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <BambooPole x1={116} y1={22} x2={116} y2={178} thickness={38} prefix={prefix} />
            <RopeStroke d="M 136 96 L 292 96" color="blue" width={10.5} />
            <RopeStroke d="M 96 96 C 84 96, 84 122, 136 122" color="red" width={10} />
            <RopeStroke d="M 102 108 L 110 130 M 116 108 L 124 130 M 130 108 L 138 130" color="red" width={9.5} />
            <text x="160" y="192" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              3 Lilitan Mengunci di Batang Kayu (Timber Hitch)
            </text>
          </g>
        );

      // 13. SIMPUL ERAT (Sheepshank)
      case 'simpul-erat':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 26 70 L 222 70 C 246 70, 246 100, 222 100 L 98 100 C 74 100, 74 130, 98 130 L 294 130" color="blue" width={9.5} halo={false} />
              <MotionArrow d="M 60 88 L 90 112" variant="teal" prefix={prefix} />
              <MotionArrow d="M 260 112 L 230 88" variant="amber" prefix={prefix} />
              <text x="160" y="168" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                Lipat membentuk huruf Z (3 jalur sejajar)
              </text>
            </g>
          );
        if (s <= 4)
          return (
            <g>
              <RopeStroke d="M 26 100 L 76 100" color="red" width={9.5} halo={false} />
              <RopeStroke d="M 244 100 L 294 100" color="blue" width={9.5} halo={false} />
              <RopeStroke d="M 86 76 L 234 76 M 86 100 L 234 100 M 86 124 L 234 124" color="blue" width={9} halo={false} />
              {/* Left half hitch collar */}
              <RopeStroke d="M 86 68 C 72 68, 72 132, 86 132" color="red" width={9.5} />
              <MotionArrow d="M 252 72 Q 236 100, 252 128" variant="amber" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <RopeStroke d="M 22 100 L 78 100" color="red" width={10} halo={false} />
            <RopeStroke d="M 242 100 L 298 100" color="blue" width={10} halo={false} />
            <RopeStroke d="M 86 76 L 234 76 M 86 100 L 234 100 M 86 124 L 234 124" color="blue" width={9} halo={false} />
            <RopeStroke d="M 88 68 C 68 68, 68 132, 88 132" color="red" width={10} />
            <RopeStroke d="M 232 68 C 252 68, 252 132, 232 132" color="red" width={10} />
            <text x="160" y="170" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Tiga Jalur Pendek Terkunci (Sheepshank)
            </text>
          </g>
        );

      // 14. SIMPUL UJUNG TALI (Overhand Knot)
      case 'simpul-ujung-tali':
        if (s === 1)
          return (
            <g>
              <RopeStroke d="M 40 100 L 164 100" color="blue" width={11.5} halo={false} />
              <RopeStroke d="M 164 100 L 280 100" color="red" width={11.5} halo={false} />
              <MotionArrow d="M 254 84 C 216 42, 140 44, 126 86" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 2)
          return (
            <g>
              <RopeStroke d="M 40 120 L 160 120 C 204 120, 204 54, 158 54 C 114 54, 114 120, 162 120" color="blue" width={11.5} halo={false} />
              <RopeStroke d="M 142 120 L 246 120" color="red" width={11.5} />
              <MotionArrow d="M 228 106 Q 198 78, 166 90" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 3)
          return (
            <g>
              <RopeStroke d="M 40 116 L 146 116 C 188 116, 188 60, 148 60 C 110 60, 110 116, 150 116" color="blue" width={11.5} halo={false} />
              <RopeStroke d="M 152 94 L 266 94" color="red" width={11.5} />
              <RopeStroke d="M 118 92 C 122 112, 136 116, 156 116" color="blue" width={11.5} />
              <MotionArrow d="M 220 76 L 274 76" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <RopeStroke d="M 32 104 L 136 104" color="blue" width={12} halo={false} />
            <RopeStroke d="M 184 104 L 288 104" color="red" width={12} halo={false} />
            <RopeStroke d="M 134 80 C 178 68, 194 126, 152 126 C 122 126, 122 80, 162 82" color="red" width={12} />
            <RopeStroke d="M 132 104 C 148 104, 154 90, 168 88" color="blue" width={12} />
            <text x="160" y="168" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Penahan Sederhana (Overhand Knot)
            </text>
          </g>
        );

      // 15. SIMPUL KURSI (Bowline on a Bight)
      case 'simpul-kursi':
        if (s <= 3)
          return (
            <g>
              <RopeStroke d="M 152 18 L 152 72 M 166 18 L 166 72" color="blue" width={8.5} halo={false} />
              <RopeStroke d="M 132 76 C 132 108, 188 108, 188 76 C 188 52, 132 52, 132 76" color="blue" width={8.5} />
              <RopeStroke d="M 142 102 C 110 124, 118 168, 160 168 C 202 168, 210 124, 178 102" color="red" width={9} />
              <MotionArrow d="M 160 88 C 218 88, 224 150, 184 166" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <RopeStroke d="M 152 18 L 152 72 M 166 18 L 166 72" color="blue" width={8.5} halo={false} />
              {/* Twin loops */}
              <RopeStroke d="M 142 98 C 82 108, 82 174, 142 164" color="red" width={9.5} halo={false} />
              <RopeStroke d="M 178 98 C 238 108, 238 174, 178 164" color="red" width={9.5} halo={false} />
              {/* Collar pulled up */}
              <RopeStroke d="M 126 78 C 148 96, 172 96, 194 78" color="blue" width={10} />
              <MotionArrow d="M 160 132 L 160 64" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <RopeStroke d="M 152 18 L 152 68 M 168 18 L 168 68" color="blue" width={9} halo={false} />
            {/* Twin fixed loops */}
            <RopeStroke d="M 146 96 C 68 96, 68 172, 146 164 C 156 162, 156 112, 152 96" color="red" width={9.5} halo={false} />
            <RopeStroke d="M 174 96 C 252 96, 252 172, 174 164 C 164 162, 164 112, 168 96" color="red" width={9.5} halo={false} />
            {/* Locking collar */}
            <RopeStroke d="M 134 72 L 186 72 M 138 86 L 182 86" color="blue" width={10} />
            <text x="160" y="192" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              Dua Lingkaran Tetap Seimbang (Bowline on a Bight)
            </text>
          </g>
        );

      // 16. SIMPUL PENGATUR TENDA (Taut-Line Hitch)
      case 'simpul-pengatur-tenda':
        if (s <= 3)
          return (
            <g>
              <BambooPole x1={264} y1={42} x2={244} y2={168} thickness={18} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 28 76 L 254 114 C 266 120, 256 138, 240 130 L 150 100" color="blue" width={9.5} halo={false} />
              {/* 2 inner coils */}
              <RopeStroke d="M 176 88 L 166 112 M 192 92 L 182 116" color="red" width={9} />
              <MotionArrow d="M 164 82 Q 134 62, 114 82" variant="amber" prefix={prefix} />
            </g>
          );
        if (s === 4 || s === 5)
          return (
            <g>
              <BambooPole x1={264} y1={42} x2={244} y2={168} thickness={18} prefix={prefix} nodes={[]} />
              <RopeStroke d="M 28 76 L 254 114 C 266 120, 256 138, 240 130 L 156 102" color="blue" width={9.5} halo={false} />
              <RopeStroke d="M 178 88 L 168 112 M 192 92 L 182 116" color="red" width={9} />
              {/* Outer locking half hitch */}
              <RopeStroke d="M 142 78 L 132 102" color="red" width={9} />
              <MotionArrow d="M 118 66 L 168 78" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <BambooPole x1={268} y1={42} x2={248} y2={168} thickness={18} prefix={prefix} nodes={[]} />
            <RopeStroke d="M 26 78 L 258 114 C 270 120, 260 138, 244 130 L 160 104" color="blue" width={9.5} halo={false} />
            <RopeStroke d="M 182 90 L 172 114 M 196 94 L 186 118 M 148 80 L 138 104" color="red" width={9} />
            <MotionArrow d="M 120 62 L 184 78" variant="teal" prefix={prefix} />
            <text x="148" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              2 Lilitan Dalam + 1 Kunci Luar (Taut-Line Hitch)
            </text>
          </g>
        );

      // 17. SIMPUL PRUSIK (Prusik Knot)
      case 'simpul-prusik':
        if (s <= 2)
          return (
            <g>
              <RopeStroke d="M 24 72 L 296 72" color="blue" width={14} halo={false} />
              <RopeStroke d="M 134 56 L 134 110 M 186 56 L 186 110" color="red" width={8} />
              <RopeStroke d="M 134 110 L 186 110" color="red" width={8} />
              <RopeStroke d="M 146 110 L 146 168 C 146 180, 174 180, 174 168 L 174 110" color="red" width={8} />
              <MotionArrow d="M 160 148 C 218 130, 218 46, 178 48" variant="amber" prefix={prefix} />
            </g>
          );
        if (s <= 4)
          return (
            <g>
              <RopeStroke d="M 24 72 L 296 72" color="blue" width={14} halo={false} />
              {[124, 138, 182, 196].map((x) => (
                <RopeStroke key={x} d={`M ${x} 54 L ${x} 92`} color="red" width={7.5} />
              ))}
              <RopeStroke d="M 122 92 L 198 92" color="red" width={8} />
              <RopeStroke d="M 148 92 L 148 164 C 148 176, 172 176, 172 164 L 172 92" color="red" width={8} />
              <MotionArrow d="M 160 132 L 160 166" variant="teal" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {/* Final 3-wrap Prusik (6 parallel bars + bridge) */}
            <RopeStroke d="M 22 72 L 298 72" color="blue" width={14} halo={false} />
            {[114, 126, 138, 182, 194, 206].map((x) => (
              <RopeStroke key={x} d={`M ${x} 54 L ${x} 92`} color="red" width={7.5} />
            ))}
            <RopeStroke d="M 110 92 L 210 92" color="red" width={8} />
            <RopeStroke d="M 150 92 L 150 156 C 150 168, 170 168, 170 156 L 170 92" color="red" width={8} />
            <text x="160" y="190" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              3 Lilitan Simetris Mengunci Gesek (Prusik Knot)
            </text>
          </g>
        );

      // 18. SIMPUL DUA SETENGAH LILIT (Two Half Hitches)
      case 'simpul-dua-setengah-lilit':
        if (s === 1 || s === 2)
          return (
            <g>
              <BambooPole x1={82} y1={24} x2={82} y2={176} thickness={32} prefix={prefix} />
              <RopeStroke d="M 64 90 C 48 90, 48 118, 82 118 L 288 118" color="blue" width={10} />
              <RopeStroke d="M 100 90 L 172 90 C 194 90, 194 134, 168 134" color="red" width={10} />
              <MotionArrow d="M 176 144 Q 204 120, 186 92" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 3 || s === 4)
          return (
            <g>
              <BambooPole x1={82} y1={24} x2={82} y2={176} thickness={32} prefix={prefix} />
              <RopeStroke d="M 64 96 C 48 96, 48 118, 82 118 L 290 118" color="blue" width={10} />
              <RopeStroke d="M 148 96 L 148 136" color="red" width={10} />
              <RopeStroke d="M 150 98 L 204 98 C 222 98, 222 136, 196 136" color="red" width={10} />
              <MotionArrow d="M 206 146 Q 230 120, 212 96" variant="amber" prefix={prefix} />
            </g>
          );
        return (
          <g>
            <BambooPole x1={82} y1={24} x2={82} y2={176} thickness={32} prefix={prefix} />
            <RopeStroke d="M 64 98 C 48 98, 48 118, 82 118 L 292 118" color="blue" width={10.5} />
            <RopeStroke d="M 146 94 L 146 136 M 176 94 L 176 136" color="red" width={10} />
            <RopeStroke d="M 140 100 L 184 100" color="red" width={9.5} />
            <RopeStroke d="M 176 134 L 222 152" color="red" width={9.5} />
            <text x="176" y="182" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F766E">
              Dua Setengah Lilit Searah (Two Half Hitches)
            </text>
          </g>
        );

      // 19. SIMPUL RANTAI (Chain Sinnet)
      case 'simpul-rantai':
        if (s === 1 || s === 2)
          return (
            <g>
              <RopeStroke d="M 32 104 L 96 104 C 134 104, 134 68, 96 68 C 72 68, 72 132, 108 132" color="red" width={9.5} halo={false} />
              <RopeStroke d="M 108 132 L 154 96 C 186 72, 206 122, 166 122 L 284 122" color="blue" width={9.5} />
              <MotionArrow d="M 188 86 L 234 86" variant="teal" prefix={prefix} />
            </g>
          );
        if (s === 3 || s === 4)
          return (
            <g>
              {[58, 102, 146, 190].map((x, idx) => (
                <RopeStroke
                  key={x}
                  d={`M ${x} 82 C ${x + 34} 68, ${x + 34} 132, ${x} 118 C ${x - 16} 110, ${x - 16} 90, ${x} 82`}
                  color={idx % 2 === 0 ? 'red' : 'blue'}
                  width={9}
                />
              ))}
              <RopeStroke d="M 222 100 L 292 100" color="blue" width={9} />
              <MotionArrow d="M 244 80 L 284 80" variant="amber" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {[46, 86, 126, 166, 206, 246].map((x, idx) => (
              <RopeStroke
                key={x}
                d={`M ${x} 82 C ${x + 32} 70, ${x + 32} 130, ${x} 118 C ${x - 14} 110, ${x - 14} 90, ${x} 82`}
                color={idx % 2 === 0 ? 'red' : 'blue'}
                width={9}
              />
            ))}
            <RopeStroke d="M 262 100 L 298 100" color="red" width={9} />
            <text x="160" y="168" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Rangkaian Mata Rantai Rapi (Chain Sinnet)
            </text>
          </g>
        );

      // 20. SIMPUL TURKI (Turk's Head Knot)
      case 'simpul-turki':
        if (s <= 2)
          return (
            <g>
              <ellipse cx="160" cy="100" rx="68" ry="52" fill="none" stroke="#CBD5E1" strokeWidth="10" strokeDasharray="5 4" />
              <RopeStroke d="M 96 76 C 122 46, 198 46, 224 124" color="red" width={9.5} halo={false} />
              <RopeStroke d="M 96 124 C 122 154, 198 154, 224 76" color="blue" width={9.5} />
              <MotionArrow d="M 226 66 C 254 90, 248 134, 212 146" variant="teal" prefix={prefix} />
            </g>
          );
        if (s <= 4)
          return (
            <g>
              {/* 3-bight weave ring in progress */}
              <RopeStroke d="M 160 40 C 218 40, 228 118, 184 148 C 140 174, 88 128, 108 78" color="red" width={9.5} halo={false} />
              <RopeStroke d="M 108 78 C 128 32, 206 54, 212 108 C 218 154, 134 166, 102 122" color="blue" width={9.5} />
              <RopeStroke d="M 102 122 C 84 88, 124 40, 160 40" color="red" width={9.5} />
              <MotionArrow d="M 160 32 L 198 42" variant="amber" prefix={prefix} />
            </g>
          );
        return (
          <g>
            {/* Completed Turk's Head Woggle Ring */}
            <circle cx="160" cy="96" r="56" fill="none" stroke="#064E3B" strokeWidth="26" />
            <circle cx="160" cy="96" r="56" fill="none" stroke="#F8FAFC" strokeWidth="14" />
            {[0, 60, 120, 180, 240, 300].map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const rad2 = ((deg + 52) * Math.PI) / 180;
              const x1 = 160 + Math.cos(rad) * 48;
              const y1 = 96 + Math.sin(rad) * 48;
              const x2 = 160 + Math.cos(rad2) * 64;
              const y2 = 96 + Math.sin(rad2) * 64;
              return (
                <RopeStroke
                  key={deg}
                  d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${(160 + Math.cos(rad + 0.45) * 68).toFixed(1)} ${(96 + Math.sin(rad + 0.45) * 68).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                  color={idx % 2 === 0 ? 'red' : 'blue'}
                  width={8.5}
                />
              );
            })}
            <text x="160" y="184" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F766E">
              Cincin Anyaman Over–Under (Turk&apos;s Head Knot)
            </text>
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 320 200"
      className={className}
      role="img"
      aria-label={`Diagram teknis ${knotId} langkah ${step}`}
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="320" height="200" fill="#F8FAFC" />
      <rect width="320" height="200" fill={`url(#${prefix}-grid)`} opacity={0.55} />
      {renderContent()}
    </svg>
  );
};
