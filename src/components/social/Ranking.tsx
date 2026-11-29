import { router, type Href } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AvatarHead, Sprite } from '@/components/avatar';
import {
  Button,
  Card,
  CardDivider,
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
import { colors, layout, radius, space, stroke } from '@/theme/tokens';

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

  return (
    <Screen scroll={false} contentStyle={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={board.isRefetching}
            onRefresh={() => void board.refetch()}
            tintColor={colors.ink}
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
          <ActivityIndicator color={colors.ink} />
        ) : alone ? (
          <View style={styles.alone}>
            <Sprite size={100} mood="cheer" line={t.board.alone} />
            <Button
              kind="secondary"
              icon="account-plus-outline"
              label={t.board.addFriends}
              onPress={() => router.push('/friends' as Href)}
            />
          </View>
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

      <View style={styles.myBar} accessibilityLiveRegion="polite">
        <Text variant="headline" align="center">
          {mine
            ? t.board.myRank(mine.rank, label(mine.score))
            : kind === 'puff'
              ? t.board.notJoined
              : ''}
        </Text>
      </View>
    </Screen>
  );
}

function BoardRow({ entry, mine, label }: { entry: BoardEntry; mine: boolean; label: string }) {
  return (
    <View
      style={[styles.row, mine && styles.rowMine]}
      accessible
      accessibilityLabel={t.board.a11y(entry.rank, entry.displayName, label)}
    >
      <Text variant="headline" style={styles.rank}>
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
  rowMine: { backgroundColor: colors.butterSoft, borderRadius: radius.md },
  rank: { width: 28, textAlign: 'center' },
  myBar: {
    paddingHorizontal: layout.pagePadding,
    paddingVertical: space.md,
    borderTopWidth: stroke,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
});
