import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { Avatar, Sprite } from '@/components/avatar';
import { WobblingHourglass } from '@/components/CountdownRing';
import { ProgressRing } from '@/components/ProgressRing';
import { TASK_KIND_TONE } from '@/components/taskKind';
import { Button, Card, Glass, Icon, IconButton, Pill, Screen, Text } from '@/components/ui';
import { CheerError } from '@/data/repos/errors';
import { CHEER_KINDS, cheersLeft } from '@/domain/social';
import { DEFAULT_AVATAR, type CheerKind, type WatchDetail } from '@/domain/types';
import { useSendCheer, useWatch } from '@/features/cheers/hooks';
import { useGameState, useNow } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { goBack } from '@/lib/nav';
import { formatCountdown } from '@/lib/time';
import { SchemeProvider, useAutoScheme, usePalette } from '@/theme/scheme';
import { colors, radius, space, toneColors, type Tone } from '@/theme/tokens';

const STAGE_W = 170;
const RING = 112;
const BURST_MS = 1400;

/** 三種加油按鈕的底色（實色粉彩，上面一律墨色字） */
const CHEER_TONE: Record<CheerKind, Extract<Tone, 'rose' | 'butter' | 'sky'>> = {
  fire: 'rose',
  clap: 'butter',
  muscle: 'sky',
};

/**
 * F3 圍觀頁：好友的角色（別人看一律一般體型）、任務種類與完成百分比、剩餘時間、
 * 幾個人在看；送 🔥／👏／💪（每個任務最多 3 次），送出時表情往上飄＋觸覺。
 * 只露出百分比，不露目標數字與點數。依台北時間自動日夜。
 */
export default function WatchScreen() {
  return (
    <SchemeProvider scheme={useAutoScheme()}>
      <WatchView />
    </SchemeProvider>
  );
}

function WatchView() {
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const palette = usePalette();
  const watch = useWatch(taskId);
  const now = useNow();

  if (watch.isPending) {
    return (
      <Screen scroll={false} contentStyle={styles.center}>
        <ActivityIndicator color={palette.text} accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  const d = watch.data;
  if (!d || watch.error instanceof CheerError || Date.parse(d.deadlineAt) <= now) {
    return <GoneView />;
  }
  return <Watching detail={d} now={now} />;
}

type Burst = { id: number; kind: CheerKind; dx: number };

function Watching({ detail: d, now }: { detail: WatchDetail; now: number }) {
  const palette = usePalette();
  const send = useSendCheer(d.taskId);
  const debt = useGameState().data?.debtPoints ?? 0;
  const [bursts, setBursts] = useState<Burst[]>([]);
  const seq = useRef(0);
  const left = cheersLeft(d.myCheers);
  const kind = t.watch.kindShort[d.kind];
  const countdown = formatCountdown(Date.parse(d.deadlineAt) - now);
  const sendError = send.error instanceof CheerError ? send.error.code : null;

  function cheer(k: CheerKind) {
    if (left <= 0 || send.isPending) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    send.mutate(k, {
      onSuccess: () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        AccessibilityInfo.announceForAccessibility(t.watch.sent(t.watch.emoji[k]));
        const id = ++seq.current;
        setBursts((b) => [...b, { id, kind: k, dx: ((id * 37) % 90) - 45 }]);
        setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), BURST_MS - 30);
      },
    });
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="arrow-left" accessibilityLabel={t.common.back} onPress={() => goBack()} />
        <Text variant="title3" style={styles.flex} numberOfLines={1} accessibilityRole="header">
          {t.watch.title(d.person.displayName)}
        </Text>
        <Glass
          rounded={radius.pill}
          style={styles.timer}
          accessible
          accessibilityRole="timer"
          accessibilityLabel={t.watch.left(countdown)}
        >
          <WobblingHourglass size={16} color={palette.textMuted} />
          <Text variant="subhead" num tight>
            {t.watch.left(countdown)}
          </Text>
        </Glass>
      </View>

      <View style={styles.stage}>
        <Avatar
          config={d.person.avatar ?? DEFAULT_AVATAR}
          bodyBase="normal"
          viewer="friend"
          width={STAGE_W}
          showPlatform
          expression="happy"
          accessibilityLabel={d.person.displayName}
        />
        <View style={styles.bursts} pointerEvents="none">
          {bursts.map((b) => (
            <FloatingEmoji key={b.id} emoji={t.watch.emoji[b.kind]} dx={b.dx} />
          ))}
        </View>
      </View>

      <Card style={styles.row}>
        <View
          accessible
          accessibilityLabel={t.watch.ringA11y(d.person.displayName, kind, d.percent)}
        >
          <ProgressRing
            value={d.percent / 100}
            tone={TASK_KIND_TONE[d.kind]}
            size={RING}
            thickness={10}
          >
            <Text variant="title2" num="black" tight>
              {t.watch.percent(d.percent)}
            </Text>
            <Text variant="caption" color="textMuted" tight>
              {t.watch.done}
            </Text>
          </ProgressRing>
        </View>
        <View style={styles.info}>
          <Text variant="callout" style={styles.strong}>
            {t.watch.doing[d.kind](d.person.displayName)}
          </Text>
          <View style={styles.pillRow}>
            <Pill icon="eye-outline" label={t.watch.watchers(d.watchers)} />
          </View>
          <Text variant="footnote" color="textMuted">
            {t.watch.seenNote}
          </Text>
        </View>
      </Card>

      <Card style={styles.cheerCard}>
        <View style={styles.cheerHead}>
          <Text variant="headline" style={styles.flex} accessibilityRole="header">
            {t.watch.cheerTitle}
          </Text>
          <Text variant="footnote" color="textMuted" num>
            {left > 0 ? t.watch.cheersLeft(left) : ''}
          </Text>
        </View>
        <SchemeProvider scheme="day">
          <View style={styles.cheers}>
            {CHEER_KINDS.map((k) => (
              <CheerButton
                key={k}
                kind={k}
                left={left}
                disabled={left <= 0 || send.isPending}
                onPress={() => cheer(k)}
              />
            ))}
          </View>
        </SchemeProvider>
        <Text variant="footnote" color={left > 0 ? 'textMuted' : 'text'}>
          {left > 0 ? t.watch.note : t.watch.cheersLeft(0)}
        </Text>
      </Card>

      {sendError ? (
        <Card tone="butter" style={styles.row}>
          <Icon name="emoticon-confused-outline" size={22} />
          <Text style={styles.flex}>{t.watch.errors[sendError]}</Text>
        </Card>
      ) : null}

      {debt > 0 ? (
        <Button
          kind="ghost"
          icon="shoe-sneaker"
          label={t.watch.joinMe}
          accessibilityHint={t.watch.joinMeA11y}
          onPress={() => router.push('/repay' as Href)}
        />
      ) : null}
    </Screen>
  );
}

function CheerButton({
  kind,
  left,
  disabled,
  onPress,
}: {
  kind: CheerKind;
  left: number;
  disabled: boolean;
  onPress: () => void;
}) {
  const tone = toneColors[CHEER_TONE[kind]];
  const label = t.watch.cheer[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t.watch.cheerA11y(label, Math.max(0, left - 1))}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.cheer,
        { backgroundColor: tone.bg, borderColor: tone.line },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.emoji} accessible={false}>
        {t.watch.emoji[kind]}
      </Text>
      <Text variant="subhead" style={styles.cheerLabel} tight>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * 送出的表情從角色身上往上飄、放大、淡出（Keyframe 進場動畫）。
 * 系統開「減少動態」時 Reanimated 會跳過進場動畫，表情就停在原地，時間到再消失。
 */
function FloatingEmoji({ emoji, dx }: { emoji: string; dx: number }) {
  const entering = useMemo(
    () =>
      new Keyframe({
        0: { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.7 }] },
        60: {
          opacity: 1,
          transform: [{ translateX: dx * 0.7 }, { translateY: -110 }, { scale: 1.15 }],
        },
        100: {
          opacity: 0,
          transform: [{ translateX: dx }, { translateY: -160 }, { scale: 1.3 }],
        },
      }).duration(BURST_MS),
    [dx],
  );
  return (
    <Animated.View entering={entering} style={styles.burst}>
      <Text style={styles.burstEmoji}>{emoji}</Text>
    </Animated.View>
  );
}

function GoneView() {
  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.centerContent}>
      <Sprite size={140} mood="sleepy" line={t.watch.gone} />
      <Button label={t.watch.back} icon="arrow-left" onPress={() => goBack()} />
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
  stage: { alignItems: 'center', paddingTop: space.xl },
  bursts: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  burst: { position: 'absolute' },
  burstEmoji: { fontSize: 40, lineHeight: 48 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  info: { flex: 1, gap: space.sm },
  strong: { fontWeight: '600' },
  pillRow: { flexDirection: 'row' },
  cheerCard: { gap: space.md },
  cheerHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  cheers: { flexDirection: 'row', gap: space.sm },
  cheer: {
    flex: 1,
    minHeight: 88,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  emoji: { fontSize: 32, lineHeight: 40 },
  cheerLabel: { color: colors.ink, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.96 }] },
});
