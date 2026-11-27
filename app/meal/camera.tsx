import { goBack } from '@/lib/nav';
import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import { Button, Card, Screen, Text } from '@/components/ui';
import { useDevAddDebt } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';
import { space } from '@/theme/tokens';

/**
 * S08 拍照（M3 製作）。M2 先放占位：Demo 模式可以「假裝吃了一份雞排」走完還債流程。
 */
export default function CameraScreen() {
  const addDebt = useDevAddDebt();

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.content}>
      <View style={styles.center}>
        <Sprite size={120} mood="ok" line={t.camera.soon} />
        <Text variant="title1" align="center" accessibilityRole="header">
          {t.camera.title}
        </Text>
      </View>
      {env.demoMode ? (
        <Card tone="butter">
          <Button
            icon="food-drumstick-outline"
            label={t.camera.demoMeal}
            disabled={addDebt.isPending}
            onPress={() => addDebt.mutate(4, { onSuccess: () => router.replace('/repay' as Href) })}
          />
        </Card>
      ) : null}
      <Button kind="secondary" label={t.camera.back} onPress={() => goBack()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', gap: space.xl },
  center: { alignItems: 'center', gap: space.lg },
});
