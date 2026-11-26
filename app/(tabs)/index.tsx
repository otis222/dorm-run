import { StyleSheet, View } from 'react-native';

import { Avatar, Sprite } from '@/components/avatar';
import { Card, Placeholder, ProgressBar, Screen, Text } from '@/components/ui';
import { useMyBodyBase } from '@/features/body/hooks';
import { useGameState, useMyProfile } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { space } from '@/theme/tokens';

/** S07 主頁（M2 T2.4 製作）。目前先顯示角色、小精靈與 profile／game_state 驗證資料流。 */
export default function HomeScreen() {
  const profile = useMyProfile();
  const game = useGameState();
  const base = useMyBodyBase();

  return (
    <Screen>
      <Placeholder title={t.tabs.home} description={t.home.placeholder}>
        {profile.data?.avatar && game.data ? (
          <View style={styles.stage}>
            <Avatar
              config={profile.data.avatar}
              bodyBase={base}
              puff={game.data.puffLevel}
              width={180}
              showPlatform
            />
            <Sprite size={96} />
          </View>
        ) : null}
        {profile.data && game.data ? (
          <Card>
            <Text variant="headline">
              {profile.data.displayName}　{t.home.level(profile.data.level)}
            </Text>
            <ProgressBar
              tone="exp"
              label={t.home.exp}
              value={0}
              valueText={`${profile.data.exp}`}
            />
            <ProgressBar
              tone="health"
              label={t.home.health}
              value={game.data.healthScore / 100}
              valueText={`${game.data.healthScore}`}
            />
            <Text variant="subhead" color="textMuted">
              {t.home.debt(game.data.debtPoints)}
            </Text>
          </Card>
        ) : null}
      </Placeholder>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: space.lg },
});
