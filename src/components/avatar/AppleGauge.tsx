import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { AppleStage } from '@/domain/rules';
import { colors, motion } from '@/theme/tokens';

import { appleAssets, type AppleAssetName } from './assetMap';

const STAGE_ASSET: Record<AppleStage, AppleAssetName> = {
  0: 'apple_0_whole',
  1: 'apple_1_bite',
  2: 'apple_2_healthy',
};

type AppleGaugeProps = {
  stage: AppleStage;
  size: number;
  accessibilityLabel: string;
};

/** S03 蘋果 3 態＋十字輔助線；切換狀態時交叉淡化。不畫果核。 */
export function AppleGauge({ stage, size, accessibilityLabel }: AppleGaugeProps) {
  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <View style={[styles.lineV, { left: size / 2 }]} />
      <View style={[styles.lineH, { top: size / 2 }]} />
      {([0, 1, 2] as const).map((s) => (
        <StageImage key={s} stage={s} visible={s === stage} />
      ))}
    </View>
  );
}

function StageImage({ stage, visible }: { stage: AppleStage; visible: boolean }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    opacity.set(withTiming(visible ? 1 : 0, { duration: reduceMotion ? 0 : motion.transition }));
  }, [visible, reduceMotion, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Image
        source={appleAssets[STAGE_ASSET[stage]]}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  lineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth * 2,
    backgroundColor: colors.border,
  },
  lineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: colors.border,
  },
});
