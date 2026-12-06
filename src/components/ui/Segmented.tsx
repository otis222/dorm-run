import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet } from 'react-native';

import { usePalette } from '@/theme/scheme';
import { minTouch, radius, shadow, space } from '@/theme/tokens';

import { Glass } from './Glass';
import { Text } from './Text';

export type SegmentOption<T extends string> = { value: T; label: string };

type SegmentedProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
};

/** 分段控制（可見範圍、好友頁頂部、登入／註冊）：玻璃底，選中的那格是實色膠囊＋粗一點的字 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedProps<T>) {
  const palette = usePalette();
  return (
    <Glass
      rounded={radius.pill}
      style={styles.wrap}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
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
            style={[
              styles.item,
              selected && [styles.selected, { backgroundColor: palette.surface }],
            ]}
          >
            <Text
              variant="callout"
              tight
              align="center"
              color={selected ? 'text' : 'textMuted'}
              style={selected ? styles.selectedText : null}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </Glass>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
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
  },
  selected: shadow.card,
  selectedText: { fontWeight: '700' },
});
