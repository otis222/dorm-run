import { Placeholder, PrimaryButton, Screen } from '@/components/ui';
import { useSignOut } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';

/** S02 漸變動畫開場（T1.4 製作） */
export default function IntroScreen() {
  const signOut = useSignOut();

  return (
    <Screen edges={['top', 'bottom']}>
      <Placeholder title={t.intro.ready} description={t.intro.hint}>
        <PrimaryButton
          kind="secondary"
          label={t.me.signOut}
          disabled={signOut.isPending}
          onPress={() => signOut.mutate()}
        />
      </Placeholder>
    </Screen>
  );
}
