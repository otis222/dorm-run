import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet } from 'react-native';

import {
  colors,
  lip,
  minTouch,
  radius,
  space,
  stroke,
  toneColors,
  type Tone,
} from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** 選取時的底色 */
  tone?: Exclude<Tone, 'surface' | 'alt'>;
  icon?: IconName;
  disabled?: boolean;
};

/** 可選的小膠囊（期限、運動項目、性別…）；選取時有 ✓、深棕描邊，不只靠顏色 */
export function Chip({
  label,
  selected = false,
  onPress,
  tone = 'sky',
  icon,
  disabled,
}: ChipProps) {
  const t = toneColors[tone];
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
        selected
          ? { backgroundColor: t.bg, borderColor: colors.ink, borderBottomColor: colors.ink }
          : null,
        disabled && styles.disabled,
      ]}
    >
      {selected ? (
        <Icon name="check-bold" size={16} />
      ) : icon ? (
        <Icon name={icon} size={16} />
      ) : null}
      <Text variant="subhead" tight>
        {label}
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
    borderWidth: stroke,
    borderBottomWidth: stroke + lip - 1,
    borderColor: colors.border,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  disabled: { opacity: 0.5 },
});
