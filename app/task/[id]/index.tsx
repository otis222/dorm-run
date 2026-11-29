import { goBack } from '@/lib/nav';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Avatar, Sprite } from '@/components/avatar';
import { CountdownRing } from '@/components/CountdownRing';
import { Button, Card, Icon, IconButton, Pill, ProgressBar, Screen, Text } from '@/components/ui';
import { GameRuleError } from '@/data/repos/errors';
import {
  earnedPoints,
  estimateDistanceM,
  progressAmount,
  targetAmount,
  taskProgressRatio,
} from '@/domain/rules';
import type { Task, TaskResult } from '@/domain/types';
import { addTodaySteps } from '@/features/activity/hooks';
import { useMyBody, useMyBodyBase } from '@/features/body/hooks';
import {
  useCompleteTask,
  useGameState,
  useMyProfile,
  useNow,
  usePostponeTask,
  useReportProgress,
  useTask,
} from '@/features/game/hooks';
import { useFriends } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { addDemoSteps, getActivityProvider } from '@/lib/activity';
import { env } from '@/lib/env';
import { formatCountdown, formatNumber } from '@/lib/time';
import { colors, motion, radius, space, stroke } from '@/theme/tokens';

const POLL_MS = 4000;

/** S12 任務進行中：倒數環、已還／應還、依類型的進度面板、延後／先還這些／完成 */
export default function TaskScreen() {
  const { id, invited } = useLocalSearchParams<{ id: string; invited?: string }>();
  const task = useTask(id);
  const game = useGameState();
  const now = useNow();
  const complete = useCompleteTask();
  const postpone = usePostponeTask();
  const [confirmPartial, setConfirmPartial] = useState(false);
  const [result, setResult] = useState<{ r: TaskResult; puffBefore: number } | null>(null);
  const friends = useFriends();
  const partnerName = (id: string) => friends.data?.find((f) => f.id === id)?.displayName ?? '';

  if (result) {
    const partner = result.r.task.partnerId;
    return (
      <DoneView
        result={result.r}
        puffBefore={result.puffBefore}
        partnerName={partner ? partnerName(partner) : null}
      />
    );
  }
  if (task.isPending) {
    return (
      <Screen scroll={false} contentStyle={styles.center}>
        <ActivityIndicator color={colors.ink} accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  const tk = task.data;
  if (!tk) return <EndedView mood="ok" line={t.task.notFound} />;
  const deadline = tk.deadlineAt ? Date.parse(tk.deadlineAt) : 0;
  if (tk.status === 'expired' || (tk.status === 'accepted' && deadline <= now)) {
    return <EndedView mood="sleepy" line={t.task.expired} />;
  }
  if (tk.status !== 'accepted') return <EndedView mood="cheer" line={t.task.notFound} />;

  const earned = earnedPoints(tk.kind, tk.progress, tk.repayPoints);
  const done = earned >= tk.repayPoints;
  const total = deadline - Date.parse(tk.acceptedAt ?? tk.deadlineAt ?? '');
  const errorCode =
    complete.error instanceof GameRuleError
      ? complete.error.code
      : postpone.error instanceof GameRuleError
        ? postpone.error.code
        : null;

  function finish(partial: boolean) {
    const puffBefore = game.data?.puffLevel ?? 0;
    complete.mutate(
      { taskId: tk!.id, partial },
      { onSuccess: (r) => setResult({ r, puffBefore }) },
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="arrow-left" accessibilityLabel={t.common.back} onPress={() => goBack()} />
        <Text variant="title2" style={styles.flex} numberOfLines={1} accessibilityRole="header">
          {tk.title}
        </Text>
      </View>

      <View style={styles.ringWrap}>
        <CountdownRing
          remaining={total > 0 ? (deadline - now) / total : 0}
          label={formatCountdown(deadline - now)}
          caption={tk.postponed ? t.task.postponed : undefined}
          accessibilityLabel={t.task.left(formatCountdown(deadline - now))}
        />
      </View>

      <Card>
        <ProgressBar
          tone="health"
          icon="hand-coin-outline"
          label={t.task.repaid(earned, tk.repayPoints)}
          value={tk.repayPoints > 0 ? earned / tk.repayPoints : 0}
        />
      </Card>

      {tk.kind === 'steps' ? <StepsPanel task={tk} /> : null}
      {tk.kind === 'home_workout' ? <WorkoutPanel task={tk} /> : null}
      {tk.kind === 'stairs' ? <StairsPanel task={tk} /> : null}
      {tk.kind === 'meal_swap' ? <SwapPanel task={tk} /> : null}

      {errorCode ? (
        <View style={styles.note}>
          <Icon name="emoticon-confused-outline" size={22} />
          <Text style={styles.flex}>{t.task.errors[errorCode]}</Text>
        </View>
      ) : null}

      {confirmPartial ? (
        <Card tone="butter">
          <Text>{earned > 0 ? t.task.partialConfirm(earned) : t.task.partialNone}</Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                kind="secondary"
                label={t.common.cancel}
                onPress={() => setConfirmPartial(false)}
              />
            </View>
            <View style={styles.flex}>
              <Button
                label={t.task.confirm}
                disabled={complete.isPending}
                onPress={() => finish(true)}
              />
            </View>
          </View>
        </Card>
      ) : null}

      <Button
        label={t.task.complete}
        size="lg"
        icon="party-popper"
        disabled={!done || complete.isPending}
        onPress={() => finish(false)}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            icon="hand-coin-outline"
            label={t.task.partial}
            onPress={() => setConfirmPartial(true)}
          />
        </View>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            icon="clock-plus-outline"
            label={tk.postponed ? t.task.postponed : t.task.postpone}
            disabled={tk.postponed || postpone.isPending}
            onPress={() => postpone.mutate(tk.id)}
          />
        </View>
      </View>
      <View style={styles.lockedRow}>
        <Icon
          name={tk.partnerId ? 'account-multiple' : 'account-multiple-plus-outline'}
          size={20}
          color={tk.partnerId ? colors.ink : colors.textMuted}
        />
        <Text variant="footnote" color={tk.partnerId ? 'text' : 'textMuted'} style={styles.flex}>
          {tk.partnerId
            ? t.task.partner(partnerName(tk.partnerId))
            : invited
              ? t.task.invited(invited)
              : t.task.partnerHint}
        </Text>
      </View>
      <Button
        kind="ghost"
        icon="camera-outline"
        label={t.task.proof}
        onPress={() => router.push(`/task/${tk.id}/proof` as Href)}
      />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// 走路：iOS／Demo 查區間自動計；Android 只能「開始走路」前景計步
// ---------------------------------------------------------------------------
function StepsPanel({ task }: { task: Task }) {
  const provider = getActivityProvider();
  const report = useReportProgress();
  const body = useMyBody();
  const [live, setLive] = useState(progressAmount('steps', task.progress));
  const [walking, setWalking] = useState(false);
  const [available, setAvailable] = useState(true);
  const reported = useRef(progressAmount('steps', task.progress));
  const goal = targetAmount(task.target);

  useEffect(() => {
    void provider.isAvailable().then(setAvailable);
  }, [provider]);

  // 進度回報：多 50 步以上或達標才送（伺服器只收變多的進度）
  const push = (steps: number) => {
    setLive((v) => Math.max(v, steps));
    if (steps >= reported.current + 50 || (steps >= goal && reported.current < goal)) {
      reported.current = steps;
      report.mutate({ taskId: task.id, progress: { steps } });
    }
  };

  // 可以查區間：每 4 秒問一次「接任務到現在」走了幾步
  useEffect(() => {
    if (!provider.capabilities.rangeQuery || !task.acceptedAt) return;
    const since = new Date(task.acceptedAt);
    const tick = () =>
      void provider.getSteps(since, new Date()).then((s) => {
        if (s !== null) push(s);
      });
    tick();
    const id = setInterval(tick, POLL_MS);
    return () => clearInterval(id);
    // push 依賴的 ref 與 mutation 是穩定的
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, task.id, task.acceptedAt]);

  // 前景走路（Android；Demo 用來模擬走路）
  useEffect(() => {
    if (!walking) return;
    const base = progressAmount('steps', task.progress);
    let session = 0;
    const stop = provider.watchSteps((since) => {
      session = since;
      if (!provider.capabilities.rangeQuery) push(base + since);
    });
    return () => {
      stop();
      if (!provider.capabilities.rangeQuery) void addTodaySteps(session);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walking]);

  const steps = Math.max(live, progressAmount('steps', task.progress));
  // 只顯示距離：還債任務旁邊不放熱量，避免變成「吃了 X 要走 Y」的抵銷（docs/03 §7）
  const est = body.data
    ? t.task.stepsEstimate((estimateDistanceM(steps, body.data.heightCm) / 1000).toFixed(1))
    : null;

  return (
    <Card tone="sky">
      <View style={styles.row}>
        <Icon name="walk" size={30} />
        <Text variant="title1" style={styles.flex} accessibilityLiveRegion="polite">
          {t.task.progressSteps(formatNumber(steps), formatNumber(goal))}
        </Text>
      </View>
      <ProgressBar tone="steps" value={taskProgressRatio('steps', { steps }, task.target)} />
      {est ? (
        <Text variant="footnote" color="textMuted">
          {est}
        </Text>
      ) : null}
      {!available ? (
        <Text variant="footnote">{t.task.walkUnavailable}</Text>
      ) : provider.capabilities.rangeQuery && provider.id !== 'demo' ? (
        <Text variant="footnote" color="textMuted">
          {t.task.walkAuto}
        </Text>
      ) : (
        <>
          {walking ? <Text variant="footnote">{t.task.walking}</Text> : null}
          <Button
            kind={walking ? 'secondary' : 'primary'}
            icon={walking ? 'pause' : 'shoe-sneaker'}
            label={walking ? t.task.stopWalk : t.task.startWalk}
            onPress={() => setWalking((v) => !v)}
          />
        </>
      )}
      {env.demoMode && provider.id === 'demo' ? (
        <Button kind="ghost" icon="plus" label={t.me.devSteps} onPress={() => addDemoSteps(1000)} />
      ) : null}
    </Card>
  );
}

function WorkoutPanel({ task }: { task: Task }) {
  const sets = progressAmount('home_workout', task.progress);
  const goal = targetAmount(task.target);
  return (
    <Card tone="rose">
      <View style={styles.row}>
        <Icon name="yoga" size={30} />
        <Text variant="title1" style={styles.flex}>
          {t.task.progressSets(sets, goal)}
        </Text>
      </View>
      <Button
        icon="play"
        label={t.task.startWorkout}
        onPress={() => router.push(`/workout?taskId=${task.id}` as Href)}
      />
    </Card>
  );
}

function StairsPanel({ task }: { task: Task }) {
  const report = useReportProgress();
  const floors = progressAmount('stairs', task.progress);
  const goal = targetAmount(task.target);
  return (
    <Card tone="butter">
      <View style={styles.row}>
        <Icon name="stairs" size={30} />
        <Text variant="title1" style={styles.flex} accessibilityLiveRegion="polite">
          {t.task.progressFloors(floors, goal)}
        </Text>
      </View>
      <Button
        icon="stairs-up"
        size="lg"
        label={t.task.plusFloor}
        accessibilityHint={t.task.plusFloorA11y}
        onPress={() => report.mutate({ taskId: task.id, progress: { floors: floors + 1 } })}
      />
    </Card>
  );
}

function SwapPanel({ task }: { task: Task }) {
  const report = useReportProgress();
  const swaps = progressAmount('meal_swap', task.progress);
  const goal = targetAmount(task.target);
  return (
    <Card tone="mint">
      <View style={styles.row}>
        <Icon name="food-apple-outline" size={30} />
        <Text variant="title1" style={styles.flex}>
          {t.task.progressSwaps(swaps, goal)}
        </Text>
      </View>
      <Button
        icon="leaf"
        label={t.task.swapConfirm}
        disabled={swaps >= goal}
        onPress={() => report.mutate({ taskId: task.id, progress: { swaps: swaps + 1 } })}
      />
      <Text variant="footnote" color="textMuted">
        {t.task.swapHint}
      </Text>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 結束畫面
// ---------------------------------------------------------------------------
function EndedView({ mood, line }: { mood: 'sleepy' | 'ok' | 'cheer'; line: string }) {
  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.centerContent}>
      <Sprite size={140} mood={mood} line={line} />
      <Button
        label={t.task.backHome}
        icon="home-variant"
        onPress={() => router.replace('/' as Href)}
      />
    </Screen>
  );
}

/** 完成：消風（先 squash 再回彈）＋ EXP 跳字；升級時顯示徽章（S14 特效在 M6） */
function DoneView({
  result,
  puffBefore,
  partnerName,
}: {
  result: TaskResult;
  puffBefore: number;
  /** 一起動的夥伴（沒有＝單人任務） */
  partnerName: string | null;
}) {
  const duo = result.settlement.breakdown.duo > 0;
  const full = result.task.status === 'completed' && result.settlement.exp > 0;
  const profile = useMyProfile();
  const base = useMyBodyBase();
  const reduceMotion = useReducedMotion();
  const [puff, setPuff] = useState(puffBefore);
  const squash = useSharedValue(1);
  const squashStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: squash.get() }] }));

  // 升級：消風動畫播完（約 1.5 秒）再跳升級小卡
  useEffect(() => {
    if (!result.leveledUp) return;
    const id = setTimeout(() => {
      router.push(`/level-up?level=${result.level}` as Href);
    }, motion.celebrate);
    return () => clearTimeout(id);
  }, [result.leveledUp, result.level]);

  useEffect(() => {
    const id = setTimeout(() => {
      setPuff(result.gameState.puffLevel);
      if (!reduceMotion) {
        squash.set(withSequence(withTiming(0.9, { duration: 140 }), withSpring(1, { damping: 6 })));
      }
    }, 400);
    return () => clearTimeout(id);
  }, [result.gameState.puffLevel, reduceMotion, squash]);

  const avatar = profile.data?.avatar;
  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.doneContent}>
      <Sprite
        size={96}
        mood="cheer"
        line={result.gameState.debtPoints > 0 ? t.task.donePartial : t.task.doneTitle}
        bubbleSide="right"
      />
      <View style={styles.doneStage}>
        {avatar ? (
          <Animated.View style={squashStyle}>
            <Avatar
              config={avatar}
              bodyBase={base}
              puff={puff}
              complexion="glow"
              width={190}
              showPlatform
            />
          </Animated.View>
        ) : null}
        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.delay(500).springify()}
          style={styles.expFloat}
        >
          <Text variant="title1" style={styles.expText}>
            {t.task.doneExp(result.settlement.exp)}
          </Text>
        </Animated.View>
      </View>
      <View style={styles.doneRow}>
        <Pill
          label={t.task.doneRepaid(result.settlement.applied)}
          tone="mint"
          icon="check-bold"
          size="md"
          strong
        />
        {duo ? (
          <Pill label={t.task.doneDuo} tone="sky" icon="account-multiple" size="md" strong />
        ) : null}
        {result.leveledUp ? (
          <Pill
            label={t.task.levelUp(result.level)}
            tone="butter"
            icon="arrow-up-bold"
            size="md"
            strong
          />
        ) : null}
      </View>
      {partnerName !== null && !duo && full ? (
        <Text variant="footnote" color="textMuted" align="center">
          {t.task.doneDuoLater(partnerName)}
        </Text>
      ) : null}
      <Button
        label={t.task.backHome}
        size="lg"
        icon="home-variant"
        onPress={() => router.replace('/' as Href)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centerContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  ringWrap: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.warm,
    backgroundColor: colors.butterSoft,
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  doneContent: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: space.lg,
    backgroundColor: colors.mintSoft,
  },
  doneStage: { alignItems: 'center', justifyContent: 'flex-end', minHeight: 360, paddingTop: 64 },
  expFloat: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderBottomWidth: stroke + 3,
    borderColor: colors.ink,
    backgroundColor: colors.butter,
  },
  expText: { color: colors.text },
  doneRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
});
