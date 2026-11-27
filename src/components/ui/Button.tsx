import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors, lip, minTouch, motion, radius, space, stroke } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonKind = 'primary' | 'secondary' | 'ghost';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** primary：蜜桃橘＋深棕描邊（一個畫面只放一顆）；secondary：白底；ghost：只有字 */
  kind?: ButtonKind;
  icon?: IconName;
  size?: 'md' | 'lg';
};

const KIND = {
  primary: { face: colors.primary, line: colors.ink, lip: colors.ink, text: colors.text },
  secondary: { face: colors.surface, line: colors.border, lip: colors.border, text: colors.text },
  ghost: { face: 'transparent', line: 'transparent', lip: 'transparent', text: colors.primaryText },
} as const;

/** 立體按鈕：底部一條色帶，按下去整顆往下陷（v2 視覺）；按下有輕觸覺 */
export function Button({
  label,
  kind = 'primary',
  icon,
  size = 'md',
  disabled,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: ButtonProps) {
  const reduceMotion = useReducedMotion();
  const press = useSharedValue(0);
  const faceStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: press.get() * (lip - 1) }],
  }));

  const c = disabled
    ? { face: colors.track, line: colors.border, lip: colors.border, text: colors.textMuted }
    : KIND[kind];
  const height = size === 'lg' ? 60 : 52;
  const flat = kind === 'ghost';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={flat ? 8 : 0}
      onPressIn={(e) => {
        press.set(withTiming(1, { duration: reduceMotion ? 0 : 60 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.set(withTiming(0, { duration: reduceMotion ? 0 : motion.micro }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      {...rest}
    >
      <View style={{ paddingBottom: flat ? 0 : lip }}>
        {flat ? null : (
          <View style={[styles.lip, { top: lip, backgroundColor: c.lip, borderColor: c.line }]} />
        )}
        <Animated.View
          style={[
            styles.face,
            {
              minHeight: Math.max(height, minTouch),
              backgroundColor: c.face,
              borderColor: c.line,
              borderWidth: flat ? 0 : stroke,
            },
            faceStyle,
          ]}
        >
          {icon ? <Icon name={icon} size={size === 'lg' ? 26 : 22} color={c.text} /> : null}
          <Text
            variant={size === 'lg' ? 'title3' : 'headline'}
            tight
            align="center"
            style={{ color: c.text }}
          >
            {label}
          </Text>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.pill,
    borderWidth: stroke,
  },
  face: {
    borderRadius: radius.pill,
    paddingHorizontal: space.xxl,
    paddingVertical: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
});
