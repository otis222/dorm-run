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
import { colors, motion } from '@/theme/tokens';

import { characterAssets, characterLayout, type CharacterAssetName } from './characterMap';
import { GlassPlatform } from './GlassPlatform';
import { AvatarLayer as Layer, CANVAS_H, CANVAS_W } from './layers';

export { CANVAS_H, CANVAS_W } from './layers';

/** 台座 1024×320 中心約在 y=190 */
const PLATFORM_H = 320;
const PLATFORM_TOP = 1290;
const TOTAL_H = PLATFORM_TOP + PLATFORM_H; // 1610
/** 含台座時的高寬比（排版時用來算角色能放多寬） */
export const AVATAR_STAGE_ASPECT = TOTAL_H / CANVAS_W;
/** 縮放錨點：腳底（1480 / 1536） */
const FEET_ORIGIN = '50% 96.35%';
/** 找不到頭部框時的預設（舊比例） */
const FALLBACK_HEAD = { x: 292, y: 68, size: 440 };

export type AvatarViewer = 'self' | 'friend';

/** 狀態（小精靈反應、完成任務時用）：整隻圖表情是固定的，改在頭旁邊冒一個小圖示 */
export type AvatarExpression = 'neutral' | 'happy' | 'surprised' | 'sleepy';

const EXPRESSION_ICON: Record<Exclude<AvatarExpression, 'neutral'>, IconName> = {
  happy: 'heart',
  surprised: 'exclamation-thick',
  sleepy: 'sleep',
};

export type AvatarProps = {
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
  viewer?: AvatarViewer;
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
  expression = 'neutral',
  alive = true,
  transition,
  accessibilityLabel,
  style,
}: AvatarProps) {
  const scale = width / CANVAS_W;
  const height = (showPlatform ? TOTAL_H : CANVAS_H) * scale;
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
    bounce.set(withSequence(withTiming(1, { duration: 120 }), withSpring(0, { damping: 6 })));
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
    accessibilityLabel ?? t.avatar.a11y(Math.round(puff), t.avatar.complexion[complexion]);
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
          style={[styles.abs, { top: PLATFORM_TOP * scale, width, height: PLATFORM_H * scale }]}
        >
          {config.platform === 'platform_basic' ? (
            <GlassPlatform />
          ) : (
            <Layer name={config.platform} />
          )}
        </View>
      ) : null}

      <Animated.View
        style={[styles.abs, styles.feet, { top: 0, width, height: CANVAS_H * scale }, bodyStyle]}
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
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0 },
  feet: { transformOrigin: FEET_ORIGIN },
  badge: { position: 'absolute' },
});
