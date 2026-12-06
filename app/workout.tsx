import { goBack } from '@/lib/nav';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { movesAssets, type MoveAssetName } from '@/components/avatar/assetMap';
import { Sprite } from '@/components/avatar';
import { CountdownRing } from '@/components/CountdownRing';
import { Button, Card, IconButton, Pill, Screen, Text } from '@/components/ui';
import { progressAmount } from '@/domain/rules';
import { useReportProgress, useTask } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { useDevSettings } from '@/stores/dev';
import { colors, radius, space, stroke } from '@/theme/tokens';

type Move = keyof typeof t.workout.moves;

/** 一組 5 分鐘：5 個動作 × 40 秒＋休息 20 秒；低衝擊版本（原地踏步取代開合跳，docs/03 §9-11） */
const SET: readonly Move[] = ['march', 'jack_low', 'squat', 'lunge', 'stretch'];
const WORK_S = 40;
const REST_S = 20;
const LOW_IMPACT: readonly Move[] = ['jack_low', 'climber'];

type Phase = 'work' | 'rest' | 'done';
type PlayerState = { index: number; phase: Phase; left: number };

const INITIAL: PlayerState = { index: 0, phase: 'work', left: WORK_S };

/** 倒數一秒；歸零就換下一段（動作 → 休息 → 下一個動作 … → 完成） */
function step(s: PlayerState): PlayerState {
  if (s.phase === 'done') return s;
  if (s.left > 1) return { ...s, left: s.left - 1 };
  if (s.phase === 'work' && s.index < SET.length - 1) return { ...s, phase: 'rest', left: REST_S };
  if (s.phase === 'rest') return { index: s.index + 1, phase: 'work', left: WORK_S };
  return { ...s, phase: 'done', left: 0 };
}

function reducer(s: PlayerState, action: 'tick' | 'skip'): PlayerState {
  return step(action === 'skip' ? { ...s, left: 1 } : s);
}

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
  // Demo 加速：倒數加速開著時 10 倍速（40 秒 → 4 秒）
  const speed = useDevSettings((s) => (s.timeScale === 60 ? 10 : 1));

  const [{ index, phase, left }, dispatch] = useReducer(reducer, INITIAL);
  const [paused, setPaused] = useState(false);
  const reportedRef = useRef(false);

  const move = SET[index] ?? 'march';
  const phaseTotal = phase === 'rest' ? REST_S : WORK_S;

  // 依實際經過的時間倒數（計時器被節流、App 短暫切到背景都不會走慢）
  useEffect(() => {
    if (paused || phase === 'done') return;
    let last = Date.now();
    let acc = 0;
    const id = setInterval(() => {
      const now = Date.now();
      acc += ((now - last) / 1000) * speed;
      last = now;
      while (acc >= 1) {
        acc -= 1;
        dispatch('tick');
      }
    }, 250);
    return () => clearInterval(id);
  }, [paused, phase, speed]);

  // 換動作／休息時輕觸覺
  useEffect(() => {
    if (phase !== 'done') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [phase, index]);

  // 完成一組 → 回報任務進度（組數 +1）
  useEffect(() => {
    if (phase !== 'done' || reportedRef.current) return;
    reportedRef.current = true;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (taskId && task.data) {
      const sets = progressAmount('home_workout', task.data.progress) + 1;
      report.mutate({ taskId, progress: { sets } });
    }
  }, [phase, taskId, task.data, report]);

  function skip() {
    dispatch('skip');
  }

  if (phase === 'done') {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={styles.centerContent}>
        <Sprite size={140} mood="cheer" line={t.workout.finished} />
        <Button label={t.common.done} size="lg" icon="check-bold" onPress={() => goBack()} />
      </Screen>
    );
  }

  const nextMove = SET[index + 1];
  const imageSize = Math.min(width - 80, 280);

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
        accessibilityLabel={t.workout.setOf(index + 1, SET.length)}
      >
        {SET.map((m, i) => (
          <View
            key={m}
            style={[styles.dot, i < index && styles.dotDone, i === index && styles.dotNow]}
          />
        ))}
      </View>

      <Card tone={phase === 'rest' ? 'alt' : 'surface'} style={styles.moveCard}>
        <Text variant="title1" align="center">
          {phase === 'rest' ? t.workout.rest : t.workout.moves[move]}
        </Text>
        {phase === 'rest' && nextMove ? (
          <Text color="textMuted" align="center">
            {t.workout.next(t.workout.moves[nextMove])}
          </Text>
        ) : LOW_IMPACT.includes(move) ? (
          <View style={styles.center}>
            <Pill label={t.workout.lowImpact} tone="mint" icon="feather" />
          </View>
        ) : null}
        <Image
          source={
            movesAssets[`move_${phase === 'rest' && nextMove ? nextMove : move}` as MoveAssetName]
          }
          style={{
            width: imageSize,
            height: imageSize,
            alignSelf: 'center',
            opacity: phase === 'rest' ? 0.6 : 1,
          }}
          contentFit="contain"
          accessibilityLabel={t.workout.moves[phase === 'rest' && nextMove ? nextMove : move]}
        />
      </Card>

      <View style={styles.center}>
        <CountdownRing
          size={150}
          remaining={left / phaseTotal}
          label={`${Math.max(0, left)}`}
          caption={phase === 'rest' ? t.workout.rest : t.workout.work}
          accessibilityLabel={`${Math.max(0, left)}`}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            icon={paused ? 'play' : 'pause'}
            label={paused ? t.workout.resume : t.workout.pause}
            onPress={() => setPaused((p) => !p)}
          />
        </View>
        <View style={styles.flex}>
          <Button kind="secondary" icon="skip-next" label={t.workout.skip} onPress={skip} />
        </View>
      </View>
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
  row: { flexDirection: 'row', gap: space.md },
});
