import { goBack } from '@/lib/nav';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Sprite } from '@/components/avatar';
import { PersonRow } from '@/components/social/PersonRow';
import {
  Button,
  Card,
  Chip,
  Icon,
  IconButton,
  Pill,
  Screen,
  Sheet,
  Text,
  type IconName,
} from '@/components/ui';
import { GameRuleError } from '@/data/repos/errors';
import {
  DEADLINE_HOURS,
  DEFAULT_DEADLINE_HOURS,
  dailyExerciseUsed,
  duoTaskKind,
  gameDay,
  repayOptions,
  targetAmount,
  type DeadlineHours,
  type TaskKind,
  type TaskOption,
} from '@/domain/rules';
import type { Friend } from '@/domain/types';
import { useAcceptTasks, useGameState, useNow, useTodayTasks } from '@/features/game/hooks';
import { useFriends } from '@/features/social/hooks';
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
  const { mealId, partnerId } = useLocalSearchParams<{ mealId?: string; partnerId?: string }>();
  const friends = useFriends();
  const game = useGameState();
  const todayTasks = useTodayTasks();
  const now = useNow(60_000);
  const accept = useAcceptTasks();
  const debt = game.data?.debtPoints ?? 0;
  const options = useMemo(
    () => repayOptions(debt, dailyExerciseUsed(todayTasks.data ?? [], gameDay(now), now)),
    [debt, todayTasks.data, now],
  );
  const [selected, setSelected] = useState<TaskKind[]>(['steps']);
  const availableKinds = useMemo(() => new Set(options.map((o) => o.kind)), [options]);
  const validSelected = useMemo(
    () => selected.filter((k) => availableKinds.has(k)),
    [selected, availableKinds],
  );
  const [hours, setHours] = useState<DeadlineHours>(DEFAULT_DEADLINE_HOURS);
  const [showMore, setShowMore] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  // 揪朋友一起（只配 1 位）：邀請綁在走路／跟練／樓梯其中一個；
  // 從雷達「揪他一起動」進來（partnerId）會先選好那位好友，還是可以換人或取消
  const [picked, setPicked] = useState<Friend | null | undefined>(undefined);
  const preset = partnerId ? (friends.data?.find((f) => f.id === partnerId) ?? null) : null;
  const partner = picked === undefined ? preset : picked;
  const [picking, setPicking] = useState(false);
  const duoKind = duoTaskKind(validSelected);

  const main = options.filter((o) => o.kind !== 'stairs');
  const more = options.filter((o) => o.kind === 'stairs');

  function toggle(kind: TaskKind) {
    setHint(null);
    setSelected((s) => (s.includes(kind) ? s.filter((k) => k !== kind) : [...s, kind]));
  }

  function submit() {
    if (validSelected.length === 0) {
      setHint(t.repay.pickOne);
      return;
    }
    accept.mutate(
      {
        kinds: validSelected,
        deadlineHours: hours,
        mealId,
        partnerId: partner && duoKind ? partner.id : undefined,
      },
      {
        onSuccess: (tasks) => {
          // 有揪朋友 → 直接打開綁了邀請的那個任務，並顯示「已邀請，等對方接受」
          const duoTask = partner && duoKind ? tasks.find((x) => x.kind === duoKind) : undefined;
          const first = duoTask ?? tasks[0];
          const invited =
            duoTask && partner ? `?invited=${encodeURIComponent(partner.displayName)}` : '';
          router.replace((first ? `/task/${first.id}${invited}` : '/') as Href);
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
          selected={validSelected.includes(o.kind)}
          onPress={() => toggle(o.kind)}
        />
      ))}
      {more.length > 0 ? (
        showMore ? (
          more.map((o) => (
            <OptionCard
              key={o.kind}
              option={o}
              selected={validSelected.includes(o.kind)}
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
        )
      ) : null}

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

      <FriendPick
        partner={partner}
        duoTask={
          duoKind
            ? t.repay.optionTitle[duoKind](
                formatNumber(
                  targetAmount(options.find((o) => o.kind === duoKind)?.target ?? { steps: 0 }),
                ),
              )
            : null
        }
        onPick={() => setPicking(true)}
        onClear={() => setPicked(null)}
      />
      <FriendSheet
        visible={picking}
        onClose={() => setPicking(false)}
        onPick={(f) => {
          setPicked(f);
          setPicking(false);
        }}
      />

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

/** 「找朋友一起」：選了誰、邀請綁在哪個任務；只選飲食替代時說明不能一起 */
function FriendPick({
  partner,
  duoTask,
  onPick,
  onClear,
}: {
  partner: Friend | null;
  /** 邀請會綁的任務名稱（null＝只選了飲食替代，不能一起） */
  duoTask: string | null;
  onPick: () => void;
  onClear: () => void;
}) {
  if (partner && duoTask) {
    return (
      <Card tone="alt">
        <PersonRow person={partner} detail={t.repay.friendBound(duoTask)}>
          <Chip label={t.repay.friendChange} onPress={onPick} />
        </PersonRow>
        <Button kind="ghost" icon="close" label={t.repay.friendRemove} onPress={onClear} />
        <Text variant="footnote" color="textMuted">
          {t.repay.friendPicked(partner.displayName)}・{t.repay.friendHint}
        </Text>
      </Card>
    );
  }
  return (
    <Card
      onPress={duoTask ? onPick : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${t.repay.friend}，${duoTask ? t.repay.friendHint : t.repay.friendNoDuo}`}
    >
      <View style={styles.optionRow}>
        <View style={[styles.iconCircle, { backgroundColor: colors.roseSoft }]}>
          <Icon name="account-multiple-plus-outline" size={24} />
        </View>
        <View style={styles.flex}>
          <Text variant="headline" color={duoTask ? 'text' : 'textMuted'}>
            {t.repay.friend}
          </Text>
          <Text variant="footnote" color="textMuted">
            {duoTask ? t.repay.friendHint : t.repay.friendNoDuo}
          </Text>
        </View>
        {duoTask ? <Icon name="chevron-right" size={24} /> : null}
      </View>
    </Card>
  );
}

/** 選一位好友（只能 1 位） */
function FriendSheet({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (friend: Friend) => void;
}) {
  const friends = useFriends();
  const list = friends.data ?? [];
  return (
    <Sheet visible={visible} title={t.repay.friendSheet} onClose={onClose}>
      {list.length === 0 && !friends.isPending ? (
        <>
          <Text color="textMuted">{t.repay.friendNone}</Text>
          <Button
            kind="secondary"
            icon="account-plus-outline"
            label={t.repay.friendAdd}
            onPress={() => {
              onClose();
              router.push('/friends' as Href);
            }}
          />
        </>
      ) : (
        <ScrollView style={styles.sheetList} contentContainerStyle={styles.sheetListContent}>
          {list.map((f) => (
            <PersonRow key={f.id} person={f} close={f.isClose}>
              <Chip
                label={t.repay.friendPick(f.displayName)}
                icon="account-multiple"
                tone="rose"
                onPress={() => onPick(f)}
              />
            </PersonRow>
          ))}
        </ScrollView>
      )}
    </Sheet>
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
  sheetList: { maxHeight: 360 },
  sheetListContent: { gap: space.md, paddingVertical: space.xs },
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
