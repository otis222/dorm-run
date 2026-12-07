import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import { FriendPin, RadarMap, STATUS_TONE } from '@/components/radar';
import {
  Button,
  Card,
  Chip,
  Icon,
  type IconName,
  Pill,
  Screen,
  Sheet,
  Text,
} from '@/components/ui';
import {
  CAMPUS_CENTER,
  SHARE_STATUSES,
  distanceM,
  isPresenceActive,
  minutesLeft,
  shouldUpload,
  stepsInThousands,
  type LatLng,
} from '@/domain/presence';
import type { FriendPresence, PresenceStatus } from '@/domain/types';
import { useTodaySteps } from '@/features/activity/hooks';
import { useGameState, useMyProfile, useNow } from '@/features/game/hooks';
import {
  useFriendPresence,
  useMyPresence,
  useRadarPosition,
  useSharePresence,
  useStopPresence,
} from '@/features/radar/hooks';
import { t } from '@/i18n/zh-TW';
import { currentPosition, useLocationPermission } from '@/lib/location';
import { timeAgo } from '@/lib/time';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

/**
 * S20 地圖雷達：好友的模糊位置（角色大頭）、雷達掃描、「分享我的位置（60 分鐘）」＋狀態。
 * 第一次打開才請「使用 App 期間」定位、不做背景定位；分享時位置先模糊到約 300 m、只有好友看得到。
 * 有地圖的平台用地圖（iPhone、Expo Go），沒有的用自己畫的雷達（見 components/radar）。
 */
export default function RadarScreen() {
  const [permission, requestPermission] = useLocationPermission();
  const granted = permission?.granted ?? false;
  const blocked = permission !== null && !permission.granted && !permission.canAskAgain;
  const pos = useRadarPosition(granted);
  const me = useMyProfile().data;
  const debt = useGameState().data?.debtPoints ?? 0;
  const steps = useTodaySteps().data?.steps ?? null;
  const mine = useMyPresence();
  const friends = useFriendPresence();
  const share = useSharePresence();
  const stop = useStopPresence();
  const now = useNow(30_000);
  const [selected, setSelected] = useState<FriendPresence | null>(null);
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  // 不想開定位也能先看好友（雷達改用學校當中心）
  const [skipAsk, setSkipAsk] = useState(false);
  const lastUpload = useRef<{ atMs: number; pos: LatLng } | null>(null);

  const presence = mine.data && isPresenceActive(mine.data.expiresAt, now) ? mine.data : null;
  const list = friends.data ?? [];
  const center = pos ?? presence ?? CAMPUS_CENTER;
  const busy = starting || share.isPending || stop.isPending;

  // 分享中移動超過 200 m → 更新位置（到期時間不變，60 分鐘到了就停）
  const { mutate: upload } = share;
  useEffect(() => {
    if (!presence || !pos) return;
    const at = Date.now();
    if (!shouldUpload(lastUpload.current, pos, at)) return;
    lastUpload.current = { atMs: at, pos };
    upload({
      ...pos,
      status: presence.status,
      todaySteps: steps,
      expiresAt: presence.expiresAt,
    });
  }, [pos, presence, steps, upload]);

  async function turnOn() {
    setFailed(false);
    setStarting(true);
    try {
      if (!granted) {
        const answer = await requestPermission();
        if (!answer.granted) return;
      }
      const here = pos ?? (await currentPosition());
      if (!here) {
        setFailed(true);
        return;
      }
      lastUpload.current = { atMs: Date.now(), pos: here };
      share.mutate(
        { ...here, status: 'want_move', todaySteps: steps },
        { onError: () => setFailed(true) },
      );
    } finally {
      setStarting(false);
    }
  }

  function turnOff() {
    setFailed(false);
    lastUpload.current = null;
    stop.mutate();
  }

  function setStatus(status: PresenceStatus) {
    if (!presence || presence.status === status) return;
    share.mutate(
      {
        ...(pos ?? presence),
        status,
        todaySteps: steps,
        expiresAt: presence.expiresAt,
      },
      { onError: () => setFailed(true) },
    );
  }

  function invite(friend: FriendPresence) {
    setSelected(null);
    router.push({ pathname: '/repay', params: { partnerId: friend.person.id } });
  }

  return (
    // 底部也留安全區（F01）：iOS 原生 tab 列浮在畫面上，不留的話下方好友列會被蓋住、點不到；
    // Android 的內容本來就在 tab 列上方，底部算出來是 0
    <Screen scroll={false} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.flex}>
          {t.radar.title}
        </Text>
        <Pill label={t.radar.friendsOnRadar(list.length)} tone="sky" icon="radar" size="sm" />
      </View>

      <Card style={styles.shareCard}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text>{t.radar.shareLabel}</Text>
            <Text variant="footnote" color="textMuted">
              {presence
                ? t.radar.sharingLeft(minutesLeft(presence.expiresAt, now))
                : t.radar.shareDesc}
            </Text>
          </View>
          <Switch
            value={presence !== null}
            disabled={busy || blocked}
            onValueChange={(on) => (on ? void turnOn() : turnOff())}
            accessibilityLabel={t.radar.shareLabel}
            trackColor={{ false: colors.track, true: colors.mint }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.track}
          />
        </View>
        {presence ? (
          <View style={styles.statusRow}>
            <Text variant="footnote" color="textMuted">
              {t.radar.statusLabel}
            </Text>
            {SHARE_STATUSES.map((s) => (
              <Chip
                key={s}
                label={t.radar.status[s]}
                tone={STATUS_TONE[s]}
                selected={presence.status === s}
                disabled={busy}
                onPress={() => setStatus(s)}
              />
            ))}
          </View>
        ) : null}
        {blocked ? (
          <View style={styles.row}>
            <Text variant="footnote" color="textMuted" style={styles.flex}>
              {t.radar.permissionDenied}
            </Text>
            <Button
              kind="ghost"
              icon="cog-outline"
              label={t.radar.permissionSettings}
              onPress={() => void Linking.openSettings()}
            />
          </View>
        ) : null}
        {failed ? (
          <Text variant="footnote" color="textMuted" accessibilityLiveRegion="polite">
            {t.radar.shareFailed}
          </Text>
        ) : null}
      </Card>

      <View style={styles.mapBox}>
        <RadarMap
          center={center}
          hasMe={pos !== null}
          myAvatar={me?.avatar ?? null}
          friends={list}
          onSelect={setSelected}
        />
        {permission && !permission.granted && permission.canAskAgain && !skipAsk ? (
          <View style={styles.permission}>
            <Sprite size={84} mood="ok" />
            <Text variant="headline" align="center">
              {t.radar.permissionTitle}
            </Text>
            <Text variant="footnote" color="textMuted" align="center">
              {t.radar.permissionBody}
            </Text>
            <Button
              icon="crosshairs-gps"
              label={t.radar.permissionAllow}
              onPress={() => void requestPermission()}
            />
            <Button kind="ghost" label={t.radar.permissionLater} onPress={() => setSkipAsk(true)} />
          </View>
        ) : null}
      </View>

      <FriendStrip friends={list} onSelect={setSelected} />

      <FriendCard
        friend={selected}
        myPos={pos}
        canInvite={debt > 0}
        now={now}
        onClose={() => setSelected(null)}
        onInvite={invite}
        onNewEvent={() => {
          setSelected(null);
          router.push('/event/new' as Href);
        }}
      />
    </Screen>
  );
}

/** 雷達下方的好友列（地圖上的 marker 不好點、也念不出來，這裡一定點得到） */
function FriendStrip({
  friends,
  onSelect,
}: {
  friends: FriendPresence[];
  onSelect: (f: FriendPresence) => void;
}) {
  if (friends.length === 0) {
    return (
      <Text variant="footnote" color="textMuted" align="center">
        {t.radar.empty}
      </Text>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.stripScroll}
      contentContainerStyle={styles.strip}
      accessibilityLabel={t.radar.a11yStrip}
    >
      {friends.map((f) => (
        <Pressable
          key={f.person.id}
          onPress={() => onSelect(f)}
          style={({ pressed }) => [styles.stripItem, pressed ? styles.pressed : null]}
          accessibilityRole="button"
          accessibilityLabel={t.radar.a11yFriend(f.person.displayName, t.radar.status[f.status])}
        >
          <FriendPin person={f.person} status={f.status} size={28} />
          <View>
            <Text variant="subhead" numberOfLines={1}>
              {f.person.displayName}
            </Text>
            <Text variant="caption" color="textMuted">
              {t.radar.status[f.status]}
            </Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** 點好友 → 小卡：等級、狀態、今天約幾千步、距離、多久前更新、「揪他一起動」 */
function FriendCard({
  friend,
  myPos,
  canInvite,
  now,
  onClose,
  onInvite,
  onNewEvent,
}: {
  friend: FriendPresence | null;
  myPos: LatLng | null;
  canInvite: boolean;
  now: number;
  onClose: () => void;
  onInvite: (f: FriendPresence) => void;
  onNewEvent: () => void;
}) {
  const stepsK = friend ? stepsInThousands(friend.todaySteps) : null;
  return (
    <Sheet visible={friend !== null} title={friend?.person.displayName ?? ''} onClose={onClose}>
      {friend ? (
        <>
          <View style={styles.cardHead}>
            <FriendPin person={friend.person} status={friend.status} size={56} />
            <View style={styles.flex}>
              <Text variant="title3">{t.radar.level(friend.person.level)}</Text>
              <Pill
                label={t.radar.status[friend.status]}
                tone={STATUS_TONE[friend.status]}
                size="sm"
              />
            </View>
          </View>
          {stepsK !== null ? <InfoRow icon="shoe-print" text={t.radar.steps(stepsK)} /> : null}
          {myPos ? (
            <InfoRow icon="map-marker-distance" text={t.radar.distance(distanceM(myPos, friend))} />
          ) : null}
          <InfoRow
            icon="clock-outline"
            text={t.radar.updated(t.time.ago(timeAgo(friend.updatedAt, now)))}
          />
          {canInvite ? (
            <Button icon="run" label={t.radar.invite} onPress={() => onInvite(friend)} />
          ) : (
            <>
              <Text variant="footnote" color="textMuted">
                {t.radar.noDebt}
              </Text>
              <Button
                kind="secondary"
                icon="flag-checkered"
                label={t.radar.newEvent}
                onPress={onNewEvent}
              />
            </>
          )}
        </>
      ) : null}
    </Sheet>
  );
}

function InfoRow({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.infoRow}>
      <Icon name={icon} size={20} />
      <Text style={styles.flex}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  shareCard: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  statusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  mapBox: {
    flex: 1,
    minHeight: 220,
    borderRadius: radius.xl,
    borderWidth: stroke,
    borderColor: colors.ink,
    overflow: 'hidden',
    backgroundColor: colors.skySoft,
  },
  permission: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.xl,
    backgroundColor: colors.bg,
  },
  stripScroll: { flexGrow: 0, flexShrink: 0 },
  strip: { gap: space.sm, paddingVertical: space.xs, alignItems: 'center' },
  stripItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: minTouch,
    paddingVertical: space.xs,
    paddingLeft: space.xs,
    paddingRight: space.md,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
