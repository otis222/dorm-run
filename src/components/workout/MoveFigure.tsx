import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { movesAssets, type MoveAssetName } from '@/components/avatar/assetMap';
import { characterAssets } from '@/components/avatar/characterMap';
import type { t } from '@/i18n/zh-TW';
import { colors } from '@/theme/tokens';

type Move = keyof typeof t.workout.moves;

/** 一格：動作圖或站姿；flip＝左右鏡像（換另一隻腳／另一邊） */
type Frame = { pose: 'move' | 'stand'; flip?: boolean };
type Motion = {
  frames: readonly Frame[];
  /** 每一格停多久 */
  ms: number;
  /** 動作圖的縮放：每張圖都被撐滿同樣的高度，蹲下的圖頭會變大，縮回跟站姿一樣大 */
  scale: number;
  /** 換格時往上跳一點（佔圖高的比例） */
  hop: number;
};

const MOVE: Frame = { pose: 'move' };
const FLIP: Frame = { pose: 'move', flip: true };
const STAND: Frame = { pose: 'stand' };

/**
 * 用現有的單張動作圖做出「會動」（2026-12-12 回饋）：鏡像＝換邊，跟站姿交替＝蹲下再站起來。
 * 節奏偏慢，跟低衝擊版一致。之後補畫中間動作只要換 frames。
 */
const MOTION: Partial<Record<Move, Motion>> = {
  march: { frames: [MOVE, FLIP], ms: 620, scale: 1, hop: 0.02 },
  jack_low: { frames: [MOVE, STAND, FLIP, STAND], ms: 700, scale: 0.95, hop: 0.015 },
  squat: { frames: [MOVE, STAND], ms: 1200, scale: 0.85, hop: 0 },
  lunge: { frames: [MOVE, STAND, FLIP, STAND], ms: 1200, scale: 0.86, hop: 0 },
  stretch: { frames: [MOVE, FLIP], ms: 3000, scale: 0.98, hop: 0 },
};
const STILL: Motion = { frames: [MOVE], ms: 1000, scale: 1, hop: 0 };

/** 動作圖 768 × 768、腳底 y=699；站姿 1024 × 1536、腳底 y=1478、左右中心 x=511.5 */
const ART = 768;
const FEET_Y = 699;
const STAND_SCALE = 0.456;
/** 站姿圖沒有畫影子，補一個扁圓（動作圖自己有） */
const SHADOW_W = 190;
const STAND_BOX = {
  width: 1024 * STAND_SCALE,
  height: 1536 * STAND_SCALE,
  left: ART / 2 - 511.5 * STAND_SCALE,
  top: FEET_Y - 1478 * STAND_SCALE,
};

type MoveFigureProps = { move: Move; size: number; dimmed?: boolean; accessibilityLabel: string };

/** 跟練示範圖。減少動態時只顯示動作圖。換動作時外層給 key={move} 從第一格開始 */
export function MoveFigure({ move, size, dimmed = false, accessibilityLabel }: MoveFigureProps) {
  const reduceMotion = useReducedMotion();
  const motion = MOTION[move] ?? STILL;
  const [step, setStep] = useState(0);
  const animated = !reduceMotion && motion.frames.length > 1;
  const frame = animated ? (motion.frames[step % motion.frames.length] ?? MOVE) : MOVE;
  const k = size / ART;

  useEffect(() => {
    if (!animated) return;
    const id = setInterval(() => setStep((s) => s + 1), motion.ms);
    return () => clearInterval(id);
  }, [animated, motion.ms]);

  // 換格的瞬間：蹲下＝先壓一點、站起來＝先伸一點，再回到原狀；看起來像連續動作
  const squash = useSharedValue(1);
  const lift = useSharedValue(0);
  useEffect(() => {
    if (!animated || step === 0) return;
    const easing = Easing.out(Easing.quad);
    squash.set(frame.pose === 'stand' ? 0.93 : 1.05);
    squash.set(withTiming(1, { duration: 220, easing }));
    if (motion.hop > 0) {
      lift.set(
        withSequence(
          withTiming(-motion.hop * size, { duration: 130, easing }),
          withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) }),
        ),
      );
    }
  }, [animated, step, frame.pose, motion.hop, size, squash, lift]);
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.get() }, { scaleY: squash.get() }],
  }));

  const standing = frame.pose === 'stand';
  const origin: [number, number, number] = [size / 2, FEET_Y * k, 0];
  return (
    <View
      style={[styles.box, { width: size, height: size }, dimmed && styles.dimmed]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: origin }, bodyStyle]}>
        {/* 兩張都先掛著、只切換透明度：換格不會閃一下重新載入 */}
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              transformOrigin: origin,
              transform: [
                { scaleX: frame.flip ? -motion.scale : motion.scale },
                { scaleY: motion.scale },
              ],
            },
            standing && styles.hidden,
          ]}
        >
          <Image
            source={movesAssets[`move_${move}` as MoveAssetName]}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
          />
        </View>
        {animated && motion.frames.includes(STAND) ? (
          <View style={[StyleSheet.absoluteFill, !standing && styles.hidden]}>
            <View
              style={[
                styles.shadow,
                {
                  left: size / 2 - SHADOW_W * k * 0.5,
                  top: FEET_Y * k - SHADOW_W * k * 0.5,
                  width: SHADOW_W * k,
                  height: SHADOW_W * k,
                  borderRadius: SHADOW_W * k * 0.5,
                },
              ]}
            />
            <Image
              source={characterAssets['01_apple_normal']}
              style={{
                position: 'absolute',
                left: STAND_BOX.left * k,
                top: STAND_BOX.top * k,
                width: STAND_BOX.width * k,
                height: STAND_BOX.height * k,
              }}
              contentFit="contain"
            />
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center' },
  dimmed: { opacity: 0.6 },
  hidden: { opacity: 0 },
  shadow: {
    position: 'absolute',
    backgroundColor: colors.glassShadow,
    transform: [{ scaleY: 0.12 }],
  },
});
