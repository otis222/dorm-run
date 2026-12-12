import { goBack } from '@/lib/nav';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useReducer, useRef } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Sprite } from '@/components/avatar';
import { Celebrate } from '@/components/Celebrate';
import { CountdownRing } from '@/components/CountdownRing';
import { Button, Card, IconButton, Pill, Screen, Text } from '@/components/ui';
import { GymScene } from '@/components/workout/GymScene';
import { MoveFigure } from '@/components/workout/MoveFigure';
import { progressAmount } from '@/domain/rules';
import {
  READY_S,
  WORKOUT_SET,
  WORKOUT_START,
  workoutCounts,
  workoutReducer,
} from '@/domain/workout';
import { useReportProgress, useTask } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { say } from '@/lib/speech';
import { useDevSettings } from '@/stores/dev';
import { colors, radius, space, stroke } from '@/theme/tokens';

type Move = keyof typeof t.workout.moves;

const LOW_IMPACT: readonly Move[] = ['jack_low', 'climber'];

/** 居家跟練播放器（S12 的跟練任務、主頁「動一動」都用這個） */
export default function WorkoutScreen() {
  // iOS 原生 fullScreenModal 量不到根 Provider 的安全區（F01：相機、餐後反應頁在 iPhone 上
  // 安全區變 0），在 modal 裡自己包一層 Provider
  return (
    <SafeAreaProvider>
      <Workout />
    </SafeAreaProvider>
  );
}

function Workout() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const task = useTask(taskId);
  const report = useReportProgress();
  const { width } = useWindowDimensions();
  // Demo 加速：倒數加速開著時 10 倍速
  const speed = useDevSettings((s) => (s.timeScale === 60 ? 10 : 1));

  const [state, dispatch] = useReducer(workoutReducer, WORKOUT_START);
  const { index, phase, left } = state;
  const counts = workoutCounts(state);
  const reportedRef = useRef(false);

  const move: Move = WORKOUT_SET[index] ?? 'march';
  const last = index === WORKOUT_SET.length - 1;

  // 只有「預備 3 秒」在倒數；依實際經過的時間走（計時器被節流也不會走慢）
  useEffect(() => {
    if (phase !== 'ready') return;
    let at = Date.now();
    let acc = 0;
    const id = setInterval(() => {
      const now = Date.now();
      acc += ((now - at) / 1000) * speed;
      at = now;
      while (acc >= 1) {
        acc -= 1;
        dispatch('tick');
      }
    }, 250);
    return () => clearInterval(id);
  }, [phase, index, speed]);

  // 每個動作開始預備時唸出動作名稱（不用一直看螢幕）
  useEffect(() => {
    if (phase === 'ready') say(t.workout.next(t.workout.moves[move]));
  }, [phase, move]);

  // 倒數每一秒輕觸覺；開始做動作時中觸覺
  useEffect(() => {
    if (phase === 'ready') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (phase === 'work') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [phase, left]);

  // 完成一組 → 回報任務進度（組數 +1）
  useEffect(() => {
    if (phase !== 'done' || reportedRef.current) return;
    reportedRef.current = true;
    if (!counts) return; // 幾乎都跳過：不算一組、也不說「好棒」
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (taskId && task.data) {
      const sets = progressAmount('home_workout', task.data.progress) + 1;
      report.mutate({ taskId, progress: { sets } });
    }
  }, [phase, counts, taskId, task.data, report]);

  if (phase === 'done') {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={styles.centerContent}>
        <View>
          {counts ? <Celebrate radius={150} /> : null}
          <Sprite
            size={140}
            mood={counts ? 'cheer' : 'ok'}
            line={counts ? t.workout.finished : t.workout.notCounted}
          />
        </View>
        <Button label={t.common.done} size="lg" icon="check-bold" onPress={() => goBack()} />
      </Screen>
    );
  }

  const imageSize = Math.min(width - 80, 280);
  const ready = phase === 'ready';

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="close" accessibilityLabel={t.workout.quit} onPress={() => goBack()} />
        <Text variant="title3" style={styles.flex} align="center" accessibilityRole="header">
          {t.workout.title}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View
        style={styles.dots}
        accessible
        accessibilityLabel={t.workout.setOf(index + 1, WORKOUT_SET.length)}
      >
        {WORKOUT_SET.map((m, i) => (
          <View
            key={m}
            style={[styles.dot, i < index && styles.dotDone, i === index && styles.dotNow]}
          />
        ))}
      </View>

      <Card tone={ready ? 'alt' : 'surface'} style={styles.moveCard}>
        {ready ? (
          <Text color="textMuted" align="center">
            {t.workout.getReady}
          </Text>
        ) : null}
        <Text variant="title1" align="center">
          {t.workout.moves[move]}
        </Text>
        {LOW_IMPACT.includes(move) ? (
          <View style={styles.pillRow}>
            <Pill label={t.workout.lowImpact} tone="mint" icon="feather" />
          </View>
        ) : null}
        <GymScene height={imageSize}>
          <MoveFigure
            key={move}
            move={move}
            size={imageSize}
            accessibilityLabel={t.workout.moves[move]}
          />
        </GymScene>
      </Card>

      {ready ? (
        <View style={styles.center}>
          <CountdownRing
            size={150}
            remaining={left / READY_S}
            label={`${Math.max(1, left)}`}
            caption={t.workout.getReadyShort}
            accessibilityLabel={t.workout.readyA11y(Math.max(1, left))}
          />
        </View>
      ) : (
        <Text variant="title3" align="center" accessibilityLiveRegion="polite">
          {t.workout.work}
        </Text>
      )}

      <Button
        kind={ready ? 'secondary' : 'primary'}
        size="lg"
        icon={ready ? 'skip-next' : last ? 'check-bold' : 'arrow-right'}
        label={ready ? t.workout.skip : last ? t.workout.finishSet : t.workout.doneNext}
        onPress={() => dispatch('next')}
      />
      <Button kind="ghost" icon="close" label={t.workout.quit} onPress={() => goBack()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center' },
  centerContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center' },
  headerSpacer: { width: 44 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: stroke,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dotDone: { backgroundColor: colors.mint, borderColor: colors.mintLip },
  dotNow: {
    width: 32,
    backgroundColor: colors.primary,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  moveCard: { gap: space.sm },
  pillRow: { flexDirection: 'row', justifyContent: 'center' },
});
