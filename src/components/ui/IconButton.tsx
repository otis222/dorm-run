import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { usePalette } from '@/theme/scheme';
import { minTouch } from '@/theme/tokens';

import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';

type IconButtonProps = {
  icon: IconName;
  /** 圖示按鈕一定要有 accessibilityLabel（CLAUDE.md） */
  accessibilityLabel: string;
  onPress: () => void;
  size?: number;
  /** 右上角的提醒點（暖橘，不用紅色） */
  dot?: boolean;
};

/** 圓形玻璃圖示按鈕（返回、收件匣、關閉），≥ 44pt；按下縮一點 */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  size = minTouch,
  dot,
}: IconButtonProps) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Glass rounded={size / 2} style={[styles.btn, { width: size, height: size }]}>
        <Icon name={icon} size={Math.round(size * 0.5)} />
      </Glass>
      {dot ? (
        <View
          style={[styles.dot, { backgroundColor: palette.warmLip, borderColor: palette.surface }]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },
  dot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
});
