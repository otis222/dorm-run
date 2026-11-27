import { goBack } from '@/lib/nav';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Sprite } from '@/components/avatar';
import {
  Button,
  Card,
  Chip,
  Icon,
  IconButton,
  Pill,
  Screen,
  Text,
  type IconName,
} from '@/components/ui';
import { GameRuleError } from '@/data/repos/errors';
import {
  DEADLINE_HOURS,
  DEFAULT_DEADLINE_HOURS,
  repayOptions,
  targetAmount,
  type DeadlineHours,
  type TaskKind,
  type TaskOption,
} from '@/domain/rules';
import { useAcceptTasks, useGameState } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { formatNumber } from '@/lib/time';
import { colors, radius, space, stroke } from '@/theme/tokens';

const KIND_ICON: Record<TaskKind, IconName> = {
  steps: 'walk',
  home_workout: 'yoga',
  meal_swap: 'food-apple-outline',
  stairs: 'stairs',
};
const KIND_BG: Record<TaskKind, string> = {
  steps: colors.skySoft,
  home_workout: colors.roseSoft,
  meal_swap: colors.mintSoft,
  stairs: colors.butterSoft,
};

/**
 * S11 選擇還債任務（稿⑨，修改）：走路／居家跟練／飲食替代（＋更多：爬樓梯），可多選、累積；
 * 期限 3／6／12（預設）／24h；「先不要」提示每日減半。沙漏輕晃，不閃爍、不用紅色。
 */
export default function RepayScreen() {
  const { mealId } = useLocalSearchParams<{ mealId?: string }>();
  const game = useGameState();
  const accept = useAcceptTasks();
  const debt = game.data?.debtPoints ?? 0;
  const options = useMemo(() => repayOptions(debt), [debt]);
  const [selected, setSelected] = useState<TaskKind[]>(['steps']);
  const [hours, setHours] = useState<DeadlineHours>(DEFAULT_DEADLINE_HOURS);
  const [showMore, setShowMore] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const main = options.filter((o) => o.kind !== 'stairs');
  const more = options.filter((o) => o.kind === 'stairs');

  function toggle(kind: TaskKind) {
    setHint(null);
    setSelected((s) => (s.includes(kind) ? s.filter((k) => k !== kind) : [...s, kind]));
  }

  function submit() {
    if (selected.length === 0) {
      setHint(t.repay.pickOne);
      return;
    }
    accept.mutate(
      { kinds: selected, deadlineHours: hours, mealId },
      {
        onSuccess: (tasks) => {
          const first = tasks[0];
          router.replace((first ? `/task/${first.id}` : '/') as Href);
        },
      },
    );
  }

  if (!game.isPending && debt <= 0) {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={styles.centerContent}>
        <Sprite size={120} mood="cheer" line={t.repay.noDebt} />
        <Button label={t.repay.backHome} onPress={() => goBack()} />
      </Screen>
    );
  }

  const errorCode = accept.error instanceof GameRuleError ? accept.error.code : null;

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="close" accessibilityLabel={t.common.close} onPress={() => goBack()} />
      </View>
      <View style={styles.titleRow}>
        <Hourglass />
        <View style={styles.flex}>
          <Text variant="title1" accessibilityRole="header">
            {t.repay.title}
          </Text>
          <Pill label={t.repay.owe(debt)} tone="warm" strong icon="scale-unbalanced" />
        </View>
      </View>
      <Text color="textMuted">{t.repay.pick}</Text>

      {main.map((o) => (
        <OptionCard
          key={o.kind}
          option={o}
          selected={selected.includes(o.kind)}
          onPress={() => toggle(o.kind)}
        />
      ))}
      {showMore ? (
        more.map((o) => (
          <OptionCard
            key={o.kind}
            option={o}
            selected={selected.includes(o.kind)}
            onPress={() => toggle(o.kind)}
          />
        ))
      ) : (
        <Button
          kind="ghost"
          icon="chevron-down"
          label={t.repay.more}
          onPress={() => setShowMore(true)}
        />
      )}

      <Text variant="headline">{t.repay.deadline}</Text>
      <View style={styles.chips}>
        {DEADLINE_HOURS.map((h) => (
          <Chip
            key={h}
            label={t.repay.deadlineHours(h)}
            selected={hours === h}
            tone="sky"
            onPress={() => setHours(h)}
          />
        ))}
      </View>

      <View
        style={styles.friendRow}
        accessible
        accessibilityLabel={`${t.repay.friend}，${t.repay.friendSoon}`}
      >
        <Icon name="account-multiple-plus-outline" size={22} color={colors.textMuted} />
        <View style={styles.flex}>
          <Text color="textMuted">{t.repay.friend}</Text>
          <Text variant="caption" color="textMuted">
            {t.repay.friendSoon}
          </Text>
        </View>
        <Icon name="lock-outline" size={18} color={colors.textMuted} />
      </View>

      {hint || errorCode ? (
        <View style={styles.note}>
          <Icon name="emoticon-confused-outline" size={22} />
          <Text style={styles.flex}>{hint ?? (errorCode ? t.task.errors[errorCode] : '')}</Text>
        </View>
      ) : null}

      <Button
        label={t.repay.accept}
        size="lg"
        icon="flag-checkered"
        disabled={accept.isPending}
        onPress={submit}
      />
      <Button kind="secondary" label={t.repay.later} onPress={() => goBack()} />
      <View style={styles.laterRow}>
        <Icon name="weather-night" size={16} color={colors.textMuted} />
        <Text variant="footnote" color="textMuted" style={styles.flex}>
          {t.repay.laterHint}
        </Text>
      </View>
    </Screen>
  );
}

function OptionCard({
  option,
  selected,
  onPress,
}: {
  option: TaskOption;
  selected: boolean;
  onPress: () => void;
}) {
  const n = formatNumber(targetAmount(option.target));
  const title = t.repay.optionTitle[option.kind](n);
  return (
    <Card
      onPress={onPress}
      selected={selected}
      tone={selected ? 'alt' : 'surface'}
      accessibilityRole="checkbox"
      accessibilityLabel={`${title}，${t.repay.worth(option.repayPoints)}`}
      accessibilityHint={t.repay.optionDesc[option.kind]}
    >
      <View style={styles.optionRow}>
        <View style={[styles.iconCircle, { backgroundColor: KIND_BG[option.kind] }]}>
          <Icon name={KIND_ICON[option.kind]} size={26} />
        </View>
        <View style={styles.flex}>
          <Text variant="headline">{title}</Text>
          <Text variant="footnote" color="textMuted">
            {t.repay.optionDesc[option.kind]}
          </Text>
          {option.pairWithWalk ? (
            <Text variant="footnote" color="primaryText">
              {t.repay.pairWithWalk}
            </Text>
          ) : null}
        </View>
        <Icon
          name={selected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
          size={28}
          color={selected ? colors.ink : colors.border}
        />
      </View>
      <Pill
        label={t.repay.worth(option.repayPoints)}
        tone="butter"
        icon="star-four-points-outline"
      />
    </Card>
  );
}

/** 沙漏輕晃（不閃爍） */
function Hourglass() {
  const reduceMotion = useReducedMotion();
  const r = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    r.set(
      withRepeat(
        withSequence(
          withTiming(-12, { duration: 300 }),
          withTiming(12, { duration: 600 }),
          withTiming(0, { duration: 300 }),
          withTiming(0, { duration: 1200 }),
        ),
        -1,
      ),
    );
  }, [reduceMotion, r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.get()}deg` }] }));
  return (
    <Animated.View style={[styles.hourglass, style]}>
      <Icon name="timer-sand" size={34} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: space.xl },
  header: { flexDirection: 'row', justifyContent: 'flex-end' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hourglass: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.butter,
    borderWidth: stroke,
    borderColor: colors.ink,
  },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke,
    borderColor: colors.ink,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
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
  laterRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, justifyContent: 'center' },
});
