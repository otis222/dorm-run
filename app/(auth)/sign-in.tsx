import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';

import { Sprite } from '@/components/avatar';
import { Card, PrimaryButton, Screen, Segmented, Text, TextField } from '@/components/ui';
import { isValidEmail, isValidNickname, MIN_PASSWORD_LENGTH } from '@/domain/onboarding';
import { authErrorMessage } from '@/features/session/errors';
import { useDemoSignIn, useSignIn, useSignUp } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';
import { space } from '@/theme/tokens';

type Mode = 'signIn' | 'signUp';

type FieldErrors = { nickname?: string; email?: string; password?: string };

/** S01 登入／註冊（社群登入是 P2，先不放） */
export default function SignInScreen() {
  const [mode, setMode] = useState<Mode>('signUp');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const signIn = useSignIn();
  const signUp = useSignUp();
  const demo = useDemoSignIn();
  const busy = signIn.isPending || signUp.isPending || demo.isPending;
  const serverError = signIn.error ?? signUp.error ?? demo.error;

  function validate(): boolean {
    const next: FieldErrors = {};
    if (mode === 'signUp' && !isValidNickname(nickname))
      next.nickname = t.auth.errors.nicknameRequired;
    if (!isValidEmail(email)) next.email = t.auth.errors.emailInvalid;
    if (password.length < MIN_PASSWORD_LENGTH) next.password = t.auth.errors.passwordShort;
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function submit() {
    signIn.reset();
    signUp.reset();
    if (!validate()) return;
    if (mode === 'signUp') signUp.mutate({ nickname, email, password });
    else signIn.mutate({ email, password });
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Sprite size={88} />
          <Text variant="largeTitle" align="center" accessibilityRole="header">
            {t.auth.logo}
          </Text>
          <Text color="textMuted" align="center">
            {t.auth.subtitle}
          </Text>
        </View>

        <Segmented
          options={[
            { value: 'signUp', label: t.auth.modeSignUp },
            { value: 'signIn', label: t.auth.modeSignIn },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setErrors({});
            signIn.reset();
            signUp.reset();
          }}
          accessibilityLabel={t.auth.modeLabel}
        />

        {mode === 'signUp' ? (
          <TextField
            label={t.auth.nickname}
            placeholder={t.auth.nicknamePlaceholder}
            value={nickname}
            onChangeText={setNickname}
            error={errors.nickname}
            maxLength={20}
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            submitBehavior="submit"
          />
        ) : null}
        <TextField
          ref={emailRef}
          label={t.auth.email}
          placeholder={t.auth.emailPlaceholder}
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextField
          ref={passwordRef}
          label={t.auth.password}
          placeholder={t.auth.passwordPlaceholder}
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
          textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
          returnKeyType="go"
          onSubmitEditing={submit}
        />

        {serverError ? (
          <Card tone="butter" accessibilityLiveRegion="polite">
            <Text>{authErrorMessage(serverError)}</Text>
          </Card>
        ) : null}

        <PrimaryButton
          label={mode === 'signUp' ? t.auth.submitSignUp : t.auth.submitSignIn}
          disabled={busy}
          onPress={submit}
        />
        {env.demoMode ? (
          <PrimaryButton
            kind="secondary"
            label={t.auth.demoSignIn}
            disabled={busy}
            onPress={() => demo.mutate()}
          />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { alignItems: 'center', gap: space.sm, paddingTop: space.lg },
});
