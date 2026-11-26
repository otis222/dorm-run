import { Chip, Placeholder, PrimaryButton, Screen, Text } from '@/components/ui';
import { useDemoReset, useSignOut } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';

/** S21 我的（M4 T4.6 製作） */
export default function MeScreen() {
  const signOut = useSignOut();
  const reset = useDemoReset();

  return (
    <Screen>
      <Placeholder title={t.tabs.me} description={t.me.placeholder}>
        {env.demoMode ? <Chip label={t.common.demoBadge} selected tone="butter" /> : null}
        <Text variant="footnote" color="textMuted">
          {env.demoMode ? t.me.modeDemo : t.me.modeSupabase}
        </Text>
        <PrimaryButton
          kind="secondary"
          label={t.me.signOut}
          disabled={signOut.isPending}
          onPress={() => signOut.mutate()}
        />
        {env.demoMode ? (
          <PrimaryButton
            kind="secondary"
            label={t.me.resetDemo}
            disabled={reset.isPending}
            onPress={() => reset.mutate()}
          />
        ) : null}
      </Placeholder>
    </Screen>
  );
}
