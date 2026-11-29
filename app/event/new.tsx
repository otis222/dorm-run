import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SPORT_ICON } from '@/components/events';
import {
  Button,
  Chip,
  Icon,
  IconButton,
  Screen,
  Segmented,
  Text,
  TextField,
} from '@/components/ui';
import {
  EVENT_CAPACITY_DEFAULT,
  EVENT_CAPACITY_MAX,
  EVENT_CAPACITY_MIN,
  EVENT_NOTE_MAX,
  EVENT_PLACE_MAX,
  EVENT_SPORTS,
  EVENT_TITLE_MAX,
  PUBLIC_PLACES,
  defaultStart,
  startTimeAt,
  validateEvent,
  type EventInputError,
} from '@/domain/events';
import type { EventSport, EventVisibility } from '@/domain/types';
import { eventErrorMessage, useCreateEvent } from '@/features/events/hooks';
import { t } from '@/i18n/zh-TW';
import { goBack } from '@/lib/nav';
import { taipeiParts } from '@/lib/time';
import { colors, radius, space, stroke } from '@/theme/tokens';

const DAYS = 7;
const STEP_MIN = 30;
const LAST_SLOT = 24 * 60 - STEP_MIN;

/**
 * S19 建立揪團：項目、名稱、哪一天幾點、地點（公共場所，只有名稱、不存座標）、
 * 人數 2–30、好友／公開、備註。主辦人自動加入。
 */
export default function NewEventScreen() {
  const create = useCreateEvent();
  const [opened] = useState(() => Date.now());
  const [initial] = useState(() => defaultStart(opened));
  const [sport, setSport] = useState<EventSport>('jogging');
  const [title, setTitle] = useState('');
  const [dayOffset, setDayOffset] = useState(initial.dayOffset);
  const [minutes, setMinutes] = useState(initial.minutes);
  const [place, setPlace] = useState('');
  const [capacity, setCapacity] = useState(EVENT_CAPACITY_DEFAULT);
  const [visibility, setVisibility] = useState<EventVisibility>('friends');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<EventInputError | null>(null);
  const startsAt = startTimeAt(opened, dayOffset, minutes);
  const time = taipeiParts(startsAt);

  function submit() {
    const input = {
      sport,
      title,
      startsAt,
      placeName: place,
      capacity,
      visibility,
      note,
    };
    const p = validateEvent(input, Date.now());
    setProblem(p);
    if (p) return;
    create.mutate(input, {
      onSuccess: (ev) => router.replace(`/event/${ev.id}` as Href),
    });
  }

  function dayLabel(offset: number): string {
    if (offset === 0) return t.events.today;
    if (offset === 1) return t.events.tomorrow;
    const p = taipeiParts(startTimeAt(opened, offset, 0));
    return t.events.day(p.month, p.day, t.events.weekdays[p.weekday] ?? '');
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.flex}>
          {t.events.newTitle}
        </Text>
        <IconButton icon="close" accessibilityLabel={t.common.close} onPress={() => goBack()} />
      </View>

      <Text variant="headline">{t.events.sportLabel}</Text>
      <View style={styles.chips}>
        {EVENT_SPORTS.map((s) => (
          <Chip
            key={s}
            label={t.events.sports[s]}
            icon={SPORT_ICON[s]}
            tone="sky"
            selected={sport === s}
            onPress={() => setSport(s)}
          />
        ))}
      </View>

      <TextField
        label={t.events.titleLabel}
        value={title}
        onChangeText={setTitle}
        maxLength={EVENT_TITLE_MAX}
        placeholder={t.events.sports[sport]}
      />

      <Text variant="headline">{t.events.dayLabel}</Text>
      <View style={styles.chips}>
        {Array.from({ length: DAYS }, (_, i) => (
          <Chip
            key={i}
            label={dayLabel(i)}
            tone="butter"
            selected={dayOffset === i}
            onPress={() => setDayOffset(i)}
          />
        ))}
      </View>

      <Text variant="headline">{t.events.timeLabel}</Text>
      <View style={styles.stepper}>
        <IconButton
          icon="minus"
          accessibilityLabel={t.events.earlier}
          onPress={() => setMinutes((m) => Math.max(0, m - STEP_MIN))}
        />
        <Text variant="title2" style={styles.stepValue} accessibilityLiveRegion="polite">
          {`${String(time.hours).padStart(2, '0')}:${String(time.minutes).padStart(2, '0')}`}
        </Text>
        <IconButton
          icon="plus"
          accessibilityLabel={t.events.later}
          onPress={() => setMinutes((m) => Math.min(LAST_SLOT, m + STEP_MIN))}
        />
      </View>

      <TextField
        label={t.events.placeLabel}
        hint={t.events.placeHint}
        value={place}
        onChangeText={setPlace}
        maxLength={EVENT_PLACE_MAX}
      />
      <Text variant="footnote" color="textMuted">
        {t.events.placeSuggest}
      </Text>
      <View style={styles.chips}>
        {PUBLIC_PLACES.map((p) => (
          <Chip
            key={p}
            label={p}
            icon="map-marker-outline"
            tone="mint"
            selected={place.trim() === p}
            onPress={() => setPlace(p)}
          />
        ))}
      </View>

      <Text variant="headline">{t.events.capacityLabel}</Text>
      <View style={styles.stepper}>
        <IconButton
          icon="minus"
          accessibilityLabel={t.events.fewer}
          onPress={() => setCapacity((c) => Math.max(EVENT_CAPACITY_MIN, c - 1))}
        />
        <Text variant="title2" style={styles.stepValue} accessibilityLiveRegion="polite">
          {t.events.capacityValue(capacity)}
        </Text>
        <IconButton
          icon="plus"
          accessibilityLabel={t.events.more}
          onPress={() => setCapacity((c) => Math.min(EVENT_CAPACITY_MAX, c + 1))}
        />
      </View>

      <Text variant="headline">{t.events.visibilityLabel}</Text>
      <Segmented
        options={[
          { value: 'friends', label: t.events.visibility.friends },
          { value: 'public', label: t.events.visibility.public },
        ]}
        value={visibility}
        onChange={setVisibility}
        accessibilityLabel={t.events.visibilityLabel}
      />
      {visibility === 'public' ? (
        <Text variant="footnote" color="textMuted">
          {t.events.publicHint}
        </Text>
      ) : null}

      <TextField
        label={t.events.noteLabel}
        hint={t.events.noteHint}
        value={note}
        onChangeText={setNote}
        maxLength={EVENT_NOTE_MAX}
        multiline
      />

      <View style={styles.safety}>
        <Icon name="shield-check-outline" size={20} />
        <Text variant="footnote" style={styles.flex}>
          {t.events.safety}
        </Text>
      </View>

      {problem || create.error ? (
        <Text accessibilityLiveRegion="polite">
          {problem ? t.events.inputErrors[problem] : eventErrorMessage(create.error)}
        </Text>
      ) : null}

      <Button
        icon="flag-checkered"
        label={create.isPending ? t.events.submitting : t.events.submit}
        disabled={create.isPending}
        onPress={submit}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  stepValue: { minWidth: 96, textAlign: 'center' },
  safety: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.mintLip,
    backgroundColor: colors.mintSoft,
  },
});
