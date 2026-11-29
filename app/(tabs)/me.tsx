import { useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Button, Card, Chip, Icon, Pill, Screen, Text } from '@/components/ui';
import {
  useDevAddDebt,
  useDevSimulateInvite,
  useGameState,
  useMyProfile,
} from '@/features/game/hooks';
import { useDemoReset, useSignOut } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { addDemoSteps } from '@/lib/activity';
import { env } from '@/lib/env';
import { DEMO_SAMPLE_IDS } from '@/data/repos/demo/mealSamples';
import { useDevSettings } from '@/stores/dev';
import { colors, space } from '@/theme/tokens';

/** S21 我的（M4 T4.6 製作完整版）。M2 先放個人摘要＋Demo 工具。 */
export default function MeScreen() {
  const client = useQueryClient();
  const profile = useMyProfile();
  const game = useGameState();
  const signOut = useSignOut();
  const reset = useDemoReset();
  const addDebt = useDevAddDebt();
  const simulateInvite = useDevSimulateInvite();
  const { timeScale, realPedometer, mealSample, setTimeScale, setRealPedometer, setMealSample } =
    useDevSettings();
  // 拍照時假 AI 回傳哪一種：點一下換下一個
  const nextSample = () => {
    const i = DEMO_SAMPLE_IDS.findIndex((id) => id === mealSample);
    setMealSample(DEMO_SAMPLE_IDS[(i + 1) % DEMO_SAMPLE_IDS.length] ?? 'bento');
  };
  const me = profile.data;

  return (
    <Screen>
      <Text variant="largeTitle" accessibilityRole="header">
        {t.tabs.me}
      </Text>

      {me ? (
        <Card>
          <View style={styles.row}>
            {me.avatar ? <AvatarHead config={me.avatar} size={64} /> : null}
            <View style={styles.flex}>
              <Text variant="title3">{me.displayName}</Text>
              <Text variant="footnote" color="textMuted">{`@${me.handle}`}</Text>
            </View>
            <Pill label={t.home.level(me.level)} tone="butter" icon="star-four-points" strong />
          </View>
          <Text variant="footnote" color="textMuted">
            {t.me.placeholder}
          </Text>
        </Card>
      ) : null}

      {env.demoMode ? (
        <Card tone="alt">
          <View style={styles.row}>
            <Icon name="flask-outline" size={22} />
            <Text variant="headline" style={styles.flex}>
              {t.me.devTitle}
            </Text>
            <Pill label={t.home.debt(game.data?.debtPoints ?? 0)} tone="warm" />
          </View>
          <Text variant="footnote" color="textMuted">
            {t.me.modeDemo}
          </Text>
          <Button
            icon="food-drumstick-outline"
            label={t.me.devAddDebt}
            disabled={addDebt.isPending}
            onPress={() => addDebt.mutate(4)}
          />
          <Button
            kind="secondary"
            icon="shoe-print"
            label={t.me.devSteps}
            onPress={() => {
              addDemoSteps(1000);
              void client.invalidateQueries({ queryKey: ['activity'] });
            }}
          />
          <Button
            kind="secondary"
            icon="account-multiple-plus-outline"
            label={simulateInvite.isSuccess ? t.me.devInviteSent : t.me.devInvite}
            disabled={simulateInvite.isPending}
            onPress={() => simulateInvite.mutate()}
          />
          <View style={styles.chips}>
            <Chip
              label={t.me.devTimeScale}
              icon="fast-forward-outline"
              selected={timeScale === 60}
              tone="sky"
              onPress={() => setTimeScale(timeScale === 60 ? 1 : 60)}
            />
            <Chip
              label={t.me.devRealPedometer}
              icon="cellphone-sound"
              selected={realPedometer}
              tone="mint"
              onPress={() => setRealPedometer(!realPedometer)}
            />
            <Chip
              label={t.me.devMealSample(t.mealSamples[mealSample] ?? mealSample)}
              icon="food-outline"
              tone="butter"
              onPress={nextSample}
            />
          </View>
        </Card>
      ) : (
        <Text variant="footnote" color="textMuted">
          {t.me.modeSupabase}
        </Text>
      )}

      <Button
        kind="secondary"
        icon="logout-variant"
        label={t.me.signOut}
        disabled={signOut.isPending}
        onPress={() => signOut.mutate()}
      />
      {env.demoMode ? (
        <Button
          kind="ghost"
          icon="restore"
          label={t.me.resetDemo}
          disabled={reset.isPending}
          onPress={() => reset.mutate()}
        />
      ) : null}
      <View style={styles.footer}>
        <Icon name="heart-outline" size={14} color={colors.textMuted} />
        <Text variant="caption" color="textMuted">
          {t.appName}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs },
});
