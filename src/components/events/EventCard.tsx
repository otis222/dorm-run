import { StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Card, Icon, type IconName, Pill, Text } from '@/components/ui';
import { eventPhase, isFull } from '@/domain/events';
import type { EventSport, GroupEvent } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { taipeiParts } from '@/lib/time';
import { colors, radius, space, stroke } from '@/theme/tokens';

export const SPORT_ICON: Record<EventSport, IconName> = {
  badminton: 'badminton',
  basketball: 'basketball',
  jogging: 'run',
  walking: 'walk',
  gym: 'dumbbell',
  yoga: 'yoga',
  other: 'star-four-points-outline',
};

/** 「12/2（二）19:00」（台北） */
export function eventWhen(iso: string): string {
  const p = taipeiParts(iso);
  return t.events.when(p.month, p.day, t.events.weekdays[p.weekday] ?? '', p.hours, p.minutes);
}

export function eventTitle(ev: Pick<GroupEvent, 'title' | 'sport'>): string {
  return ev.title ?? t.events.sports[ev.sport];
}

/** S18 動友列表的一張活動卡：項目、時間、地點名稱（沒有座標）、人數、誰揪的 */
export function EventCard({
  event,
  now,
  onPress,
}: {
  event: GroupEvent;
  now: number;
  onPress: () => void;
}) {
  const phase = eventPhase(event, now);
  const full = isFull(event);
  const count = full ? t.events.full : t.events.count(event.memberCount, event.capacity);
  const when = eventWhen(event.startsAt);
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={t.events.a11yCard(eventTitle(event), when, event.placeName, count)}
    >
      <View style={styles.row}>
        <View style={styles.icon}>
          <Icon name={SPORT_ICON[event.sport]} size={24} />
        </View>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>
            {eventTitle(event)}
          </Text>
          <Text variant="footnote" color="textMuted">
            {phase === 'upcoming' ? when : `${when}・${t.events.phase[phase]}`}
          </Text>
        </View>
        <Pill label={count} tone={full ? 'warm' : 'sky'} size="sm" />
      </View>
      <View style={styles.row}>
        <Icon name="map-marker-outline" size={18} color={colors.textMuted} />
        <Text variant="subhead" style={styles.flex} numberOfLines={1}>
          {event.placeName}
        </Text>
      </View>
      <View style={styles.row}>
        {event.host.avatar ? <AvatarHead config={event.host.avatar} size={28} /> : null}
        <Text variant="footnote" color="textMuted" style={styles.flex} numberOfLines={1}>
          {t.events.hostBy(event.host.displayName)}
        </Text>
        <Pill label={t.events.visibility[event.visibility]} size="sm" />
        {event.joined ? <Pill label={t.events.joined} tone="mint" icon="check" size="sm" /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke,
    borderColor: colors.skyLip,
    backgroundColor: colors.skySoft,
  },
});
