import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors, layout, lip, motion, space, stroke, toneColors, type Tone } from '@/theme/tokens';

type CardProps = ViewProps & {
  children: ReactNode;
  /** 底色（粉彩底上的文字一律用 text 色） */
  tone?: Tone;
  /** 選取中：深棕描邊（可選卡片用） */
  selected?: boolean;
  /** 有給就變成可以按的卡片（按下縮一點、選取觸覺） */
  onPress?: () => void;
  accessibilityHint?: string;
};

/** 貼紙風卡片：粗圓角＋描邊＋底部色帶（v2 視覺），不用模糊陰影 */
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
  const t = toneColors[tone];
  const frame = [
    styles.card,
    {
      backgroundColor: t.bg,
      borderColor: selected ? colors.ink : t.line,
      borderBottomColor: selected ? colors.ink : t.lip,
    },
    style,
  ];

  if (!onPress) {
    return (
      <View style={frame} accessibilityLabel={accessibilityLabel} {...rest}>
        {children}
      </View>
    );
  }
  return (
    <PressableCard
      frame={frame}
      onPress={onPress}
      selected={selected}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityRole={accessibilityRole ?? 'button'}
    >
      {children}
    </PressableCard>
  );
}

function PressableCard({
  frame,
  children,
  onPress,
  selected,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole,
}: {
  frame: ViewProps['style'];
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
      <Animated.View style={[frame, animated]}>{children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: layout.cardRadius,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip,
    padding: space.lg,
    gap: space.sm,
  },
});

/** 卡片內的分隔線 */
export function CardDivider() {
  return <View style={dividerStyle.line} />;
}

const dividerStyle = StyleSheet.create({
  line: {
    height: stroke,
    backgroundColor: colors.track,
    borderRadius: 1,
    marginVertical: space.xs,
  },
});
