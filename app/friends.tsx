import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { FriendQr } from '@/components/social/FriendQr';
import { PersonRow } from '@/components/social/PersonRow';
import { QrScanner } from '@/components/social/QrScanner';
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
 * S22 加好友：我的 QR Code 與 ID、掃描加好友、用完整 ID 搜尋、
 * 想加你好友（接受／忽略）、已送出、好友列表（☆ 摯友、移除、封鎖）。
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
  const [selfError, setSelfError] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [menuFor, setMenuFor] = useState<Friend | null>(null);
  // F03：☆ 的結果顯示在好友列表裡（列表在頁面下方，上面的提示框捲動後看不到）
  const [closeNote, setCloseNote] = useState<{ ok: boolean; text: string } | null>(null);

  const found = find.data ?? null;
  const relation = found
    ? relationTo(found, me?.id, {
        friends: friends.data,
        requests: requests.data,
        sent: sent.data,
      })
    : null;

  function lookup(raw: string) {
    const handle = raw.trim().toLowerCase();
    if (!handle) return;
    setNotice(null);
    send.reset();
    accept.reset();
    if (me && handle === me.handle.toLowerCase()) {
      setSearched('');
      find.reset();
      setSelfError(true);
      return;
    }
    setSelfError(false);
    setSearched(handle);
    find.mutate(handle);
  }

  function search() {
    lookup(query);
  }

  function onQrScanned(handle: string) {
    setScanning(false);
    setQuery(handle);
    lookup(handle);
  }

  function add(person: PublicProfile) {
    setNotice(null);
    setSelfError(false);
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
    setSelfError(false);
    accept.mutate(person.id, {
      onSuccess: () => setNotice(t.friends.becameFriends(person.displayName)),
    });
  }

  function toggleClose(friend: Friend) {
    // 同一個人的上一次還沒回來就先不送（避免連點時兩次請求順序顛倒）
    if (setClose.isPending && setClose.variables?.userId === friend.id) return;
    const close = !friend.isClose;
    setCloseNote(null);
    setClose.mutate(
      { userId: friend.id, close },
      {
        onSuccess: () =>
          setCloseNote({
            ok: true,
            text: close
              ? t.friends.closeSet(friend.displayName)
              : t.friends.closeUnset(friend.displayName),
          }),
        onError: () => setCloseNote({ ok: false, text: t.friends.closeFailed(friend.displayName) }),
      },
    );
  }

  const error = send.error ?? accept.error ?? find.error;
  const errorMessage = selfError ? t.friends.errors.self : error ? socialErrorMessage(error) : null;
  const friendList = friends.data ?? [];
  const hasActionableFound =
    find.isSuccess &&
    searched.length > 0 &&
    found !== null &&
    (relation === 'none' || relation === 'received');

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.flex}>
          {t.friends.title}
        </Text>
        <IconButton icon="close" accessibilityLabel={t.common.close} onPress={() => goBack()} />
      </View>

      {me ? (
        <Card tone="alt" style={styles.myCard}>
          <Text variant="footnote" color="textMuted" align="center">
            {t.friends.myQr}
          </Text>
          <FriendQr handle={me.handle} />
          <Text variant="title2" align="center" selectable>{`@${me.handle}`}</Text>
          <Text variant="footnote" color="textMuted" align="center">
            {t.friends.myIdHint}
          </Text>
        </Card>
      ) : null}

      {Platform.OS === 'web' ? (
        <Text variant="footnote" color="textMuted" align="center">
          {t.friends.scanMobileOnly}
        </Text>
      ) : (
        <Button
          kind={hasActionableFound ? 'secondary' : 'primary'}
          icon="qrcode-scan"
          label={t.friends.scanButton}
          onPress={() => setScanning(true)}
        />
      )}

      <View style={styles.searchRow}>
        <View style={styles.flex}>
          <TextField
            label={t.friends.searchLabel}
            hint={t.friends.searchHint}
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              if (selfError) setSelfError(false);
            }}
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
          relation === 'self' ? (
            <Text color="textMuted">{t.friends.errors.self}</Text>
          ) : (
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
          )
        ) : (
          <Text color="textMuted">{t.friends.notFound}</Text>
        )
      ) : null}

      {notice || errorMessage ? (
        <View style={[styles.note, notice ? styles.noteOk : null]} accessibilityLiveRegion="polite">
          <Icon name={notice ? 'party-popper' : 'emoticon-confused-outline'} size={22} />
          <Text style={styles.flex}>{notice ?? errorMessage}</Text>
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
                  onPress={() => toggleClose(f)}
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
        {closeNote ? (
          <View
            style={[styles.note, closeNote.ok ? styles.noteOk : null]}
            accessibilityLiveRegion="polite"
          >
            <Icon name={closeNote.ok ? 'star' : 'emoticon-confused-outline'} size={22} />
            <Text style={styles.flex}>{closeNote.text}</Text>
          </View>
        ) : null}
        <Text variant="footnote" color="textMuted">
          {t.friends.closeHint}
        </Text>
      </Card>

      <FriendMenu friend={menuFor} onClose={() => setMenuFor(null)} />
      {Platform.OS !== 'web' ? (
        <QrScanner visible={scanning} onClose={() => setScanning(false)} onScanned={onQrScanned} />
      ) : null}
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
  myCard: { alignItems: 'center', gap: space.md },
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
