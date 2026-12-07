import { router, type Href } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AvatarHead, Sprite } from '@/components/avatar';
import {
  Button,
  Card,
  CardDivider,
  Glass,
  Screen,
  Segmented,
  Text,
  type SegmentOption,
} from '@/components/ui';
import { puffFromScore } from '@/domain/social';
import type { BoardEntry, BoardKind } from '@/domain/types';
import { useMyProfile } from '@/features/game/hooks';
import { useBoard } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { formatNumber } from '@/lib/time';
import { usePalette } from '@/theme/scheme';
import { layout, radius, space } from '@/theme/tokens';

import { Podium } from './Podium';

const KINDS: readonly SegmentOption<BoardKind>[] = [
  { value: 'repay', label: t.board.kinds.repay },
  { value: 'steps', label: t.board.kinds.steps },
  { value: 'puff', label: t.board.kinds.puff },
];

/** 分數的顯示：點數／步數／膨脹度（膨脹榜不顯示債的點數） */
export function scoreLabel(kind: BoardKind, score: number): string {
  if (kind === 'repay') return t.board.score.repay(score);
  if (kind === 'steps') return t.board.score.steps(formatNumber(score));
  return t.board.score.puff(puffFromScore(score));
}

/**
 * S17 排行榜：還債王（預設）｜步數｜膨脹榜（自願參加）；頒獎台＋清單；底部固定「我的名次」。
 * 每週一 00:00（台北）重置（weekly_board）。
 */
export function Ranking({ header }: { header: ReactElement }) {
  const [kind, setKind] = useState<BoardKind>('repay');
  const board = useBoard(kind);
  const myId = useMyProfile().data?.id;
  const rows = board.data ?? [];
  const label = (score: number) => scoreLabel(kind, score);
  const mine = rows.find((r) => r.userId === myId) ?? null;
  const top = rows.slice(0, 3);
  const rest = rows.slice(3);
  const alone = !board.isPending && rows.filter((r) => r.userId !== myId).length === 0;
  const palette = usePalette();
  const myText = mine
    ? t.board.myRank(mine.rank, label(mine.score))
    : kind === 'puff'
      ? t.board.notJoined
      : '';

  return (
    // 底部也留安全區（F01）：iOS 原生 tab 列浮在畫面上，不留的話「我的名次」會被蓋住；
    // Android 的內容本來就在 tab 列上方，底部算出來是 0
    <Screen scroll={false} calm edges={['top', 'bottom']} contentStyle={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={board.isRefetching}
            onRefresh={() => void board.refetch()}
            tintColor={palette.text}
          />
        }
      >
        {header}
        <Segmented
          options={KINDS}
          value={kind}
          onChange={setKind}
          accessibilityLabel={t.board.label}
        />
        <Text variant="footnote" color="textMuted">
          {t.board.note[kind]}
        </Text>

        {board.isPending ? (
          <ActivityIndicator color={palette.text} />
        ) : alone ? (
          <Card style={styles.alone}>
            <Sprite size={100} mood="cheer" line={t.board.alone} />
            <Button
              kind="secondary"
              icon="account-plus-outline"
              label={t.board.addFriends}
              onPress={() => router.push('/friends' as Href)}
            />
          </Card>
        ) : (
          <>
            {top.length > 0 ? <Podium top={top} myId={myId} scoreLabel={label} /> : null}
            {rest.length > 0 ? (
              <Card>
                {rest.map((r, i) => (
                  <View key={r.userId} style={styles.item}>
                    {i > 0 ? <CardDivider /> : null}
                    <BoardRow entry={r} mine={r.userId === myId} label={label(r.score)} />
                  </View>
                ))}
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>

      {myText ? (
        <View style={styles.myBarWrap}>
          <Glass floating rounded={radius.pill} style={styles.myBar}>
            <Text variant="headline" align="center" accessibilityLiveRegion="polite">
              {myText}
            </Text>
          </Glass>
        </View>
      ) : null}
    </Screen>
  );
}

function BoardRow({ entry, mine, label }: { entry: BoardEntry; mine: boolean; label: string }) {
  const palette = usePalette();
  return (
    <View
      style={[styles.row, mine && [styles.rowMine, { backgroundColor: palette.butterSoft }]]}
      accessible
      accessibilityLabel={t.board.a11y(entry.rank, entry.displayName, label)}
    >
      <Text variant="headline" num="black" style={styles.rank}>
        {entry.rank}
      </Text>
      {entry.avatar ? <AvatarHead config={entry.avatar} size={36} /> : null}
      <Text variant="body" numberOfLines={1} style={styles.flex}>
        {mine ? t.board.me : entry.displayName}
      </Text>
      <Text variant="subhead" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  content: { paddingHorizontal: layout.pagePadding, paddingVertical: space.lg, gap: space.lg },
  alone: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  item: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  rowMine: { borderRadius: radius.md, paddingHorizontal: space.xs },
  rank: { width: 28, textAlign: 'center' },
  myBarWrap: { paddingHorizontal: layout.pagePadding, paddingBottom: space.md },
  myBar: { paddingHorizontal: space.xl, paddingVertical: space.md },
});
