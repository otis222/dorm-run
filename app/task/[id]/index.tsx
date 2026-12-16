import { goBack } from '@/lib/nav';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Avatar, Sprite, hillWidth } from '@/components/avatar';
import { Celebrate } from '@/components/Celebrate';
import { WobblingHourglass } from '@/components/CountdownRing';
import { RewardReveal } from '@/components/reward/RewardReveal';
import { ProgressRing } from '@/components/ProgressRing';
import { AudienceBar } from '@/components/social/AudienceBar';
import { FriendSheet } from '@/components/social/FriendSheet';
import { TASK_KIND_TONE } from '@/components/taskKind';
import {
  Button,
  Card,
  Chip,
  Glass,
  Icon,
  IconButton,
  IconTile,
  Pill,
  Screen,
  Text,
} from '@/components/ui';
import { GameRuleError } from '@/data/repos/errors';
import {
  earnedPoints,
  estimateDistanceM,
  invitePartnerCheck,
  progressAmount,
  targetAmount,
  taskProgressRatio,
} from '@/domain/rules';
import { hillLayers } from '@/domain/hill';
import { hasReward, rewardSummary } from '@/domain/reward';
import type { Task, TaskResult } from '@/domain/types';
import { useDailyBudget, useMyBody, useMyBodyBase } from '@/features/body/hooks';
import {
  useCompleteTask,
  useGameState,
  useInvitePartner,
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
import { SchemeProvider, useAutoScheme, usePalette } from '@/theme/scheme';
import { colors, motion, radius, shadow, space, spring } from '@/theme/tokens';

const POLL_MS = 4000;
const RING_SIZE = 240;

const KIND_TONE = TASK_KIND_TONE;

/**
 * S12 任務進行中（視覺 v3 樣張「任務進行」）：
 * 上方玻璃倒數膠囊（沙漏輕晃）、中間進度環＋已還點數、夥伴列、依類型的動作、
 * 完成／先還這些／延後／上傳證明。依台北時間自動日夜。
 * 上方是 F3「N 位好友在圍觀」＋收到加油時跳出的膠囊（AudienceBar）。
 */
export default function TaskScreen() {
  return (
    <SchemeProvider scheme={useAutoScheme()}>
      <TaskView />
    </SchemeProvider>
  );
}

function TaskView() {
  // invited：接任務時就揪了誰（S11 帶過來）；invite=1：從自己「還債中」的貼文按「邀請」進來，直接打開選朋友
  const {
    id,
    invited,
    invite: inviteParam,
  } = useLocalSearchParams<{ id: string; invited?: string; invite?: string }>();
  const palette = usePalette();
  const task = useTask(id);
  const game = useGameState();
  const now = useNow();
  const complete = useCompleteTask();
  const postpone = usePostponeTask();
  const [confirmPartial, setConfirmPartial] = useState(false);
  const [result, setResult] = useState<{ r: TaskResult; puffBefore: number } | null>(null);
  const friends = useFriends();
  const partnerName = (id: string) => friends.data?.find((f) => f.id === id)?.displayName ?? '';
  const invitePartner = useInvitePartner();
  const [picking, setPicking] = useState(inviteParam === '1');
  const [sentTo, setSentTo] = useState<string | null>(null);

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
      <Screen edges={['top', 'bottom']} scroll={false}>
        <View style={styles.header}>
          <IconButton
            icon="arrow-left"
            accessibilityLabel={t.common.back}
            onPress={() => goBack()}
          />
        </View>
        <View style={[styles.flex, styles.center]}>
          <ActivityIndicator color={palette.text} accessibilityLabel={t.common.loading} />
        </View>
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
  const left = formatCountdown(deadline - now);
  const errorCode =
    complete.error instanceof GameRuleError
      ? complete.error.code
      : postpone.error instanceof GameRuleError
        ? postpone.error.code
        : invitePartner.error instanceof GameRuleError
          ? invitePartner.error.code
          : null;
  // 已接的任務還能邀朋友（走路／跟練／樓梯、還沒有人一起）
  const invitedName = sentTo ?? invited ?? null;
  const canInvite = !invitedName && invitePartnerCheck(tk, now).ok;

  function finish(partial: boolean) {
    const puffBefore = game.data?.puffLevel ?? 0;
    complete.mutate(
      { taskId: tk!.id, partial },
      { onSuccess: (r) => setResult({ r, puffBefore }) },
    );
  }

  const partnerRow = (
    <Card style={styles.row}>
      <IconTile
        name={tk.partnerId ? 'account-multiple' : 'account-multiple-plus-outline'}
        tone="rose"
        size={44}
      />
      <Text variant="footnote" color={tk.partnerId ? 'text' : 'textMuted'} style={styles.flex}>
        {tk.partnerId
          ? t.task.partner(partnerName(tk.partnerId))
          : invitedName
            ? t.task.invited(invitedName)
            : canInvite
              ? t.task.partnerInviteHint
              : t.task.partnerHint}
      </Text>
      {canInvite ? (
        <Chip
          label={t.task.inviteFriend}
          icon="account-multiple-plus-outline"
          tone="rose"
          onPress={() => setPicking(true)}
        />
      ) : null}
      {tk.partnerId || invitedName ? (
        <Text variant="title3" num="black" color="primaryText">
          ×1.5
        </Text>
      ) : null}
    </Card>
  );
  const panel = { task: tk, earned, done, between: partnerRow };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="arrow-left" accessibilityLabel={t.common.back} onPress={() => goBack()} />
        <Text variant="title3" style={styles.flex} numberOfLines={1} accessibilityRole="header">
          {tk.title}
        </Text>
        <Glass
          rounded={radius.pill}
          style={styles.timer}
          accessible
          accessibilityRole="timer"
          accessibilityLabel={`${t.task.left(left)}${tk.postponed ? `，${t.task.postponed}` : ''}`}
        >
          <WobblingHourglass size={16} color={palette.textMuted} />
          <Text variant="subhead" num tight>
            {t.task.left(left)}
          </Text>
        </Glass>
      </View>

      <AudienceBar taskId={tk.id} kind={tk.kind} />
      <FriendSheet
        visible={picking && canInvite}
        disabled={invitePartner.isPending}
        onClose={() => setPicking(false)}
        onPick={(f) =>
          invitePartner.mutate(
            { taskId: tk.id, partnerId: f.id },
            {
              onSuccess: () => setSentTo(f.displayName),
              // 失敗時收起選單，下方會出現原因
              onSettled: () => setPicking(false),
            },
          )
        }
      />

      {tk.kind === 'steps' ? <StepsPanel {...panel} /> : null}
      {tk.kind === 'home_workout' ? <WorkoutPanel {...panel} /> : null}
      {tk.kind === 'stairs' ? <StairsPanel {...panel} /> : null}
      {tk.kind === 'meal_swap' ? <SwapPanel {...panel} /> : null}

      {errorCode ? (
        <Card tone="butter" style={styles.row}>
          <Icon name="emoticon-confused-outline" size={22} />
          <Text style={styles.flex}>{t.task.errors[errorCode]}</Text>
        </Card>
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
            size="sm"
            label={t.task.partial}
            onPress={() => setConfirmPartial(true)}
          />
        </View>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            size="sm"
            label={tk.postponed ? t.task.postponed : t.task.postpone}
            disabled={tk.postponed || postpone.isPending}
            onPress={() => postpone.mutate(tk.id)}
          />
        </View>
      </View>
      <Button
        kind="ghost"
        icon="camera-outline"
        label={t.task.proofShort}
        accessibilityHint={t.task.proofHint}
        onPress={() => router.push(`/task/${tk.id}/proof` as Href)}
      />
    </Screen>
  );
}

type PanelProps = {
  task: Task;
  /** 伺服器算的已還點數 */
  earned: number;
  /** 已達標（動作按鈕退成次要，「完成」變主按鈕） */
  done: boolean;
  /** 放在進度環下面、動作上面（夥伴列） */
  between: ReactNode;
};

/** 進度環：已走／已做…、大數字、／目標、已還點數 */
function TaskRing({
  task,
  earned,
  amount,
  value,
}: {
  task: Task;
  earned: number;
  amount: number;
  value: number;
}) {
  const goal = targetAmount(task.target);
  const tone = KIND_TONE[task.kind];
  return (
    <View
      style={styles.ringWrap}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${t.task.ringDone[task.kind]} ${formatNumber(amount)} ${t.task.ringGoal[task.kind](formatNumber(goal))}，${t.task.repaid(earned, task.repayPoints)}`}
    >
      <ProgressRing value={value} tone={tone} size={RING_SIZE}>
        <Text variant="footnote" color="textMuted" tight>
          {t.task.ringDone[task.kind]}
        </Text>
        <Text
          variant="display"
          num="black"
          tight
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.ringNum}
        >
          {formatNumber(amount)}
        </Text>
        <Text variant="subhead" num color="textMuted" tight>
          {t.task.ringGoal[task.kind](formatNumber(goal))}
        </Text>
        <View style={styles.ringPill}>
          <Pill
            label={t.task.repaid(earned, task.repayPoints)}
            tone={tone}
            icon="hand-coin-outline"
          />
        </View>
      </ProgressRing>
    </View>
  );
}

// ---------------------------------------------------------------------------
// 走路：iOS／Demo 查區間自動計；Android 只能「開始走路」前景計步
// ---------------------------------------------------------------------------
function StepsPanel({ task, earned, done, between }: PanelProps) {
  const provider = getActivityProvider();
  const report = useReportProgress();
  const body = useMyBody();
  const [live, setLive] = useState(progressAmount('steps', task.progress));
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

  const steps = Math.max(live, progressAmount('steps', task.progress));
  const autoCount = provider.capabilities.rangeQuery && provider.id !== 'demo';
  const status = !available ? t.task.walkUnavailable : autoCount ? t.task.walkAuto : null;
  // 只顯示距離：還債任務旁邊不放熱量，避免變成「吃了 X 要走 Y」的抵銷（docs/03 §7）
  const km = body.data ? (estimateDistanceM(steps, body.data.heightCm) / 1000).toFixed(1) : null;

  return (
    <>
      <TaskRing
        task={task}
        earned={earned}
        amount={steps}
        value={taskProgressRatio('steps', { steps }, task.target)}
      />
      {between}
      {/* 狀態字一律放在玻璃卡片裡（夜間背景下半部是杏色，裸字看不清楚） */}
      {km || status ? (
        <Card>
          {km ? (
            <View style={styles.row}>
              <IconTile name="map-marker-path" tone="sky" size={44} />
              <View style={styles.flex}>
                <Text variant="footnote" color="textMuted">
                  {t.task.distanceLabel}
                </Text>
                <Text variant="title3" num="black">
                  {t.task.distanceValue(km)}
                </Text>
              </View>
            </View>
          ) : null}
          {status ? (
            <Text variant="footnote" color={available ? 'textMuted' : 'text'}>
              {status}
            </Text>
          ) : null}
        </Card>
      ) : null}
      {available ? (
        <Button
          kind={done ? 'secondary' : 'primary'}
          size="lg"
          icon="shoe-sneaker"
          label={t.task.startWalk}
          onPress={() => router.push(`/walk?taskId=${task.id}` as Href)}
        />
      ) : null}
      {env.demoMode && provider.id === 'demo' ? (
        <Button kind="ghost" icon="plus" label={t.me.devSteps} onPress={() => addDemoSteps(1000)} />
      ) : null}
    </>
  );
}

function WorkoutPanel({ task, earned, done, between }: PanelProps) {
  const sets = progressAmount('home_workout', task.progress);
  return (
    <>
      <TaskRing
        task={task}
        earned={earned}
        amount={sets}
        value={taskProgressRatio('home_workout', task.progress, task.target)}
      />
      {between}
      <Button
        kind={done ? 'secondary' : 'primary'}
        size="lg"
        icon="play"
        label={t.task.startWorkout}
        onPress={() => router.push(`/workout?taskId=${task.id}` as Href)}
      />
    </>
  );
}

function StairsPanel({ task, earned, done, between }: PanelProps) {
  const report = useReportProgress();
  const floors = progressAmount('stairs', task.progress);
  return (
    <>
      <TaskRing
        task={task}
        earned={earned}
        amount={floors}
        value={taskProgressRatio('stairs', task.progress, task.target)}
      />
      {between}
      <Button
        kind={done ? 'secondary' : 'primary'}
        icon="stairs-up"
        size="lg"
        label={t.task.plusFloor}
        accessibilityHint={t.task.plusFloorA11y}
        onPress={() => report.mutate({ taskId: task.id, progress: { floors: floors + 1 } })}
      />
    </>
  );
}

function SwapPanel({ task, earned, done, between }: PanelProps) {
  const report = useReportProgress();
  const swaps = progressAmount('meal_swap', task.progress);
  const goal = targetAmount(task.target);
  return (
    <>
      <TaskRing
        task={task}
        earned={earned}
        amount={swaps}
        value={taskProgressRatio('meal_swap', task.progress, task.target)}
      />
      {between}
      <Button
        kind={done ? 'secondary' : 'primary'}
        size="lg"
        icon="leaf"
        label={t.task.swapConfirm}
        disabled={swaps >= goal}
        onPress={() => report.mutate({ taskId: task.id, progress: { swaps: swaps + 1 } })}
      />
      <Card>
        <Text variant="footnote" color="textMuted">
          {t.task.swapHint}
        </Text>
      </Card>
    </>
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
  // 食物小山：消風的同時變矮；全部還清就回到玻璃台座
  const { height } = useWindowDimensions();
  const budget = useDailyBudget();
  const showHill = !!budget && budget.goalMode !== 'energy'; // 能量模式不出現債
  const debtAfter = result.gameState.debtPoints;
  const hillAfter = showHill ? hillLayers(debtAfter) : 0;
  const hillBefore = showHill ? hillLayers(debtAfter + result.settlement.applied) : 0;
  const [settled, setSettled] = useState(false);
  const squash = useSharedValue(1);
  const squashStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: squash.get() }] }));
  // 完整完成 → 先開禮物盒；按「收下」才開始消風、跳升級
  const [collected, setCollected] = useState(() => !hasReward(result));

  // 升級：消風動畫播完（約 1.5 秒）再跳升級小卡
  useEffect(() => {
    if (!collected || !result.leveledUp) return;
    const id = setTimeout(() => {
      router.push(`/level-up?level=${result.level}` as Href);
    }, motion.celebrate);
    return () => clearTimeout(id);
  }, [collected, result.leveledUp, result.level]);

  useEffect(() => {
    if (!collected) return;
    const id = setTimeout(() => {
      setPuff(result.gameState.puffLevel);
      setSettled(true);
      if (!reduceMotion) {
        squash.set(withSequence(withTiming(0.9, { duration: 140 }), withSpring(1, spring(6))));
      }
    }, 400);
    return () => clearTimeout(id);
  }, [collected, result.gameState.puffLevel, reduceMotion, squash]);

  const avatar = profile.data?.avatar;
  const cleared = result.gameState.debtPoints === 0 && result.settlement.applied > 0;
  if (!collected) {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={styles.doneContent}>
        <RewardReveal
          summary={rewardSummary(result, { energy: !showHill })}
          partnerName={partnerName}
          onCollect={() => setCollected(true)}
        />
      </Screen>
    );
  }
  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.doneContent}>
      <Sprite
        size={96}
        mood="cheer"
        line={result.gameState.debtPoints > 0 ? t.task.donePartial : t.task.doneTitle}
        bubbleSide="right"
      />
      <View style={styles.doneStage}>
        {/* 跟消風同時：全部還清撒滿，先還一部分少一點 */}
        {result.settlement.applied > 0 ? (
          <Celebrate radius={170} small={!cleared} delay={400} />
        ) : null}
        {avatar ? (
          <Animated.View style={squashStyle}>
            <Avatar
              config={avatar}
              bodyBase={base}
              puff={puff}
              complexion="glow"
              width={hillWidth(190, hillBefore, height)}
              showPlatform
              viewer="self"
              hill={budget ? (settled ? hillAfter : hillBefore) : undefined}
              hillRoom={hillBefore}
            />
          </Animated.View>
        ) : null}
        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.delay(500).springify()}
          style={styles.expFloat}
        >
          <Text variant="title1" num="black" style={styles.expText}>
            {t.task.doneExp(result.settlement.exp)}
          </Text>
        </Animated.View>
      </View>
      <View style={styles.doneRow}>
        {cleared ? (
          <Pill label={t.task.doneCleared} tone="butter" icon="party-popper" size="md" strong />
        ) : null}
        {showHill && result.settlement.applied > 0 ? (
          <Pill
            label={t.task.doneRepaid(result.settlement.applied)}
            tone="mint"
            icon="check-bold"
            size="md"
            strong
          />
        ) : null}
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
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 36,
    paddingHorizontal: space.md,
  },
  ringWrap: { alignItems: 'center', paddingVertical: space.sm },
  ringNum: { fontSize: 48, lineHeight: 54, paddingHorizontal: space.lg },
  ringPill: { marginTop: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  doneContent: { flexGrow: 1, justifyContent: 'center', gap: space.lg },
  doneStage: { alignItems: 'center', justifyContent: 'flex-end', minHeight: 360, paddingTop: 64 },
  expFloat: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.butter,
    ...shadow.card,
  },
  expText: { color: colors.ink },
  doneRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
});
