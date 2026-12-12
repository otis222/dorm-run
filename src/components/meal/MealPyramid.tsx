import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { Sprite, type SpriteMood } from '@/components/avatar';
import { Button, Card, Icon, Pill, Text, type IconName } from '@/components/ui';
import type { Layer, Pyramid, PyramidTone } from '@/domain/pyramid';
import { t } from '@/i18n/zh-TW';
import { usePalette } from '@/theme/scheme';
import { colors, pyramidArt, radius, space, type ColorName } from '@/theme/tokens';

/** 一層的高度與層間距（SVG 座標＝畫面 pt，三層疊起來剛好是一個三角形） */
const LAYER_H = 58;
const GAP = 6;
const TOTAL_H = LAYER_H * 3 + GAP * 2;
const EDGE = 2;

type Fill = Exclude<keyof typeof pyramidArt, 'glow'>;

type MealPyramidProps = {
  pyramid: Pyramid;
  /** 偏油偏甜而且這餐有債時才給：讓人自己選要怎麼還 */
  onRepay?: () => void;
};

/**
 * 這餐的食物金字塔（S09）：油脂與糖／蛋白質／主食｜蔬果。
 * 均衡＝三層都亮＋綠色卡；偏油偏甜＝最上層亮橘＋奶油色卡。不用紅色、不閃爍（docs/03 §9-6）。
 */
export function MealPyramid({ pyramid, onRepay }: MealPyramidProps) {
  const { tone, top, protein, grain, veg } = pyramid;
  const rich = top.oily || top.sweet;
  const c = t.meal.pyramid;
  const palette = usePalette();
  const topStatus = rich
    ? c.richLayer(top.oily, top.sweet)
    : top.items.length > 0
      ? c.topLittle
      : c.topNone;

  return (
    <Card>
      <View style={styles.header}>
        <Text variant="headline" accessibilityRole="header">
          {c.title}
        </Text>
        <Pill label={c.badge(tone, top.oily, top.sweet)} tone={BADGE_TONE[tone]} size="md" />
      </View>

      <View style={styles.layers}>
        <LayerRow
          order={2}
          name={c.top}
          hint={c.topHint}
          food={top.items.join('、')}
          status={topStatus}
          pieces={[{ fill: rich ? 'rich' : 'oil', icon: rich ? RICH_ICON(top.oily) : null }]}
        />
        <LayerRow
          order={1}
          name={c.protein}
          hint={c.proteinHint}
          food={protein.items.join('、')}
          status={c.level[protein.level]}
          pieces={[piece(protein, 'protein')]}
        />
        <LayerRow
          order={0}
          name={c.base}
          hint={c.baseHint}
          food={[...new Set([...grain.items.slice(0, 1), ...veg.items.slice(0, 1)])].join('、')}
          status={c.baseStatus(grain.level, veg.level !== 'none')}
          pieces={[piece(grain, 'grain'), piece(veg, 'veg')]}
        />
      </View>

      <View style={[styles.tip, { backgroundColor: palette[TIP_BG[tone]] }]}>
        <View style={styles.tipText}>
          <Text variant="headline">{c.tipTitle[tone]}</Text>
          <Text variant="subhead">{c.tipBody(tone, top, pyramid.missing)}</Text>
        </View>
        <Sprite size={84} mood={tipMood(pyramid)} />
      </View>
      {onRepay ? <Button kind="secondary" icon="walk" label={c.toRepay} onPress={onRepay} /> : null}
    </Card>
  );
}

const BADGE_TONE = {
  balanced: 'mint',
  rich: 'warm',
  partial: 'butter',
  light: 'sky',
  energy: 'mint',
} as const satisfies Record<PyramidTone, string>;

const TIP_BG = {
  balanced: 'mintSoft',
  rich: 'butterSoft',
  partial: 'butterSoft',
  light: 'skySoft',
  energy: 'mintSoft',
} as const satisfies Record<PyramidTone, ColorName>;

const RICH_ICON = (oily: boolean): IconName => (oily ? 'water' : 'cube-outline');

function tipMood({ tone, top }: Pyramid): SpriteMood {
  if (tone === 'balanced') return 'proud';
  if (tone === 'energy') return 'energy';
  if (tone === 'rich') return top.oily ? 'oily' : 'sugary';
  return 'ok';
}

type Piece = { fill: Fill; icon: IconName | null };

const piece = (layer: Layer, fill: 'protein' | 'grain' | 'veg'): Piece =>
  layer.level === 'none'
    ? { fill: 'empty', icon: 'plus' }
    : { fill, icon: layer.level === 'ok' ? 'check-bold' : null };

/** 一列：左邊這層是什麼、中間一塊金字塔、右邊這餐吃了什麼。order 0＝最下層（先出現） */
function LayerRow({
  order,
  name,
  hint,
  food,
  status,
  pieces,
}: {
  order: 0 | 1 | 2;
  name: string;
  hint: string;
  food: string;
  status: string;
  pieces: Piece[];
}) {
  const reduceMotion = useReducedMotion();
  // 由下往上輕輕彈大。從 0.8 開始、不從看不見開始：動畫沒跑到也看得到內容
  const scale = useSharedValue(reduceMotion ? 1 : 0.8);
  useEffect(() => {
    if (reduceMotion) return;
    scale.set(withDelay(120 + order * 140, withSpring(1, { damping: 11, stiffness: 170 })));
  }, [reduceMotion, order, scale]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={t.meal.pyramid.a11yLayer(name, food, status)}
    >
      <View style={styles.side}>
        <Text variant="subhead" align="right">
          {name}
        </Text>
        <Text variant="caption" color="textMuted" align="right">
          {hint}
        </Text>
      </View>
      <Animated.View style={[styles.shape, popStyle]}>
        <LayerShape order={order} pieces={pieces} />
      </Animated.View>
      <View style={styles.side}>
        {food ? (
          <Text variant="subhead" numberOfLines={2}>
            {food}
          </Text>
        ) : null}
        <Text variant="caption" color="textMuted">
          {status}
        </Text>
      </View>
    </View>
  );
}

/** 一層的梯形（最上層是三角形）；有兩塊時從中間切開 */
function LayerShape({ order, pieces }: { order: 0 | 1 | 2; pieces: Piece[] }) {
  const [width, setWidth] = useState(0);
  const mid = width / 2;
  const yTop = (2 - order) * (LAYER_H + GAP);
  const half = (y: number) => (y / TOTAL_H) * (mid - EDGE);
  const a = half(yTop);
  const b = half(yTop + LAYER_H);
  const split = pieces.length === 2;
  const glow = pieces[0]?.fill === 'rich';
  // 圖示放在那一塊的中間；三角形的視覺重心偏下
  const iconY = order === 2 ? LAYER_H * 0.66 : LAYER_H / 2;

  return (
    <View style={styles.canvas} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <>
          <Svg width={width} height={LAYER_H}>
            <Defs>
              {pieces.map((p, i) => (
                <LinearGradient key={i} id={`py-${order}-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={pyramidArt[p.fill].from} />
                  <Stop offset="1" stopColor={pyramidArt[p.fill].to} />
                </LinearGradient>
              ))}
              {glow ? (
                <RadialGradient id="py-glow" cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0.35" stopColor={pyramidArt.glow} stopOpacity={0.6} />
                  <Stop offset="1" stopColor={pyramidArt.glow} stopOpacity={0} />
                </RadialGradient>
              ) : null}
            </Defs>
            {/* 偏油偏甜的柔光：靜態、不閃（iOS 不支援 dropShadow filter，所以畫在 SVG 裡） */}
            {glow ? (
              <Ellipse
                cx={mid}
                cy={LAYER_H / 2}
                rx={Math.min(mid, 64)}
                ry={LAYER_H / 2}
                fill="url(#py-glow)"
              />
            ) : null}
            {pieces.map((p, i) => {
              const left = split && i === 1 ? mid + EDGE : undefined;
              const right = split && i === 0 ? mid - EDGE : undefined;
              const y0 = EDGE;
              const y1 = LAYER_H - EDGE;
              const d = [
                `M${left ?? mid - a} ${y0}`,
                `L${right ?? mid + a} ${y0}`,
                `L${right ?? mid + b} ${y1}`,
                `L${left ?? mid - b} ${y1}`,
                'Z',
              ].join(' ');
              return (
                <Path
                  key={i}
                  d={d}
                  fill={`url(#py-${order}-${i})`}
                  stroke={pyramidArt[p.fill].line}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeDasharray={p.fill === 'empty' ? '5 4' : undefined}
                />
              );
            })}
          </Svg>
          {pieces.map((p, i) => {
            if (!p.icon) return null;
            const size = 22;
            const x = split ? mid + (i === 0 ? -1 : 1) * ((a + b) / 4) : mid;
            return (
              <View
                key={i}
                style={[styles.icon, { left: x - size / 2, top: iconY - size / 2 }]}
                pointerEvents="none"
              >
                <Icon name={p.icon} size={size} color={colors.ink} />
              </View>
            );
          })}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  layers: { gap: GAP, paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  side: { flex: 1 },
  shape: { flex: 1.9, maxWidth: 230 },
  canvas: { height: LAYER_H },
  icon: { position: 'absolute' },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
  },
  tipText: { flex: 1, gap: space.xs },
});
