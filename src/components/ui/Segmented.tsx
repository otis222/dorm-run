import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, lip, minTouch, radius, space, stroke } from '@/theme/tokens';

import { Text } from './Text';

export type SegmentOption<T extends string> = { value: T; label: string };

type SegmentedProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
};

/** 分段控制（可見範圍、好友頁頂部、登入／註冊）：選中的那格是小立體按鈕 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedProps<T>) {
  return (
    <View style={styles.wrap} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync();
              onChange(opt.value);
            }}
            style={[styles.item, selected && styles.selected]}
          >
            <Text variant="callout" tight align="center" color={selected ? 'text' : 'textMuted'}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderColor: colors.line,
    padding: space.xs,
    gap: space.xs,
  },
  item: {
    flex: 1,
    minHeight: minTouch - 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderWidth: stroke,
    borderColor: 'transparent',
  },
  selected: {
    backgroundColor: colors.surface,
    borderColor: colors.ink,
    borderBottomWidth: stroke + lip - 1,
  },
});
