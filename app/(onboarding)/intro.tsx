import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { SlideToConfirm } from '@/components/SlideToConfirm';
import { Pill, StepHeader, Text } from '@/components/ui';
import { DEFAULT_AVATAR } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { colors, layout, minTouch, motion, space } from '@/theme/tokens';

/** 滑到底後先讓「叮」光效播一下再進 S03 */
const LEAVE_DELAY = 650;

/**
 * S02 漸變動畫開場（稿②、11/25-01；2026-12-07 改成只留底部一條）：
 * 底部「Are you ready?」往右滑 0→1，角色跟著由圓滾滾沒精神 → 標準有活力，滑到底進 S03。
 * 全部由 shared value 驅動（UI thread）；文案用「沒精神 → 有活力」，不出現胖／醜字樣。
 */
export default function IntroScreen() {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progress = useSharedValue(0);
  const shine = useSharedValue(0);

  const avatarWidth = Math.min(width * 0.52, height * 0.27);

  useEffect(
    () => () => {
      if (leaving.current) clearTimeout(leaving.current);
    },
    [],
  );

  function finish() {
    if (leaving.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // 「叮」光效：減少動態時只淡入
    shine.set(
      reduceMotion
        ? withTiming(0.35, { duration: motion.transition })
        : withSequence(withTiming(1, { duration: 300 }), withTiming(0.35, { duration: 600 })),
    );
    leaving.current = setTimeout(
      () => {
        leaving.current = null;
        router.push('/body');
      },
      reduceMotion ? 0 : LEAVE_DELAY,
    );
  }

  const bgStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [colors.dull, colors.bg]),
  }));
  const shineStyle = useAnimatedStyle(() => ({
    opacity: shine.get(),
    transform: [{ scale: 0.8 + shine.get() * 0.3 }],
  }));

  return (
    <Animated.View style={[styles.root, bgStyle]}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <StepHeader
          step={1}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.skip}
              hitSlop={8}
              style={styles.skip}
              onPress={() => router.push('/body')}
            >
              <Text variant="callout" color="textMuted">
                {t.common.skip}
              </Text>
            </Pressable>
          }
        />
        <Text variant="title1" align="center" accessibilityRole="header">
          {t.intro.title}
        </Text>

        <View style={styles.stage}>
          <Animated.View
            style={[
              styles.shine,
              { width: avatarWidth * 1.4, height: avatarWidth * 1.4 },
              shineStyle,
            ]}
            pointerEvents="none"
          />
          <View
            style={[styles.halo, { width: avatarWidth * 1.25, height: avatarWidth * 1.25 }]}
            pointerEvents="none"
          />
          <Avatar
            config={DEFAULT_AVATAR}
            bodyBase="normal"
            width={avatarWidth}
            transition={progress}
            showPlatform
            accessibilityLabel={t.intro.avatarLabel}
          />
        </View>

        <View style={styles.bottom}>
          <View style={styles.sliderRow}>
            <Pill label={`🍟🧋 ${t.intro.left}`} tone="alt" />
            <Pill label={`${t.intro.right} 🏃✨`} tone="mint" />
          </View>
          <SlideToConfirm
            label={t.intro.ready}
            hint={t.intro.readyHint}
            accessibilityLabel={t.intro.unlockLabel}
            progress={progress}
            hapticSteps={10}
            onConfirm={finish}
          />
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1, paddingHorizontal: layout.pagePadding, gap: space.sm },
  skip: {
    minHeight: minTouch,
    minWidth: minTouch,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  sliderRow: { flexDirection: 'row', justifyContent: 'space-between' },
  halo: {
    position: 'absolute',
    borderRadius: 9999,
    backgroundColor: colors.surface,
    opacity: 0.55,
  },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  shine: {
    position: 'absolute',
    borderRadius: 9999,
    backgroundColor: colors.butter,
  },
  bottom: { gap: space.md, paddingBottom: space.lg },
});
