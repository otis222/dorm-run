import { StyleSheet, View } from 'react-native';

import { SchemeProvider, usePalette } from '@/theme/scheme';
import { colors, isGlassTone, radius, space, toneColors, type Tone } from '@/theme/tokens';

import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type PillProps = {
  label: string;
  tone?: Tone;
  icon?: IconName;
  /** 墨色框（重要狀態，例：欠債膠囊） */
  strong?: boolean;
  size?: 'sm' | 'md';
};

/** 靜態徽章：狀態一律「圖示＋文字」，不只靠顏色（docs/04 §8） */
export function Pill({ label, tone = 'alt', icon, strong = false, size = 'sm' }: PillProps) {
  const palette = usePalette();
  const content = (
    <>
      {icon ? <Icon name={icon} size={size === 'md' ? 18 : 15} /> : null}
      <Text variant={size === 'md' ? 'callout' : 'footnote'} tight>
        {label}
      </Text>
    </>
  );
  const frame = [styles.pill, size === 'md' && styles.md];

  if (isGlassTone(tone)) {
    return (
      <Glass
        rounded={radius.pill}
        strong={tone === 'alt'}
        style={[...frame, strong && { borderColor: palette.ink, borderWidth: 1.5 }]}
      >
        {content}
      </Glass>
    );
  }
  const t = toneColors[tone];
  return (
    <View
      style={[
        ...frame,
        styles.solid,
        { backgroundColor: t.bg, borderColor: strong ? colors.ink : t.line },
        strong && styles.strong,
      ]}
    >
      <SchemeProvider scheme="day">{content}</SchemeProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: 3,
  },
  solid: { borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth * 2 },
  strong: { borderWidth: 1.5 },
  md: { paddingHorizontal: space.lg, paddingVertical: space.xs + 2 },
});
