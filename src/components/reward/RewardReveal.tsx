import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Celebrate } from '@/components/Celebrate';
import { Button, Glass, Icon, Pill, ProgressBar, Text } from '@/components/ui';
import type { RewardSummary } from '@/domain/reward';
import { t } from '@/i18n/zh-TW';
import { colors, motion, radius, space, spring } from '@/theme/tokens';

import { GiftBase, GiftLid, GiftRays } from './GiftBox';

const STAGE = 280;
const BOX = 200;
/** 光芒轉一次的時間（慢慢轉、不循環） */
const RAY_SPIN_MS = 9000;
/** 蓋子打開後多久出現獎勵卡 */
const CARD_DELAY = 650;

type Props = {
  summary: RewardSummary;
  /** 一起完成的夥伴 */
  partnerName: string | null;
  /** 按「收下」→ 回到完成畫面（消風、升級） */
  onCollect: () => void;
};

/**
 * 完成任務的獎勵：禮物盒掉下來、搖兩下 → 點一下打開（光芒、亮片、+EXP）→ 玻璃獎勵卡 →「收下」。
 * 不閃爍、不循環；減少動態時盒子直接是打開的、卡片直接出現。
 * 玻璃卡片不做透明度動畫（iOS 26 玻璃會整個消失），只往上滑。
 */
export function RewardReveal({ summary, partnerName, onCollect }: Props) {
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(reduceMotion);

  const drop = useSharedValue(reduceMotion ? 0 : -STAGE);
  const tilt = useSharedValue(0);
  const squash = useSharedValue(1);
  const lid = useSharedValue(reduceMotion ? 1 : 0);
  const glow = useSharedValue(reduceMotion ? 1 : 0);
  const spin = useSharedValue(0);
  const pop = useSharedValue(reduceMotion ? 1 : 0);
  const card = useSharedValue(reduceMotion ? 0 : 1);

  // 掉下來 → 落地輕震 → 搖兩下等人打開（只搖兩次，不會一直動）
  useEffect(() => {
    if (reduceMotion) return;
    drop.set(withSpring(0, spring(11, 140)));
    const wiggle = () =>
      withSequence(
        withTiming(-7, { duration: 90 }),
        withTiming(7, { duration: 120 }),
        withTiming(-4, { duration: 110 }),
        withTiming(0, { duration: 100 }),
      );
    tilt.set(withSequence(withDelay(900, wiggle()), withDelay(1400, wiggle())));
    const land = setTimeout(() => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }, 380);
    return () => clearTimeout(land);
  }, [reduceMotion, drop, tilt]);

  function openGift() {
    if (open) return;
    setOpen(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    tilt.set(withTiming(0, { duration: motion.micro }));
    squash.set(withSequence(withTiming(0.9, { duration: 120 }), withSpring(1, spring(9, 180))));
    lid.set(withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    glow.set(withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
    spin.set(withTiming(1, { duration: RAY_SPIN_MS, easing: Easing.linear }));
    pop.set(withDelay(180, withSpring(1, spring(10, 160))));
    card.set(
      withDelay(CARD_DELAY, withTiming(0, { duration: 450, easing: Easing.out(Easing.cubic) })),
    );
  }

  const boxStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: drop.get() },
      { rotate: `${tilt.get()}deg` },
      { scaleY: squash.get() },
    ],
  }));
  const lidStyle = useAnimatedStyle(() => {
    const v = lid.get();
    return {
      opacity: v < 0.6 ? 1 : 1 - (v - 0.6) / 0.4,
      transform: [{ translateX: 46 * v }, { translateY: -96 * v }, { rotate: `${28 * v}deg` }],
    };
  });
  const raysStyle = useAnimatedStyle(() => ({
    opacity: glow.get(),
    transform: [{ scale: 0.5 + 0.5 * glow.get() }, { rotate: `${40 * spin.get()}deg` }],
  }));
  const expStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.get() * 2),
    transform: [{ translateY: 24 * (1 - pop.get()) }, { scale: 0.5 + 0.5 * pop.get() }],
  }));
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: 420 * card.get() }],
  }));

  const nextLevel = summary.level + 1;
  return (
    <View style={styles.root}>
      <Text variant="title2" align="center" accessibilityRole="header">
        {open ? t.task.rewardOpened : t.task.rewardTitle}
      </Text>

      <Pressable
        onPress={openGift}
        disabled={open}
        accessibilityRole="button"
        accessibilityLabel={open ? t.task.doneExp(summary.exp) : t.task.rewardOpenA11y}
        accessibilityState={{ disabled: open }}
        style={styles.stage}
      >
        <Animated.View style={[styles.rays, raysStyle]} pointerEvents="none">
          <GiftRays />
        </Animated.View>
        {open ? <Celebrate radius={150} /> : null}
        <Animated.View style={[styles.box, boxStyle]} pointerEvents="none">
          <GiftBase />
          <Animated.View style={[StyleSheet.absoluteFill, lidStyle]}>
            <GiftLid />
          </Animated.View>
        </Animated.View>
        {open ? (
          <Animated.View style={[styles.expFloat, expStyle]} pointerEvents="none">
            <Text variant="title1" num="black" style={styles.expText}>
              {t.task.doneExp(summary.exp)}
            </Text>
          </Animated.View>
        ) : null}
      </Pressable>

      {open ? (
        <Animated.View style={cardStyle}>
          <Glass floating strong rounded={radius.xl} style={styles.card}>
            {summary.duo ? (
              <View style={styles.duo}>
                <Pill
                  label={t.task.rewardDouble}
                  tone="sky"
                  icon="account-multiple"
                  size="md"
                  strong
                />
                {partnerName ? (
                  <Text variant="footnote" color="textMuted">
                    {t.task.rewardWith(partnerName)}
                  </Text>
                ) : null}
              </View>
            ) : null}
            <ProgressBar
              tone="exp"
              icon="star-four-points"
              value={summary.leveledUp ? 1 : summary.progress}
              label={
                summary.leveledUp
                  ? t.task.rewardLevelUp(summary.level)
                  : t.task.rewardToNext(nextLevel, summary.toNext)
              }
              valueText={`Lv.${summary.level}`}
            />
            {summary.repaid > 0 ? (
              <View style={styles.row}>
                <Pill
                  label={t.task.doneRepaid(summary.repaid)}
                  tone="mint"
                  icon="check-bold"
                  size="md"
                />
                {summary.cleared ? (
                  <Pill label={t.task.doneCleared} tone="butter" icon="party-popper" size="md" />
                ) : null}
              </View>
            ) : null}
            <Button
              label={t.task.rewardCollect}
              icon="gift-open-outline"
              size="lg"
              onPress={onCollect}
            />
          </Glass>
        </Animated.View>
      ) : (
        <View style={styles.hint}>
          <Icon name="gesture-tap" size={20} color={colors.textMuted} />
          <Text variant="callout" color="textMuted">
            {t.task.rewardTap}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'center', gap: space.lg },
  stage: {
    width: STAGE,
    height: STAGE,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rays: { position: 'absolute', width: STAGE, height: STAGE },
  box: { width: BOX, height: BOX, marginTop: space.xxl },
  expFloat: {
    position: 'absolute',
    top: space.xxl,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.butter,
  },
  expText: { color: colors.text },
  card: { padding: space.lg, gap: space.md },
  duo: { alignItems: 'flex-start', gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    minHeight: 44,
  },
});
