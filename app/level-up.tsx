import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Sprite } from '@/components/avatar';
import { Button, Card, Icon, Screen, Text } from '@/components/ui';
import { useMyProfile } from '@/features/game/hooks';
import { useBoard, useShareLevelUp } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { formatNumber } from '@/lib/time';
import { useShareSettings } from '@/stores/share';
import { colors, motion, space, stroke } from '@/theme/tokens';

/**
 * S14 升級（簡易版，從 M6 提前）：「Lv.N！」＋本週統計（還了幾點、走了幾步；不顯示熱量）＋分享到動態。
 * 慶祝動畫 ≤ 1.5 秒、成功觸覺；減少動態時只淡入。then＝看完要去哪（預設主頁）。
 */
export default function LevelUpScreen() {
  // iOS 原生 fullScreenModal 量不到根 Provider 的安全區（F01：相機、餐後反應頁在 iPhone 上
  // 安全區變 0），在 modal 裡自己包一層 Provider
  return (
    <SafeAreaProvider>
      <LevelUp />
    </SafeAreaProvider>
  );
}

function LevelUp() {
  const { level, then } = useLocalSearchParams<{ level?: string; then?: string }>();
  const lv = Number(level) || 1;
  const me = useMyProfile().data;
  const repay = useBoard('repay');
  const steps = useBoard('steps');
  const share = useShareLevelUp();
  const lastChoice = useShareSettings((s) => s.lastChoice);
  // 預設可見範圍是「不分享」時，升級動態用摯友（按了才分享）
  const visibility = lastChoice === 'none' ? 'close_friends' : lastChoice;
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(reduceMotion ? 1 : 0.4);
  const spin = useSharedValue(0);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (reduceMotion) return;
    pop.set(withSpring(1, { damping: 7, stiffness: 140 }));
    spin.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: motion.celebrate / 4 }),
          withTiming(0, { duration: motion.celebrate / 4 }),
        ),
        2,
      ),
    );
  }, [reduceMotion, pop, spin]);

  const burstStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.get() }, { rotate: `${spin.get() * 20}deg` }],
  }));

  const myRepay = repay.data?.find((r) => r.userId === me?.id)?.score ?? 0;
  const mySteps = steps.data?.find((r) => r.userId === me?.id)?.score ?? 0;

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.content}>
      <Animated.View
        style={[styles.burst, burstStyle]}
        accessible
        accessibilityRole="header"
        accessibilityLabel={t.levelUp.a11y(lv)}
      >
        <Icon name="star-four-points" size={44} color={colors.butterLip} />
        <Text variant="display">{t.levelUp.title(lv)}</Text>
      </Animated.View>

      <Animated.View entering={reduceMotion ? undefined : FadeIn.delay(300)}>
        <Sprite size={110} mood="cheer" line={t.levelUp.line} />
      </Animated.View>

      <Card tone="butter">
        <Text variant="headline">{t.levelUp.weekTitle}</Text>
        <View style={styles.stats}>
          <Text>{t.levelUp.weekRepaid(myRepay)}</Text>
          <Text>{t.levelUp.weekSteps(formatNumber(mySteps))}</Text>
        </View>
      </Card>

      {share.isSuccess ? (
        <Text color="textMuted" align="center" accessibilityLiveRegion="polite">
          {t.levelUp.shared}
        </Text>
      ) : (
        <Button
          kind="secondary"
          icon="share-variant-outline"
          label={t.levelUp.share(t.share.choices[visibility])}
          disabled={share.isPending}
          onPress={() => share.mutate({ level: lv, visibility, caption: t.levelUp.caption(lv) })}
        />
      )}
      <Button
        label={t.levelUp.ok}
        size="lg"
        icon="check"
        onPress={() => router.replace((then && then.startsWith('/') ? then : '/') as Href)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', gap: space.xl },
  burst: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xxl,
    paddingVertical: space.lg,
    borderRadius: 999,
    borderWidth: stroke,
    borderColor: colors.butterLip,
    backgroundColor: colors.butterSoft,
  },
  stats: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
});
