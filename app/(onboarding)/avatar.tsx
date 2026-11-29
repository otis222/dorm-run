import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AVATAR_STAGE_ASPECT, Avatar, Sprite } from '@/components/avatar';
import { CharacterPicker } from '@/components/avatar/CharacterPicker';
import { Button, StepHeader, Text } from '@/components/ui';
import { randomAvatar } from '@/domain/avatar';
import { DEFAULT_AVATAR, type AvatarConfig } from '@/domain/types';
import { useMyBodyBase } from '@/features/body/hooks';
import { useMyProfileQuery } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, layout, radius, space, stroke } from '@/theme/tokens';

/**
 * S05 角色誕生（v3 整隻斜側面公仔）：上方預覽、下方 12 隻橫向選、🎲 隨機、Finish。
 * 預覽用自己的真實體型（只有本人看得到）；草稿存在本機，S06 完成才寫入 profiles.avatar。
 */
export default function AvatarScreen() {
  const profile = useMyProfileQuery();
  const base = useMyBodyBase();
  const draft = useOnboardingStore((s) => s.avatarDraft);
  const setDraft = useOnboardingStore((s) => s.setAvatarDraft);
  const [stage, setStage] = useState({ w: 0, h: 0 });

  const config: AvatarConfig = draft ?? profile.data?.avatar ?? DEFAULT_AVATAR;
  // 角色（含台座）塞進舞台：寬、高都不能超出
  const avatarWidth = Math.min(stage.w * 0.72, (stage.h * 0.94) / AVATAR_STAGE_ASPECT);

  function update(next: AvatarConfig) {
    void Haptics.selectionAsync();
    setDraft(next);
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StepHeader step={4} backHref="/result" />
      <Text variant="title1" accessibilityRole="header">
        {t.avatar.title}
      </Text>
      <Sprite size={52} line={t.avatar.spriteHello} bubbleSide="right" />

      <View
        style={styles.stage}
        onLayout={(e) =>
          setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
        }
      >
        <View style={styles.backdrop} />
        {avatarWidth > 0 ? (
          <Avatar config={config} bodyBase={base} width={avatarWidth} showPlatform />
        ) : null}
      </View>

      <Text variant="headline">{t.avatar.pick}</Text>
      <CharacterPicker config={config} onPick={setDraft} />
      <Text variant="footnote" color="textMuted">
        {t.avatar.pickHint}
      </Text>

      <View style={styles.bottom}>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            icon="dice-5-outline"
            label={t.avatar.random}
            accessibilityHint={t.avatar.randomLabel}
            onPress={() => update(randomAvatar(config))}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={t.avatar.finish}
            icon="check-bold"
            onPress={() => {
              setDraft(config);
              router.push('/permissions');
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: layout.pagePadding,
    gap: space.sm,
  },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // 舞台背景：淡藍圓角（像房間的窗）
  backdrop: {
    position: 'absolute',
    top: '4%',
    bottom: '4%',
    left: 0,
    right: 0,
    borderRadius: radius.xl,
    backgroundColor: colors.skySoft,
    borderWidth: stroke,
    borderColor: colors.skySoftLine,
  },
  bottom: { flexDirection: 'row', gap: space.md, paddingBottom: space.lg },
  flex: { flex: 1 },
});
