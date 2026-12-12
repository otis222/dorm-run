import * as Haptics from 'expo-haptics';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import {
  colors,
  layout,
  lip,
  minTouch,
  motion,
  radius,
  space,
  spring,
  stroke,
} from '@/theme/tokens';

/** 沒滑到底時彈回起點 */
const SNAP_BACK = spring(15);
const KNOB = layout.buttonHeight - space.sm;
const CONFIRM_AT = 0.85;

type SlideToConfirmProps = {
  label: string;
  hint?: string;
  /** 螢幕閱讀器：雙擊就等於滑到底 */
  accessibilityLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
  /** 把手位置（0–1）同步寫進這個 shared value，讓畫面其他東西跟著滑（S02 角色變化） */
  progress?: SharedValue<number>;
  /** 每滑過 1/hapticSteps 輕觸一次；不給就不震 */
  hapticSteps?: number;
};

/** 稿② 底部「Are you ready?」滑動解鎖鈕（立體軌道＋蜜桃色把手） */
export function SlideToConfirm({
  label,
  hint,
  accessibilityLabel,
  onConfirm,
  disabled = false,
  progress,
  hapticSteps,
}: SlideToConfirmProps) {
  const width = useSharedValue(0);
  const x = useSharedValue(0);

  const confirm = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onConfirm();
  };

  const maxTravel = () => {
    'worklet';
    return Math.max(1, width.get() - KNOB - space.xs * 2 - stroke * 2);
  };
  const follow = (translationX: number) => {
    'worklet';
    x.set(Math.min(maxTravel(), Math.max(0, translationX)));
  };

  const tick = () => {
    void Haptics.selectionAsync();
  };
  useAnimatedReaction(
    () => Math.min(1, x.get() / maxTravel()),
    (now, prev) => {
      if (progress) progress.set(now);
      if (!hapticSteps || prev === null) return;
      if (Math.floor(now * hapticSteps) !== Math.floor(prev * hapticSteps)) scheduleOnRN(tick);
    },
  );

  const pan = usePanGesture({
    enabled: !disabled,
    activeOffsetX: [-8, 8],
    // 啟動的那一下也要跟手（快速滑動時可能只有一個移動事件）
    onActivate: (e) => follow(e.translationX),
    onUpdate: (e) => follow(e.translationX),
    onDeactivate: (e) => {
      follow(e.translationX);
      if (x.get() / maxTravel() >= CONFIRM_AT) {
        x.set(withTiming(maxTravel(), { duration: motion.micro }));
        scheduleOnRN(confirm);
      } else {
        x.set(withSpring(0, SNAP_BACK));
      }
    },
  });

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const labelStyle = useAnimatedStyle(() => {
    const maxX = Math.max(1, width.get() - KNOB);
    return { opacity: interpolate(x.get(), [0, maxX * 0.6], [1, 0], 'clamp') };
  });

  function onLayout(e: LayoutChangeEvent) {
    width.set(e.nativeEvent.layout.width);
  }

  return (
    <View
      style={[styles.track, disabled && styles.trackOff]}
      onLayout={onLayout}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => {
        if (disabled) return;
        x.set(withTiming(maxTravel(), { duration: motion.micro }));
        confirm();
      }}
    >
      <Animated.View style={[styles.labelWrap, labelStyle]} pointerEvents="none">
        <Text variant="title3" tight color={disabled ? 'textMuted' : 'text'}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" color="textMuted" tight>
            {hint}
          </Text>
        ) : null}
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.knob, disabled && styles.knobOff, knobStyle]}>
          <Icon
            name="arrow-right-bold"
            size={26}
            color={disabled ? colors.textMuted : colors.ink}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: Math.max(layout.buttonHeight + space.sm + lip, minTouch),
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip,
    borderColor: colors.ink,
    justifyContent: 'center',
    padding: space.xs,
  },
  trackOff: { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  labelWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: colors.primary,
    borderWidth: stroke,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knobOff: { backgroundColor: colors.track, borderColor: colors.border },
});
