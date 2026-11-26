import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet } from 'react-native';

import { colors, minTouch, radius, space, type ColorName } from '@/theme/tokens';

import { Text } from './Text';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** 選取時的底色 */
  tone?: Extract<ColorName, 'butter' | 'sky' | 'mint' | 'rose' | 'warm'>;
  disabled?: boolean;
};

export function Chip({ label, selected = false, onPress, tone = 'sky', disabled }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress?.();
      }}
      style={[
        styles.chip,
        selected ? { backgroundColor: colors[tone], borderColor: colors.text } : null,
        disabled && styles.disabled,
      ]}
    >
      <Text variant="subhead" tight>
        {selected ? `✓ ${label}` : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouch,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
});
