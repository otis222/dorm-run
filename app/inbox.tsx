import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AvatarHead, Sprite } from '@/components/avatar';
import { PersonRow } from '@/components/social/PersonRow';
import { Button, Card, CardDivider, Icon, IconButton, Screen, Text } from '@/components/ui';
import { GameRuleError } from '@/data/repos/errors';
import { targetAmount } from '@/domain/rules';
import type { InboxActivity, MoveInvite } from '@/domain/types';
import { useNow, useRespondInvite } from '@/features/game/hooks';
import { useInboxActivity, useInvites } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { goBack } from '@/lib/nav';
import { formatCountdown, formatNumber, timeAgo } from '@/lib/time';
import { useInboxSeen } from '@/stores/inbox';
import { colors, radius, space, stroke } from '@/theme/tokens';

/**
 * S23 收件匣：一起動的邀請（接受 → 我也有一份同內容、同期限的任務；兩人都完成各自 ×1.5）、
 * 別人對我動態的反應與留言。打開就算看過（主頁鈴鐺的小圓點只剩沒回覆的邀請）。
 */
export default function InboxScreen() {
  const invites = useInvites();
  const activity = useInboxActivity();
  const markSeen = useInboxSeen((s) => s.markSeen);
  const now = useNow(30_000);

  useEffect(() => {
    markSeen();
  }, [markSeen]);

  const list = invites.data ?? [];
  const items = activity.data ?? [];
  const empty =
    !invites.isPending && !activity.isPending && list.length === 0 && items.length === 0;

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.flex}>
          {t.inbox.title}
        </Text>
        <IconButton icon="close" accessibilityLabel={t.common.close} onPress={() => goBack()} />
      </View>

      {empty ? (
        <View style={styles.empty}>
          <Sprite size={110} mood="idle" line={t.inbox.empty} />
        </View>
      ) : null}

      {list.length > 0 ? (
        <Card>
          <Text variant="headline">{t.inbox.invitesTitle}</Text>
          {list.map((inv, i) => (
            <View key={inv.id} style={styles.item}>
              {i > 0 ? <CardDivider /> : null}
              <InviteRow invite={inv} now={now} />
            </View>
          ))}
        </Card>
      ) : null}

      {items.length > 0 ? (
        <Card>
          <Text variant="headline">{t.inbox.activityTitle}</Text>
          {items.map((a, i) => (
            <View key={`${a.kind}-${a.postId}-${a.actor.id}-${a.createdAt}`} style={styles.item}>
              {i > 0 ? <CardDivider /> : null}
              <ActivityRow item={a} now={now} />
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function InviteRow({ invite, now }: { invite: MoveInvite; now: number }) {
  const respond = useRespondInvite();
  const [joined, setJoined] = useState(false);
  const task = invite.task;
  const taskLine = task
    ? t.repay.optionTitle[task.kind](formatNumber(targetAmount(task.target)))
    : '';
  const left = task?.deadlineAt ? formatCountdown(Date.parse(task.deadlineAt) - now) : '';
  const errorCode = respond.error instanceof GameRuleError ? respond.error.code : null;
  const open = invite.open && errorCode !== 'invite_gone';

  if (joined) {
    return (
      <View style={styles.joined} accessibilityLiveRegion="polite">
        <Icon name="party-popper" size={22} />
        <Text style={styles.flex}>{t.inbox.accepted(invite.from.displayName)}</Text>
      </View>
    );
  }

  return (
    <>
      <PersonRow
        person={invite.from}
        detail={open ? t.inbox.inviteLine(taskLine, left) : t.inbox.inviteGone}
      />
      {errorCode && errorCode !== 'invite_gone' ? (
        <Text variant="footnote" color="primaryText">
          {t.task.errors[errorCode]}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {open ? (
          <View style={styles.flex}>
            <Button
              icon="run"
              label={t.inbox.accept}
              disabled={respond.isPending}
              onPress={() =>
                respond.mutate(
                  { inviteId: invite.id, accept: true },
                  {
                    onSuccess: (mine) => {
                      setJoined(true);
                      if (mine) router.push(`/task/${mine.id}` as Href);
                    },
                  },
                )
              }
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            kind="secondary"
            label={open ? t.inbox.decline : t.inbox.remove}
            disabled={respond.isPending}
            onPress={() => respond.mutate({ inviteId: invite.id, accept: false })}
          />
        </View>
      </View>
    </>
  );
}

function ActivityRow({ item, now }: { item: InboxActivity; now: number }) {
  const name = item.actor.displayName;
  const line =
    item.kind === 'reaction' && item.reaction
      ? `${t.reactions.emoji[item.reaction]} ${t.inbox.reacted(name, t.reactions.label[item.reaction])}`
      : `💬 ${t.inbox.commented(name, item.body ?? '')}`;
  return (
    <View style={styles.activity}>
      {item.actor.avatar ? <AvatarHead config={item.actor.avatar} size={36} /> : null}
      <View style={styles.flex}>
        <Text>{line}</Text>
        <Text variant="footnote" color="textMuted">
          {t.time.ago(timeAgo(item.createdAt, now))}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  empty: { alignItems: 'center', paddingVertical: space.xxxl },
  item: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  activity: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  joined: {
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
