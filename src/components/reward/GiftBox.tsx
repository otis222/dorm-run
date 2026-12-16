import { memo, useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { giftArt } from '@/theme/tokens';

/**
 * 獎勵禮物盒（3D 卡通公仔風，跟角色一樣是斜側面）。
 * 盒身與蓋子分成兩張圖、畫在同一個 200×200 畫布：父層各自做動畫（蓋子彈開）。
 * 面與面的圓角：同色粗描邊＋圓角接合，看起來像軟軟的塑膠玩具。
 */

const VIEW = '0 0 200 200';
/** 圓角用的描邊寬度 */
const ROUND = 7;

/** 漸層 id 不能重複：網頁版整頁共用 id，會抓到別頁同名的漸層變透明 */
function useIds<K extends string>(keys: readonly K[]): Record<K, string> {
  const uid = useId().replace(/\W/g, '');
  return Object.fromEntries(keys.map((k) => [k, `gift-${k}-${uid}`])) as Record<K, string>;
}

function Grad({
  id,
  colors: [a, b],
  x2 = 0,
}: {
  id: string;
  colors: readonly [string, string];
  x2?: number;
}) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2={x2} y2={x2 ? 0 : 1}>
      <Stop offset="0" stopColor={a} />
      <Stop offset="1" stopColor={b} />
    </LinearGradient>
  );
}

/** 斜的橢圓（用兩段弧畫；網頁版不支援 rotation／origin 屬性） */
function tiltedEllipse(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  const dx = rx * Math.cos(a);
  const dy = rx * Math.sin(a);
  const p1 = `${(cx - dx).toFixed(1)} ${(cy - dy).toFixed(1)}`;
  const p2 = `${(cx + dx).toFixed(1)} ${(cy + dy).toFixed(1)}`;
  return `M${p1} A${rx} ${ry} ${deg} 1 0 ${p2} A${rx} ${ry} ${deg} 1 0 ${p1} Z`;
}

const BOW = {
  left: tiltedEllipse(82, 58, 22, 13, -22),
  right: tiltedEllipse(124, 58, 22, 13, 22),
  leftHole: tiltedEllipse(84, 59, 10, 5, -22),
  rightHole: tiltedEllipse(122, 59, 10, 5, 22),
  shine: tiltedEllipse(74, 52, 6, 3, -22),
};

const BASE_KEYS = ['front', 'side', 'inside', 'ribbon', 'ribbonShade', 'shadow'] as const;

/** 盒身：地上的影子、正面、右側面、緞帶、高光 */
export const GiftBase = memo(function GiftBase() {
  const id = useIds(BASE_KEYS);
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={VIEW}>
      <Defs>
        <Grad id={id.front} colors={giftArt.front} />
        <Grad id={id.side} colors={giftArt.side} />
        <Grad id={id.inside} colors={giftArt.inside} />
        <Grad id={id.ribbon} colors={giftArt.ribbon} />
        <Grad id={id.ribbonShade} colors={giftArt.ribbonShade} />
        <RadialGradient id={id.shadow} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={giftArt.shadow} />
          <Stop offset="1" stopColor={giftArt.shadow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={106} cy={184} rx={84} ry={12} fill={`url(#${id.shadow})`} />
      {/* 盒口裡面：蓋著的時候被蓋子擋住，打開才看得到 */}
      <Path
        d="M40 100 L140 100 L164 86 L64 86 Z"
        fill={`url(#${id.inside})`}
        stroke={giftArt.side[1]}
        strokeWidth={ROUND}
        strokeLinejoin="round"
      />
      {/* 右側面 */}
      <Path
        d="M140 100 L164 86 L164 166 L140 180 Z"
        fill={`url(#${id.side})`}
        stroke={giftArt.side[1]}
        strokeWidth={ROUND}
        strokeLinejoin="round"
      />
      {/* 正面 */}
      <Rect
        x={40}
        y={100}
        width={100}
        height={80}
        rx={8}
        fill={`url(#${id.front})`}
        stroke={giftArt.front[1]}
        strokeWidth={ROUND}
        strokeLinejoin="round"
      />
      {/* 緞帶：正面直的一條＋側面一條 */}
      <Rect x={80} y={100} width={20} height={80} fill={`url(#${id.ribbon})`} />
      <Path d="M148 95.3 L156 90.7 L156 170.7 L148 175.3 Z" fill={`url(#${id.ribbonShade})`} />
      {/* 高光：左上一道、緞帶一道 */}
      <Rect x={48} y={110} width={8} height={48} rx={4} fill={giftArt.shine} opacity={0.5} />
      <Rect x={84} y={108} width={4} height={60} rx={2} fill={giftArt.shine} opacity={0.55} />
    </Svg>
  );
});

const LID_KEYS = ['top', 'front', 'side', 'ribbon', 'ribbonShade'] as const;

/** 蓋子＋蝴蝶結（畫在跟盒身同一個畫布上，原位就是蓋好的樣子） */
export const GiftLid = memo(function GiftLid() {
  const id = useIds(LID_KEYS);
  const ribbon = `url(#${id.ribbon})`;
  const shade = `url(#${id.ribbonShade})`;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={VIEW}>
      <Defs>
        <Grad id={id.top} colors={giftArt.lidTop} />
        <Grad id={id.front} colors={giftArt.lidFront} />
        <Grad id={id.side} colors={giftArt.lidSide} />
        <Grad id={id.ribbon} colors={giftArt.ribbon} />
        <Grad id={id.ribbonShade} colors={giftArt.ribbonShade} />
      </Defs>
      {/* 蓋子：頂面、右側、正面 */}
      <Path
        d="M34 82 L146 82 L172 67 L60 67 Z"
        fill={`url(#${id.top})`}
        stroke={giftArt.lidTop[1]}
        strokeWidth={ROUND}
        strokeLinejoin="round"
      />
      <Path
        d="M146 82 L172 67 L172 89 L146 104 Z"
        fill={`url(#${id.side})`}
        stroke={giftArt.lidSide[1]}
        strokeWidth={ROUND}
        strokeLinejoin="round"
      />
      <Rect
        x={34}
        y={82}
        width={112}
        height={22}
        rx={6}
        fill={`url(#${id.front})`}
        stroke={giftArt.lidFront[1]}
        strokeWidth={ROUND}
        strokeLinejoin="round"
      />
      {/* 蓋子上的十字緞帶 */}
      <Path d="M79 82 L101 82 L127 67 L105 67 Z" fill={ribbon} />
      <Path d="M44.4 76 L156.4 76 L161.6 73 L49.6 73 Z" fill={ribbon} />
      <Rect x={79} y={82} width={22} height={22} fill={ribbon} />
      <Path d="M156.4 76 L161.6 73 L161.6 95 L156.4 98 Z" fill={shade} />
      <Rect x={40} y={86} width={30} height={4} rx={2} fill={giftArt.shine} opacity={0.6} />
      {/* 蝴蝶結：兩個圈、中間的結、兩條尾巴 */}
      <G>
        <Path d="M96 72 C90 84 80 92 74 90 C78 84 86 78 96 72 Z" fill={shade} />
        <Path d="M110 72 C116 84 124 92 132 90 C127 84 120 78 110 72 Z" fill={shade} />
        <Path d={BOW.left} fill={ribbon} />
        <Path d={BOW.right} fill={ribbon} />
        <Path d={BOW.leftHole} fill={giftArt.bowHole} opacity={0.55} />
        <Path d={BOW.rightHole} fill={giftArt.bowHole} opacity={0.55} />
        <Circle cx={103} cy={67} r={10} fill={shade} />
        <Circle cx={100} cy={64} r={3.5} fill={giftArt.shine} opacity={0.7} />
        <Path d={BOW.shine} fill={giftArt.shine} opacity={0.65} />
      </G>
    </Svg>
  );
});

/** 打開時盒子後面的光芒（慢慢轉，外層做旋轉）與一圈柔光 */
export const GiftRays = memo(function GiftRays() {
  const uid = useId().replace(/\W/g, '');
  const glow = `gift-glow-${uid}`;
  const count = 12;
  const r = 100;
  const half = Math.PI / count / 2;
  const rays = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const p = (t: number) => `${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r).toFixed(1)}`;
    return `M0 0 L${p(a - half)} L${p(a + half)} Z`;
  });
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="-100 -100 200 200">
      <Defs>
        <RadialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={giftArt.glow} />
          <Stop offset="0.55" stopColor={giftArt.glow} stopOpacity={0.7} />
          <Stop offset="1" stopColor={giftArt.glow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {rays.map((d, i) => (
        <Path key={i} d={d} fill={giftArt.ray} opacity={0.55} />
      ))}
      <Circle cx={0} cy={0} r={70} fill={`url(#${glow})`} />
    </Svg>
  );
});
