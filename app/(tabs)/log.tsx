import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { Sprite } from '@/components/avatar';
import { localPhotoSource } from '@/components/meal';
import { Button, Card, Icon, IconButton, Pill, Screen, Text } from '@/components/ui';
import {
  daysRange,
  mealsOnDay,
  taipeiClock,
  weekOf,
  weekSummary,
  yearMonth,
} from '@/domain/calendar';
import { addDays, taipeiDate } from '@/domain/rules';
import type { Meal } from '@/domain/types';
import { useStepsRange } from '@/features/activity/hooks';
import { useNow } from '@/features/game/hooks';
import { useMealPhoto, useMealsRange } from '@/features/meals/hooks';
import { t } from '@/i18n/zh-TW';
import { useMealQueue, type QueuedMeal } from '@/stores/mealQueue';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

const SWIPE = 50;

/**
 * S15 紀錄：週列（日～六，左右滑或按箭頭換週、點日期切換）→ 當天的餐（時間、縮圖、約略熱量、小精靈表情）
 * → 點進 S09。日期用台北日曆日（00:00 換日）。週摘要不放體重。
 */
export default function LogScreen() {
  // 每分鐘更新一次「今天」（跨午夜時週曆會自己換日）
  const today = taipeiDate(useNow(60_000));
  const [selected, setSelected] = useState(today);
  const week = weekOf(selected);
  const first = week[0] ?? selected;
  const last = week[6] ?? selected;
  const range = daysRange(week);
  const meals = useMealsRange(range.from, range.to).data ?? [];
  const steps = useStepsRange(first, last).data ?? [];
  const queue = useMealQueue((s) => s.items);

  // 還沒上傳（離線拍的）也要看得到
  const pending = queue.filter(
    (q) =>
      q.stage === 'create' &&
      !meals.some((m) => m.id === q.id) &&
      taipeiDate(q.eatenAt) === selected,
  );
  const dayMeals = mealsOnDay(meals, selected);
  const summary = weekSummary(week, meals, steps, today);
  const { year, month } = yearMonth(selected);
  const shiftWeek = (delta: number) => setSelected((d) => addDays(d, 7 * delta));

  const swipe = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onDeactivate: (e) => {
      'worklet';
      if (e.translationX <= -SWIPE) scheduleOnRN(shiftWeek, 1);
      else if (e.translationX >= SWIPE) scheduleOnRN(shiftWeek, -1);
    },
  });

  const empty = dayMeals.length === 0 && pending.length === 0;

  return (
    <Screen scroll edges={['top']}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header">
          {t.log.monthLabel(year, month)}
        </Text>
        <View style={styles.row}>
          <IconButton
            icon="chevron-left"
            accessibilityLabel={t.log.prevWeek}
            onPress={() => shiftWeek(-1)}
          />
          <IconButton
            icon="chevron-right"
            accessibilityLabel={t.log.nextWeek}
            onPress={() => shiftWeek(1)}
          />
        </View>
      </View>

      <GestureDetector gesture={swipe}>
        <View style={styles.week}>
          {week.map((day, i) => {
            const isSelected = day === selected;
            const logged = meals.some((m) => taipeiDate(m.eatenAt) === day);
            const label = `${Number(day.slice(5, 7))}/${Number(day.slice(8))}（${t.log.weekdays[i] ?? ''}）`;
            return (
              <Pressable
                key={day}
                onPress={() => setSelected(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={t.log.a11yDay(label, isSelected)}
                style={[styles.day, isSelected && styles.daySelected]}
              >
                <Text variant="caption" color={isSelected ? 'text' : 'textMuted'}>
                  {t.log.weekdays[i]}
                </Text>
                <Text variant="headline">{Number(day.slice(8))}</Text>
                <View
                  style={[
                    styles.dot,
                    logged && styles.dotLogged,
                    !logged && day === today && styles.dotToday,
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>

      {empty ? (
        <Card tone="alt">
          <View style={styles.empty}>
            <Sprite
              size={96}
              mood={selected > today ? 'sleepy' : 'idle'}
              line={
                selected === today
                  ? t.log.emptyToday
                  : selected > today
                    ? t.log.emptyFuture
                    : t.log.emptyPast
              }
            />
            {selected <= today ? (
              <Button
                kind="secondary"
                icon="image-plus"
                label={t.log.reshoot}
                onPress={() => router.push('/meal/camera?mode=album' as Href)}
              />
            ) : null}
          </View>
        </Card>
      ) : (
        <View style={styles.list}>
          {dayMeals.map((meal) => (
            <MealRow key={meal.id} meal={meal} />
          ))}
          {pending.map((q) => (
            <PendingRow key={q.id} item={q} />
          ))}
        </View>
      )}

      <Card>
        <Text variant="headline">{t.log.summaryTitle}</Text>
        <View style={styles.stats}>
          <Stat label={t.log.summary.days} value={t.log.daysValue(summary.loggedDays)} />
          <Stat label={t.log.summary.debt} value={t.log.debtValue(summary.debtPoints)} />
          <Stat label={t.log.summary.steps} value={t.log.stepsValue(summary.avgSteps)} />
        </View>
      </Card>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} ${value}`}>
      <Text variant="title3">{value}</Text>
      <Text variant="footnote" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

function MealRow({ meal }: { meal: Meal }) {
  const photo = useMealPhoto(meal);
  const status =
    meal.status === 'analyzing'
      ? t.log.status.analyzing
      : meal.status === 'failed'
        ? t.log.status.failed
        : null;
  const detail = status ?? t.log.mealKcal(meal.kcal);
  return (
    <Pressable
      onPress={() => router.push(`/meal/${meal.id}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={t.log.a11yMeal(t.slots[meal.slot], taipeiClock(meal.eatenAt), detail)}
      style={({ pressed }) => [styles.meal, pressed && styles.pressed]}
    >
      <Thumb source={photo.data ?? null} />
      <View style={styles.flex}>
        <Text variant="headline">{t.slots[meal.slot]}</Text>
        <Text variant="footnote" color="textMuted">
          {taipeiClock(meal.eatenAt)}
          {detail ? `・${detail}` : ''}
        </Text>
      </View>
      {status ? <Pill label={status} tone="butter" size="sm" /> : null}
      {meal.spriteReaction ? <Sprite size={44} mood={meal.spriteReaction} /> : null}
    </Pressable>
  );
}

function PendingRow({ item }: { item: QueuedMeal }) {
  return (
    <Pressable
      onPress={() => router.push(`/meal/${item.id}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={t.log.a11yMeal(
        t.slots[item.slot],
        taipeiClock(item.eatenAt),
        t.log.status.queued,
      )}
      style={({ pressed }) => [styles.meal, pressed && styles.pressed]}
    >
      <Thumb source={localPhotoSource(item.photoUri)} />
      <View style={styles.flex}>
        <Text variant="headline">{t.slots[item.slot]}</Text>
        <Text variant="footnote" color="textMuted">
          {taipeiClock(item.eatenAt)}
        </Text>
      </View>
      <Pill label={t.log.status.queued} tone="sky" size="sm" icon="cloud-upload-outline" />
    </Pressable>
  );
}

function Thumb({ source }: { source: ReturnType<typeof localPhotoSource> }) {
  if (!source) {
    return (
      <View style={[styles.thumb, styles.thumbEmpty]}>
        <Icon name="silverware-fork-knife" size={22} color="textMuted" />
      </View>
    );
  }
  return <Image source={source} style={styles.thumb} contentFit="cover" accessible={false} />;
}

const THUMB = 56;

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', gap: space.sm },
  week: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    minHeight: minTouch + 20,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: 'transparent',
  },
  daySelected: { backgroundColor: colors.butter, borderColor: colors.butterLip },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'transparent' },
  dotLogged: { backgroundColor: colors.primaryText },
  dotToday: { borderWidth: 1, borderColor: colors.textMuted },
  empty: { alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  list: { gap: space.sm },
  meal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTouch + 16,
    padding: space.sm,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.peachSoft },
  flex: { flex: 1 },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.md },
  thumbEmpty: {
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: space.sm },
  stat: { alignItems: 'center', gap: 2 },
});
