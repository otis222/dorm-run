import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

import { appleLook, type AppleEffect, type AppleFace } from '@/domain/appleLook';
import { appleArt as C, spring } from '@/theme/tokens';

/** 畫布（viewBox）：蘋果底部站在 BOTTOM，上方留給果梗與特效 */
const VIEW_W = 220;
const VIEW_H = 230;
const BOTTOM = 212;
const CX = VIEW_W / 2;
const W_RANGE = { min: 100, max: 176 } as const;
const H_RANGE = { min: 112, max: 178 } as const;

type AppleGaugeProps = {
  heightCm: number;
  weightKg: number;
  size: number;
  accessibilityLabel: string;
};

/**
 * S03 蘋果角色（2026-12-07 改成參考圖效果，PRD S03）：寬度跟 BMI、高度跟身高連續變化，
 * 咬痕、果核、表情由 domain/appleLook 決定；換表情時彈一下（減少動態時不彈）。
 */
export function AppleGauge({ heightCm, weightKg, size, accessibilityLabel }: AppleGaugeProps) {
  const look = appleLook(heightCm, weightKg);
  const w = lerp(W_RANGE.min, W_RANGE.max, look.widthFactor);
  const h = lerp(H_RANGE.min, H_RANGE.max, look.heightFactor);

  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(1);
  const lastFace = useRef(look.face);
  useEffect(() => {
    if (lastFace.current === look.face) return;
    lastFace.current = look.face;
    if (reduceMotion) return;
    pop.set(withSequence(withTiming(1.06, { duration: 90 }), withSpring(1, spring(8))));
  }, [look.face, reduceMotion, pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[{ width: size, height: size }, popStyle]}>
        <Svg width={size} height={size} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
          <Defs>
            <RadialGradient id="appleSkin" cx="38%" cy="30%" r="78%">
              <Stop offset="0" stopColor={C.skinLight} />
              <Stop offset="0.55" stopColor={C.skin} />
              <Stop offset="1" stopColor={C.skinDark} />
            </RadialGradient>
            <LinearGradient id="appleStem" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={C.stem} />
              <Stop offset="1" stopColor={C.seed} />
            </LinearGradient>
          </Defs>
          <Ellipse cx={CX} cy={BOTTOM + 4} rx={w * 0.42} ry={6} fill={C.shadow} />
          {look.face === 'core' ? <Core w={w} h={h} /> : <Body w={w} h={h} bite={look.bite} />}
          {look.face === 'core' ? null : <Face face={look.face} w={w} h={h} />}
          {look.effects.map((e) => (
            <Effect key={e} effect={e} w={w} h={h} />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/** (u, v)：u −1…1 左右、v 0…1 上下，換成畫布座標 */
function frame(w: number, h: number) {
  const top = BOTTOM - h;
  const x = (u: number) => CX + (u * w) / 2;
  const y = (v: number) => top + v * h;
  const p = (u: number, v: number) => `${x(u).toFixed(1)},${y(v).toFixed(1)}`;
  return { top, x, y, p };
}

function bodyPath(w: number, h: number) {
  const { p } = frame(w, h);
  return [
    `M${p(0, 0.12)}`,
    `C${p(-0.18, -0.02)} ${p(-0.48, -0.05)} ${p(-0.74, 0.06)}`,
    `C${p(-1.02, 0.2)} ${p(-1.04, 0.64)} ${p(-0.8, 0.87)}`,
    `C${p(-0.62, 1.02)} ${p(-0.28, 1.03)} ${p(0, 0.96)}`,
    `C${p(0.28, 1.03)} ${p(0.62, 1.02)} ${p(0.8, 0.87)}`,
    `C${p(1.04, 0.64)} ${p(1.02, 0.2)} ${p(0.74, 0.06)}`,
    `C${p(0.48, -0.05)} ${p(0.18, -0.02)} ${p(0, 0.12)}Z`,
  ].join(' ');
}

function Stem({ w, h, from }: { w: number; h: number; from: number }) {
  const { x, y, top } = frame(w, h);
  const x0 = x(0);
  const y0 = y(from);
  return (
    <Path
      d={`M${x0},${y0} Q${x0 + 2},${top - 8} ${x0 + 12},${top - 20}`}
      stroke="url(#appleStem)"
      strokeWidth={7}
      strokeLinecap="round"
      fill="none"
    />
  );
}

function Body({ w, h, bite }: { w: number; h: number; bite: number }) {
  const { x, y, top } = frame(w, h);
  const d = bodyPath(w, h);
  const r = h * 0.36;
  const showBite = bite > 0.02;
  const biteX = (side: -1 | 1) => CX + side * (w / 2 + r * 0.98 - bite * w * 0.19);
  return (
    <G>
      <Stem w={w} h={h} from={0.1} />
      <Path d={d} fill="url(#appleSkin)" />
      <Ellipse cx={x(0)} cy={y(0.1)} rx={w * 0.11} ry={h * 0.04} fill={C.skinDark} opacity={0.45} />
      {showBite ? (
        <>
          <Defs>
            <ClipPath id="appleBodyClip">
              <Path d={d} />
            </ClipPath>
          </Defs>
          <G clipPath="url(#appleBodyClip)">
            {([-1, 1] as const).map((side) => (
              <Circle
                key={side}
                cx={biteX(side)}
                cy={y(0.55)}
                r={r}
                fill={C.flesh}
                stroke={C.fleshEdge}
                strokeWidth={3}
              />
            ))}
          </G>
        </>
      ) : null}
      <Ellipse
        cx={x(-0.45)}
        cy={top + h * 0.27}
        rx={w * 0.075}
        ry={h * 0.085}
        fill={C.highlight}
        opacity={0.8}
        transform={`rotate(-28 ${x(-0.45)} ${top + h * 0.27})`}
      />
      <Circle cx={x(-0.3)} cy={top + h * 0.17} r={2.6} fill={C.highlight} opacity={0.7} />
    </G>
  );
}

/** 果核（BMI < 18.5）：上下各一片紅皮，中間米白果肉、兩顆籽 */
function Core({ w, h }: { w: number; h: number }) {
  const { y } = frame(w, h);
  const cw = w * 0.62;
  const L = CX - cw / 2;
  const R = CX + cw / 2;
  const pinch = cw * 0.2;
  const flesh = [
    `M${L},${y(0.16)}`,
    `C${CX - pinch},${y(0.38)} ${CX - pinch},${y(0.64)} ${L},${y(0.86)}`,
    `L${R},${y(0.86)}`,
    `C${CX + pinch},${y(0.64)} ${CX + pinch},${y(0.38)} ${R},${y(0.16)}Z`,
  ].join(' ');
  const capTop = `M${L - 3},${y(0.18)} C${L - 3},${y(0.0)} ${R + 3},${y(0.0)} ${R + 3},${y(0.18)} Q${CX},${y(0.24)} ${L - 3},${y(0.18)}Z`;
  const capBottom = `M${L - 3},${y(0.84)} Q${CX},${y(0.79)} ${R + 3},${y(0.84)} C${R + 3},${y(1.0)} ${L - 3},${y(1.0)} ${L - 3},${y(0.84)}Z`;
  return (
    <G>
      <Stem w={w} h={h} from={0.06} />
      <Path d={flesh} fill={C.flesh} stroke={C.fleshEdge} strokeWidth={3} />
      <Path d={capTop} fill="url(#appleSkin)" />
      <Path d={capBottom} fill="url(#appleSkin)" />
      {([-1, 1] as const).map((s) => (
        <Ellipse key={s} cx={CX + s * cw * 0.1} cy={y(0.52)} rx={3.4} ry={6} fill={C.seed} />
      ))}
    </G>
  );
}

type EyeKind = 'dot' | 'happy' | 'sleepy' | 'tired' | 'right' | 'left';
type MouthKind = 'open' | 'o' | 'smallO' | 'frown' | 'line';

const FACES: Record<Exclude<AppleFace, 'core'>, { eyes: [EyeKind, EyeKind]; mouth: MouthKind }> = {
  tired: { eyes: ['tired', 'tired'], mouth: 'frown' },
  squint: { eyes: ['right', 'left'], mouth: 'o' },
  round: { eyes: ['dot', 'dot'], mouth: 'smallO' },
  wink: { eyes: ['dot', 'left'], mouth: 'open' },
  happy: { eyes: ['happy', 'happy'], mouth: 'open' },
  grin: { eyes: ['happy', 'left'], mouth: 'open' },
  sleepy: { eyes: ['sleepy', 'sleepy'], mouth: 'line' },
};

function Face({ face, w, h }: { face: Exclude<AppleFace, 'core'>; w: number; h: number }) {
  const { top } = frame(w, h);
  const k = Math.min(w, h) / 150;
  const cy = top + h * 0.5;
  const dx = Math.min(w * 0.2, 30 * k);
  const eyeY = cy - 4 * k;
  const { eyes, mouth } = FACES[face];
  return (
    <G>
      {([-1, 1] as const).map((s) => (
        <G key={s}>
          <Ellipse
            cx={CX + s * (dx + 8 * k)}
            cy={eyeY + 14 * k}
            rx={8 * k}
            ry={4.5 * k}
            fill={C.blush}
            opacity={0.55}
          />
          {[0, 1, 2].map((i) => (
            <Path
              key={i}
              d={`M${CX + s * (dx + 8 * k) - 5 * k + i * 4 * k},${eyeY + 17 * k} l${3 * k},${-6 * k}`}
              stroke={C.blush}
              strokeWidth={1.6 * k}
              strokeLinecap="round"
            />
          ))}
          <Eye kind={eyes[s === -1 ? 0 : 1]} x={CX + s * dx} y={eyeY} k={k} />
        </G>
      ))}
      <Mouth kind={mouth} x={CX} y={cy + 9 * k} k={k} />
    </G>
  );
}

function Eye({ kind, x, y, k }: { kind: EyeKind; x: number; y: number; k: number }) {
  const line = {
    stroke: C.face,
    strokeWidth: 3.2 * k,
    strokeLinecap: 'round' as const,
    fill: 'none',
  };
  switch (kind) {
    case 'dot':
      return (
        <G>
          <Ellipse cx={x} cy={y} rx={6 * k} ry={7.5 * k} fill={C.face} />
          <Circle cx={x + 2 * k} cy={y - 2.6 * k} r={2.2 * k} fill={C.highlight} />
        </G>
      );
    case 'happy':
      return (
        <Path
          d={`M${x - 7 * k},${y + 3 * k} Q${x},${y - 7 * k} ${x + 7 * k},${y + 3 * k}`}
          {...line}
        />
      );
    case 'sleepy':
      return <Path d={`M${x - 7 * k},${y} Q${x},${y + 6 * k} ${x + 7 * k},${y}`} {...line} />;
    case 'tired':
      return <Path d={`M${x - 7 * k},${y + 1 * k} L${x + 7 * k},${y + 1 * k}`} {...line} />;
    case 'right':
      return (
        <Path
          d={`M${x - 5 * k},${y - 6 * k} L${x + 5 * k},${y} L${x - 5 * k},${y + 6 * k}`}
          {...line}
        />
      );
    case 'left':
      return (
        <Path
          d={`M${x + 5 * k},${y - 6 * k} L${x - 5 * k},${y} L${x + 5 * k},${y + 6 * k}`}
          {...line}
        />
      );
  }
}

function Mouth({ kind, x, y, k }: { kind: MouthKind; x: number; y: number; k: number }) {
  const line = {
    stroke: C.face,
    strokeWidth: 3 * k,
    strokeLinecap: 'round' as const,
    fill: 'none',
  };
  switch (kind) {
    case 'open':
      return (
        <G>
          <Path
            d={`M${x - 8 * k},${y - 2 * k} Q${x},${y + 13 * k} ${x + 8 * k},${y - 2 * k}Z`}
            fill={C.mouth}
          />
          <Ellipse cx={x} cy={y + 5 * k} rx={4 * k} ry={2.4 * k} fill={C.tongue} />
        </G>
      );
    case 'o':
      return <Ellipse cx={x} cy={y + 2 * k} rx={4.5 * k} ry={5.5 * k} fill={C.mouth} />;
    case 'smallO':
      return <Ellipse cx={x} cy={y + 1 * k} rx={3 * k} ry={3.6 * k} fill={C.mouth} />;
    case 'frown':
      return (
        <Path
          d={`M${x - 6 * k},${y + 4 * k} Q${x},${y - 3 * k} ${x + 6 * k},${y + 4 * k}`}
          {...line}
        />
      );
    case 'line':
      return (
        <Path
          d={`M${x - 4 * k},${y + 1 * k} Q${x},${y + 3 * k} ${x + 4 * k},${y + 1 * k}`}
          {...line}
        />
      );
  }
}

function Effect({ effect, w, h }: { effect: AppleEffect; w: number; h: number }) {
  const { top } = frame(w, h);
  const ex = CX + w * 0.42;
  const ey = top + h * 0.12;
  switch (effect) {
    case 'sweat':
      return (
        <Path
          d={`M${ex},${ey - 10} Q${ex + 8},${ey + 3} ${ex},${ey + 7} Q${ex - 8},${ey + 3} ${ex},${ey - 10}Z`}
          fill={C.sweat}
        />
      );
    case 'zzz':
      return (
        <G stroke={C.zzz} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {[
            { x: ex, y: ey - 4, s: 9 },
            { x: ex + 13, y: ey - 18, s: 12 },
          ].map((z) => (
            <Path key={z.s} d={`M${z.x},${z.y} h${z.s} l${-z.s},${z.s} h${z.s}`} />
          ))}
        </G>
      );
    case 'rays':
      return (
        <G stroke={C.rays} strokeWidth={4} strokeLinecap="round">
          <Path d={`M${ex + 2},${ey - 6} l${4},${-10}`} />
          <Path d={`M${ex + 10},${ey + 1} l${9},${-6}`} />
          <Path d={`M${ex + 12},${ey + 12} l${10},${0}`} />
        </G>
      );
  }
}
