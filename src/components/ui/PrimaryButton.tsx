import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, layout, minTouch, motion, radius, space } from '@/theme/tokens';

import { Text } from './Text';

type PrimaryButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** primary：蜜桃橘底＋深棕字；secondary：白底＋深棕描邊 */
  kind?: 'primary' | 'secondary';
};

export function PrimaryButton({
  label,
  kind = 'primary',
  disabled,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: PrimaryButtonProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPressIn={(e) => {
        scale.set(withTiming(motion.pressScale, { duration: motion.micro }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, { duration: motion.micro }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      {...rest}
    >
      <Animated.View
        style={[
          styles.base,
          kind === 'primary' ? styles.primary : styles.secondary,
          disabled && styles.disabled,
          animatedStyle,
        ]}
      >
        <Text variant="headline" tight align="center">
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: Math.max(layout.buttonHeight, minTouch),
    borderRadius: radius.pill,
    paddingHorizontal: space.xxl,
    paddingVertical: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.primary },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.text,
  },
  disabled: { opacity: 0.5 },
});
