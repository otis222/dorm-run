import { router, type Href } from 'expo-router';
import { useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { STATUS_TONE } from '@/components/radar';
import { PersonRow } from '@/components/social/PersonRow';
import { Card, Chip, Icon, Pill, Screen, Segmented, Text } from '@/components/ui';
import type { Friend, GroupEvent } from '@/domain/types';
import { useEvents } from '@/features/events/hooks';
import { useGameState, useNow } from '@/features/game/hooks';
import { useFriendPresence } from '@/features/radar/hooks';
import { useFriends } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { colors, minTouch, radius, shadow, space, stroke } from '@/theme/tokens';

import { EventCard } from './EventCard';

type Tab = 'friends' | 'strangers';

/**
 * S18 動友：好友（我參加的活動、好友揪的團、好友在雷達上的狀態＋邀請）｜
 * 陌生人（只有公開活動，看不到任何人的位置）。右下「揪團」→ S19。
 */
export function Buddies({ header }: { header: ReactElement }) {
  const [tab, setTab] = useState<Tab>('friends');
  const events = useEvents();
  const friends = useFriends();
  const presence = useFriendPresence();
  const debt = useGameState().data?.debtPoints ?? 0;
  const now = useNow(60_000);
  const friendIds = new Set((friends.data ?? []).map((f) => f.id));
  const list = events.data ?? [];
  const mine = list.filter((e) => e.joined);
  const fromFriends = list.filter((e) => !e.joined && friendIds.has(e.host.id));
  const strangers = list.filter(
    (e) => !e.joined && !e.isHost && !friendIds.has(e.host.id) && e.visibility === 'public',
  );
  const open = (e: GroupEvent) => router.push(`/event/${e.id}` as Href);

  function invite(f: Friend) {
    if (debt > 0) router.push({ pathname: '/repay', params: { partnerId: f.id } });
    else router.push('/event/new' as Href);
  }

  return (
    <View style={styles.flex}>
      <Screen>
        {header}
        <Segmented
          options={[
            { value: 'friends', label: t.events.tabs.friends },
            { value: 'strangers', label: t.events.tabs.strangers },
          ]}
          value={tab}
          onChange={setTab}
          accessibilityLabel={t.events.tabsLabel}
        />
        <View style={styles.safety}>
          <Icon name="shield-check-outline" size={20} />
          <Text variant="footnote" style={styles.flex}>
            {t.events.safety}
          </Text>
        </View>

        {tab === 'friends' ? (
          <>
            <Section title={t.events.mine}>
              {mine.length === 0 ? (
                <Text color="textMuted">{t.events.emptyMine}</Text>
              ) : (
                mine.map((e) => (
                  <EventCard key={e.id} event={e} now={now} onPress={() => open(e)} />
                ))
              )}
            </Section>
            <Section title={t.events.friendsEvents}>
              {fromFriends.length === 0 ? (
                <Text color="textMuted">{t.events.emptyFriends}</Text>
              ) : (
                fromFriends.map((e) => (
                  <EventCard key={e.id} event={e} now={now} onPress={() => open(e)} />
                ))
              )}
            </Section>
            <Section title={t.events.friendsTitle}>
              <Card>
                {(friends.data ?? []).length === 0 ? (
                  <Text color="textMuted">{t.events.emptyBuddies}</Text>
                ) : (
                  (friends.data ?? []).map((f) => {
                    const p = presence.data?.find((x) => x.person.id === f.id);
                    return (
                      <PersonRow key={f.id} person={f} close={f.isClose}>
                        {p ? (
                          <Pill
                            label={t.radar.status[p.status]}
                            tone={STATUS_TONE[p.status]}
                            size="sm"
                          />
                        ) : null}
                        <Chip
                          label={t.events.invite}
                          icon="run"
                          tone="primary"
                          onPress={() => invite(f)}
                        />
                      </PersonRow>
                    );
                  })
                )}
              </Card>
            </Section>
          </>
        ) : (
          <Section title={t.events.strangersHint}>
            {strangers.length === 0 ? (
              <Text color="textMuted">{t.events.emptyStrangers}</Text>
            ) : (
              strangers.map((e) => (
                <EventCard key={e.id} event={e} now={now} onPress={() => open(e)} />
              ))
            )}
          </Section>
        )}
        <View style={styles.fabSpace} />
      </Screen>

      <Pressable
        onPress={() => router.push('/event/new' as Href)}
        accessibilityRole="button"
        accessibilityLabel={t.events.createA11y}
        style={({ pressed }) => [styles.fab, pressed ? styles.fabPressed : null]}
      >
        <Icon name="plus" size={22} />
        <Text variant="headline">{t.events.create}</Text>
      </Pressable>
    </View>
  );
}

/** 有標題的一段；地圖 marker 以外也一定點得到 */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="headline">{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: space.sm },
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
  fabSpace: { height: minTouch * 2 },
  fab: {
    position: 'absolute',
    right: space.xl,
    bottom: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: minTouch + space.sm,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderColor: colors.ink,
    backgroundColor: colors.primary,
    ...shadow.card,
  },
  fabPressed: { transform: [{ scale: 0.97 }] },
});
