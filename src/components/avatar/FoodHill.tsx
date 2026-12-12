import { memo, useId } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { hillArt } from '@/theme/tokens';

import { CANVAS_W } from './layers';

/** 一層食物的厚度（畫布座標，寬 1024）：角色每多一層就往上這麼多 */
export const HILL_LAYER_T = 96;
/** 一層的畫框：上緣橢圓中心在 y=100，下面留厚度＋橢圓弧度 */
const BOX_H = 300;
const TOP_Y = 100;
const CX = CANVAS_W / 2;
/** 橢圓扁的程度，跟玻璃台座同一個視角（96 / 468） */
const FLAT = 0.2;
/** 掉下來時從多高開始 */
const DROP = 560;

type Food = keyof typeof hillArt;
/** 由下往上；越上面越窄，一點點左右錯開，看起來是隨手疊的 */
const LAYERS: readonly { food: Food; rx: number; dx: number }[] = [
  { food: 'pancake', rx: 404, dx: 0 },
  { food: 'burger', rx: 386, dx: -10 },
  { food: 'donut', rx: 366, dx: 12 },
  { food: 'toast', rx: 344, dx: -12 },
  { food: 'cake', rx: 324, dx: 6 },
];

// ---------------------------------------------------------------------------
// 形狀（都只算一次）

/** 圓餅的側面：兩側微微鼓起 */
function sidePath(rx: number, from = 0, to = HILL_LAYER_T, bulge = 14): string {
  const ry = rx * FLAT;
  const y0 = TOP_Y + from;
  const y1 = TOP_Y + to;
  const h = to - from;
  return (
    `M${CX - rx} ${y0} C${CX - rx - bulge} ${y0 + h * 0.3} ${CX - rx - bulge} ${y0 + h * 0.7} ${CX - rx} ${y1}` +
    ` A${rx} ${ry} 0 0 0 ${CX + rx} ${y1}` +
    ` C${CX + rx + bulge} ${y0 + h * 0.7} ${CX + rx + bulge} ${y0 + h * 0.3} ${CX + rx} ${y0}` +
    ` A${rx} ${ry} 0 0 1 ${CX - rx} ${y0} Z`
  );
}

/** 整個頂面＋沿著前緣往下流的波浪（糖漿、糖霜、起司、鮮奶油、生菜） */
function dripPath(rx: number, at: number, drop: (t: number) => number): string {
  const ry = rx * FLAT;
  const y = TOP_Y + at;
  const steps = 72;
  let d = `M${CX - rx} ${y} A${rx} ${ry} 0 0 1 ${CX + rx} ${y}`;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps; // 0＝右、1＝左
    const a = Math.PI * t;
    const px = CX + rx * Math.cos(a);
    const py = y + ry * Math.sin(a) + drop(t);
    d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
  }
  return `${d} Z`;
}

/** 圓圓的波浪：n 個波、深 depth；兩端收細 */
const wave = (n: number, depth: number, base: number) => (t: number) =>
  (base + depth * (0.5 - 0.5 * Math.cos(2 * Math.PI * n * t))) * Math.min(1, t * 9, (1 - t) * 9);
/** 長短不一的滴流 */
const drips = (n: number, depth: number, base: number) => (t: number) =>
  wave(n, depth, base)(t) * (0.65 + 0.35 * Math.sin(t * 11 + 0.8));

const SHAPE = LAYERS.map(({ food, rx }) => {
  switch (food) {
    case 'pancake':
      return { side: sidePath(rx), drip: dripPath(rx * 0.97, 2, drips(6, 44, 8)) };
    case 'burger':
      return { side: sidePath(rx), drip: dripPath(rx * 1.03, 34, wave(11, 16, 12)) };
    case 'donut':
      return {
        side: sidePath(rx, 0, HILL_LAYER_T, 26),
        drip: dripPath(rx * 1.02, 2, wave(7, 22, 20)),
      };
    case 'toast':
      return {
        side: sidePath(rx, 0, HILL_LAYER_T, 6),
        drip: dripPath(rx * 1.01, 2, drips(5, 46, 6)),
      };
    case 'cake':
      return {
        side: sidePath(rx, 0, HILL_LAYER_T, 4),
        drip: dripPath(rx * 1.02, 0, wave(9, 16, 18)),
      };
  }
});

/** 甜甜圈前緣的彩色糖粒：角度 0–1、離邊緣多深、轉幾度 */
const SPRINKLES = [
  [0.12, 8, 30],
  [0.22, 20, -40],
  [0.33, 10, 15],
  [0.43, 24, 60],
  [0.53, 10, -20],
  [0.63, 22, 35],
  [0.73, 8, -50],
  [0.84, 18, 20],
] as const;

// ---------------------------------------------------------------------------

const Layer = memo(function Layer({ index }: { index: number }) {
  const layer = LAYERS[index];
  const shape = SHAPE[index];
  const uid = useId().replace(/\W/g, '');
  if (!layer || !shape) return null;
  const { food, rx } = layer;
  const c = hillArt[food];
  const ry = rx * FLAT;
  // 漸層 id 不能重複：網頁版整頁共用，會抓到藏在後面那一頁的同名漸層、變成透明
  const side = `hill-side-${uid}`;
  const top = `hill-top-${uid}`;
  const rim = (t: number, deep: number) => ({
    x: CX + rx * Math.cos(Math.PI * t),
    y: TOP_Y + ry * Math.sin(Math.PI * t) + deep,
  });
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${CANVAS_W} ${BOX_H}`}>
      <Defs>
        <LinearGradient id={side} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.side[0]} />
          <Stop offset="1" stopColor={c.side[1]} />
        </LinearGradient>
        <LinearGradient id={top} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.top[0]} />
          <Stop offset="1" stopColor={c.top[1]} />
        </LinearGradient>
      </Defs>
      <Path d={shape.side} fill={`url(#${side})`} />
      {food === 'burger' ? (
        <>
          {/* 漢堡：下層麵包露出一截 → 肉排 → 生菜 → 上層麵包 */}
          <Path d={sidePath(rx * 1.01, 34, 62, 8)} fill={hillArt.burger.patty} />
          <Path d={shape.drip} fill={hillArt.burger.leaf} />
          <Path d={sidePath(rx, 0, 34, 10)} fill={`url(#${side})`} />
          <Ellipse cx={CX} cy={TOP_Y} rx={rx} ry={ry} fill={`url(#${top})`} />
        </>
      ) : (
        <Path d={shape.drip} fill={`url(#${top})`} />
      )}
      {food === 'cake' ? (
        <Path d={sidePath(rx * 0.995, 52, 62, 2)} fill={hillArt.cake.jam} opacity={0.9} />
      ) : null}
      {food === 'donut'
        ? SPRINKLES.map(([t, deep, turn], i) => {
            const p = rim(t, deep);
            return (
              <G key={t} transform={`translate(${p.x} ${p.y}) rotate(${turn})`}>
                <Rect
                  x={-13}
                  y={-5}
                  width={26}
                  height={10}
                  rx={5}
                  fill={hillArt.donut.sprinkles[i % hillArt.donut.sprinkles.length]}
                />
              </G>
            );
          })
        : null}
      {/* 左上的亮面，跟 3D 公仔同一個光源 */}
      <Ellipse
        cx={CX - rx * 0.42}
        cy={TOP_Y - ry * 0.45}
        rx={rx * 0.3}
        ry={ry * 0.2}
        fill={c.shine}
        opacity={0.55}
      />
      {food === 'toast' ? (
        <>
          <Circle cx={rim(0.28, 30).x} cy={rim(0.28, 6).y} r={9} fill={c.shine} opacity={0.6} />
          <Circle cx={rim(0.62, 30).x} cy={rim(0.62, 8).y} r={7} fill={c.shine} opacity={0.6} />
        </>
      ) : null}
    </Svg>
  );
});

type FallingLayerProps = {
  index: number;
  /** 現在疊到第幾層（小數＝正在加或減那一層） */
  level: SharedValue<number>;
  /** 1＝往上疊（從上面掉下來）；-1＝往下減（往旁邊滑走） */
  direction: SharedValue<number>;
  k: number;
  top: number;
};

function FallingLayer({ index, level, direction, k, top }: FallingLayerProps) {
  const dx = LAYERS[index]?.dx ?? 0;
  const animated = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, level.get() - index));
    const away = 1 - p;
    const growing = direction.get() > 0;
    const sideways = index % 2 === 0 ? 1 : -1;
    return {
      opacity: Math.min(1, p * 3),
      transform: [
        { translateX: dx * k + (growing ? 0 : away * away * sideways * CANVAS_W * 0.55 * k) },
        { translateY: growing ? -DROP * (1 - p * p) * k : away * away * 60 * k },
        { rotate: growing ? '0deg' : `${away * sideways * 10}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[styles.layer, { top, width: CANVAS_W * k, height: BOX_H * k }, animated]}
      pointerEvents="none"
    >
      <Layer index={index} />
    </Animated.View>
  );
}

type FoodHillProps = {
  /** 最多畫到第幾層（動畫進行中＝前後較高的那個） */
  count: number;
  level: SharedValue<number>;
  direction: SharedValue<number>;
  /** 畫布座標 → pt */
  k: number;
  /** 最底層踩在哪個高度（pt） */
  baseY: number;
};

/** 食物小山：程式畫的一層層食物，疊在台座上、角色腳下。純裝飾，層數由 domain/hill.ts 決定。 */
export function FoodHill({ count, level, direction, k, baseY }: FoodHillProps) {
  return LAYERS.slice(0, count).map((layer, i) => (
    <FallingLayer
      key={layer.food}
      index={i}
      level={level}
      direction={direction}
      k={k}
      top={baseY - ((i + 1) * HILL_LAYER_T + TOP_Y) * k}
    />
  ));
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0 },
});
