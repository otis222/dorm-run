import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { ProgressRing } from '@/components/ProgressRing';
import { TASK_KIND_TONE } from '@/components/taskKind';
import { Card, Icon, Text } from '@/components/ui';
import { DEFAULT_AVATAR, type WatchTarget } from '@/domain/types';
import { useWatching } from '@/features/cheers/hooks';
import { useGameState } from '@/features/game/hooks';
import { t } from '@/i18n/zh-TW';
import { SchemeProvider } from '@/theme/scheme';
import { colors, minTouch, radius, space } from '@/theme/tokens';

const RING = 64;
const ITEM_W = 76;

/**
 * F3：動態牆上方「好友正在動」——好友正在做的還債任務（走路／跟練／爬樓梯），
 * 頭像外圈是完成百分比，點一下進圍觀頁。沒有人在動就整列不出現。
 * 我自己還有債時，最前面多一顆「我也動」（去 S11 選任務；不提點數、不催）。
 */
export function WatchingRow() {
  const watching = useWatching();
  const debt = useGameState().data?.debtPoints ?? 0;
  const items = watching.data ?? [];
  if (items.length === 0) return null;

  return (
    <Card style={styles.card}>
      <Text variant="subhead" style={styles.title} accessibilityRole="header">
        {t.watch.rowTitle}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {debt > 0 ? <JoinMe /> : null}
        {items.map((w) => (
          <WatchItem key={w.taskId} item={w} />
        ))}
      </ScrollView>
    </Card>
  );
}

function WatchItem({ item }: { item: WatchTarget }) {
  const kind = t.watch.kindShort[item.kind];
  return (
    <Pressable
      onPress={() => router.push(`/watch/${item.taskId}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={t.watch.rowA11y(item.person.displayName, kind, item.percent)}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <ProgressRing
        value={item.percent / 100}
        tone={TASK_KIND_TONE[item.kind]}
        size={RING}
        thickness={5}
      >
        <AvatarHead config={item.person.avatar ?? DEFAULT_AVATAR} size={RING - 18} />
      </ProgressRing>
      <Text variant="caption" numberOfLines={1} tight>
        {item.person.displayName}
      </Text>
      <Text variant="caption" color="textMuted" num numberOfLines={1} tight>
        {`${kind} ${t.watch.percent(item.percent)}`}
      </Text>
    </Pressable>
  );
}

/** 「我也動」：奶油色圓鈕（固定白天配色，墨色圖示在奶油色上才看得清楚） */
function JoinMe() {
  return (
    <Pressable
      onPress={() => router.push('/repay' as Href)}
      accessibilityRole="button"
      accessibilityLabel={t.watch.joinMeA11y}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <SchemeProvider scheme="day">
        <View style={styles.join}>
          <Icon name="shoe-sneaker" size={28} />
        </View>
      </SchemeProvider>
      <Text variant="caption" numberOfLines={1} tight>
        {t.watch.joinMe}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 0, gap: space.sm },
  title: { fontWeight: '600', paddingHorizontal: space.lg },
  scroll: { paddingHorizontal: space.lg, gap: space.md },
  item: { width: ITEM_W, minHeight: minTouch, alignItems: 'center', gap: 2 },
  pressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },
  join: {
    width: RING,
    height: RING,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.butter,
    borderWidth: 2,
    borderColor: colors.butterLip,
  },
});
