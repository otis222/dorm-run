import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { clamp } from '@/domain/rules';
import { t } from '@/i18n/zh-TW';
import { usePalette } from '@/theme/scheme';
import { colors, layout, motion, radius, space } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** exp：EXP；health：健康值；steps：步數／還款；intake：今日攝取（中性 → 超出時 warm，永不紅） */
export type ProgressTone = 'exp' | 'health' | 'intake' | 'steps';

type ProgressBarProps = {
  /** 0–1；intake 允許 > 1（超出） */
  value: number;
  tone: ProgressTone;
  label?: string;
  /** 右側顯示文字，例如「120 / 300」 */
  valueText?: string;
  icon?: IconName;
  /** 細版（卡片裡的小進度） */
  thin?: boolean;
};

function fillColor(tone: ProgressTone, value: number): string {
  switch (tone) {
    case 'exp':
      return colors.butterLip;
    case 'health':
      return colors.mintLip;
    case 'steps':
      return colors.skyLip;
    case 'intake':
      return value > 1 ? colors.warmLip : colors.skyLip;
  }
}

export function ProgressBar({
  value,
  tone,
  label,
  valueText,
  icon,
  thin = false,
}: ProgressBarProps) {
  const palette = usePalette();
  const ratio = clamp(value, 0, 1);
  const reduceMotion = useReducedMotion();
  const width = useSharedValue(reduceMotion ? ratio : 0);

  useEffect(() => {
    width.set(reduceMotion ? ratio : withTiming(ratio, { duration: motion.transition }));
  }, [ratio, reduceMotion, width]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${width.get() * 100}%` }));
  const percent = Math.round(ratio * 100);
  const height = thin ? 8 : layout.progressHeight;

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
          <View style={styles.labelRow}>
            {icon ? <Icon name={icon} size={15} color={palette.textMuted} /> : null}
            {label ? (
              <Text variant="footnote" color="textMuted" tight>
                {label}
              </Text>
            ) : null}
          </View>
          {valueText ? (
            <Text variant="footnote" color="textMuted" tight num>
              {valueText}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View
        style={[styles.track, { height, borderRadius: height / 2, backgroundColor: palette.track }]}
      >
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: fillColor(tone, value), borderRadius: height / 2 },
            fillStyle,
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  track: { overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
