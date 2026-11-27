import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Sprite, type SpriteMood } from '@/components/avatar';
import { Button, Card, Icon, IconButton, ProgressBar, Text, type IconName } from '@/components/ui';
import {
  complexion as complexionOf,
  levelProgress,
  progressAmount,
  targetAmount,
  taskProgressRatio,
} from '@/domain/rules';
import type { Task } from '@/domain/types';
import { useTodaySteps } from '@/features/activity/hooks';
import { useMyBodyBase } from '@/features/body/hooks';
import { useActiveTasks, useGameState, useMyProfile, useNow } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { formatCountdown, formatNumber } from '@/lib/time';
import { colors, layout, lip, radius, space, stroke } from '@/theme/tokens';

const LINE_MS = 6000;
const KIND_ICON: Record<Task['kind'], IconName> = {
  steps: 'walk',
  home_workout: 'yoga',
  stairs: 'stairs',
  meal_swap: 'food-apple-outline',
};

/** S07 主頁（稿⑤、11/25-3）：等級、健康值、角色舞台、債務膠囊、今天的卡片、拍照大按鈕 */
export default function HomeScreen() {
  const client = useQueryClient();
  const { width } = useWindowDimensions();
  const profile = useMyProfile();
  const game = useGameState();
  const tasks = useActiveTasks();
  const steps = useTodaySteps();
  const base = useMyBodyBase();
  const now = useNow();
  const [refreshing, setRefreshing] = useState(false);

  const me = profile.data;
  const g = game.data;
  const debt = g?.debtPoints ?? 0;
  const active = useMemo(
    () =>
      [...(tasks.data ?? [])].sort(
        (a, b) => Date.parse(a.deadlineAt ?? '') - Date.parse(b.deadlineAt ?? ''),
      ),
    [tasks.data],
  );
  const firstTask = active[0];
  const level = levelProgress(me?.exp ?? 0);
  const look = complexionOf(g?.healthScore ?? 70, debt);

  async function onRefresh() {
    setRefreshing(true);
    await client.invalidateQueries();
    setRefreshing(false);
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
        }
      >
        <Hud
          level={me?.level ?? level.level}
          into={level.into}
          needed={level.needed}
          health={g?.healthScore ?? 70}
        />

        <Stage
          width={width - layout.pagePadding * 2}
          avatar={
            me?.avatar ? (
              <Avatar
                config={me.avatar}
                bodyBase={base}
                puff={g?.puffLevel ?? 0}
                complexion={look.complexion}
                pimples={look.pimples}
                width={Math.min(200, width * 0.46)}
                showPlatform
              />
            ) : null
          }
          state={debt === 0 ? 'light' : firstTask ? 'debtTask' : 'debtNoTask'}
        />

        <DebtCapsule
          debt={debt}
          task={firstTask}
          now={now}
          onPress={() => router.push((firstTask ? `/task/${firstTask.id}` : '/repay') as Href)}
        />

        <Text variant="title3" accessibilityRole="header">
          {t.home.today}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cards}
          style={styles.cardsScroll}
        >
          {active.map((task) => (
            <TaskCard key={task.id} task={task} now={now} />
          ))}
          <StepsCard steps={steps.data?.steps ?? 0} rangeQuery={steps.data?.rangeQuery ?? true} />
          <MoveCard />
          <TipCard />
        </ScrollView>
      </ScrollView>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.home.albumA11y}
          onPress={() => router.push('/meal/camera?mode=album' as Href)}
          style={styles.album}
        >
          <Icon name="image-plus" size={26} />
          <Text variant="caption" tight>
            {t.home.album}
          </Text>
        </Pressable>
        <View style={styles.cameraWrap}>
          <Button
            label={t.home.camera}
            icon="camera"
            size="lg"
            onPress={() => router.push('/meal/camera' as Href)}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------

function Hud({
  level,
  into,
  needed,
  health,
}: {
  level: number;
  into: number;
  needed: number;
  health: number;
}) {
  const [hint, setHint] = useState(false);
  return (
    <View style={styles.hud}>
      <View style={styles.levelBadge} accessible accessibilityLabel={t.home.levelLabel(level)}>
        <Text variant="caption" tight>
          Lv
        </Text>
        <Text variant="title3" tight>
          {level}
        </Text>
      </View>
      <View style={styles.hudBars}>
        <ProgressBar
          tone="exp"
          icon="star-four-points"
          label={t.home.exp}
          value={needed > 0 ? into / needed : 0}
          valueText={t.home.expValue(into, needed)}
          thin
        />
        <ProgressBar
          tone="health"
          icon="heart"
          label={t.home.health}
          value={health / 100}
          valueText={`${health}`}
          thin
        />
      </View>
      <View>
        <IconButton
          icon="bell-outline"
          accessibilityLabel={t.home.inbox}
          onPress={() => setHint((v) => !v)}
        />
        {hint ? (
          <View style={styles.hint}>
            <Text variant="caption">{t.home.inboxSoon}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Stage({
  width,
  avatar,
  state,
}: {
  width: number;
  avatar: React.ReactNode;
  state: 'light' | 'debtTask' | 'debtNoTask';
}) {
  const reduceMotion = useReducedMotion();
  const [i, setI] = useState(0);
  const [tapLine, setTapLine] = useState<string | null>(null);
  const bounce = useSharedValue(1);
  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.get() }] }));

  const lines = t.spriteLines[state];
  useEffect(() => {
    const id = setInterval(() => {
      setTapLine(null);
      setI((n) => n + 1);
    }, LINE_MS);
    return () => clearInterval(id);
  }, []);

  const line = tapLine ?? lines[i % lines.length] ?? '';
  const mood: SpriteMood = state === 'light' ? 'idle' : state === 'debtTask' ? 'energy' : 'ok';

  function poke() {
    const pool = t.spriteLines.tap;
    setTapLine(pool[Math.floor(Math.random() * pool.length)] ?? null);
    if (!reduceMotion) {
      bounce.set(withSequence(withTiming(1.06, { duration: 120 }), withSpring(1, { damping: 5 })));
    }
  }

  return (
    <View style={[styles.stage, { width }]}>
      <View style={styles.window} />
      <View style={styles.bubbleRow}>
        <Sprite
          size={72}
          mood={mood}
          line={line}
          bubbleSide="right"
          bounceKey={line}
          onPress={poke}
        />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t.home.avatarA11y} onPress={poke}>
        <Animated.View style={bounceStyle}>{avatar}</Animated.View>
      </Pressable>
    </View>
  );
}

function DebtCapsule({
  debt,
  task,
  now,
  onPress,
}: {
  debt: number;
  task: Task | undefined;
  now: number;
  onPress: () => void;
}) {
  if (debt <= 0) {
    return (
      <View style={[styles.capsule, styles.capsuleLight]}>
        <Icon name="feather" size={20} />
        <Text variant="headline">{t.home.light}</Text>
      </View>
    );
  }
  const left = task?.deadlineAt ? formatCountdown(Date.parse(task.deadlineAt) - now) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.home.debtA11y(debt)}
      onPress={onPress}
      style={({ pressed }) => [styles.capsule, styles.capsuleDebt, pressed && styles.pressed]}
    >
      <Icon name="timer-sand" size={22} />
      <Text variant="headline" style={styles.flex}>
        {left ? t.home.debtCapsule(debt, left) : t.home.debtChoose(debt)}
      </Text>
      <Icon name="chevron-right" size={24} />
    </Pressable>
  );
}

function TaskCard({ task, now }: { task: Task; now: number }) {
  const left = task.deadlineAt ? formatCountdown(Date.parse(task.deadlineAt) - now) : '';
  const done = progressAmount(task.kind, task.progress);
  const goal = targetAmount(task.target);
  return (
    <Card
      tone="sky"
      style={styles.card}
      onPress={() => router.push(`/task/${task.id}` as Href)}
      accessibilityLabel={task.title}
    >
      <Icon name={KIND_ICON[task.kind]} size={26} />
      <Text variant="headline" numberOfLines={1}>
        {task.title}
      </Text>
      <ProgressBar
        tone="steps"
        value={taskProgressRatio(task.kind, task.progress, task.target)}
        thin
      />
      <Text variant="caption">
        {`${formatNumber(done)} / ${formatNumber(goal)}・${t.home.taskLeft(left)}`}
      </Text>
    </Card>
  );
}

function StepsCard({ steps, rangeQuery }: { steps: number; rangeQuery: boolean }) {
  const reached = steps >= 6000;
  return (
    <Card tone={reached ? 'mint' : 'surface'} style={styles.card}>
      <Icon name={reached ? 'shoe-print' : 'walk'} size={26} />
      <Text variant="headline" numberOfLines={1}>
        {reached ? t.home.stepsDone : t.home.stepsTitle}
      </Text>
      <ProgressBar tone="steps" value={steps / 6000} thin />
      <Text variant="caption" color="textMuted">
        {rangeQuery ? t.home.stepsCard(formatNumber(steps), '6,000') : t.home.stepsAndroid}
      </Text>
    </Card>
  );
}

function MoveCard() {
  return (
    <Card
      tone="alt"
      style={styles.card}
      onPress={() => router.push('/workout' as Href)}
      accessibilityLabel={t.home.moveTitle}
    >
      <Icon name="yoga" size={26} />
      <Text variant="headline">{t.home.moveTitle}</Text>
      <Text variant="caption" color="textMuted">
        {t.home.moveDesc}
      </Text>
    </Card>
  );
}

function TipCard() {
  const [tip] = useState(() => t.home.tips[Math.floor(Math.random() * t.home.tips.length)] ?? '');
  return (
    <Card tone="butter" style={styles.card}>
      <Icon name="lightbulb-on-outline" size={26} />
      <Text variant="headline">{t.home.tipTitle}</Text>
      <Text variant="caption" numberOfLines={3}>
        {tip}
      </Text>
    </Card>
  );
}

const CARD_W = 168;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: layout.pagePadding,
    paddingTop: space.sm,
    paddingBottom: space.lg,
    gap: space.md,
  },
  hud: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  levelBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.butter,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip - 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hudBars: { flex: 1, gap: space.xs },
  hint: {
    position: 'absolute',
    right: 0,
    top: 52,
    width: 180,
    zIndex: 10,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: space.md,
    paddingBottom: space.xs,
    minHeight: 330,
  },
  window: {
    position: 'absolute',
    top: 0,
    bottom: 34,
    left: 0,
    right: 0,
    borderRadius: radius.xl,
    backgroundColor: colors.skySoft,
    borderWidth: stroke,
    borderColor: colors.skySoftLine,
  },
  bubbleRow: { alignSelf: 'stretch', paddingHorizontal: space.md, marginBottom: -space.sm },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip,
  },
  capsuleDebt: { backgroundColor: colors.warm, borderColor: colors.ink },
  capsuleLight: {
    backgroundColor: colors.mintSoft,
    borderColor: colors.mintLip,
    justifyContent: 'center',
  },
  pressed: { transform: [{ translateY: 2 }], borderBottomWidth: stroke + 1 },
  cardsScroll: { marginHorizontal: -layout.pagePadding },
  cards: { paddingHorizontal: layout.pagePadding, gap: space.md },
  card: { width: CARD_W, minHeight: 150 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: layout.pagePadding,
    paddingTop: space.sm,
    paddingBottom: space.md,
    backgroundColor: colors.bg,
    borderTopWidth: stroke,
    borderTopColor: colors.track,
  },
  album: {
    width: 64,
    height: 60,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraWrap: { flex: 1 },
});
