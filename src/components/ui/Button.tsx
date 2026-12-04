import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { usePalette } from '@/theme/scheme';
import { colors, gradients, minTouch, motion, radius, shadow, space } from '@/theme/tokens';

import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonKind = 'primary' | 'secondary' | 'ghost';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** primary：橘色漸層（一個畫面只放一顆）；secondary：玻璃；ghost：只有字 */
  kind?: ButtonKind;
  icon?: IconName;
  size?: 'md' | 'lg';
};

/**
 * v3 按鈕：主按鈕是橘色漸層＋墨色字（白字對比不夠），次按鈕是玻璃。
 * 按下整顆縮一點（減少動態效果時不縮）；按下有輕觸覺。
 */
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
  const palette = usePalette();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const height = Math.max(size === 'lg' ? 58 : 52, minTouch);
  // 橘色漸層上的字一律用白天的墨色（夜間 ink 是淺色，放在橘底上對比不夠）
  const textColor =
    kind === 'primary' && !disabled
      ? colors.ink
      : disabled
        ? palette.textMuted
        : kind === 'ghost'
          ? palette.primaryText
          : palette.text;

  const content = (
    <>
      {icon ? <Icon name={icon} size={size === 'lg' ? 24 : 22} color={textColor} /> : null}
      <Text
        variant={size === 'lg' ? 'title3' : 'headline'}
        tight
        align="center"
        style={{ color: textColor }}
      >
        {label}
      </Text>
    </>
  );

  let face;
  if (disabled) {
    face = (
      <View style={[styles.face, { minHeight: height, backgroundColor: palette.track }]}>
        {content}
      </View>
    );
  } else if (kind === 'primary') {
    face = (
      <LinearGradient
        colors={gradients.primary.colors}
        locations={gradients.primary.locations}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={[styles.face, styles.primary, { minHeight: height }]}
      >
        {content}
      </LinearGradient>
    );
  } else if (kind === 'secondary') {
    face = (
      <Glass rounded={radius.pill} strong style={[styles.face, { minHeight: height }]}>
        {content}
      </Glass>
    );
  } else {
    face = <View style={[styles.face, styles.ghost, { minHeight: height }]}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={kind === 'ghost' ? 8 : 0}
      onPressIn={(e) => {
        if (!reduceMotion) scale.set(withTiming(motion.pressScale, { duration: 60 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, { duration: reduceMotion ? 0 : motion.micro }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      {...rest}
    >
      <Animated.View style={pressStyle}>{face}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: {
    borderRadius: radius.pill,
    paddingHorizontal: space.xxl,
    paddingVertical: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  primary: { boxShadow: shadow.primary },
  ghost: { paddingHorizontal: space.md },
});
