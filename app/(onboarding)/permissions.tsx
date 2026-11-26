import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, PrimaryButton, Screen, Text } from '@/components/ui';
import { DEFAULT_AVATAR } from '@/domain/types';
import { authErrorMessage } from '@/features/session/errors';
import { useCommitAvatar, useMyProfileQuery } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { requestOnboardingPermissions } from '@/lib/permissions';
import { useOnboardingStore } from '@/stores/onboarding';
import { space } from '@/theme/tokens';

const ITEMS = [
  { key: 'camera', icon: '📷' },
  { key: 'photos', icon: '🖼️' },
  { key: 'motion', icon: '👟' },
  { key: 'notifications', icon: '🔔' },
  { key: 'location', icon: '📍' },
] as const;

/**
 * S06 權限說明（11/25-03）：「好」→ 依序請求相機、通知、動作；「之後再說」也能進主頁。
 * 全部拒絕也能用。完成時才把 S05 的頭像寫進 profile（進入判斷因此切到主頁）。
 */
export default function PermissionsScreen() {
  const draft = useOnboardingStore((s) => s.avatarDraft);
  const profile = useMyProfileQuery();
  const commit = useCommitAvatar();
  const [requesting, setRequesting] = useState(false);

  const avatar = draft ?? profile.data?.avatar ?? DEFAULT_AVATAR;
  const busy = requesting || commit.isPending;

  async function allow() {
    setRequesting(true);
    try {
      await requestOnboardingPermissions();
    } finally {
      setRequesting(false);
    }
    commit.mutate(avatar);
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <Text variant="largeTitle" accessibilityRole="header">
        {t.permissions.title}
      </Text>
      <Text color="textMuted">{t.permissions.subtitle}</Text>

      <Card>
        {ITEMS.map(({ key, icon }) => (
          <View key={key} style={styles.item} accessible>
            <Text variant="title3" tight>
              {icon}
            </Text>
            <View style={styles.itemText}>
              <Text variant="headline">{t.permissions.items[key].title}</Text>
              <Text variant="subhead" color="textMuted">
                {t.permissions.items[key].desc}
              </Text>
            </View>
          </View>
        ))}
      </Card>
      <Text variant="footnote" color="textMuted">
        {t.permissions.healthNote}
      </Text>

      {commit.error ? (
        <Card tone="butter">
          <Text>{authErrorMessage(commit.error)}</Text>
        </Card>
      ) : null}

      <PrimaryButton
        label={requesting ? t.permissions.requesting : t.permissions.allow}
        disabled={busy}
        onPress={() => void allow()}
      />
      <PrimaryButton
        kind="secondary"
        label={t.permissions.later}
        disabled={busy}
        onPress={() => commit.mutate(avatar)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    paddingVertical: space.xs,
  },
  itemText: { flex: 1, gap: 2 },
});
