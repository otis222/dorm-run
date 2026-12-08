import { router, type Href } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { PersonRow } from '@/components/social/PersonRow';
import { Button, Chip, Sheet, Text } from '@/components/ui';
import type { Friend } from '@/domain/types';
import { useFriends } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { space } from '@/theme/tokens';

/**
 * 選一位好友（只能 1 位）：S11「找朋友一起」、任務頁「邀請朋友」共用。
 * 沒有好友 → 引導去加好友。
 */
export function FriendSheet({
  visible,
  onClose,
  onPick,
  disabled,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (friend: Friend) => void;
  /** 送出中：先別讓人連按 */
  disabled?: boolean;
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
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {list.map((f) => (
            <PersonRow key={f.id} person={f} close={f.isClose}>
              <Chip
                label={t.repay.friendPick(f.displayName)}
                icon="account-multiple"
                tone="rose"
                disabled={disabled}
                onPress={() => onPick(f)}
              />
            </PersonRow>
          ))}
        </ScrollView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { maxHeight: 360 },
  listContent: { gap: space.md, paddingVertical: space.xs },
});
