import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Icon, Text } from '@/components/ui';
import type { PublicProfile } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { usePalette } from '@/theme/scheme';
import { colors, space } from '@/theme/tokens';

type PersonRowProps = {
  person: PublicProfile;
  /** 摯友標記（☆） */
  close?: boolean;
  /** 名字下面的補充文字（預設顯示 @ID） */
  detail?: string;
  /** 右側的按鈕 */
  children?: ReactNode;
};

/** 一個人的列：圓形頭像（一律一般體型）＋暱稱、@ID、等級＋右側動作 */
export function PersonRow({ person, close = false, detail, children }: PersonRowProps) {
  const palette = usePalette();
  return (
    <View style={styles.row}>
      <View
        style={styles.who}
        accessible
        accessibilityLabel={t.friends.person(person.displayName, person.handle, person.level)}
      >
        {person.avatar ? (
          <AvatarHead config={person.avatar} size={48} />
        ) : (
          <View style={[styles.noAvatar, { backgroundColor: palette.surfaceAlt }]}>
            <Icon name="account" size={26} color={palette.textMuted} />
          </View>
        )}
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <Text variant="headline" numberOfLines={1} style={styles.shrink}>
              {person.displayName}
            </Text>
            {close ? <Icon name="star" size={16} color={colors.roseLip} /> : null}
          </View>
          <Text variant="footnote" color="textMuted" numberOfLines={1}>
            {detail ?? `@${person.handle}・${t.friends.level(person.level)}`}
          </Text>
        </View>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  noAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
