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
import {
  Backdrop,
  Button,
  Card,
  Glass,
  Icon,
  IconButton,
  ProgressBar,
  Text,
  type IconName,
} from '@/components/ui';
import {
  complexion as complexionOf,
  levelProgress,
  progressAmount,
  targetAmount,
  taskProgressRatio,
} from '@/domain/rules';
import type { Task } from '@/domain/types';
import { useTodaySteps } from '@/features/activity/hooks';
import { useDailyBudget, useMyBodyBase } from '@/features/body/hooks';
import { useActiveTasks, useGameState, useMyProfile, useNow } from '@/features/game/hooks';
import { useInboxUnread } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { formatCountdown, formatNumber } from '@/lib/time';
import { SchemeProvider, useAutoScheme, usePalette } from '@/theme/scheme';
import { colors, layout, minTouch, radius, shadow, space, type Tone } from '@/theme/tokens';

const LINE_MS = 6000;
const KIND_ICON: Record<Task['kind'], IconName> = {
  steps: 'walk',
  home_workout: 'yoga',
  stairs: 'stairs',
  meal_swap: 'food-apple-outline',
};

/**
 * S07 主頁（稿⑤、11/25-3；視覺 v3 樣張「主頁・白天／宵夜」）：
 * 等級、健康值、角色舞台（玻璃台座）、債務膠囊、今天的卡片、拍照大按鈕。
 * 第一個開自動日夜的頁面：台北 21:00–05:00 換宵夜夜色。
 */
export default function HomeScreen() {
  return (
    <SchemeProvider scheme={useAutoScheme()}>
      <Home />
    </SchemeProvider>
  );
}

function Home() {
  const palette = usePalette();
  const client = useQueryClient();
  const { width } = useWindowDimensions();
  const profile = useMyProfile();
  const game = useGameState();
  const tasks = useActiveTasks();
  const steps = useTodaySteps();
  const base = useMyBodyBase();
  const budget = useDailyBudget();
  const now = useNow();
  const [refreshing, setRefreshing] = useState(false);

  const me = profile.data;
  const g = game.data;
  // 能量模式（BMI < 18.5 或未滿 18 歲）：不顯示欠債與膨脹
  const energy = budget?.goalMode === 'energy';
  const debt = energy ? 0 : (g?.debtPoints ?? 0);
  const puff = energy ? 0 : (g?.puffLevel ?? 0);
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
      <Backdrop />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={palette.textMuted}
          />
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
                puff={puff}
                complexion={look.complexion}
                pimples={look.pimples}
                width={Math.min(STAGE_AVATAR_MAX, width * 0.52)}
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
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Glass floating interactive rounded={radius.lg} style={styles.album}>
            <Icon name="image-plus" size={24} />
            <Text variant="caption" tight>
              {t.home.album}
            </Text>
          </Glass>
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
  const unread = useInboxUnread();
  const palette = usePalette();
  return (
    <View style={styles.hud}>
      <Glass rounded={radius.pill} style={styles.hudLevel}>
        <View
          style={[styles.levelBadge, { backgroundColor: palette.butter }]}
          accessible
          accessibilityLabel={t.home.levelLabel(level)}
        >
          <Text variant="caption" tight num style={styles.levelLv}>
            Lv
          </Text>
          <Text variant="headline" tight num="black" style={styles.levelNum}>
            {level}
          </Text>
        </View>
        <View style={styles.flex}>
          <ProgressBar
            tone="exp"
            label={t.home.exp}
            value={needed > 0 ? into / needed : 0}
            valueText={t.home.expValue(into, needed)}
            thin
          />
        </View>
      </Glass>
      <Glass
        rounded={radius.pill}
        style={styles.hudHealth}
        accessible
        accessibilityLabel={`${t.home.health} ${health}`}
      >
        <Icon name="heart" size={18} color={palette.roseLip} />
        <Text variant="headline" tight num>
          {health}
        </Text>
      </Glass>
      <IconButton
        icon="bell-outline"
        accessibilityLabel={t.home.inbox}
        dot={unread}
        onPress={() => router.push('/inbox' as Href)}
      />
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
  const palette = usePalette();
  if (debt <= 0) {
    return (
      <Glass rounded={radius.pill} style={[styles.capsule, styles.capsuleLight]}>
        <Icon name="feather" size={20} color={palette.mintLip} />
        <Text variant="headline">{t.home.light}</Text>
      </Glass>
    );
  }
  const left = task?.deadlineAt ? formatCountdown(Date.parse(task.deadlineAt) - now) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.home.debtA11y(debt)}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Glass rounded={radius.pill} strong style={styles.capsule}>
        <View style={[styles.capsuleIcon, { backgroundColor: palette.warm }]}>
          <Icon name="timer-sand" size={18} color={colors.ink} />
        </View>
        <Text variant="headline" num style={styles.flex}>
          {left ? t.home.debtCapsule(debt, left) : t.home.debtChoose(debt)}
        </Text>
        <Icon name="chevron-right" size={24} color={palette.textMuted} />
      </Glass>
    </Pressable>
  );
}

/** 卡片左上角的圓形色塊圖示（粉彩底＋墨色圖示，日夜都一樣） */
function CardIcon({ name, tone }: { name: IconName; tone: Exclude<Tone, 'surface' | 'alt'> }) {
  return (
    <View
      style={[
        styles.cardIcon,
        { backgroundColor: colors[tone === 'primary' ? 'peachSoft' : tone] },
      ]}
    >
      <Icon name={name} size={22} color={colors.ink} />
    </View>
  );
}

function TaskCard({ task, now }: { task: Task; now: number }) {
  const left = task.deadlineAt ? formatCountdown(Date.parse(task.deadlineAt) - now) : '';
  const done = progressAmount(task.kind, task.progress);
  const goal = targetAmount(task.target);
  return (
    <Card
      style={styles.card}
      onPress={() => router.push(`/task/${task.id}` as Href)}
      accessibilityLabel={task.title}
    >
      <CardIcon name={KIND_ICON[task.kind]} tone="sky" />
      <Text variant="headline" numberOfLines={1}>
        {task.title}
      </Text>
      <ProgressBar
        tone="steps"
        value={taskProgressRatio(task.kind, task.progress, task.target)}
        thin
      />
      <Text variant="caption" color="textMuted" num>
        {`${formatNumber(done)} / ${formatNumber(goal)}・${t.home.taskLeft(left)}`}
      </Text>
    </Card>
  );
}

function StepsCard({ steps, rangeQuery }: { steps: number; rangeQuery: boolean }) {
  const reached = steps >= 6000;
  return (
    <Card style={styles.card}>
      <CardIcon name={reached ? 'shoe-print' : 'walk'} tone={reached ? 'mint' : 'sky'} />
      <Text variant="headline" numberOfLines={1}>
        {reached ? t.home.stepsDone : t.home.stepsTitle}
      </Text>
      <ProgressBar tone="steps" value={steps / 6000} thin />
      <Text variant="caption" color="textMuted" num={rangeQuery}>
        {rangeQuery ? t.home.stepsCard(formatNumber(steps), '6,000') : t.home.stepsAndroid}
      </Text>
    </Card>
  );
}

function MoveCard() {
  return (
    <Card
      style={styles.card}
      onPress={() => router.push('/workout' as Href)}
      accessibilityLabel={t.home.moveTitle}
    >
      <CardIcon name="yoga" tone="lilac" />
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
    <Card style={styles.card}>
      <CardIcon name="lightbulb-on-outline" tone="butter" />
      <Text variant="headline">{t.home.tipTitle}</Text>
      <Text variant="caption" color="textMuted" numberOfLines={3}>
        {tip}
      </Text>
    </Card>
  );
}

const CARD_W = 168;
const STAGE_AVATAR_MAX = 230;
const LEVEL_BADGE = 40;

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: layout.pagePadding,
    paddingTop: space.sm,
    paddingBottom: space.lg,
    gap: space.md,
  },
  hud: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  hudLevel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: minTouch + space.xs,
    paddingLeft: space.xs,
    paddingRight: space.lg,
  },
  levelBadge: {
    width: LEVEL_BADGE,
    height: LEVEL_BADGE,
    borderRadius: LEVEL_BADGE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 徽章是奶油色實色底：日夜都用墨色字
  levelLv: { color: colors.ink, lineHeight: 12, fontSize: 10 },
  levelNum: { color: colors.ink, lineHeight: 20 },
  hudHealth: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: minTouch,
    paddingHorizontal: space.md,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: space.sm,
    minHeight: 360,
  },
  bubbleRow: { alignSelf: 'stretch', paddingHorizontal: space.xs, marginBottom: -space.md },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: layout.buttonHeight,
    paddingLeft: space.sm,
    paddingRight: space.md,
  },
  capsuleIcon: {
    width: minTouch - space.sm,
    height: minTouch - space.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleLight: { justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.98 }] },
  cardsScroll: { marginHorizontal: -layout.pagePadding },
  cards: { paddingHorizontal: layout.pagePadding, paddingBottom: space.md, gap: space.md },
  card: { width: CARD_W, minHeight: 156 },
  cardIcon: {
    width: minTouch - space.xs,
    height: minTouch - space.xs,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: layout.pagePadding,
    paddingTop: space.sm,
    paddingBottom: space.md,
  },
  album: {
    width: 64,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraWrap: { flex: 1 },
});
