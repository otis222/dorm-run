import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { t } from '@/i18n/zh-TW';
import { clamp } from '@/domain/rules';
import { colors, layout, motion, radius, space } from '@/theme/tokens';

import { Text } from './Text';

/** exp：EXP（butter）；health：健康值（mint）；intake：今日攝取（中性 → 超出時 warm，永不紅） */
export type ProgressTone = 'exp' | 'health' | 'intake' | 'steps';

type ProgressBarProps = {
  /** 0–1；intake 允許 > 1（超出） */
  value: number;
  tone: ProgressTone;
  label?: string;
  /** 右側顯示文字，例如「120 / 300」 */
  valueText?: string;
};

function fillColor(tone: ProgressTone, value: number): string {
  switch (tone) {
    case 'exp':
      return colors.butter;
    case 'health':
      return colors.mint;
    case 'steps':
      return colors.sky;
    case 'intake':
      return value > 1 ? colors.warm : colors.sky;
  }
}

export function ProgressBar({ value, tone, label, valueText }: ProgressBarProps) {
  const ratio = clamp(value, 0, 1);
  const reduceMotion = useReducedMotion();
  const width = useSharedValue(reduceMotion ? ratio : 0);

  useEffect(() => {
    width.set(reduceMotion ? ratio : withTiming(ratio, { duration: motion.transition }));
  }, [ratio, reduceMotion, width]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${width.get() * 100}%` }));
  const percent = Math.round(ratio * 100);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ? t.a11y.progress(label, percent) : undefined}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.wrap}
    >
      {label || valueText ? (
        <View style={styles.row}>
          {label ? (
            <Text variant="footnote" color="textMuted" tight>
              {label}
            </Text>
          ) : null}
          {valueText ? (
            <Text variant="footnote" color="textMuted" tight>
              {valueText}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={styles.track}>
        <Animated.View
          style={[styles.fill, { backgroundColor: fillColor(tone, value) }, fillStyle]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  track: {
    height: layout.progressHeight,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radius.pill },
});
