import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PersonRow } from '@/components/social/PersonRow';
import {
  Button,
  Card,
  CardDivider,
  Chip,
  Icon,
  IconButton,
  Pill,
  Screen,
  Sheet,
  Text,
  TextField,
} from '@/components/ui';
import type { Friend, PublicProfile } from '@/domain/types';
import { useMyProfile } from '@/features/game/hooks';
import {
  relationTo,
  socialErrorMessage,
  useAcceptFriend,
  useBlock,
  useFindUser,
  useFriendRequests,
  useFriends,
  useIgnoreFriend,
  useRemoveFriend,
  useSendFriendRequest,
  useSentRequests,
  useSetCloseFriend,
} from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { goBack } from '@/lib/nav';
import { colors, radius, space, stroke } from '@/theme/tokens';

/**
 * S22 加好友：我的 ID、用完整 ID 搜尋、想加你好友（接受／忽略）、已送出、
 * 好友列表（☆ 摯友、移除、封鎖）。QR Code 在完整版補上。
 */
export default function FriendsScreen() {
  const me = useMyProfile().data;
  const friends = useFriends();
  const requests = useFriendRequests();
  const sent = useSentRequests();
  const find = useFindUser();
  const send = useSendFriendRequest();
  const accept = useAcceptFriend();
  const ignore = useIgnoreFriend();
  const setClose = useSetCloseFriend();
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<Friend | null>(null);

  const found = find.data ?? null;
  const relation = found
    ? relationTo(found, me?.id, {
        friends: friends.data,
        requests: requests.data,
        sent: sent.data,
      })
    : null;

  function search() {
    const handle = query.trim().toLowerCase();
    if (!handle) return;
    setNotice(null);
    setSearched(handle);
    find.mutate(handle);
  }

  function add(person: PublicProfile) {
    setNotice(null);
    send.mutate(person.handle, {
      onSuccess: (result) =>
        setNotice(
          result === 'accepted'
            ? t.friends.becameFriends(person.displayName)
            : t.friends.requestSent(person.displayName),
        ),
    });
  }

  function acceptFrom(person: PublicProfile) {
    accept.mutate(person.id, {
      onSuccess: () => setNotice(t.friends.becameFriends(person.displayName)),
    });
  }

  const error = send.error ?? accept.error ?? find.error;
  const friendList = friends.data ?? [];

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.flex}>
          {t.friends.title}
        </Text>
        <IconButton icon="close" accessibilityLabel={t.common.close} onPress={() => goBack()} />
      </View>

      {me ? (
        <Card tone="alt">
          <Text variant="footnote" color="textMuted">
            {t.friends.myId}
          </Text>
          <Text variant="title2" selectable>{`@${me.handle}`}</Text>
          <Text variant="footnote" color="textMuted">
            {t.friends.myIdHint}
          </Text>
        </Card>
      ) : null}

      <View style={styles.searchRow}>
        <View style={styles.flex}>
          <TextField
            label={t.friends.searchLabel}
            hint={t.friends.searchHint}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={search}
          />
        </View>
      </View>
      <Button
        kind="secondary"
        icon="magnify"
        label={find.isPending ? t.friends.searching : t.friends.search}
        disabled={find.isPending || query.trim().length === 0}
        onPress={search}
      />

      {find.isSuccess && searched ? (
        found && relation ? (
          <Card>
            <PersonRow person={found} />
            {relation === 'none' ? (
              <Button
                icon="account-plus-outline"
                label={t.friends.add}
                disabled={send.isPending}
                onPress={() => add(found)}
              />
            ) : relation === 'received' ? (
              <Button
                icon="check"
                label={t.friends.accept}
                disabled={accept.isPending}
                onPress={() => acceptFrom(found)}
              />
            ) : (
              <Pill
                label={relation === 'friend' ? t.friends.isFriend : t.friends.isSent}
                tone={relation === 'friend' ? 'mint' : 'sky'}
                icon={relation === 'friend' ? 'account-check-outline' : 'send-outline'}
              />
            )}
          </Card>
        ) : (
          <Text color="textMuted">{t.friends.notFound}</Text>
        )
      ) : null}

      {notice || error ? (
        <View style={[styles.note, notice ? styles.noteOk : null]} accessibilityLiveRegion="polite">
          <Icon name={notice ? 'party-popper' : 'emoticon-confused-outline'} size={22} />
          <Text style={styles.flex}>{notice ?? socialErrorMessage(error)}</Text>
        </View>
      ) : null}

      {(requests.data?.length ?? 0) > 0 ? (
        <Card>
          <Text variant="headline">{t.friends.requestsTitle}</Text>
          {requests.data?.map((r, i) => (
            <View key={r.from.id} style={styles.listItem}>
              {i > 0 ? <CardDivider /> : null}
              <PersonRow person={r.from}>
                <Chip
                  label={t.friends.accept}
                  icon="check"
                  tone="mint"
                  disabled={accept.isPending}
                  onPress={() => acceptFrom(r.from)}
                />
                <Chip
                  label={t.friends.ignore}
                  disabled={ignore.isPending}
                  onPress={() => ignore.mutate(r.from.id)}
                />
              </PersonRow>
            </View>
          ))}
        </Card>
      ) : null}

      {(sent.data?.length ?? 0) > 0 ? (
        <Card>
          <Text variant="headline">{t.friends.sentTitle}</Text>
          {sent.data?.map((p, i) => (
            <View key={p.id} style={styles.listItem}>
              {i > 0 ? <CardDivider /> : null}
              <PersonRow person={p}>
                <Pill label={t.friends.waiting} tone="sky" icon="timer-sand" />
              </PersonRow>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <Text variant="headline">{t.friends.listTitle(friendList.length)}</Text>
        {friends.isPending ? (
          <Text color="textMuted">{t.common.loading}</Text>
        ) : friendList.length === 0 ? (
          <Text color="textMuted">{t.friends.empty}</Text>
        ) : (
          friendList.map((f, i) => (
            <View key={f.id} style={styles.listItem}>
              {i > 0 ? <CardDivider /> : null}
              <PersonRow person={f} close={f.isClose}>
                <IconButton
                  icon={f.isClose ? 'star' : 'star-outline'}
                  accessibilityLabel={
                    f.isClose ? t.friends.closeOff(f.displayName) : t.friends.closeOn(f.displayName)
                  }
                  onPress={() => setClose.mutate({ userId: f.id, close: !f.isClose })}
                />
                <IconButton
                  icon="dots-horizontal"
                  accessibilityLabel={t.friends.more(f.displayName)}
                  onPress={() => setMenuFor(f)}
                />
              </PersonRow>
            </View>
          ))
        )}
        <Text variant="footnote" color="textMuted">
          {t.friends.closeHint}
        </Text>
      </Card>

      <FriendMenu friend={menuFor} onClose={() => setMenuFor(null)} />
    </Screen>
  );
}

/** 好友的更多選項：移除、封鎖（在同一個 sheet 裡再確認一次） */
function FriendMenu({ friend, onClose }: { friend: Friend | null; onClose: () => void }) {
  const remove = useRemoveFriend();
  const block = useBlock();
  const [pending, setPending] = useState<'remove' | 'block' | null>(null);
  const name = friend?.displayName ?? '';

  function close() {
    setPending(null);
    onClose();
  }

  function run() {
    if (!friend || !pending) return;
    if (pending === 'remove') remove.mutate(friend.id);
    else block.mutate(friend.id);
    close();
  }

  return (
    <Sheet visible={friend !== null} title={name} onClose={close}>
      {pending ? (
        <>
          <Text>
            {pending === 'remove' ? t.friends.removeConfirm(name) : t.friends.blockConfirm(name)}
          </Text>
          <Button
            icon={pending === 'remove' ? 'account-remove-outline' : 'cancel'}
            label={t.friends.confirm}
            onPress={run}
          />
          <Button kind="secondary" label={t.common.cancel} onPress={() => setPending(null)} />
        </>
      ) : (
        <>
          <Button
            kind="secondary"
            icon="account-remove-outline"
            label={t.friends.remove}
            onPress={() => setPending('remove')}
          />
          <Button
            kind="secondary"
            icon="cancel"
            label={t.friends.block}
            onPress={() => setPending('block')}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  listItem: { gap: space.sm },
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
  noteOk: { borderColor: colors.mintLip, backgroundColor: colors.mintSoft },
});
