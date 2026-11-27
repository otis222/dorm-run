import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import { Button, Card, Screen, Text, TextField } from '@/components/ui';
import { isValidHandle, isValidNickname, suggestHandle } from '@/domain/onboarding';
import { authErrorMessage } from '@/features/session/errors';
import {
  useCreateProfile,
  useMyProfileQuery,
  useSession,
  useSignOut,
} from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, space } from '@/theme/tokens';

/** 補建 profile：S01 註冊時沒建成功（例如 ID 撞名、斷線）或舊帳號沒有 profile */
export default function ProfileSetupScreen() {
  const session = useSession();
  const profile = useMyProfileQuery();
  const creating = useOnboardingStore((s) => s.creatingProfile);
  const pendingNickname = useOnboardingStore((s) => s.pendingNickname);

  if (profile.data) return <Redirect href="/intro" />;
  if (creating || profile.isPending) {
    return (
      <Screen scroll={false} contentStyle={styles.center}>
        <ActivityIndicator color={colors.text} accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  return (
    <ProfileForm
      initialNickname={pendingNickname ?? ''}
      initialHandle={suggestHandle(session.data?.email ?? '')}
    />
  );
}

function ProfileForm({
  initialNickname,
  initialHandle,
}: {
  initialNickname: string;
  initialHandle: string;
}) {
  const [nickname, setNickname] = useState(initialNickname);
  const [handle, setHandle] = useState(initialHandle);
  const [errors, setErrors] = useState<{ nickname?: string; handle?: string }>({});
  const create = useCreateProfile();
  const signOut = useSignOut();

  function submit() {
    const next: typeof errors = {};
    if (!isValidNickname(nickname)) next.nickname = t.auth.errors.nicknameRequired;
    if (!isValidHandle(handle)) next.handle = t.profileSetup.handleInvalid;
    setErrors(next);
    if (Object.keys(next).length) return;
    create.mutate(
      { nickname, handle },
      { onSuccess: (r) => !r.ok && setErrors({ handle: t.profileSetup.handleTaken }) },
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Sprite size={88} mood="ok" />
          <Text variant="title1" align="center" accessibilityRole="header">
            {t.profileSetup.title}
          </Text>
          <Text color="textMuted" align="center">
            {t.profileSetup.subtitle}
          </Text>
        </View>
        <Card>
          <TextField
            label={t.auth.nickname}
            placeholder={t.auth.nicknamePlaceholder}
            value={nickname}
            onChangeText={setNickname}
            error={errors.nickname}
            maxLength={20}
          />
          <TextField
            label={t.profileSetup.handle}
            hint={t.profileSetup.handleHint}
            value={handle}
            onChangeText={(v) => setHandle(v.toLowerCase())}
            error={errors.handle}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            returnKeyType="done"
            onSubmitEditing={submit}
          />
        </Card>
        {create.error ? (
          <Card tone="butter">
            <Text>{authErrorMessage(create.error)}</Text>
          </Card>
        ) : null}
        <Button label={t.profileSetup.submit} disabled={create.isPending} onPress={submit} />
        <Button
          kind="secondary"
          label={t.me.signOut}
          disabled={signOut.isPending}
          onPress={() => signOut.mutate()}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { alignItems: 'center', gap: space.sm, paddingTop: space.xl },
  center: { justifyContent: 'center', alignItems: 'center' },
});
