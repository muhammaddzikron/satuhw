import React from 'react';
import {
  LashingId,
  LashingStageItem,
  PioneeringId,
} from '../../../data/taliTemali/types';
import {
  BambooPole,
  MotionArrow,
  RopeStroke,
  TechnicalSvgDefs,
} from './RopeSvgPrimitives';

interface LashingStageIllustrationProps {
  lashingId: LashingId;
  stage: LashingStageItem['stageKey'];
  className?: string;
}

/**
 * Technical 6-stage vector diagrams for all 6 pioneering lashings:
 * - awal, pembuka, wrapping, frapping, penutup, hasil
 * - Red rope = wrapping / main turns
 * - Blue rope = opening/closing hitch or frapping tension wraps for instant visual clarity
 * - Natural brown bamboo poles with joints/nodes
 */
const StageNote: React.FC<{
  x: number;
  y: number;
  text: string;
  color?: string;
  anchor?: 'start' | 'middle' | 'end';
  size?: number;
}> = ({ x, y, text, color = '#475569', anchor = 'middle', size = 9.8 }) => (
  <text
    x={x}
    y={y}
    textAnchor={anchor}
    fontSize={size}
    fontWeight="700"
    fill={color}
    stroke="#FCFBF7"
    strokeWidth={3.6}
    paintOrder="stroke"
    strokeLinejoin="round"
  >
    {text}
  </text>
);

export const LashingStageIllustration: React.FC<LashingStageIllustrationProps> = ({
  lashingId,
  stage,
  className = 'w-full h-full',
}) => {
  const prefix = `ls-${lashingId}-${stage}`;

  const renderContent = () => {
    switch (lashingId) {
      // =========================================================================
      // A. IKATAN PALANG (Square Lashing — 90° crossing)
      // =========================================================================
      case 'ikatan-palang': {
        const showOpening = stage !== 'awal';
        const showWrapping =
          stage === 'wrapping' ||
          stage === 'frapping' ||
          stage === 'penutup' ||
          stage === 'hasil';
        const showFrapping =
          stage === 'frapping' || stage === 'penutup' || stage === 'hasil';
        const showClosing = stage === 'penutup' || stage === 'hasil';

        return (
          <g>
            {/* Vertical upright bamboo */}
            <BambooPole x1={160} y1={16} x2={160} y2={180} thickness={24} prefix={prefix} nodes={[0.2, 0.84]} />
            {/* Horizontal crossbar bamboo in front */}
            <BambooPole x1={34} y1={96} x2={286} y2={96} thickness={24} prefix={prefix} nodes={[0.18, 0.82]} />

            {/* Stage 1: 90 deg indicator */}
            {stage === 'awal' && (
              <g>
                <path d="M 174 82 L 188 82 L 188 96" fill="none" stroke="#0F766E" strokeWidth={2.4} />
                <StageNote x={200} y={78} text="90°" color="#0F766E" anchor="start" size={11} />
                <StageNote x={160} y={201} text="Tongkat datar di depan tongkat tegak" />
              </g>
            )}

            {/* Opening Clove Hitch below crossbar */}
            {showOpening && (
              <g>
                <RopeStroke d="M 144 123 L 176 132" color="blue" width={7.2} halo={false} />
                <RopeStroke d="M 144 135 L 176 124" color="blue" width={7.2} halo />
                {stage === 'pembuka' && (
                  <>
                    <MotionArrow d="M 192 130 Q 218 118, 214 104" variant="teal" prefix={prefix} />
                    <StageNote x={198} y={148} text="Simpul Pangkal" color="#1D4ED8" anchor="start" />
                    <StageNote x={198} y={161} text="di bawah palang" color="#475569" anchor="start" size={9.2} />
                  </>
                )}
              </g>
            )}

            {/* Main Wrapping (3–4 parallel turns around crossing) */}
            {showWrapping && (
              <g>
                {/* Top & bottom diagonal connecting wraps behind vertical pole */}
                <RopeStroke d="M 142 80 Q 160 69, 178 80" color="red" width={6.4} halo={false} />
                <RopeStroke d="M 134 80 Q 160 63, 186 80" color="red" width={6.4} halo={false} />
                <RopeStroke d="M 142 112 Q 160 122, 178 112" color="red" width={6.4} halo={false} />
                {/* Left vertical wraps over crossbar */}
                <RopeStroke d="M 134 80 C 132 96, 132 103, 134 112" color="red" width={6.8} halo />
                <RopeStroke d="M 142 80 C 140 96, 140 103, 142 112" color="red" width={6.8} halo />
                {/* Right vertical wraps over crossbar */}
                <RopeStroke d="M 178 80 C 180 96, 180 103, 178 112" color="red" width={6.8} halo />
                <RopeStroke d="M 186 80 C 188 96, 188 103, 186 112" color="red" width={6.8} halo />
                {stage === 'wrapping' && (
                  <>
                    <MotionArrow d="M 116 74 Q 110 96, 120 120" variant="amber" prefix={prefix} />
                    <MotionArrow d="M 204 120 Q 210 96, 200 74" variant="amber" prefix={prefix} />
                    <StageNote x={160} y={201} text="3–4x Wrapping sejajar di sekitar pertemuan" color="#B91C1C" />
                  </>
                )}
              </g>
            )}

            {/* Frapping turns between the two poles */}
            {showFrapping && (
              <g>
                <RopeStroke d="M 131 91 Q 160 99, 189 91" color="blue" width={6.8} halo />
                <RopeStroke d="M 131 100 Q 160 108, 189 100" color="blue" width={6.8} halo />
                {stage === 'frapping' && (
                  <>
                    <MotionArrow d="M 204 96 L 242 96" variant="red" prefix={prefix} />
                    <StageNote x={160} y={201} text="Frapping 2–3x — tarik sangat kencang" color="#1D4ED8" />
                  </>
                )}
              </g>
            )}

            {/* Closing Clove Hitch on horizontal crossbar */}
            {showClosing && (
              <g>
                <RopeStroke d="M 206 82 L 217 110" color="blue" width={6.8} halo={false} />
                <RopeStroke d="M 219 82 L 206 110" color="blue" width={6.8} halo />
                {stage === 'penutup' && (
                  <StageNote x={160} y={201} text="Kunci dengan Simpul Pangkal penutup" color="#1D4ED8" />
                )}
              </g>
            )}
          </g>
        );
      }

      // =========================================================================
      // B. IKATAN SILANG (Diagonal Lashing — X crossing)
      // =========================================================================
      case 'ikatan-silang': {
        const showOpening = stage !== 'awal';
        const showWrapping =
          stage === 'wrapping' ||
          stage === 'frapping' ||
          stage === 'penutup' ||
          stage === 'hasil';
        const showFrapping =
          stage === 'frapping' || stage === 'penutup' || stage === 'hasil';
        const showClosing = stage === 'penutup' || stage === 'hasil';

        return (
          <g>
            <BambooPole x1={58} y1={24} x2={262} y2={174} thickness={23} prefix={prefix} nodes={[0.22, 0.8]} />
            <BambooPole x1={262} y1={24} x2={58} y2={174} thickness={23} prefix={prefix} nodes={[0.22, 0.8]} />

            {stage === 'awal' && (
              <g>
                <circle cx={160} cy={99} r={25} fill="none" stroke="#0F766E" strokeWidth={2.2} strokeDasharray="5 3" />
                <StageNote x={160} y={201} text="Dua tongkat bersilangan membentuk huruf X" />
              </g>
            )}

            {/* Opening Timber Hitch around obtuse angle */}
            {showOpening && (
              <g>
                <RopeStroke d="M 130 99 C 130 74, 190 74, 190 99 C 190 123, 130 123, 130 99" color="blue" width={7} halo />
                {stage === 'pembuka' && (
                  <>
                    <MotionArrow d="M 122 64 Q 160 48, 198 64" variant="teal" prefix={prefix} />
                    <StageNote x={160} y={201} text="Simpul Tambat merangkul kedua batang" color="#1D4ED8" />
                  </>
                )}
              </g>
            )}

            {/* Wrapping in 2 diagonal axes (X pattern) */}
            {showWrapping && (
              <g>
                {/* Axis 1 (vertical-ish wraps across top & bottom V) */}
                <RopeStroke d="M 147 73 L 147 125" color="red" width={6.4} halo />
                <RopeStroke d="M 155 71 L 155 127" color="red" width={6.4} halo />
                <RopeStroke d="M 164 71 L 164 127" color="red" width={6.4} halo />
                <RopeStroke d="M 173 73 L 173 125" color="red" width={6.4} halo />
                {/* Axis 2 (horizontal wraps across left & right V) */}
                <RopeStroke d="M 132 88 L 188 88" color="red" width={6.4} halo />
                <RopeStroke d="M 130 97 L 190 97" color="red" width={6.4} halo />
                <RopeStroke d="M 132 106 L 188 106" color="red" width={6.4} halo />
                {stage === 'wrapping' && (
                  <>
                    <MotionArrow d="M 160 52 L 160 69" variant="amber" prefix={prefix} />
                    <MotionArrow d="M 106 98 L 126 98" variant="amber" prefix={prefix} />
                    <StageNote x={160} y={201} text="Wrapping 3–4x pada sumbu 1 lalu sumbu 2" color="#B91C1C" />
                  </>
                )}
              </g>
            )}

            {/* Frapping circularly between poles — real 3D twisted rope collar */}
            {showFrapping && (
              <g>
                <RopeStroke
                  d="M 128 99 C 128 76, 192 76, 192 99 C 192 122, 128 122, 128 99"
                  color="blue"
                  width={6.8}
                  halo
                />
                {stage === 'frapping' && (
                  <StageNote x={160} y={201} text="Frapping 2–3x melingkar di sela kedua batang" color="#1D4ED8" />
                )}
              </g>
            )}

            {/* Closing Clove Hitch on upper-right pole */}
            {showClosing && (
              <g>
                <RopeStroke d="M 197 56 L 216 77" color="blue" width={6.6} halo={false} />
                <RopeStroke d="M 212 49 L 201 80" color="blue" width={6.6} halo />
                {stage === 'penutup' && (
                  <StageNote x={160} y={201} text="Kunci ujung tali dengan Simpul Pangkal" color="#1D4ED8" />
                )}
              </g>
            )}
          </g>
        );
      }

      // =========================================================================
      // C. IKATAN CANGGAH (Shear Lashing — 2 parallel poles opened into A-frame)
      // =========================================================================
      case 'ikatan-canggah': {
        const opened = stage === 'hasil';
        const showOpening = stage !== 'awal';
        const showWrapping =
          stage === 'wrapping' ||
          stage === 'frapping' ||
          stage === 'penutup' ||
          stage === 'hasil';
        const showFrapping =
          stage === 'frapping' || stage === 'penutup' || stage === 'hasil';
        const showClosing = stage === 'penutup' || stage === 'hasil';

        if (opened) {
          return (
            <g>
              {/* Opened A-frame shear legs */}
              <BambooPole x1={182} y1={20} x2={68} y2={192} thickness={22} prefix={prefix} nodes={[0.35, 0.72]} />
              <BambooPole x1={138} y1={20} x2={252} y2={192} thickness={22} prefix={prefix} nodes={[0.35, 0.72]} />
              {/* Tight shear wrap + frapping at pivot */}
              <RopeStroke d="M 134 50 L 186 50" color="red" width={6.8} halo />
              <RopeStroke d="M 132 59 L 188 59" color="red" width={6.8} halo />
              <RopeStroke d="M 132 68 L 188 68" color="red" width={6.8} halo />
              <RopeStroke d="M 134 77 L 186 77" color="red" width={6.8} halo />
              <RopeStroke d="M 160 42 L 160 85" color="blue" width={7} halo />
              {/* Closing clove hitch */}
              <RopeStroke d="M 176 88 L 196 96" color="blue" width={6.4} halo />
              <MotionArrow d="M 102 152 L 74 152" variant="teal" prefix={prefix} />
              <MotionArrow d="M 218 152 L 246 152" variant="teal" prefix={prefix} />
            </g>
          );
        }

        return (
          <g>
            {/* Two parallel bamboo poles */}
            <BambooPole x1={136} y1={16} x2={136} y2={180} thickness={23} prefix={prefix} nodes={[0.25, 0.78]} />
            <BambooPole x1={184} y1={16} x2={184} y2={180} thickness={23} prefix={prefix} nodes={[0.25, 0.78]} />

            {stage === 'awal' && (
              <StageNote x={160} y={201} text="Dua tongkat sejajar berdampingan dengan sedikit celah" />
            )}

            {showOpening && (
              <g>
                <RopeStroke d="M 121 50 L 151 59" color="blue" width={6.6} halo={false} />
                <RopeStroke d="M 121 61 L 151 50" color="blue" width={6.6} halo />
                {stage === 'pembuka' && (
                  <StageNote x={206} y={60} text="Simpul Pangkal" color="#1D4ED8" anchor="start" />
                )}
              </g>
            )}

            {showWrapping && (
              <g>
                {[72, 82, 92, 102, 112, 122].map((y) => (
                  <RopeStroke key={y} d={`M 119 ${y} L 201 ${y}`} color="red" width={6.4} halo />
                ))}
                {stage === 'wrapping' && (
                  <>
                    <MotionArrow d="M 106 78 L 106 122" variant="amber" prefix={prefix} />
                    <StageNote x={160} y={201} text="6–8 lilitan merangkul kedua batang (tidak terlalu cekat)" color="#B91C1C" />
                  </>
                )}
              </g>
            )}

            {showFrapping && (
              <g>
                <RopeStroke d="M 157 66 L 157 128" color="blue" width={6.6} halo />
                <RopeStroke d="M 163 66 L 163 128" color="blue" width={6.6} halo />
                {stage === 'frapping' && (
                  <StageNote x={160} y={201} text="Frapping di celah tengah di antara kedua batang" color="#1D4ED8" />
                )}
              </g>
            )}

            {showClosing && (
              <g>
                <RopeStroke d="M 169 136 L 199 145" color="blue" width={6.6} halo={false} />
                <RopeStroke d="M 169 147 L 199 136" color="blue" width={6.6} halo />
                {stage === 'penutup' && (
                  <StageNote x={160} y={201} text="Kunci dengan Simpul Pangkal penutup" color="#1D4ED8" />
                )}
              </g>
            )}
          </g>
        );
      }

      // =========================================================================
      // D. IKATAN KAKI TIGA (Tripod / Figure-of-Eight Lashing — 3 poles)
      // =========================================================================
      case 'ikatan-kaki-tiga': {
        const opened = stage === 'hasil';
        const showOpening = stage !== 'awal';
        const showWrapping =
          stage === 'wrapping' ||
          stage === 'frapping' ||
          stage === 'penutup' ||
          stage === 'hasil';
        const showFrapping =
          stage === 'frapping' || stage === 'penutup' || stage === 'hasil';
        const showClosing = stage === 'penutup' || stage === 'hasil';

        if (opened) {
          return (
            <g>
              {/* Back center tripod leg */}
              <BambooPole x1={160} y1={20} x2={178} y2={176} thickness={17} prefix={prefix} nodes={[0.45]} />
              {/* Left tripod leg */}
              <BambooPole x1={174} y1={20} x2={64} y2={192} thickness={21} prefix={prefix} nodes={[0.4, 0.78]} />
              {/* Right tripod leg */}
              <BambooPole x1={146} y1={20} x2={256} y2={192} thickness={21} prefix={prefix} nodes={[0.4, 0.78]} />
              {/* Figure-8 apex binding */}
              <RopeStroke d="M 134 50 L 186 50" color="red" width={6.6} halo />
              <RopeStroke d="M 132 59 L 188 59" color="red" width={6.6} halo />
              <RopeStroke d="M 134 68 L 186 68" color="red" width={6.6} halo />
              <RopeStroke d="M 151 44 L 151 75" color="blue" width={6.2} halo />
              <RopeStroke d="M 169 44 L 169 75" color="blue" width={6.2} halo />
              {/* Ground triangle guide */}
              <path d="M 64 192 L 178 176 L 256 192 Z" fill="none" stroke="#0F766E" strokeWidth={1.8} strokeDasharray="5 3" />
            </g>
          );
        }

        return (
          <g>
            {/* Three parallel poles */}
            <BambooPole x1={114} y1={16} x2={114} y2={180} thickness={22} prefix={prefix} nodes={[0.25, 0.8]} />
            <BambooPole x1={160} y1={16} x2={160} y2={180} thickness={22} prefix={prefix} nodes={[0.25, 0.8]} />
            <BambooPole x1={206} y1={16} x2={206} y2={180} thickness={22} prefix={prefix} nodes={[0.25, 0.8]} />

            {stage === 'awal' && (
              <StageNote x={160} y={201} text="Tiga tongkat sejajar (tongkat tengah dibalik ujungnya)" />
            )}

            {showOpening && (
              <g>
                <RopeStroke d="M 99 50 L 129 59" color="blue" width={6.4} halo={false} />
                <RopeStroke d="M 99 61 L 129 50" color="blue" width={6.4} halo />
                {stage === 'pembuka' && (
                  <StageNote x={226} y={60} text="Simpul Pangkal" color="#1D4ED8" anchor="start" />
                )}
              </g>
            )}

            {/* Figure-of-8 weaving over-under across 3 poles */}
            {showWrapping && (
              <g>
                {[74, 87, 100, 113].map((y) => (
                  <g key={y}>
                    <RopeStroke d={`M 148 ${y + 4} Q 160 ${y + 10}, 172 ${y + 4}`} color="red" width={6.2} halo={false} />
                    <RopeStroke d={`M 99 ${y} Q 137 ${y - 6}, 150 ${y + 3}`} color="red" width={6.2} halo />
                    <RopeStroke d={`M 170 ${y + 3} Q 194 ${y - 6}, 221 ${y}`} color="red" width={6.2} halo />
                  </g>
                ))}
                {stage === 'wrapping' && (
                  <>
                    <MotionArrow d="M 94 64 Q 160 54, 226 64" variant="amber" prefix={prefix} />
                    <StageNote x={160} y={201} text="Anyaman angka 8 (atas-bawah-atas) 5–7 kali" color="#B91C1C" />
                  </>
                )}
              </g>
            )}

            {/* Frapping in both gaps (between pole 1-2 and pole 2-3) */}
            {showFrapping && (
              <g>
                <RopeStroke d="M 135 66 L 135 124" color="blue" width={6.2} halo />
                <RopeStroke d="M 141 66 L 141 124" color="blue" width={6.2} halo />
                <RopeStroke d="M 179 66 L 179 124" color="blue" width={6.2} halo />
                <RopeStroke d="M 185 66 L 185 124" color="blue" width={6.2} halo />
                {stage === 'frapping' && (
                  <StageNote x={160} y={201} text="Frapping pada kedua celah di antara 3 tongkat" color="#1D4ED8" />
                )}
              </g>
            )}

            {showClosing && (
              <g>
                <RopeStroke d="M 191 134 L 221 143" color="blue" width={6.4} halo={false} />
                <RopeStroke d="M 191 145 L 221 134" color="blue" width={6.4} halo />
                {stage === 'penutup' && (
                  <StageNote x={160} y={201} text="Kunci ujung tali dengan Simpul Pangkal" color="#1D4ED8" />
                )}
              </g>
            )}
          </g>
        );
      }

      // =========================================================================
      // E. IKATAN SAMBUNG TONGKAT (Round Lashing — 2 overlapping poles, NO frapping)
      // =========================================================================
      case 'ikatan-sambung-tongkat': {
        const showOpening = stage !== 'awal';
        const showWrapping =
          stage === 'wrapping' ||
          stage === 'frapping' ||
          stage === 'penutup' ||
          stage === 'hasil';
        const showSecondBand = stage === 'frapping' || stage === 'penutup' || stage === 'hasil';
        const showClosing = stage === 'penutup' || stage === 'hasil';

        return (
          <g>
            {/* Pole 1 (left extending to right overlap) */}
            <BambooPole x1={16} y1={86} x2={230} y2={86} thickness={22} prefix={prefix} nodes={[0.25, 0.72]} />
            {/* Pole 2 (right extending to left overlap) */}
            <BambooPole x1={90} y1={110} x2={304} y2={110} thickness={22} prefix={prefix} nodes={[0.28, 0.76]} />

            {stage === 'awal' && (
              <g>
                <line x1={90} y1={138} x2={230} y2={138} stroke="#0F766E" strokeWidth={2.2} />
                <line x1={90} y1={131} x2={90} y2={145} stroke="#0F766E" strokeWidth={2.2} />
                <line x1={230} y1={131} x2={230} y2={145} stroke="#0F766E" strokeWidth={2.2} />
                <StageNote x={160} y={162} text="Tumpang tindih (overlap) 30–50 cm" color="#0F766E" />
              </g>
            )}

            {showOpening && (
              <g>
                <RopeStroke d="M 100 72 L 109 100" color="blue" width={6.2} halo={false} />
                <RopeStroke d="M 111 72 L 100 100" color="blue" width={6.2} halo />
                {stage === 'pembuka' && (
                  <StageNote x={160} y={162} text="Simpul Pangkal di ujung area sambungan" color="#1D4ED8" />
                )}
              </g>
            )}

            {showWrapping && (
              <g>
                {[118, 126, 134, 142, 150].map((x) => (
                  <RopeStroke key={x} d={`M ${x} 70 L ${x} 126`} color="red" width={6.2} halo />
                ))}
                {stage === 'wrapping' && (
                  <>
                    <MotionArrow d="M 116 55 L 154 55" variant="amber" prefix={prefix} />
                    <StageNote x={160} y={162} text="7–10 lilitan rapat merangkul kedua batang" color="#B91C1C" />
                  </>
                )}
              </g>
            )}

            {/* Stage 4: NO frapping — instead explain second tight round lashing band */}
            {showSecondBand && (
              <g>
                {[178, 186, 194, 202, 210].map((x) => (
                  <RopeStroke key={x} d={`M ${x} 70 L ${x} 126`} color="red" width={6.2} halo />
                ))}
                {stage === 'frapping' && (
                  <g>
                    <rect x={36} y={142} width={248} height={44} rx={10} fill="#FEF3C7" stroke="#F59E0B" strokeWidth={1.4} />
                    <text x="160" y="160" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400E">
                      Tanpa Frapping! Pasang 2 titik ikatan terpisah
                    </text>
                    <text x="160" y="175" textAnchor="middle" fontSize="9" fill="#92400E">
                      (Bisa ditambah pasak kayu tipis jika masih renggang)
                    </text>
                  </g>
                )}
              </g>
            )}

            {showClosing && (
              <g>
                <RopeStroke d="M 159 96 L 168 124" color="blue" width={6.2} halo />
                <RopeStroke d="M 219 96 L 228 124" color="blue" width={6.2} halo />
                {stage === 'penutup' && (
                  <StageNote x={160} y={162} text="Kunci masing-masing titik ikatan dengan Simpul Pangkal" color="#1D4ED8" />
                )}
              </g>
            )}
          </g>
        );
      }

      // =========================================================================
      // F. IKATAN LANTAI (Floor / Continuous Lashing — slats on bearer pole)
      // =========================================================================
      case 'ikatan-lantai': {
        const slatsX = [74, 114, 154, 194, 234];
        const showOpening = stage !== 'awal';
        const showWrapping =
          stage === 'wrapping' ||
          stage === 'frapping' ||
          stage === 'penutup' ||
          stage === 'hasil';
        const showContinuousCheck = stage === 'frapping' || stage === 'penutup' || stage === 'hasil';
        const showClosing = stage === 'penutup' || stage === 'hasil';

        return (
          <g>
            {/* Horizontal bearer pole underneath */}
            <BambooPole x1={22} y1={116} x2={298} y2={116} thickness={24} prefix={prefix} nodes={[0.16, 0.84]} />
            {/* Row of parallel bamboo slats resting on top */}
            {slatsX.map((x) => (
              <BambooPole
                key={x}
                x1={x}
                y1={36}
                x2={x}
                y2={150}
                thickness={18}
                prefix={prefix}
                nodes={[0.32]}
              />
            ))}

            {stage === 'awal' && (
              <StageNote x={160} y={190} text="Bilah bambu lantai berjajar di atas balok penyangga" />
            )}

            {/* Opening Clove Hitch with bight / middle of rope on bearer */}
            {showOpening && (
              <g>
                <RopeStroke d="M 44 102 L 53 130" color="blue" width={6.2} halo={false} />
                <RopeStroke d="M 55 102 L 44 130" color="blue" width={6.2} halo />
                {stage === 'pembuka' && (
                  <StageNote x={160} y={190} text="Simpul Pangkal pembuka di ujung balok penyangga" color="#1D4ED8" />
                )}
              </g>
            )}

            {/* Continuous figure-of-8 crossing over each slat and under bearer */}
            {showWrapping && (
              <g>
                {slatsX.slice(0, stage === 'wrapping' ? 3 : 5).map((x) => (
                  <g key={x}>
                    <RopeStroke d={`M ${x - 13} 101 L ${x + 13} 129`} color="red" width={5.8} halo />
                    <RopeStroke d={`M ${x + 13} 101 L ${x - 13} 129`} color="red" width={5.8} halo />
                  </g>
                ))}
                {stage === 'wrapping' && (
                  <>
                    <MotionArrow d="M 164 84 L 214 84" variant="amber" prefix={prefix} />
                    <StageNote x={160} y={190} text="Silangkan tali di atas tiap bilah lalu di bawah balok" color="#B91C1C" />
                  </>
                )}
              </g>
            )}

            {stage === 'frapping' && (
              <g>
                <rect x={32} y={162} width={256} height={36} rx={10} fill="#FEF3C7" stroke="#F59E0B" strokeWidth={1.4} />
                <text x="160" y="184" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#92400E">
                  Tanpa Frapping — kencangkan tarikan di setiap persilangan bilah!
                </text>
              </g>
            )}

            {showClosing && showContinuousCheck && (
              <g>
                <RopeStroke d="M 263 102 L 272 130" color="blue" width={6.2} halo={false} />
                <RopeStroke d="M 274 102 L 263 130" color="blue" width={6.2} halo />
                {stage === 'penutup' && (
                  <StageNote x={160} y={190} text="Kunci di ujung balok penyangga dengan Simpul Pangkal" color="#1D4ED8" />
                )}
              </g>
            )}
          </g>
        );
      }
    }
  };

  return (
    <svg
      viewBox="0 0 320 212"
      className={className}
      role="img"
      aria-label={`Diagram ${lashingId} tahap ${stage}`}
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="320" height="212" fill="#FCFBF7" />
      {renderContent()}
    </svg>
  );
};

// =============================================================================
// PIONEERING PROJECT TECHNICAL BLUEPRINT & FINISHED STRUCTURE ILLUSTRATIONS
// =============================================================================

interface PioneeringIllustrationProps {
  projectId: PioneeringId;
  view: 'rancangan' | 'hasil';
  className?: string;
}

const NodeMarker: React.FC<{ x: number; y: number; code: string }> = ({ x, y, code }) => (
  <g>
    <circle cx={x} cy={y} r={9} fill="#FFFFFF" stroke="#DC2626" strokeWidth={1.8} />
    <text x={x} y={y + 3} textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#B91C1C">
      {code}
    </text>
  </g>
);

const LashingKnotDot: React.FC<{ x: number; y: number; color?: 'red' | 'blue' }> = ({
  x,
  y,
  color = 'red',
}) => (
  <g>
    <circle
      cx={x}
      cy={y}
      r={6}
      fill={color === 'red' ? '#DC2626' : '#2563EB'}
      stroke="#FFFFFF"
      strokeWidth={1.5}
    />
    <path
      d={`M ${x - 3.5} ${y - 3.5} L ${x + 3.5} ${y + 3.5} M ${x + 3.5} ${y - 3.5} L ${x - 3.5} ${y + 3.5}`}
      stroke="#FEF2F2"
      strokeWidth={1.3}
      strokeLinecap="round"
    />
  </g>
);

export const PioneeringIllustration: React.FC<PioneeringIllustrationProps> = ({
  projectId,
  view,
  className = 'w-full h-full',
}) => {
  const isBlueprint = view === 'rancangan';
  const prefix = `pio-${projectId}-${view}`;

  // Helper to draw pole either as blueprint line or brown bamboo
  const Pole: React.FC<{ x1: number; y1: number; x2: number; y2: number; t?: number }> = ({
    x1,
    y1,
    x2,
    y2,
    t = 10,
  }) =>
    isBlueprint ? (
      <g>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0F4C81" strokeWidth={t * 0.72} strokeLinecap="round" />
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#BAE6FD" strokeWidth={1.2} strokeDasharray="5 4" />
      </g>
    ) : (
      <BambooPole x1={x1} y1={y1} x2={x2} y2={y2} thickness={t} prefix={prefix} nodes={[0.35, 0.7]} />
    );

  const Joint: React.FC<{ x: number; y: number; code: string; color?: 'red' | 'blue' }> = ({
    x,
    y,
    code,
    color = 'red',
  }) => (isBlueprint ? <NodeMarker x={x} y={y} code={code} /> : <LashingKnotDot x={x} y={y} color={color} />);

  const renderProject = () => {
    switch (projectId) {
      // 1. RAK SEPATU
      case 'rak-sepatu':
        return (
          <g>
            {/* Back uprights */}
            <Pole x1={88} y1={42} x2={88} y2={174} t={9} />
            <Pole x1={246} y1={42} x2={246} y2={174} t={9} />
            {/* Front uprights */}
            <Pole x1={66} y1={56} x2={66} y2={182} t={10} />
            <Pole x1={224} y1={56} x2={224} y2={182} t={10} />
            {/* Side depth rails */}
            <Pole x1={66} y1={92} x2={88} y2={78} t={8} />
            <Pole x1={224} y1={92} x2={246} y2={78} t={8} />
            <Pole x1={66} y1={142} x2={88} y2={128} t={8} />
            <Pole x1={224} y1={142} x2={246} y2={128} t={8} />
            {/* Two shoe shelf rails */}
            <Pole x1={58} y1={92} x2={234} y2={92} t={9} />
            <Pole x1={80} y1={78} x2={254} y2={78} t={8} />
            <Pole x1={58} y1={142} x2={234} y2={142} t={9} />
            <Pole x1={80} y1={128} x2={254} y2={128} t={8} />
            {/* Finished visual cue: simple camp boots outline on top shelf */}
            {!isBlueprint && (
              <g fill="#065F46" opacity={0.85}>
                <path d="M 102 86 L 102 74 L 114 74 L 116 81 L 128 83 L 128 88 L 102 88 Z" />
                <path d="M 136 86 L 136 74 L 148 74 L 150 81 L 162 83 L 162 88 L 136 88 Z" />
                <path d="M 110 136 L 110 124 L 122 124 L 124 131 L 136 133 L 136 138 L 110 138 Z" fill="#1E3A8A" />
              </g>
            )}
            <Joint x={66} y={92} code="P" />
            <Joint x={224} y={92} code="P" />
            <Joint x={66} y={142} code="P" />
            <Joint x={224} y={142} code="P" />
            {isBlueprint && (
              <text x="160" y="24" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F4C81">
                P = Ikatan Palang (8 titik) · 2 Tingkat Rak
              </text>
            )}
          </g>
        );

      // 2. RAK PIRING
      case 'rak-piring':
        return (
          <g>
            {/* Two A-frame legs (Shear lashing at top) */}
            <Pole x1={88} y1={42} x2={54} y2={180} t={9.5} />
            <Pole x1={88} y1={42} x2={120} y2={180} t={9.5} />
            <Pole x1={232} y1={42} x2={198} y2={180} t={9.5} />
            <Pole x1={232} y1={42} x2={264} y2={180} t={9.5} />
            {/* Horizontal bearers */}
            <Pole x1={74} y1={108} x2={246} y2={108} t={9} />
            <Pole x1={62} y1={144} x2={258} y2={144} t={9} />
            {/* Slatted drying deck (Ikatan Lantai) */}
            {[114, 134, 154, 174, 194, 214].map((x) => (
              <Pole key={x} x1={x} y1={98} x2={x - 6} y2={150} t={6.5} />
            ))}
            {!isBlueprint && (
              <g fill="#FFFFFF" stroke="#0F766E" strokeWidth={1.6}>
                <ellipse cx={136} cy={92} rx={9} ry={16} />
                <ellipse cx={154} cy={92} rx={9} ry={16} />
                <ellipse cx={172} cy={92} rx={9} ry={16} />
              </g>
            )}
            <Joint x={88} y={46} code="C" color="blue" />
            <Joint x={232} y={46} code="C" color="blue" />
            <Joint x={74} y={108} code="P" />
            <Joint x={246} y={108} code="P" />
            <Joint x={164} y={124} code="L" color="blue" />
            {isBlueprint && (
              <text x="160" y="24" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F4C81">
                C = Ikatan Canggah · P = Palang · L = Ikatan Lantai
              </text>
            )}
          </g>
        );

      // 3. JEMURAN PAKAIAN
      case 'jemuran-pakaian':
        return (
          <g>
            {/* Left & Right A-frame supports */}
            <Pole x1={74} y1={46} x2={44} y2={180} t={9.5} />
            <Pole x1={74} y1={46} x2={104} y2={180} t={9.5} />
            <Pole x1={246} y1={46} x2={216} y2={180} t={9.5} />
            <Pole x1={246} y1={46} x2={276} y2={180} t={9.5} />
            {/* Top ridge pole */}
            <Pole x1={52} y1={52} x2={268} y2={52} t={9.5} />
            {/* Stretched clothesline rope with Taut-Line Hitch */}
            <RopeStroke d="M 64 94 Q 160 104, 256 94" color="blue" width={4.2} halo={false} />
            <RopeStroke d="M 52 132 Q 160 140, 268 132" color="red" width={4.2} halo={false} />
            {!isBlueprint && (
              <g>
                <rect x={106} y={98} width={28} height={30} rx={3} fill="#10B981" stroke="#065F46" strokeWidth={1.4} />
                <rect x={146} y={100} width={30} height={28} rx={3} fill="#F59E0B" stroke="#92400E" strokeWidth={1.4} />
                <rect x={188} y={98} width={26} height={30} rx={3} fill="#3B82F6" stroke="#1E3A8A" strokeWidth={1.4} />
              </g>
            )}
            <Joint x={74} y={52} code="C" />
            <Joint x={246} y={52} code="C" />
            <Joint x={64} y={94} code="PG" color="blue" />
            <Joint x={256} y={94} code="PT" color="blue" />
            {isBlueprint && (
              <text x="160" y="24" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F4C81">
                C = Canggah · PG = Pangkal · PT = Pengatur Tenda
              </text>
            )}
          </g>
        );

      // 4. TIANG BENDERA
      case 'tiang-bendera':
        return (
          <g>
            {/* Two overlapping poles joined by Round Lashing */}
            <Pole x1={157} y1={86} x2={157} y2={184} t={10} />
            <Pole x1={164} y1={22} x2={164} y2={122} t={9.5} />
            {/* Guy lines (tali pancang) with Taut-line hitches */}
            <RopeStroke d="M 160 66 L 52 180" color="blue" width={3.6} halo={false} />
            <RopeStroke d="M 160 66 L 268 180" color="blue" width={3.6} halo={false} />
            {/* Ground stakes */}
            <Pole x1={46} y1={172} x2={58} y2={186} t={6} />
            <Pole x1={274} y1={172} x2={262} y2={186} t={6} />
            {/* Hizbul Wathan green-yellow flag preview */}
            {!isBlueprint && (
              <g>
                <rect x={169} y={28} width={54} height={30} fill="#15803D" stroke="#14532D" strokeWidth={1.2} />
                <rect x={169} y={34} width={54} height={5} fill="#FACC15" />
                <rect x={169} y={46} width={54} height={5} fill="#FACC15" />
              </g>
            )}
            <Joint x={160} y={92} code="ST" />
            <Joint x={160} y={114} code="ST" />
            <Joint x={160} y={66} code="PG" color="blue" />
            <Joint x={54} y={178} code="PT" color="blue" />
            <Joint x={266} y={178} code="PT" color="blue" />
            {isBlueprint && (
              <text x="160" y="16" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F4C81">
                ST = Sambung Tongkat (2 titik) · PT = Pengatur Tenda
              </text>
            )}
          </g>
        );

      // 5. MEJA PERKEMAHAN
      case 'meja-perkemahan':
        return (
          <g>
            {/* Table uprights */}
            <Pole x1={74} y1={74} x2={64} y2={180} t={10} />
            <Pole x1={246} y1={74} x2={256} y2={180} t={10} />
            <Pole x1={104} y1={60} x2={98} y2={166} t={8.5} />
            <Pole x1={216} y1={60} x2={222} y2={166} t={8.5} />
            {/* Diagonal X bracing */}
            <Pole x1={70} y1={154} x2={248} y2={88} t={7.5} />
            <Pole x1={250} y1={154} x2={72} y2={88} t={7.5} />
            {/* Tabletop bearers & bamboo slats */}
            <Pole x1={58} y1={84} x2={262} y2={84} t={9.5} />
            <Pole x1={88} y1={64} x2={232} y2={64} t={8.5} />
            {[92, 114, 136, 158, 180, 202, 224].map((x) => (
              <Pole key={x} x1={x} y1={62} x2={x - 10} y2={88} t={6.5} />
            ))}
            {/* Bench rail */}
            <Pole x1={48} y1={134} x2={272} y2={134} t={8.5} />
            <Joint x={74} y={84} code="P" />
            <Joint x={246} y={84} code="P" />
            <Joint x={160} y={121} code="S" color="blue" />
            <Joint x={158} y={74} code="L" color="blue" />
            {isBlueprint && (
              <text x="160" y="24" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F4C81">
                P = Palang · S = Ikatan Silang · L = Ikatan Lantai Meja
              </text>
            )}
          </g>
        );

      // 6. PAGAR PERKEMAHAN
      case 'pagar-perkemahan':
        return (
          <g>
            {/* Four vertical fence posts */}
            {[46, 122, 198, 274].map((x) => (
              <Pole key={x} x1={x} y1={52} x2={x} y2={182} t={10} />
            ))}
            {/* Two horizontal rails */}
            <Pole x1={32} y1={86} x2={288} y2={86} t={9} />
            <Pole x1={32} y1={144} x2={288} y2={144} t={9} />
            {/* Decorative diagonal bracing */}
            <Pole x1={46} y1={144} x2={122} y2={86} t={7} />
            <Pole x1={122} y1={144} x2={198} y2={86} t={7} />
            <Pole x1={198} y1={144} x2={274} y2={86} t={7} />
            {[46, 122, 198, 274].map((x) => (
              <g key={`j-${x}`}>
                <Joint x={x} y={86} code="P" />
                <Joint x={x} y={144} code="P" />
              </g>
            ))}
            {isBlueprint && (
              <text x="160" y="26" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F4C81">
                P = Ikatan Palang pada seluruh pertemuan tiang &amp; palang
              </text>
            )}
          </g>
        );

      // 7. GAPURA PERKEMAHAN
      case 'gapura-perkemahan':
        return (
          <g>
            {/* Left & Right double-post pillars */}
            <Pole x1={62} y1={42} x2={62} y2={184} t={10} />
            <Pole x1={88} y1={42} x2={88} y2={184} t={10} />
            <Pole x1={232} y1={42} x2={232} y2={184} t={10} />
            <Pole x1={258} y1={42} x2={258} y2={184} t={10} />
            {/* Left & Right X-braces */}
            <Pole x1={62} y1={154} x2={88} y2={86} t={6.5} />
            <Pole x1={88} y1={154} x2={62} y2={86} t={6.5} />
            <Pole x1={232} y1={154} x2={258} y2={86} t={6.5} />
            <Pole x1={258} y1={154} x2={232} y2={86} t={6.5} />
            {/* Overhead lintels & pitched gable roof */}
            <Pole x1={46} y1={68} x2={274} y2={68} t={10} />
            <Pole x1={52} y1={48} x2={268} y2={48} t={8.5} />
            <Pole x1={74} y1={48} x2={160} y2={18} t={9} />
            <Pole x1={246} y1={48} x2={160} y2={18} t={9} />
            {!isBlueprint && (
              <g>
                <rect x={108} y={51} width={104} height={15} rx={3} fill="#065F46" />
                <text x="160" y="61" textAnchor="middle" fontSize="8" fontWeight="800" fill="#FDE047">
                  QABILAH HIZBUL WATHAN
                </text>
              </g>
            )}
            <Joint x={160} y={22} code="C" color="blue" />
            <Joint x={75} y={68} code="P" />
            <Joint x={245} y={68} code="P" />
            <Joint x={75} y={120} code="S" color="blue" />
            <Joint x={245} y={120} code="S" color="blue" />
            {isBlueprint && (
              <text x="160" y="196" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F4C81">
                P = Palang · S = Silang (Tiang) · C = Canggah (Atap)
              </text>
            )}
          </g>
        );

      // 8. MENARA PANDU
      case 'menara-pandu':
        return (
          <g>
            {/* 4 tapered tower legs */}
            <Pole x1={124} y1={24} x2={90} y2={184} t={9.5} />
            <Pole x1={196} y1={24} x2={230} y2={184} t={9.5} />
            <Pole x1={138} y1={32} x2={114} y2={176} t={7.5} />
            <Pole x1={182} y1={32} x2={206} y2={176} t={7.5} />
            {/* Platform & guardrail */}
            <Pole x1={108} y1={64} x2={212} y2={64} t={9} />
            <Pole x1={116} y1={34} x2={204} y2={34} t={8} />
            {/* Mid & Lower X-bracing */}
            <Pole x1={108} y1={118} x2={212} y2={118} t={8.5} />
            <Pole x1={114} y1={66} x2={212} y2={116} t={7} />
            <Pole x1={206} y1={66} x2={108} y2={116} t={7} />
            <Pole x1={108} y1={118} x2={224} y2={176} t={7} />
            <Pole x1={212} y1={118} x2={96} y2={176} t={7} />
            {/* Guy ropes */}
            <RopeStroke d="M 118 64 L 46 182" color="blue" width={3.2} halo={false} />
            <RopeStroke d="M 202 64 L 274 182" color="blue" width={3.2} halo={false} />
            <Joint x={118} y={64} code="P" />
            <Joint x={202} y={64} code="P" />
            <Joint x={160} y={91} code="S" color="blue" />
            <Joint x={160} y={147} code="S" color="blue" />
            {isBlueprint && (
              <text x="160" y="198" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F4C81">
                P = Palang · S = Bracing Silang · L = Lantai Platform
              </text>
            )}
          </g>
        );

      // 9. JEMBATAN SEDERHANA
      case 'jembatan-sederhana':
        return (
          <g>
            {/* Water stream underneath */}
            {!isBlueprint && (
              <path
                d="M 88 184 Q 124 176, 160 184 T 232 184 L 232 198 L 88 198 Z"
                fill="#BAE6FD"
                opacity={0.75}
              />
            )}
            {/* Two A-frame trestles */}
            <Pole x1={82} y1={54} x2={56} y2={182} t={9.5} />
            <Pole x1={82} y1={54} x2={108} y2={182} t={9.5} />
            <Pole x1={238} y1={54} x2={212} y2={182} t={9.5} />
            <Pole x1={238} y1={54} x2={264} y2={182} t={9.5} />
            {/* Main bridge deck bearers */}
            <Pole x1={26} y1={132} x2={294} y2={132} t={10} />
            {/* Deck slats */}
            {[88, 108, 128, 148, 168, 188, 208, 228].map((x) => (
              <Pole key={x} x1={x} y1={124} x2={x} y2={138} t={6} />
            ))}
            {/* Handrail ropes */}
            <RopeStroke d="M 32 76 L 82 58 L 238 58 L 288 76" color="red" width={4} halo={false} />
            <RopeStroke d="M 82 58 L 82 132" color="blue" width={3.2} halo={false} />
            <RopeStroke d="M 160 58 L 160 132" color="blue" width={3.2} halo={false} />
            <RopeStroke d="M 238 58 L 238 132" color="blue" width={3.2} halo={false} />
            <Joint x={82} y={58} code="C" color="blue" />
            <Joint x={238} y={58} code="C" color="blue" />
            <Joint x={82} y={132} code="P" />
            <Joint x={238} y={132} code="P" />
            <Joint x={160} y={132} code="L" color="blue" />
            {isBlueprint && (
              <text x="160" y="24" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F4C81">
                C = Canggah Penyangga · P = Palang · L = Lantai Jembatan
              </text>
            )}
          </g>
        );

      // 10. KONSTRUKSI KAKI TIGA (Tripod Stand)
      case 'konstruksi-kaki-tiga':
        return (
          <g>
            {/* Three tripod legs */}
            <Pole x1={160} y1={34} x2={176} y2={166} t={9} />
            <Pole x1={172} y1={34} x2={72} y2={182} t={10.5} />
            <Pole x1={148} y1={34} x2={248} y2={182} t={10.5} />
            {/* Lower horizontal triangular brace */}
            <Pole x1={96} y1={144} x2={224} y2={144} t={8.5} />
            {/* Hanging rope with Bowline loop from apex */}
            <RopeStroke d="M 160 54 L 160 112" color="blue" width={4.2} halo={false} />
            {!isBlueprint && (
              <g>
                <path
                  d="M 142 114 L 178 114 L 174 134 Q 160 140, 146 134 Z"
                  fill="#0F766E"
                  stroke="#134E4A"
                  strokeWidth={1.6}
                />
                <path d="M 146 114 Q 160 100, 174 114" fill="none" stroke="#134E4A" strokeWidth={2} />
              </g>
            )}
            <Joint x={160} y={50} code="K3" />
            <Joint x={100} y={144} code="P" />
            <Joint x={220} y={144} code="P" />
            {isBlueprint && (
              <text x="160" y="20" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F4C81">
                K3 = Ikatan Kaki Tiga · P = Palang Penguat · Simpul Tiang
              </text>
            )}
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 320 205"
      className={className}
      role="img"
      aria-label={`Ilustrasi ${view === 'rancangan' ? 'rancangan' : 'hasil akhir'} pionering ${projectId}`}
    >
      <TechnicalSvgDefs prefix={prefix} />
      <rect width="320" height="205" fill={isBlueprint ? '#EFF6FF' : '#FCFBF7'} />
      {isBlueprint && (
        <rect width="320" height="205" fill={`url(#${prefix}-grid)`} opacity={0.85} />
      )}
      {/* Subtle camp ground line for finished structure */}
      {!isBlueprint && (
        <line x1={18} y1={184} x2={302} y2={184} stroke="#C7B9A5" strokeWidth={1.8} strokeDasharray="6 4" />
      )}
      {renderProject()}
    </svg>
  );
};
