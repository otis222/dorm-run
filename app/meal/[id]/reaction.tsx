import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Sprite, hillWidth } from '@/components/avatar';
import { Celebrate } from '@/components/Celebrate';
import { Card, Pill, ProgressBar, Text } from '@/components/ui';
import { dayRange } from '@/domain/calendar';
import { hillLayers } from '@/domain/hill';
import { mealPyramid } from '@/domain/pyramid';
import { complexion as complexionOf, puffLevel, taipeiDate } from '@/domain/rules';
import { useDailyBudget, useMyBodyBase } from '@/features/body/hooks';
import { useGameState, useMyProfile, useNow } from '@/features/game/hooks';
import { lastMealResult, useMeal, useMealsRange } from '@/features/meals/hooks';
import { t } from '@/i18n/zh-TW';
import { colors, motion, radius, space } from '@/theme/tokens';

/**
 * S10 小精靈反應：表情＋台詞、今日攝取（中性色，超過轉暖橘）、「+N 還債點」貼紙飛向角色 → 角色膨脹。
 * 點任意處：有債 → S11 選還債方式；沒債 → 回主頁。能量模式不出現債與膨脹。
 */
export default function MealReactionScreen() {
  // iOS 原生 fullScreenModal 量不到根 Provider 的安全區（iPhone 實測台詞泡泡被動態島蓋住，F01），
  // 在 modal 裡自己包一層 Provider
  return (
    <SafeAreaProvider>
      <MealReaction />
    </SafeAreaProvider>
  );
}

function MealReaction() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const meal = useMeal(id).data;
  const game = useGameState().data;
  const me = useMyProfile().data;
  const base = useMyBodyBase();
  const budget = useDailyBudget();
  const today = dayRange(taipeiDate(useNow(60_000)));
  const todayMeals = useMealsRange(today.from, today.to).data ?? [];
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // 剛分析完（這次開 App 期間）才播動畫；從 S15 再點進來就只顯示結果
  const result = lastMealResult(id);
  const energy = meal?.spriteReaction === 'energy' || budget?.goalMode === 'energy';
  // 這一餐算進總債的點數（分析後改過品項也以最新為準）
  const added = energy || !result ? 0 : Math.max(0, meal?.debtPoints ?? 0);
  const debtNow = game?.debtPoints ?? 0;
  // 三層都有吃到：剛分析完時撒一次亮片。只看有沒有吃到、不看有沒有債，免得變成獎勵吃得少
  const balanced =
    !!meal && mealPyramid(meal.items, { energyMode: energy || !budget, slot: meal.slot }).celebrate;
  const [puff, setPuff] = useState(() =>
    added > 0 ? puffLevel(Math.max(0, debtNow - added)) : (game?.puffLevel ?? 0),
  );
  // 食物小山：貼紙落地時才疊上這一餐的層數；能量模式（或身體資料還沒載入）不疊
  const [landed, setLanded] = useState(added <= 0);
  const hillNow = energy || !budget ? 0 : hillLayers(debtNow);
  const hill = landed ? hillNow : Math.min(hillNow, hillLayers(debtNow - added));
  const hillReady = !!budget && !!game;

  // 貼紙：彈出 → 飛向角色 → 消失；落地時角色膨脹（Avatar 自己用 spring 帶 overshoot）
  const sticker = useSharedValue(0);
  useEffect(() => {
    if (added <= 0) return;
    sticker.set(
      reduceMotion
        ? withTiming(1, { duration: motion.transition })
        : withSequence(
            // 這裡不能用彈簧：超過 1 就算「開始飛走」，會一下消失一下出現
            withTiming(1, { duration: 220 }),
            withDelay(350, withTiming(2, { duration: 450 })),
          ),
    );
    const timer = setTimeout(
      () => {
        setPuff(puffLevel(debtNow));
        setLanded(true);
      },
      reduceMotion ? 0 : 1000,
    );
    return () => clearTimeout(timer);
  }, [added, debtNow, reduceMotion, sticker]);

  const stickerStyle = useAnimatedStyle(() => {
    const v = sticker.get();
    const fly = Math.max(0, v - 1);
    return {
      opacity: v <= 1 ? Math.min(1, v * 1.5) : 1 - fly,
      transform: [{ translateY: fly * 140 }, { scale: v <= 1 ? 0.6 + 0.4 * v : 1 - 0.5 * fly }],
    };
  });

  const eaten = todayMeals
    .filter((m) => m.status === 'ready' || m.status === 'manual')
    .reduce((sum, m) => sum + (m.kcal ?? 0), 0);
  const over = budget ? eaten > budget.budget : false;
  const look = complexionOf(game?.healthScore ?? 70, debtNow);
  const reaction = meal?.spriteReaction ?? 'ok';
  const leave = () => {
    const next =
      !energy && debtNow > 0 && (meal?.debtPoints ?? 0) > 0 ? `/repay?mealId=${id}` : '/';
    if (result?.leveledUp) {
      router.replace(`/level-up?level=${result.level}&then=${encodeURIComponent(next)}` as Href);
    } else {
      router.replace(next as Href);
    }
  };

  return (
    <Pressable
      style={styles.root}
      onPress={leave}
      accessibilityRole="button"
      accessibilityLabel={t.reaction.a11yContinue}
      accessibilityHint={t.reaction.tapToContinue}
    >
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {/* 短螢幕或放大字級時改成可捲動（F01）：角色不再往上蓋住小精靈，底部提示也捲得到 */}
        <ScrollView contentContainerStyle={styles.content}>
          <Sprite
            size={130}
            mood={reaction}
            line={t.reaction.lines[reaction] ?? t.reaction.lines.ok}
          />

          <View style={styles.stage}>
            {balanced && result ? <Celebrate radius={width * 0.42} delay={300} /> : null}
            {me?.avatar ? (
              <Avatar
                config={me.avatar}
                bodyBase={base}
                puff={energy ? 0 : puff}
                complexion={look.complexion}
                pimples={look.pimples}
                expression={added > 0 ? 'surprised' : 'happy'}
                // 也看螢幕高度：小 iPhone（SE）預設字級一頁放得下，大螢幕幾乎不變（F01）
                width={hillWidth(Math.min(190, width * 0.45, height * 0.2), hillNow, height)}
                showPlatform
                viewer="self"
                hill={hillReady ? hill : undefined}
                hillRoom={hillNow}
              />
            ) : null}
            {added > 0 ? (
              <Animated.View style={[styles.sticker, stickerStyle]} pointerEvents="none">
                <Pill label={t.reaction.debtSticker(added)} tone="warm" strong size="md" />
              </Animated.View>
            ) : null}
          </View>

          <View style={styles.info}>
            {budget ? (
              <Card tone={!energy && over ? 'butter' : 'surface'}>
                <ProgressBar
                  tone={energy ? 'health' : 'intake'}
                  value={budget.budget > 0 ? eaten / budget.budget : 0}
                  label={t.reaction.todayIntake(eaten, budget.budget)}
                />
                {over && !energy ? <Text variant="footnote">{t.reaction.overALittle}</Text> : null}
                {energy ? (
                  <Text variant="footnote" color="textMuted">
                    {t.reaction.energyNote}
                  </Text>
                ) : null}
              </Card>
            ) : null}
            <View style={styles.pills}>
              {balanced ? (
                <Pill label={t.reaction.balanced} tone="mint" icon="check-bold" strong />
              ) : null}
              {!energy && meal && meal.debtPoints === 0 ? (
                <Pill label={t.reaction.noDebt} tone="mint" />
              ) : null}
              {result && result.expGained > 0 ? (
                <Pill
                  label={t.reaction.exp(result.expGained)}
                  tone="butter"
                  icon="star-four-points"
                />
              ) : null}
            </View>
            <Text variant="footnote" color="textMuted" align="center">
              {t.reaction.tapToContinue}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safe: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: space.xl,
    gap: space.lg,
  },
  // flexGrow（不是 flex: 1）：空間夠時撐滿，不夠時保留角色原本的高度、交給 ScrollView 捲
  stage: { alignItems: 'center', justifyContent: 'flex-end', flexGrow: 1 },
  sticker: { position: 'absolute', top: 0, alignSelf: 'center', borderRadius: radius.pill },
  info: { alignSelf: 'stretch', gap: space.md },
  pills: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, flexWrap: 'wrap' },
});
