import { router, type Href } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import { CommentsSheet } from '@/components/social/CommentsSheet';
import { PostCard } from '@/components/social/PostCard';
import { Ranking } from '@/components/social/Ranking';
import { ReactionBar } from '@/components/social/ReactionBar';
import { WatchingRow } from '@/components/social/WatchingRow';
import { Buddies } from '@/components/events';
import {
  Button,
  Card,
  IconButton,
  Screen,
  Segmented,
  Text,
  type SegmentOption,
} from '@/components/ui';
import { invitableTask } from '@/domain/rules';
import type { Post } from '@/domain/types';
import { useWatching } from '@/features/cheers/hooks';
import { useActiveTasks, useGameState, useMyProfile, useNow } from '@/features/game/hooks';
import {
  useFeed,
  useFriendRequests,
  useFriends,
  useRefreshFeedOnFocus,
} from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { SchemeProvider, useAutoScheme, usePalette } from '@/theme/scheme';
import { layout, space } from '@/theme/tokens';

type SocialSegment = 'feed' | 'ranking' | 'buddies';

const SEGMENTS: readonly SegmentOption<SocialSegment>[] = [
  { value: 'feed', label: t.social.segments.feed },
  { value: 'ranking', label: t.social.segments.ranking },
  { value: 'buddies', label: t.social.segments.buddies },
];

/**
 * 好友 tab：S16 動態｜S17 排行（T4.5）｜S18 動友（M5）；右上加好友（S22）。
 * 視覺 v3：依台北時間自動日夜；三個分頁都是捲動清單，夜間用安靜版背景（Screen calm）。
 */
export default function SocialScreen() {
  return (
    <SchemeProvider scheme={useAutoScheme()}>
      <Social />
    </SchemeProvider>
  );
}

function Social() {
  const [segment, setSegment] = useState<SocialSegment>('feed');
  const requests = useFriendRequests();

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.header}>
        <Text variant="largeTitle" accessibilityRole="header" style={styles.flex}>
          {t.tabs.social}
        </Text>
        <IconButton
          icon="account-plus-outline"
          accessibilityLabel={t.social.addFriend}
          dot={(requests.data?.length ?? 0) > 0}
          onPress={() => router.push('/friends' as Href)}
        />
      </View>
      <Segmented
        options={SEGMENTS}
        value={segment}
        onChange={setSegment}
        accessibilityLabel={t.social.segmentsLabel}
      />
    </View>
  );

  if (segment === 'feed') return <Feed header={header} />;
  if (segment === 'ranking') return <Ranking header={header} />;

  return <Buddies header={header} />;
}

/** S16 動態牆：無限捲動、下拉更新、空狀態引導加好友；上方是 F3「好友正在動」圍觀列 */
function Feed({ header }: { header: ReactElement }) {
  const feed = useFeed();
  const watching = useWatching();
  const friends = useFriends();
  const me = useMyProfile().data;
  const debt = useGameState().data?.debtPoints ?? 0;
  const activeTasks = useActiveTasks().data ?? [];
  const friendIds = new Set((friends.data ?? []).map((f) => f.id));
  const posts: Post[] = feed.data?.pages.flatMap((p) => p.posts) ?? [];
  // 「N 分鐘前」每分鐘更新一次
  const now = useNow(60_000);
  const [commentsFor, setCommentsFor] = useState<Post | null>(null);
  const palette = usePalette();
  // F03：切回這個分頁／App 回到前景時重抓，好友剛發的動態不用手動下拉
  useRefreshFeedOnFocus();

  // 「還債中」貼文的「邀請」
  // - 自己的：找朋友加進我正在做的任務（任務頁直接打開選朋友）；沒有能邀的任務（只有飲食替代、
  //   都已經有人一起）但還有債 → S11 換一種還法再揪
  // - 好友的：跟 S18 動友一樣，有債 → S11 先選好他（雙人 ×1.5）；沒債 → S19 開一團（只給好友）
  function inviteFor(post: Post) {
    if (post.badge !== 'repaying') return undefined;
    if (post.author.id === me?.id) {
      // 先找「這一餐」接的任務（徽章就是照它算的），沒有再找其他進行中的任務
      const forMeal = activeTasks.filter((tk) => post.mealId && tk.sourceMealId === post.mealId);
      const myInvitable = invitableTask(forMeal, now) ?? invitableTask(activeTasks, now);
      if (myInvitable) {
        return {
          accessibilityLabel: t.feed.inviteMineA11y,
          onPress: () => router.push(`/task/${myInvitable.id}?invite=1` as Href),
        };
      }
      if (debt <= 0) return undefined;
      return {
        accessibilityLabel: t.feed.inviteMineA11y,
        onPress: () => router.push('/repay' as Href),
      };
    }
    if (!friendIds.has(post.author.id)) return undefined;
    return {
      accessibilityLabel: t.feed.inviteA11y(post.author.displayName, debt > 0),
      onPress: () => {
        if (debt > 0) router.push({ pathname: '/repay', params: { partnerId: post.author.id } });
        else router.push('/event/new' as Href);
      },
    };
  }

  return (
    <Screen scroll={false} calm contentStyle={styles.listScreen}>
      <FlatList
        // iOS：最後幾則不被浮在上面的 tab 列蓋住（切換分段後重新掛上的列表也要自己開，F01）
        contentInsetAdjustmentBehavior="automatic"
        data={posts}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => (
          <PostCard post={item} mine={item.author.id === me?.id} now={now} invite={inviteFor(item)}>
            <ReactionBar post={item} myId={me?.id} onComments={() => setCommentsFor(item)} />
          </PostCard>
        )}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            {header}
            <WatchingRow />
          </View>
        }
        ListEmptyComponent={
          feed.isPending ? (
            <ActivityIndicator color={palette.text} />
          ) : feed.isError ? (
            // F03：抓不到動態時說清楚，不要顯示成「好友們還沒發動態」
            <Card style={styles.empty} accessibilityLiveRegion="polite">
              <Sprite size={110} mood="ok" />
              <Text color="textMuted" align="center">
                {t.feed.loadFailed}
              </Text>
              <Button
                kind="secondary"
                icon="refresh"
                label={t.common.retry}
                onPress={() => void feed.refetch()}
              />
            </Card>
          ) : (
            <Card style={styles.empty}>
              <Sprite size={110} mood="cheer" />
              <Text color="textMuted" align="center">
                {(friends.data?.length ?? 0) > 0 ? t.feed.emptyHasFriends : t.feed.empty}
              </Text>
              <Button
                kind="secondary"
                icon="account-plus-outline"
                label={t.feed.addFriends}
                onPress={() => router.push('/friends' as Href)}
              />
            </Card>
          )
        }
        ListFooterComponent={
          posts.length > 0 ? (
            <Text variant="footnote" color="textMuted" align="center">
              {feed.isFetchingNextPage ? t.feed.loadingMore : feed.hasNextPage ? '' : t.feed.end}
            </Text>
          ) : undefined
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching && !feed.isFetchingNextPage}
            onRefresh={() => {
              void feed.refetch();
              void watching.refetch();
            }}
            tintColor={palette.text}
          />
        }
        contentContainerStyle={styles.list}
      />
      <CommentsSheet
        post={commentsFor}
        myId={me?.id}
        now={now}
        onClose={() => setCommentsFor(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  listScreen: { paddingHorizontal: 0, paddingVertical: 0 },
  list: { paddingHorizontal: layout.pagePadding, paddingVertical: space.lg, gap: space.lg },
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl },
});
