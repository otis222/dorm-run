import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet } from 'react-native';

import { SchemeProvider } from '@/theme/scheme';
import { colors, minTouch, radius, space, toneColors, type Tone } from '@/theme/tokens';

import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** 選取時的底色（粉彩） */
  tone?: Exclude<Tone, 'surface' | 'alt'>;
  icon?: IconName;
  disabled?: boolean;
  /** 讀屏要比畫面上的字多說一點時用（例：「邀請」→「揪小星一起還債」）；預設＝label */
  accessibilityLabel?: string;
};

/**
 * 可選的小膠囊（期限、運動項目、性別…）。
 * 沒選：玻璃；選取：粉彩底＋墨色框＋✓（不只靠顏色）。
 */
export function Chip({
  label,
  selected = false,
  onPress,
  tone = 'sky',
  icon,
  disabled,
  accessibilityLabel,
}: ChipProps) {
  const t = toneColors[tone];
  const inner = (
    <>
      {selected ? (
        <Icon name="check-bold" size={16} />
      ) : icon ? (
        <Icon name={icon} size={16} />
      ) : null}
      <Text variant="subhead" tight style={selected ? styles.selectedText : null}>
        {label}
      </Text>
    </>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress?.();
      }}
      style={disabled ? styles.disabled : null}
    >
      {selected ? (
        <SchemeProvider scheme="day">
          <Glass
            rounded={radius.pill}
            style={[
              styles.chip,
              { backgroundColor: t.bg, borderColor: colors.ink },
              styles.selected,
            ]}
          >
            {inner}
          </Glass>
        </SchemeProvider>
      ) : (
        <Glass rounded={radius.pill} style={styles.chip}>
          {inner}
        </Glass>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouch,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  selected: { borderWidth: 1.5 },
  selectedText: { fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
