import { Placeholder, PrimaryButton, Screen, Text } from '@/components/ui';
import { useDemoSignIn } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';

/** S01 登入／註冊（M1 T1.3 製作正式畫面） */
export default function SignInScreen() {
  const demoSignIn = useDemoSignIn();

  return (
    <Screen edges={['top', 'bottom']}>
      <Placeholder title={t.auth.title} description={t.auth.placeholder}>
        <Text color="textMuted">{t.auth.subtitle}</Text>
        {env.demoMode ? (
          <PrimaryButton
            label={t.auth.demoSignIn}
            disabled={demoSignIn.isPending}
            onPress={() => demoSignIn.mutate()}
          />
        ) : null}
        {demoSignIn.error ? <Text color="textMuted">{demoSignIn.error.message}</Text> : null}
      </Placeholder>
    </Screen>
  );
}
