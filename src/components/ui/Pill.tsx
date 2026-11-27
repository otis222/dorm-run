import { StyleSheet, View } from 'react-native';

import { colors, radius, space, stroke, toneColors, type Tone } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type PillProps = {
  label: string;
  tone?: Tone;
  icon?: IconName;
  /** 深棕描邊（重要狀態，例：欠債膠囊） */
  strong?: boolean;
  size?: 'sm' | 'md';
};

/** 靜態徽章：狀態一律「圖示＋文字」，不只靠顏色（docs/04 §8） */
export function Pill({ label, tone = 'alt', icon, strong = false, size = 'sm' }: PillProps) {
  const t = toneColors[tone];
  return (
    <View
      style={[
        styles.pill,
        size === 'md' && styles.md,
        { backgroundColor: t.bg, borderColor: strong ? colors.ink : t.line },
      ]}
    >
      {icon ? <Icon name={icon} size={size === 'md' ? 18 : 15} /> : null}
      <Text variant={size === 'md' ? 'callout' : 'footnote'} tight>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke,
    paddingHorizontal: space.md,
    paddingVertical: 3,
  },
  md: { paddingHorizontal: space.lg, paddingVertical: space.xs + 2 },
});
