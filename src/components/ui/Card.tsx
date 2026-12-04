import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { SchemeProvider, usePalette } from '@/theme/scheme';
import { isGlassTone, layout, motion, shadow, space, toneColors, type Tone } from '@/theme/tokens';

import { Glass } from './Glass';

type CardProps = ViewProps & {
  children: ReactNode;
  /** surface＝玻璃、alt＝比較不透明的玻璃；其他是實色粉彩（上面一律墨色字） */
  tone?: Tone;
  /** 選取中：墨色框（可選卡片用；不只靠顏色，選取的卡片裡請另外放 ✓） */
  selected?: boolean;
  /** 有給就變成可以按的卡片（按下縮一點、選取觸覺） */
  onPress?: () => void;
  accessibilityHint?: string;
};

/** v3 卡片：玻璃或實色粉彩，細亮邊＋柔影，不再有深棕描邊與底部色帶 */
export function Card({
  children,
  tone = 'surface',
  selected = false,
  onPress,
  style,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole,
  ...rest
}: CardProps) {
  const palette = usePalette();
  const selectedFrame = selected
    ? { borderColor: palette.ink, borderWidth: SELECTED_BORDER }
    : null;

  let body: ReactNode;
  if (isGlassTone(tone)) {
    body = (
      <Glass
        strong={tone === 'alt'}
        rounded={layout.cardRadius}
        style={[styles.card, selectedFrame, style]}
        accessibilityLabel={onPress ? undefined : accessibilityLabel}
        {...rest}
      >
        {children}
      </Glass>
    );
  } else {
    const t = toneColors[tone];
    body = (
      <View
        style={[
          styles.card,
          styles.solid,
          { backgroundColor: t.bg, borderColor: t.line },
          selectedFrame,
          style,
        ]}
        accessibilityLabel={onPress ? undefined : accessibilityLabel}
        {...rest}
      >
        {/* 粉彩底上一律用白天的墨色字（夜間也是） */}
        <SchemeProvider scheme="day">{children}</SchemeProvider>
      </View>
    );
  }

  if (!onPress) return body;
  return (
    <PressableCard
      onPress={onPress}
      selected={selected}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityRole={accessibilityRole ?? 'button'}
    >
      {body}
    </PressableCard>
  );
}

function PressableCard({
  children,
  onPress,
  selected,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole,
}: {
  children: ReactNode;
  onPress: () => void;
  selected: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole: NonNullable<ViewProps['accessibilityRole']>;
}) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      onPressIn={() => !reduceMotion && scale.set(withTiming(0.98, { duration: 60 }))}
      onPressOut={() => scale.set(withTiming(1, { duration: motion.micro }))}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
    >
      <Animated.View style={animated}>{children}</Animated.View>
    </Pressable>
  );
}

const SELECTED_BORDER = 2;

const styles = StyleSheet.create({
  card: {
    borderRadius: layout.cardRadius,
    padding: space.lg,
    gap: space.sm,
  },
  solid: { borderWidth: StyleSheet.hairlineWidth * 2, ...shadow.card },
});

/** 卡片內的分隔線 */
export function CardDivider({ style }: { style?: StyleProp<ViewStyle> }) {
  const palette = usePalette();
  return <View style={[dividerStyle.line, { backgroundColor: palette.line }, style]} />;
}

const dividerStyle = StyleSheet.create({
  line: {
    height: StyleSheet.hairlineWidth * 2,
    borderRadius: 1,
    marginVertical: space.xs,
  },
});
