import { Placeholder, PrimaryButton, Screen, Text } from '@/components/ui';
import { useDemoSkipOnboarding, useSignOut } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';

/** S02 漸變動畫開場（M1 T1.4 製作）。M0 只放占位與 Demo 略過鈕。 */
export default function IntroScreen() {
  const skip = useDemoSkipOnboarding();
  const signOut = useSignOut();

  return (
    <Screen edges={['top', 'bottom']}>
      <Placeholder title={t.onboarding.title} description={t.onboarding.placeholder}>
        {env.demoMode ? (
          <PrimaryButton
            label={t.onboarding.skipForNow}
            disabled={skip.isPending}
            onPress={() => skip.mutate()}
          />
        ) : null}
        <PrimaryButton
          kind="secondary"
          label={t.me.signOut}
          disabled={signOut.isPending}
          onPress={() => signOut.mutate()}
        />
        {skip.error ? <Text color="textMuted">{skip.error.message}</Text> : null}
      </Placeholder>
    </Screen>
  );
}
