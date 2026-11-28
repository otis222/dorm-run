import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { Complexion } from '@/domain/avatar';
import { hairIndex, outfitLayer } from '@/domain/avatar';
import type { BodyBase } from '@/domain/rules';
import type { AvatarConfig } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { motion } from '@/theme/tokens';

import { avatarAssets, avatarLayout, type AvatarAssetName } from './assetMap';

/** 畫布 1024×1536，腳底中心 (512,1480)；台座 1024×320 中心約在 y=190 */
export const CANVAS_W = 1024;
export const CANVAS_H = 1536;
const PLATFORM_H = 320;
const PLATFORM_TOP = 1290;
const TOTAL_H = PLATFORM_TOP + PLATFORM_H; // 1610
/** 縮放錨點：腳底（1480 / 1536） */
const FEET_ORIGIN = '50% 96.35%';
/** 頭髮擺動的支點：頭的中心（跟著頭身比例，由占位圖產生器寫在 assetMap.ts） */
const HEAD_ORIGIN = `50% ${((avatarLayout.headCenterY / CANVAS_H) * 100).toFixed(2)}%`;

const PUFF_MAX = 3;
const PUFF_SPRING = { damping: 8, stiffness: 120 };

export type AvatarViewer = 'self' | 'friend';

/** 表情（覆蓋眼睛／嘴巴）：小精靈反應、完成任務時用 */
export type AvatarExpression = 'neutral' | 'happy' | 'surprised' | 'sleepy';

const EXPRESSION_LAYERS: Record<
  Exclude<AvatarExpression, 'neutral'>,
  { eyes?: string; mouth?: string }
> = {
  happy: { eyes: 'eyes_3', mouth: 'mouth_smile' },
  surprised: { mouth: 'mouth_o' },
  sleepy: { eyes: 'eyes_closed', mouth: 'mouth_1' },
};

export type AvatarProps = {
  config: AvatarConfig;
  /** 真實體型只有本人看得到；viewer='friend' 一律畫 normal（docs/04 §7.2） */
  bodyBase: BodyBase;
  /** 0–3 */
  puff?: number;
  complexion?: Complexion;
  pimples?: boolean;
  /** 角色寬度（pt） */
  width: number;
  viewer?: AvatarViewer;
  showPlatform?: boolean;
  expression?: AvatarExpression;
  /** 眨眼、呼吸、頭髮擺動（預設開；清單裡的小縮圖關掉省電） */
  alive?: boolean;
  /**
   * S02 開場用：0＝圓滾滾沒精神 → 1＝標準有活力，由滑桿的 shared value 驅動（UI thread）。
   * 有給時會忽略 bodyBase／puff／complexion／pimples。
   */
  transition?: SharedValue<number>;
  accessibilityLabel?: string;
  style?: ViewStyle;
};

function asset(name: string): number | null {
  return name in avatarAssets ? avatarAssets[name as AvatarAssetName] : null;
}

function Layer({ name, tint }: { name: string; tint?: string }) {
  const source = asset(name);
  if (source === null) return null; // 缺素材時不畫，不閃退
  return (
    <Image
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      tintColor={tint}
      accessible={false}
    />
  );
}

/** 穿好衣服的身體（脖子以下）；衣服圖層缺檔時退回 body_*（docs/04 §7.1） */
function bodyLayer(outfit: string, base: BodyBase): string {
  const name = outfitLayer(outfit, base);
  return name in avatarAssets ? name : `body_${base}`;
}

/**
 * 3–6 秒眨一次眼（參考 Keshin2D 的「活著」感）；偶爾連眨兩下。
 * 張開的眼睛淡出、閉眼線淡入（不用膚色補丁，換畫風也對得上）。
 */
function useBlink(enabled: boolean) {
  const blink = useSharedValue(0);
  useEffect(() => {
    if (!enabled) {
      blink.set(0);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          const close = withSequence(
            withTiming(1, { duration: 50 }),
            withDelay(90, withTiming(0, { duration: 70 })),
          );
          blink.set(Math.random() < 0.2 ? withSequence(close, withDelay(120, close)) : close);
          schedule();
        },
        3000 + Math.random() * 3000,
      );
    };
    schedule();
    return () => {
      clearTimeout(timer);
      blink.set(0);
    };
  }, [enabled, blink]);
  const open = useAnimatedStyle(() => ({ opacity: 1 - blink.get() }));
  const closed = useAnimatedStyle(() => ({ opacity: blink.get() }));
  return { open, closed };
}

export function Avatar({
  config,
  bodyBase,
  puff = 0,
  complexion = 'normal',
  pimples = false,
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
  const reduceMotion = useReducedMotion();
  const animate = alive && !reduceMotion;
  const hair = hairIndex(config.hair);
  const face = expression === 'neutral' ? {} : EXPRESSION_LAYERS[expression];

  // 膨脹：spring 帶 overshoot（docs/04 §5）；減少動態時改直接淡入
  const puffSV = useSharedValue(puff);
  useEffect(() => {
    const target = Math.max(0, Math.min(PUFF_MAX, puff));
    puffSV.set(
      reduceMotion
        ? withTiming(target, { duration: motion.transition })
        : withSpring(target, PUFF_SPRING),
    );
  }, [puff, reduceMotion, puffSV]);

  // 呼吸（身體很輕地上下起伏）與頭髮擺動
  const breath = useSharedValue(0);
  const sway = useSharedValue(0);
  useEffect(() => {
    if (!animate) {
      breath.set(0);
      sway.set(0);
      return;
    }
    breath.set(
      withRepeat(
        withSequence(withTiming(1, { duration: 1800 }), withTiming(0, { duration: 1800 })),
        -1,
      ),
    );
    sway.set(
      withRepeat(
        withSequence(withTiming(1, { duration: 1400 }), withTiming(-1, { duration: 1400 })),
        -1,
        true,
      ),
    );
  }, [animate, breath, sway]);

  const breathStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 + 0.012 * breath.get() }],
  }));
  const hairBackStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${sway.get() * 1.2}deg` }],
  }));
  const hairFrontStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${sway.get() * 0.8}deg` }],
  }));
  // 頭飾跟著前髮一起晃（眉毛夾在中間，所以分開一層）
  const accStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${sway.get() * 0.8}deg` }],
  }));
  const blink = useBlink(animate && expression === 'neutral');

  const bodyStyle = useAnimatedStyle(() => {
    const p = transition ? PUFF_MAX * (1 - transition.get()) : puffSV.get();
    return { transform: [{ scaleX: 1 + 0.06 * p }, { scaleY: 1 + 0.02 * p }] };
  });
  const cheeksStyle = useAnimatedStyle(() => {
    const p = transition ? PUFF_MAX * (1 - transition.get()) : puffSV.get();
    return { opacity: interpolate(p, [1.5, 2], [0, 1], 'clamp') };
  });
  // 體型交叉淡化只在中間一小段發生（0.4–0.6），減少兩個身體同時半透明的重影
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
          <Layer name={config.platform} />
        </View>
      ) : null}

      <Animated.View
        style={[styles.abs, styles.feet, { top: 0, width, height: CANVAS_H * scale }, breathStyle]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.head, hairBackStyle]}>
          <Layer name={`hair_back_${hair}_fill`} tint={config.hairColor} />
          <Layer name={`hair_back_${hair}_line`} />
        </Animated.View>

        {transition ? (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, styles.feet, bodyStyle, fromRound]}>
              <Layer name={bodyLayer(config.outfit, 'round')} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.feet, bodyStyle, toNormal]}>
              <Layer name={bodyLayer(config.outfit, 'normal')} />
            </Animated.View>
          </>
        ) : (
          <Animated.View style={[StyleSheet.absoluteFill, styles.feet, bodyStyle]}>
            <Layer name={bodyLayer(config.outfit, base)} />
          </Animated.View>
        )}

        <Layer name={config.face} />
        <Animated.View style={[StyleSheet.absoluteFill, cheeksStyle]}>
          <Layer name="cheeks_puff" />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, blink.open]}>
          <Layer name={face.eyes ?? config.eyes} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, blink.closed]}>
          <Layer name="eyes_closed" />
        </Animated.View>
        <Layer name={face.mouth ?? config.mouth} />
        <Layer name="blush" />

        {transition ? (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, tiredFade]}>
              <Layer name="overlay_tired" />
              <Layer name="overlay_pimples" />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, glowFade]}>
              <Layer name="overlay_glow" />
            </Animated.View>
          </>
        ) : (
          <>
            {complexion === 'tired' ? <Layer name="overlay_tired" /> : null}
            {complexion === 'tired' && pimples ? <Layer name="overlay_pimples" /> : null}
            {complexion === 'glow' ? <Layer name="overlay_glow" /> : null}
          </>
        )}

        <Animated.View style={[StyleSheet.absoluteFill, styles.head, hairFrontStyle]}>
          <Layer name={`hair_front_${hair}_fill`} tint={config.hairColor} />
          <Layer name={`hair_front_${hair}_line`} />
        </Animated.View>
        {/* 眉毛畫在前髮上面（二次元慣例：眉毛透過瀏海看得到）；頭飾再蓋在最上面 */}
        <Layer name={config.brows} />
        {config.acc ? (
          <Animated.View style={[StyleSheet.absoluteFill, styles.head, accStyle]}>
            <Layer name={config.acc} />
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0 },
  feet: { transformOrigin: FEET_ORIGIN },
  head: { transformOrigin: HEAD_ORIGIN },
});
