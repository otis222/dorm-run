import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, lip, minTouch, stroke } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';

type IconButtonProps = {
  icon: IconName;
  /** 圖示按鈕一定要有 accessibilityLabel（CLAUDE.md） */
  accessibilityLabel: string;
  onPress: () => void;
  size?: number;
  /** 右上角的小紅點……改成暖橘點（不用紅色） */
  dot?: boolean;
};

/** 圓形圖示按鈕（返回、收件匣、關閉），≥ 44pt */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  size = minTouch,
  dot,
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} size={Math.round(size * 0.52)} />
      {dot ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip - 1,
    borderColor: colors.line,
    borderBottomColor: colors.surfaceLip,
  },
  pressed: { transform: [{ translateY: 2 }], borderBottomWidth: stroke },
  dot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.warm,
    borderWidth: stroke,
    borderColor: colors.surface,
  },
});
