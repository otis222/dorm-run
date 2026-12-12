import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui';
import type { Complexion } from '@/domain/avatar';
import { characterImage, displayBuild } from '@/domain/avatar';
import type { BodyBase } from '@/domain/rules';
import type { AvatarConfig } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { colors, motion, spring } from '@/theme/tokens';

import { characterAssets, characterLayout, type CharacterAssetName } from './characterMap';
import { FoodHill, HILL_LAYER_T } from './FoodHill';
import { GlassPlatform } from './GlassPlatform';
import { AvatarLayer as Layer, CANVAS_H, CANVAS_W } from './layers';
import { useHill } from './useHill';

export { CANVAS_H, CANVAS_W } from './layers';

/** 台座 1024×320 中心約在 y=190 */
const PLATFORM_H = 320;
const PLATFORM_TOP = 1290;
const TOTAL_H = PLATFORM_TOP + PLATFORM_H; // 1610
/** 含台座時的高寬比（排版時用來算角色能放多寬） */
export const AVATAR_STAGE_ASPECT = TOTAL_H / CANVAS_W;
/** 食物小山踩在台座盤面的高度（盤面中心 y≈1458，往前一點點） */
const HILL_BASE = 1468;
/** 縮放錨點：腳底（1480 / 1536） */
const FEET_ORIGIN = '50% 96.35%';
/** 找不到頭部框時的預設（舊比例） */
const FALLBACK_HEAD = { x: 292, y: 68, size: 440 };

/** 螢幕夠高（pt）才讓小山把舞台撐高一點；矮螢幕總高度不變、角色縮小，下面的按鈕不會被擠走 */
const TALL_SCREEN = 740;

/**
 * 有食物小山時角色要畫多寬：五層時約縮成 0.87 倍（矮螢幕 0.77 倍）。
 * layers 給「這個畫面會出現的最高層」，動畫途中大小才不會跳。
 */
export function hillWidth(width: number, layers: number, screenHeight: number): number {
  const extra = (layers * HILL_LAYER_T) / TOTAL_H;
  return width / (1 + extra * (screenHeight >= TALL_SCREEN ? 0.5 : 1));
}

export type AvatarViewer = 'self' | 'friend';

/** 狀態（小精靈反應、完成任務時用）：整隻圖表情是固定的，改在頭旁邊冒一個小圖示 */
export type AvatarExpression = 'neutral' | 'happy' | 'surprised' | 'sleepy';

const EXPRESSION_ICON: Record<Exclude<AvatarExpression, 'neutral'>, IconName> = {
  happy: 'heart',
  surprised: 'exclamation-thick',
  sleepy: 'sleep',
};

type BaseProps = {
  config: AvatarConfig;
  /** 真實體型只有本人看得到；viewer='friend' 一律從 normal 起算（docs/04 §7.2） */
  bodyBase: BodyBase;
  /** 0–3：2 級胖一號、3 級再胖一號（換圖，不拉寬） */
  puff?: number;
  complexion?: Complexion;
  /** 舊的痘痘圖層（v3 整隻圖不畫在臉上；保留參數相容） */
  pimples?: boolean;
  /** 角色寬度（pt） */
  width: number;
  showPlatform?: boolean;
  expression?: AvatarExpression;
  /** 呼吸起伏（預設開；清單裡的小縮圖關掉省電） */
  alive?: boolean;
  /**
   * S02 開場用：0＝圓滾滾沒精神 → 1＝標準有活力，由滑桿的 shared value 驅動（UI thread）。
   * 有給時會忽略 bodyBase／puff／complexion。
   */
  transition?: SharedValue<number>;
  accessibilityLabel?: string;
  style?: ViewStyle;
};

/**
 * 食物小山（domain/hill.ts 的 hillLayers）只給本人看：好友從層數就猜得出還債點，
 * 所以傳 hill 一定要明寫 viewer="self"（型別會擋），好友畫面不會因為漏寫 viewer 就畫出來。
 */
type HillProps =
  | { viewer?: AvatarViewer; hill?: undefined; hillRoom?: undefined }
  | {
      viewer: 'self';
      /** 幾層（要有台座才畫）；undefined＝資料還沒載入，先不畫 */
      hill: number | undefined;
      /** 層數會在畫面上變化時才給：變化前後較高的層數，先留好高度，並播掉落／滑走的動畫 */
      hillRoom?: number;
    };

export type AvatarProps = BaseProps & HillProps;

function headBoxOf(name: string) {
  return characterLayout[name as CharacterAssetName]?.headBox ?? FALLBACK_HEAD;
}

/** 一整隻角色（1024×1536 畫布）；換體型時淡入淡出；缺圖不畫、不閃退 */
function Figure({ name }: { name: string }) {
  const source = characterAssets[name as CharacterAssetName] ?? null;
  if (source === null) return null;
  return (
    <Image
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      transition={motion.transition}
      accessible={false}
    />
  );
}

/** 頭旁邊的小圖示（畫布座標換算成 pt） */
function Badge({
  icon,
  color,
  size,
  left,
  top,
}: {
  icon: IconName;
  color: string;
  size: number;
  left: number;
  top: number;
}) {
  return (
    <View style={[styles.badge, { left, top }]} pointerEvents="none">
      <Icon name={icon} size={size} color={color} />
    </View>
  );
}

/**
 * 氣色特效（整隻圖的臉不能換，所以畫在角色周圍）：
 * 疲憊＝頭上一朵灰灰的小雲＋一滴汗；有活力＝頭旁邊幾顆閃亮光點。
 */
function Aura({
  complexion,
  head,
  k,
}: {
  complexion: Complexion;
  head: { x: number; y: number; size: number };
  k: number;
}) {
  const s = Math.max(12, head.size * k * 0.22);
  const L = (x: number) => x * k - s / 2;
  if (complexion === 'tired') {
    return (
      <>
        <Badge
          icon="weather-cloudy"
          color={colors.textMuted}
          size={s * 1.3}
          left={L(head.x + head.size * 0.12)}
          top={L(head.y - head.size * 0.02)}
        />
        <Badge
          icon="water"
          color={colors.sky}
          size={s * 0.8}
          left={L(head.x + head.size * 0.95)}
          top={L(head.y + head.size * 0.35)}
        />
      </>
    );
  }
  if (complexion === 'glow') {
    return (
      <>
        <Badge
          icon="star-four-points"
          color={colors.butterLip}
          size={s}
          left={L(head.x + head.size * 0.02)}
          top={L(head.y + head.size * 0.18)}
        />
        <Badge
          icon="star-four-points"
          color={colors.butterLip}
          size={s * 0.7}
          left={L(head.x + head.size * 1.0)}
          top={L(head.y + head.size * 0.05)}
        />
        <Badge
          icon="shimmer"
          color={colors.butterLip}
          size={s * 0.9}
          left={L(head.x + head.size * 0.98)}
          top={L(head.y + head.size * 0.72)}
        />
      </>
    );
  }
  return null;
}

/**
 * 角色（v3 整隻斜側面公仔，docs/04 §7）：台座＋一整隻圖＋周圍特效。
 * 體型圖＝displayBuild(體型, 膨脹)；換圖時彈一下（減少動態時只淡入）；呼吸時整隻輕輕上下起伏。
 */
export function Avatar({
  config,
  bodyBase,
  puff = 0,
  complexion = 'normal',
  width,
  viewer = 'self',
  showPlatform = false,
  hill,
  hillRoom,
  expression = 'neutral',
  alive = true,
  transition,
  accessibilityLabel,
  style,
}: AvatarProps) {
  const scale = width / CANVAS_W;
  const canHill = showPlatform && viewer === 'self';
  const layers = (canHill ? hill : undefined) ?? 0;
  const pile = useHill(canHill ? hill : undefined, scale, hillRoom !== undefined);
  // 小山往上長：整個舞台往下挪，讓出頭上的空間
  const top = canHill ? Math.max(layers, hillRoom ?? 0) * HILL_LAYER_T * scale : 0;
  const height = (showPlatform ? TOTAL_H : CANVAS_H) * scale + top;
  const base: BodyBase = viewer === 'friend' ? 'normal' : bodyBase;
  const build = displayBuild(base, puff);
  const name = characterImage(config.character, build);
  const head = headBoxOf(name);
  const reduceMotion = useReducedMotion();
  const animate = alive && !reduceMotion;

  // 換體型（膨脹／消風）：橫向先撐一下再彈回（docs/04 §5 的 spring 帶 overshoot）
  const bounce = useSharedValue(0);
  const lastBuild = useRef(build);
  useEffect(() => {
    if (lastBuild.current === build) return;
    lastBuild.current = build;
    if (reduceMotion) return;
    bounce.set(withSequence(withTiming(1, { duration: 120 }), withSpring(0, spring(6))));
  }, [build, reduceMotion, bounce]);

  // 呼吸（整隻很輕地上下起伏）
  const breath = useSharedValue(0);
  useEffect(() => {
    if (!animate) {
      breath.set(0);
      return;
    }
    breath.set(
      withRepeat(
        withSequence(withTiming(1, { duration: 1800 }), withTiming(0, { duration: 1800 })),
        -1,
      ),
    );
  }, [animate, breath]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { scaleX: 1 + 0.06 * bounce.get() },
      { scaleY: 1 + 0.012 * breath.get() - 0.03 * bounce.get() },
    ],
  }));
  // S02：圓滾滾 → 標準，只在中間一小段交叉淡化（0.4–0.6），減少兩張同時半透明的重影
  const fromRound = useAnimatedStyle(() => ({
    opacity: transition ? interpolate(transition.get(), [0.4, 0.6], [1, 0], 'clamp') : 0,
  }));
  const toNormal = useAnimatedStyle(() => ({
    opacity: transition ? interpolate(transition.get(), [0.4, 0.6], [0, 1], 'clamp') : 0,
  }));
  const tiredFade = useAnimatedStyle(() => ({
    opacity: transition ? interpolate(transition.get(), [0, 0.7], [1, 0], 'clamp') : 0,
  }));
  const glowFade = useAnimatedStyle(() => ({
    opacity: transition ? interpolate(transition.get(), [0.6, 1], [0, 1], 'clamp') : 0,
  }));

  const a11y =
    accessibilityLabel ??
    t.avatar.a11y(Math.round(puff), t.avatar.complexion[complexion]) +
      (layers > 0 ? t.avatar.hillA11y(layers) : '');
  const roundHead = headBoxOf(characterImage(config.character, 'round'));
  const normalHead = headBoxOf(characterImage(config.character, 'normal'));
  const badgeSize = Math.max(14, head.size * scale * 0.24);

  return (
    <View
      style={[{ width, height }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={a11y}
    >
      {showPlatform ? (
        <View
          style={[
            styles.abs,
            { top: top + PLATFORM_TOP * scale, width, height: PLATFORM_H * scale },
          ]}
        >
          {config.platform === 'platform_basic' ? (
            <GlassPlatform />
          ) : (
            <Layer name={config.platform} />
          )}
        </View>
      ) : null}

      {/* 小山跟角色一起晃，軸心在小山底部 */}
      <Animated.View
        style={[
          styles.abs,
          { top, width, height: CANVAS_H * scale },
          { transformOrigin: [width / 2, HILL_BASE * scale, 0] },
          pile.swayStyle,
        ]}
      >
        {pile.count > 0 ? (
          <FoodHill
            count={pile.count}
            level={pile.level}
            direction={pile.direction}
            k={scale}
            baseY={HILL_BASE * scale}
          />
        ) : null}
        <Animated.View style={[StyleSheet.absoluteFill, pile.liftStyle]}>
          <Animated.View
            style={[
              styles.abs,
              styles.feet,
              { top: 0, width, height: CANVAS_H * scale },
              bodyStyle,
            ]}
          >
            {transition ? (
              <>
                <Animated.View style={[StyleSheet.absoluteFill, fromRound]}>
                  <Figure name={characterImage(config.character, 'round')} />
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, toNormal]}>
                  <Figure name={characterImage(config.character, 'normal')} />
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, tiredFade]} pointerEvents="none">
                  <Aura complexion="tired" head={roundHead} k={scale} />
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, glowFade]} pointerEvents="none">
                  <Aura complexion="glow" head={normalHead} k={scale} />
                </Animated.View>
              </>
            ) : (
              <>
                <Figure name={name} />
                <Aura complexion={complexion} head={head} k={scale} />
              </>
            )}
            {expression !== 'neutral' ? (
              <Badge
                icon={EXPRESSION_ICON[expression]}
                color={expression === 'happy' ? colors.roseLip : colors.ink}
                size={badgeSize}
                left={(head.x + head.size * 0.92) * scale - badgeSize / 2}
                top={(head.y + head.size * 0.02) * scale - badgeSize / 2}
              />
            ) : null}
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0 },
  feet: { transformOrigin: FEET_ORIGIN },
  badge: { position: 'absolute' },
});
