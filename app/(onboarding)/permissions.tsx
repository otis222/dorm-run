import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Icon, Screen, StepHeader, Text, type IconName } from '@/components/ui';
import { DEFAULT_AVATAR } from '@/domain/types';
import { authErrorMessage } from '@/features/session/errors';
import { useCommitAvatar, useMyProfileQuery } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { requestOnboardingPermissions } from '@/lib/permissions';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, space, stroke } from '@/theme/tokens';

const ITEMS = [
  { key: 'camera', icon: 'camera-outline', bg: colors.peachSoft },
  { key: 'photos', icon: 'image-multiple-outline', bg: colors.roseSoft },
  { key: 'motion', icon: 'shoe-sneaker', bg: colors.skySoft },
  { key: 'notifications', icon: 'bell-ring-outline', bg: colors.butterSoft },
  { key: 'location', icon: 'map-marker-radius-outline', bg: colors.mintSoft },
] as const satisfies readonly { key: string; icon: IconName; bg: string }[];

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
      <StepHeader step={5} backHref="/avatar" />
      <Text variant="title1" accessibilityRole="header">
        {t.permissions.title}
      </Text>
      <Text color="textMuted">{t.permissions.subtitle}</Text>

      <Card>
        {ITEMS.map(({ key, icon, bg }) => (
          <View key={key} style={styles.item} accessible>
            <View style={[styles.iconCircle, { backgroundColor: bg }]}>
              <Icon name={icon} size={24} />
            </View>
            <View style={styles.itemText}>
              <Text variant="headline">{t.permissions.items[key].title}</Text>
              <Text variant="subhead" color="textMuted">
                {t.permissions.items[key].desc}
              </Text>
            </View>
          </View>
        ))}
      </Card>
      <View style={styles.noteRow}>
        <Icon name="information-outline" size={16} color={colors.textMuted} />
        <Text variant="footnote" color="textMuted" style={styles.itemText}>
          {t.permissions.healthNote}
        </Text>
      </View>

      {commit.error ? (
        <Card tone="butter">
          <Text>{authErrorMessage(commit.error)}</Text>
        </Card>
      ) : null}

      <Button
        size="lg"
        icon="hand-okay"
        label={requesting ? t.permissions.requesting : t.permissions.allow}
        disabled={busy}
        onPress={() => void allow()}
      />
      <Button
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
    alignItems: 'center',
    paddingVertical: space.xs,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke,
    borderColor: colors.ink,
  },
  itemText: { flex: 1, gap: 2 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
