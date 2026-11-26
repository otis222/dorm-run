import { Card, Placeholder, ProgressBar, Screen, Text } from '@/components/ui';
import { useGameState, useMyProfile } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';

/** S07 主頁（M2 T2.4 製作）。M0 先讀出 profile 與 game_state 驗證資料流。 */
export default function HomeScreen() {
  const profile = useMyProfile();
  const game = useGameState();

  return (
    <Screen>
      <Placeholder title={t.tabs.home} description={t.home.placeholder}>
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
