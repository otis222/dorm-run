import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { AvatarHead, Sprite } from '@/components/avatar';
import { SPORT_ICON, eventTitle, eventWhen } from '@/components/events';
import { PersonRow } from '@/components/social/PersonRow';
import { Button, Card, Chip, Icon, IconButton, Pill, Screen, Sheet, Text } from '@/components/ui';
import { canCancel, canJoin, canLeave, canUploadPhoto, eventPhase, isFull } from '@/domain/events';
import type { GroupEvent } from '@/domain/types';
import {
  eventErrorMessage,
  useCancelEvent,
  useEvent,
  useGroupPhoto,
  useJoinEvent,
  useLeaveEvent,
  useReportEvent,
} from '@/features/events/hooks';
import { useNow } from '@/features/game/hooks';
import { useBlock } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';
import { goBack } from '@/lib/nav';
import { compressPhoto } from '@/lib/photo';
import { colors, radius, space, stroke } from '@/theme/tokens';

const SHOWN_MEMBERS = 8;

/**
 * S19 活動詳情：誰揪的、時間、地點名稱（沒有座標）、人數、參加的人；
 * 加入／退出（主辦人改成取消活動）；開始後上傳團體照（參加的人各 +25 EXP）；檢舉、封鎖主辦人。
 */
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const join = useJoinEvent();
  const leave = useLeaveEvent();
  const cancel = useCancelEvent();
  const photo = useGroupPhoto();
  const now = useNow(30_000);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [gained, setGained] = useState<number | null>(null);

  if (event.isPending) {
    return (
      <Screen scroll={false} contentStyle={styles.center}>
        <ActivityIndicator color={colors.ink} accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  const ev = event.data;
  if (!ev) {
    return (
      <Screen scroll={false} edges={['top', 'bottom']} contentStyle={styles.center}>
        <Sprite size={120} mood="ok" line={t.events.errors.not_found} />
        <Button kind="secondary" label={t.common.close} onPress={() => goBack()} />
      </Screen>
    );
  }

  const phase = eventPhase(ev, now);
  const busy = join.isPending || leave.isPending || cancel.isPending || photo.isPending;
  const error = join.error ?? leave.error ?? cancel.error ?? photo.error;
  const extra = Math.max(0, ev.memberCount - ev.members.length);

  async function uploadPhoto(sample: boolean) {
    let uri = 'sample:salad';
    if (!sample) {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      const asset = res.canceled ? undefined : res.assets[0];
      if (!asset) return;
      uri = Platform.OS === 'web' ? asset.uri : await compressPhoto(asset.uri);
    }
    photo.mutate({ id: ev!.id, uri }, { onSuccess: (r) => setGained(r.exp) });
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.icon}>
          <Icon name={SPORT_ICON[ev.sport]} size={26} />
        </View>
        <Text variant="title2" accessibilityRole="header" style={styles.flex} numberOfLines={2}>
          {eventTitle(ev)}
        </Text>
        <IconButton icon="close" accessibilityLabel={t.common.close} onPress={() => goBack()} />
      </View>

      <Card>
        <InfoRow icon="calendar-clock" text={eventWhen(ev.startsAt)}>
          {ev.status === 'cancelled' ? (
            <Pill label={t.events.cancelled} tone="warm" size="sm" />
          ) : ev.hasPhoto ? (
            <Pill label={t.events.done} tone="mint" size="sm" />
          ) : phase !== 'upcoming' ? (
            <Pill label={t.events.phase[phase]} tone="butter" size="sm" />
          ) : null}
        </InfoRow>
        <InfoRow icon="map-marker-outline" text={ev.placeName} />
        <InfoRow
          icon="account-group-outline"
          text={isFull(ev) ? t.events.full : t.events.count(ev.memberCount, ev.capacity)}
        >
          <Pill label={t.events.visibility[ev.visibility]} size="sm" />
        </InfoRow>
        {ev.note ? <InfoRow icon="note-text-outline" text={ev.note} /> : null}
      </Card>

      <Card>
        <PersonRow person={ev.host} detail={t.events.hostBy(ev.host.displayName)} />
        <Text variant="headline">{t.events.members(ev.memberCount)}</Text>
        <View style={styles.members}>
          {ev.members
            .slice(0, SHOWN_MEMBERS)
            .map((m) =>
              m.avatar ? (
                <AvatarHead
                  key={m.id}
                  config={m.avatar}
                  size={40}
                  accessibilityLabel={m.displayName}
                />
              ) : null,
            )}
          {extra > 0 || ev.members.length > SHOWN_MEMBERS ? (
            <Text variant="footnote" color="textMuted">
              {t.events.moreMembers(extra + Math.max(0, ev.members.length - SHOWN_MEMBERS))}
            </Text>
          ) : null}
        </View>
      </Card>

      {gained !== null ? (
        <View style={[styles.note, styles.noteOk]} accessibilityLiveRegion="polite">
          <Icon name="party-popper" size={22} />
          <Text style={styles.flex}>{t.events.photoDone(gained)}</Text>
        </View>
      ) : null}
      {error ? (
        <View style={styles.note} accessibilityLiveRegion="polite">
          <Icon name="emoticon-confused-outline" size={22} />
          <Text style={styles.flex}>{eventErrorMessage(error)}</Text>
        </View>
      ) : null}

      {canJoin(ev, now) ? (
        <Button
          icon="account-plus-outline"
          label={t.events.join}
          disabled={busy}
          onPress={() => join.mutate(ev.id)}
        />
      ) : null}
      {canUploadPhoto(ev, now) ? (
        <>
          <Button
            icon="camera-outline"
            label={t.events.photo}
            disabled={busy}
            onPress={() => void uploadPhoto(false)}
          />
          {env.demoMode ? (
            <Button
              kind="secondary"
              icon="image-outline"
              label={t.events.photoSample}
              disabled={busy}
              onPress={() => void uploadPhoto(true)}
            />
          ) : null}
          <Text variant="footnote" color="textMuted">
            {t.events.photoHint}
          </Text>
        </>
      ) : null}
      {canLeave(ev, now) ? (
        <Button
          kind="secondary"
          icon="account-remove-outline"
          label={t.events.leave}
          disabled={busy}
          onPress={() => leave.mutate(ev.id)}
        />
      ) : null}
      {canCancel(ev, now) ? (
        confirmCancel ? (
          <Card tone="butter">
            <Text>{t.events.cancelConfirm}</Text>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  kind="secondary"
                  label={t.events.keep}
                  onPress={() => setConfirmCancel(false)}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label={t.events.cancel}
                  disabled={busy}
                  onPress={() => cancel.mutate(ev.id, { onSuccess: () => goBack() })}
                />
              </View>
            </View>
          </Card>
        ) : (
          <Button
            kind="ghost"
            icon="calendar-remove-outline"
            label={t.events.cancel}
            onPress={() => setConfirmCancel(true)}
          />
        )
      ) : null}

      <View style={styles.note}>
        <Icon name="shield-check-outline" size={20} />
        <Text variant="footnote" style={styles.flex}>
          {t.events.safety}
        </Text>
      </View>
      {!ev.isHost ? (
        <Button
          kind="ghost"
          icon="flag-outline"
          label={t.events.report}
          onPress={() => setReporting(true)}
        />
      ) : null}

      <ReportSheet event={reporting ? ev : null} onClose={() => setReporting(false)} />
    </Screen>
  );
}

function InfoRow({
  icon,
  text,
  children,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={20} />
      <Text style={styles.flex}>{text}</Text>
      {children}
    </View>
  );
}

/** 檢舉：選一個原因 → 送出；之後可以直接封鎖主辦人（互相看不到） */
function ReportSheet({ event, onClose }: { event: GroupEvent | null; onClose: () => void }) {
  const report = useReportEvent();
  const block = useBlock();
  const [reason, setReason] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  function close() {
    setReason(null);
    setSent(false);
    report.reset();
    onClose();
  }

  return (
    <Sheet visible={event !== null} title={t.events.reportTitle} onClose={close}>
      {event && sent ? (
        <>
          <Text>{t.events.reportDone}</Text>
          <Button
            kind="secondary"
            icon="cancel"
            label={t.events.blockHost(event.host.displayName)}
            disabled={block.isPending}
            onPress={() =>
              block.mutate(event.host.id, {
                onSuccess: () => {
                  close();
                  goBack();
                },
              })
            }
          />
        </>
      ) : event ? (
        <>
          <View style={styles.chips}>
            {t.events.reportReasons.map((r) => (
              <Chip
                key={r}
                label={r}
                tone="warm"
                selected={reason === r}
                onPress={() => setReason(r)}
              />
            ))}
          </View>
          <Button
            icon="flag-outline"
            label={t.events.reportSend}
            disabled={!reason || report.isPending}
            onPress={() =>
              reason && report.mutate({ id: event.id, reason }, { onSuccess: () => setSent(true) })
            }
          />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke,
    borderColor: colors.skyLip,
    backgroundColor: colors.skySoft,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  members: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  noteOk: { borderColor: colors.mintLip, backgroundColor: colors.mintSoft },
});
