import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { ProgressRing } from '@/components/ProgressRing';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';

type CountdownRingProps = {
  /** 剩下的比例 0–1 */
  remaining: number;
  /** 中間的大字（例：05:32:10） */
  label: string;
  caption?: string;
  size?: number;
  accessibilityLabel: string;
};

/**
 * 倒數環（docs/04 §4）：沙漏輕晃，**不閃爍、不用紅色**；時間少時只是環變短。
 * v3：用 ProgressRing（天空藍漸層弧＋玻璃圓盤）。
 */
export function CountdownRing({
  remaining,
  label,
  caption,
  size = 200,
  accessibilityLabel,
}: CountdownRingProps) {
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={accessibilityLabel}>
      <ProgressRing value={remaining} tone="sky" size={size} thickness={16}>
        <WobblingHourglass size={30} />
        <Text variant="title2" num tight>
          {label}
        </Text>
        {caption ? (
          <Text variant="caption" color="textMuted" tight>
            {caption}
          </Text>
        ) : null}
      </ProgressRing>
    </View>
  );
}

/** 每 2 秒輕輕晃一下的沙漏（不是閃爍；減少動態效果時不動） */
export function WobblingHourglass({ size, color }: { size: number; color?: string }) {
  const reduceMotion = useReducedMotion();
  const wobble = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    wobble.set(
      withRepeat(
        withSequence(
          withTiming(-10, { duration: 250 }),
          withTiming(10, { duration: 500 }),
          withTiming(0, { duration: 250 }),
          withTiming(0, { duration: 1000 }),
        ),
        -1,
      ),
    );
  }, [reduceMotion, wobble]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.get()}deg` }] }));
  return (
    <Animated.View style={style}>
      <Icon name="timer-sand" size={size} color={color} />
    </Animated.View>
  );
}
