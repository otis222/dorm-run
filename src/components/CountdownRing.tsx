import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme/tokens';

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
 * 任務倒數環（docs/04 §4）：沙漏輕晃，**不閃爍、不用紅色**；時間少時只是環變短。
 */
export function CountdownRing({
  remaining,
  label,
  caption,
  size = 200,
  accessibilityLabel,
}: CountdownRingProps) {
  const reduceMotion = useReducedMotion();
  const wobble = useSharedValue(0);
  const strokeW = 16;
  const r = (size - strokeW) / 2;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, remaining));

  useEffect(() => {
    if (reduceMotion) return;
    // 每 2 秒輕輕晃一下（不是閃爍）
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

  const hourglass = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.get()}deg` }] }));

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={accessibilityLabel}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.track}
          strokeWidth={strokeW}
          fill={colors.surface}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.sky}
          strokeWidth={strokeW}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - frac)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r + strokeW / 2}
          stroke={colors.ink}
          strokeWidth={2}
          fill="none"
        />
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Animated.View style={hourglass}>
          <Icon name="timer-sand" size={30} />
        </Animated.View>
        <Text variant="title2" tight>
          {label}
        </Text>
        {caption ? (
          <Text variant="caption" color="textMuted" tight>
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
