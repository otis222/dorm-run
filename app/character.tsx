import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AVATAR_STAGE_ASPECT, Avatar } from '@/components/avatar';
import { CharacterPicker } from '@/components/avatar/CharacterPicker';
import { Button, IconButton, Screen, Text } from '@/components/ui';
import { randomAvatar } from '@/domain/avatar';
import { DEFAULT_AVATAR, type AvatarConfig } from '@/domain/types';
import { useMyBodyBase } from '@/features/body/hooks';
import { useMyProfile } from '@/features/game/hooks';
import { useSaveAvatar } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { goBack } from '@/lib/nav';
import { colors, radius, space, stroke } from '@/theme/tokens';

const PREVIEW_W = 200;

/** 「我的 → 換角色」：跟 S05 一樣的 12 隻選擇，存到 profiles.avatar */
export default function CharacterScreen() {
  const me = useMyProfile().data;
  const base = useMyBodyBase();
  const save = useSaveAvatar();
  const [picked, setPicked] = useState<AvatarConfig | null>(null);
  const config = picked ?? me?.avatar ?? DEFAULT_AVATAR;

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.flex}>
          {t.avatar.change}
        </Text>
        <IconButton icon="close" accessibilityLabel={t.common.close} onPress={() => goBack()} />
      </View>
      <View style={styles.stage}>
        <Avatar config={config} bodyBase={base} width={PREVIEW_W} showPlatform />
      </View>
      <CharacterPicker config={config} onPick={setPicked} />
      <Button
        kind="secondary"
        icon="dice-5-outline"
        label={t.avatar.random}
        accessibilityHint={t.avatar.randomLabel}
        onPress={() => setPicked(randomAvatar(config))}
      />
      <Button
        icon="check-bold"
        label={t.avatar.save}
        size="lg"
        disabled={save.isPending || picked === null}
        onPress={() => save.mutate(config, { onSuccess: () => goBack('/me') })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stage: {
    alignItems: 'center',
    paddingVertical: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.skySoft,
    borderWidth: stroke,
    borderColor: colors.skySoftLine,
    minHeight: PREVIEW_W * AVATAR_STAGE_ASPECT + space.xl,
  },
});
