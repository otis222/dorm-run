import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { usePalette, useScheme } from '@/theme/scheme';
import { colors, gradients, minTouch, motion, radius, shadow, space } from '@/theme/tokens';

import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonKind = 'primary' | 'secondary' | 'ghost';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** primary：橘色漸層（一個畫面只放一顆）；secondary：玻璃；ghost：淡玻璃＋橘字（夜間淺色字） */
  kind?: ButtonKind;
  icon?: IconName;
  /** sm：並排三顆的小按鈕（高 48，字小一點） */
  size?: 'sm' | 'md' | 'lg';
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
  const scheme = useScheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const height = Math.max(size === 'lg' ? 58 : size === 'sm' ? 48 : 52, minTouch);
  const sm = size === 'sm';
  // 橘色漸層上的字一律用白天的墨色（夜間 ink 是淺色，放在橘底上對比不夠）
  const textColor =
    kind === 'primary' && !disabled
      ? colors.ink
      : disabled
        ? palette.textMuted
        : kind === 'ghost' && scheme === 'day'
          ? palette.primaryText
          : palette.text;

  const content = (
    <>
      {icon ? (
        <Icon name={icon} size={size === 'lg' ? 24 : sm ? 18 : 22} color={textColor} />
      ) : null}
      <Text
        variant={size === 'lg' ? 'title3' : sm ? 'subhead' : 'headline'}
        tight
        align="center"
        style={[{ color: textColor }, sm && styles.smText]}
      >
        {label}
      </Text>
    </>
  );

  let face;
  if (disabled) {
    face = (
      <View
        style={[
          styles.face,
          sm && styles.sm,
          { minHeight: height, backgroundColor: palette.track },
        ]}
      >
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
        style={[styles.face, sm && styles.sm, styles.primary, { minHeight: height }]}
      >
        {content}
      </LinearGradient>
    );
  } else if (kind === 'secondary') {
    face = (
      <Glass
        rounded={radius.pill}
        strong
        style={[styles.face, sm && styles.sm, { minHeight: height }]}
      >
        {content}
      </Glass>
    );
  } else {
    // 不能只有字：背景漸層下半部（白天淡藍、夜間杏色）上的裸字對比不夠，一律墊一層淡玻璃
    face = (
      <Glass rounded={radius.pill} style={[styles.face, styles.ghost, { minHeight: height }]}>
        {content}
      </Glass>
    );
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
  ghost: { paddingHorizontal: space.lg, alignSelf: 'center' },
  sm: { paddingHorizontal: space.md, gap: space.xs },
  smText: { fontWeight: '600' },
});
