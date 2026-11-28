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
import {
  BLINK_EYES,
  buildLayer,
  expressionLayers,
  extraLayer,
  extraSlot,
  hairIndex,
} from '@/domain/avatar';
import type { BodyBase } from '@/domain/rules';
import type { AvatarConfig } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { motion } from '@/theme/tokens';

import { avatarLayout } from './assetMap';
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
/** 頭髮擺動的支點：頭的中心（跟著頭身比例，由占位圖產生器寫在 assetMap.ts） */
const HEAD_ORIGIN = `50% ${((avatarLayout.headCenterY / CANVAS_H) * 100).toFixed(2)}%`;

const PUFF_MAX = 3;
const PUFF_SPRING = { damping: 8, stiffness: 120 };

export type AvatarViewer = 'self' | 'friend';

/** 狀態表情（暫時蓋掉使用者選的表情）：小精靈反應、完成任務時用 */
export type AvatarExpression = 'neutral' | 'happy' | 'surprised' | 'sleepy';

const EXPRESSION_LAYERS: Record<
  Exclude<AvatarExpression, 'neutral'>,
  { eyes: string; mouth: string }
> = {
  happy: { eyes: 'eyes_happy', mouth: 'mouth_laugh' },
  surprised: { eyes: 'eyes_dot', mouth: 'mouth_o' },
  sleepy: { eyes: 'eyes_closed', mouth: 'mouth_smile' },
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

/**
 * 脖子以下（docs/04 §7.1）：身體 → 鞋子 → 下裝 → 上衣 → 身上配件。
 * 上衣圖層連手臂一起畫（手臂才會在身體前面）；上衣、下裝、身上配件每種體型一張，鞋子共用。
 */
function BodyStack({ config, base }: { config: AvatarConfig; base: BodyBase }) {
  const extra =
    config.extra && extraSlot(config.extra) === 'body' ? extraLayer(config.extra, base) : null;
  return (
    <>
      <Layer name={`body_${base}`} />
      <Layer name={config.shoes} />
      <Layer name={buildLayer(config.bottom, base)} />
      <Layer name={buildLayer(config.top, base)} />
      {extra ? <Layer name={extra} /> : null}
    </>
  );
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
  const look = expressionLayers(config.expression);
  const state = expression === 'neutral' ? null : EXPRESSION_LAYERS[expression];
  const eyes = state?.eyes ?? look.eyes;
  const mouth = state?.mouth ?? look.mouth;
  // 只有眼睛張開的表情會眨眼（大笑、瞇眼笑、眨眼、星星眼不眨）
  const canBlink = state === null && look.blink;
  const slot = config.extra ? extraSlot(config.extra) : null;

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
  // 前髮、頭套、頭上配件一起晃（頭套蓋在前髮上，才不會露出髮尾）
  const hairFrontStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${sway.get() * 0.8}deg` }],
  }));
  const blink = useBlink(animate && canBlink);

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
        {/* 戴頭套時後髮收進頭套裡 */}
        {config.hood ? null : (
          <Animated.View style={[StyleSheet.absoluteFill, styles.head, hairBackStyle]}>
            <Layer name={`hair_back_${hair}_fill`} tint={config.hairColor} />
            <Layer name={`hair_back_${hair}_line`} />
          </Animated.View>
        )}

        {transition ? (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, styles.feet, bodyStyle, fromRound]}>
              <BodyStack config={config} base="round" />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.feet, bodyStyle, toNormal]}>
              <BodyStack config={config} base="normal" />
            </Animated.View>
          </>
        ) : (
          <Animated.View style={[StyleSheet.absoluteFill, styles.feet, bodyStyle]}>
            <BodyStack config={config} base={base} />
          </Animated.View>
        )}

        <Layer name={config.face} />
        <Animated.View style={[StyleSheet.absoluteFill, cheeksStyle]}>
          <Layer name="cheeks_puff" />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, blink.open]}>
          <Layer name={eyes} />
        </Animated.View>
        {canBlink ? (
          <Animated.View style={[StyleSheet.absoluteFill, blink.closed]}>
            <Layer name={BLINK_EYES} />
          </Animated.View>
        ) : null}
        <Layer name={mouth} />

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

        {/* 眼鏡在臉上、瀏海下面 */}
        {slot === 'face' && config.extra ? <Layer name={config.extra} /> : null}

        <Animated.View style={[StyleSheet.absoluteFill, styles.head, hairFrontStyle]}>
          <Layer name={`hair_front_${hair}_fill`} tint={config.hairColor} />
          <Layer name={`hair_front_${hair}_line`} />
          {/* 水果頭套蓋在前髮上（開口露出臉和瀏海）；戴頭套時不畫頭上的配件 */}
          {config.hood ? <Layer name={config.hood} /> : null}
          {slot === 'head' && config.extra && !config.hood ? <Layer name={config.extra} /> : null}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0 },
  feet: { transformOrigin: FEET_ORIGIN },
  head: { transformOrigin: HEAD_ORIGIN },
});
