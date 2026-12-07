import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { repos } from '@/data/repos';
import { SocialError } from '@/data/repos/errors';
import { applyReaction, withCloseFlag } from '@/domain/social';
import type {
  AvatarConfig,
  BoardKind,
  FeedPage,
  Friend,
  FriendRequest,
  Post,
  Profile,
  ProofOverlay,
  PublicProfile,
  ReactionKind,
  Relation,
  Visibility,
} from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { qk } from '@/lib/queryClient';
import { useInboxSeen } from '@/stores/inbox';

// ---------------------------------------------------------------------------
// 好友（S22）
// ---------------------------------------------------------------------------

export function useFriends() {
  return useQuery({ queryKey: qk.friends, queryFn: () => repos.social.listFriends() });
}

export function useFriendRequests() {
  return useQuery({ queryKey: qk.friendRequests, queryFn: () => repos.social.listRequests() });
}

export function useSentRequests() {
  return useQuery({ queryKey: qk.sentRequests, queryFn: () => repos.social.listSent() });
}

export function useBlocked() {
  return useQuery({ queryKey: qk.blocked, queryFn: () => repos.social.listBlocked() });
}

/** 社交寫入後：好友、邀請、封鎖名單（之後還有動態、排行）整組重抓 */
function useRefreshSocial() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: qk.social });
}

/** 用完整 ID 找人（按下搜尋才查，不是邊打字邊查） */
export function useFindUser() {
  return useMutation({ mutationFn: (handle: string) => repos.social.findByHandle(handle) });
}

export function useSendFriendRequest() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (handle: string) => repos.social.sendRequest(handle),
    onSuccess: () => refresh(),
  });
}

export function useAcceptFriend() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (userId: string) => repos.social.acceptRequest(userId),
    onSettled: () => refresh(),
  });
}

export function useIgnoreFriend() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (userId: string) => repos.social.ignoreRequest(userId),
    onSettled: () => refresh(),
  });
}

export function useRemoveFriend() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (userId: string) => repos.social.removeFriend(userId),
    onSettled: () => refresh(),
  });
}

/**
 * ☆ 摯友：畫面先變（樂觀更新），伺服器失敗就還原成原本的 ☆ 並讓畫面顯示錯誤（F03）；
 * 不論成功失敗都重抓好友與動態牆（摯友範圍的貼文誰看得到會跟著變）。
 */
export function useSetCloseFriend() {
  const client = useQueryClient();
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: ({ userId, close }: { userId: string; close: boolean }) =>
      repos.social.setCloseFriend(userId, close),
    onMutate: async ({ userId, close }) => {
      await client.cancelQueries({ queryKey: qk.friends });
      const previous = client.getQueryData<Friend[]>(qk.friends);
      client.setQueryData<Friend[]>(qk.friends, (list) => withCloseFlag(list, userId, close));
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(qk.friends, context.previous);
    },
    // 不等重抓完：畫面上的成功／失敗提示在伺服器回覆後就出現
    onSettled: () => {
      void refresh();
    },
  });
}

export function useBlock() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (userId: string) => repos.social.block(userId),
    onSettled: () => refresh(),
  });
}

export function useUnblock() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (userId: string) => repos.social.unblock(userId),
    onSettled: () => refresh(),
  });
}

// ---------------------------------------------------------------------------
// 分享（S09）與動態牆（S16）
// ---------------------------------------------------------------------------

/** S16：無限捲動（每頁 20 則），下拉更新＝refetch */
export function useFeed() {
  return useInfiniteQuery({
    queryKey: qk.feed,
    queryFn: ({ pageParam }) => repos.social.feed(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/**
 * F03：tab 畫面不會卸載、React Native 也沒有「視窗聚焦」事件 → 好友剛發的動態要手動下拉才看得到。
 * 改成：切回這個分頁、或 App 從背景回來（而且這頁開著）時，重抓已過期（staleTime 30 秒）的
 * 動態牆與好友列表。
 */
export function useRefreshFeedOnFocus() {
  const client = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      const run = () => {
        void client.refetchQueries({ queryKey: qk.feed, type: 'active', stale: true });
        void client.refetchQueries({ queryKey: qk.friends, type: 'active', stale: true });
      };
      run();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') run();
      });
      return () => sub.remove();
    }, [client]),
  );
}

/** 貼文照片：簽名網址 1 小時有效 → 50 分鐘內沿用 */
export function usePostPhoto(post: Post) {
  return useQuery({
    queryKey: qk.postPhoto(post.id),
    queryFn: () => repos.social.postPhoto(post),
    enabled: post.media !== null,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
  });
}

export function useMealShare(mealId: string | undefined) {
  return useQuery({
    queryKey: qk.mealShare(mealId ?? ''),
    queryFn: () => repos.social.mealShare(mealId ?? ''),
    enabled: !!mealId,
  });
}

export function useShareMeal() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (input: {
      mealId: string;
      visibility: Visibility | null;
      caption: string | null;
    }) => repos.social.shareMeal(input),
    onSuccess: () => refresh(),
  });
}

// ---------------------------------------------------------------------------
// 反應與留言（S16）
// ---------------------------------------------------------------------------

/** 改快取裡的一則貼文（動態牆是分頁的 InfiniteData） */
function useUpdateCachedPost() {
  const client = useQueryClient();
  return (postId: string, update: (p: Post) => Post) =>
    client.setQueryData<InfiniteData<FeedPage>>(qk.feed, (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((pg) => ({
              ...pg,
              posts: pg.posts.map((p) => (p.id === postId ? update(p) : p)),
            })),
          }
        : data,
    );
}

/** 按／收回反應：畫面先變（樂觀更新），伺服器失敗就重抓還原 */
export function useSetReaction() {
  const client = useQueryClient();
  const updatePost = useUpdateCachedPost();
  return useMutation({
    mutationFn: ({ postId, kind, on }: { postId: string; kind: ReactionKind; on: boolean }) =>
      repos.social.setReaction(postId, kind, on),
    onMutate: async ({ postId, kind, on }) => {
      await client.cancelQueries({ queryKey: qk.feed });
      updatePost(postId, (p) => applyReaction(p, kind, on));
    },
    onError: () => client.invalidateQueries({ queryKey: qk.feed }),
  });
}

export function useComments(postId: string | null) {
  return useQuery({
    queryKey: qk.comments(postId ?? ''),
    queryFn: () => repos.social.listComments(postId ?? ''),
    enabled: !!postId,
  });
}

export function useAddComment() {
  const client = useQueryClient();
  const updatePost = useUpdateCachedPost();
  return useMutation({
    mutationFn: ({ postId, body }: { postId: string; body: string }) =>
      repos.social.addComment(postId, body),
    onSuccess: async (comment) => {
      updatePost(comment.postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
      await client.invalidateQueries({ queryKey: qk.comments(comment.postId) });
    },
  });
}

export function useDeleteComment() {
  const client = useQueryClient();
  const updatePost = useUpdateCachedPost();
  return useMutation({
    mutationFn: ({ commentId }: { commentId: string; postId: string }) =>
      repos.social.deleteComment(commentId),
    onSuccess: async (_r, { postId }) => {
      updatePost(postId, (p) => ({ ...p, commentCount: Math.max(0, p.commentCount - 1) }));
      await client.invalidateQueries({ queryKey: qk.comments(postId) });
    },
  });
}

// ---------------------------------------------------------------------------
// 收件匣（S23）
// ---------------------------------------------------------------------------

/** 一起動的邀請：15 秒重抓一次（Supabase 另外有 Realtime 即時通知） */
export function useInvites() {
  return useQuery({
    queryKey: qk.invites,
    queryFn: () => repos.social.listInvites(),
    refetchInterval: 15_000,
  });
}

export function useInboxActivity() {
  return useQuery({
    queryKey: qk.inbox,
    queryFn: () => repos.social.inboxActivity(),
    refetchInterval: 30_000,
  });
}

/** 主頁鈴鐺的小圓點：有沒回覆的邀請，或上次打開收件匣之後的新互動 */
export function useInboxUnread(): boolean {
  const invites = useInvites();
  const activity = useInboxActivity();
  const seenAt = useInboxSeen((s) => s.seenAt);
  if ((invites.data?.length ?? 0) > 0) return true;
  return (activity.data ?? []).some((a) => seenAt === null || a.createdAt > seenAt);
}

/** 收件匣有新東西（Realtime）→ 重抓邀請、互動、動態牆 */
export function useInboxRealtime() {
  const client = useQueryClient();
  useEffect(
    () =>
      repos.social.subscribeInbox(() => {
        void client.invalidateQueries({ queryKey: qk.invites });
        void client.invalidateQueries({ queryKey: qk.inbox });
        void client.invalidateQueries({ queryKey: qk.feed });
      }),
    [client],
  );
}

/** S21 社交與隱私：吐槽強度、讓好友看見膨脹與還債進度、加入膨脹榜（只改 App 能寫的欄位） */
export function useUpdatePrivacy() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (
      patch: Partial<Pick<Profile, 'roastLevel' | 'sharePuff' | 'joinPuffBoard'>>,
    ) => {
      const me = await repos.profile.getMe();
      if (!me) throw new Error('尚未登入');
      return repos.profile.upsertMe({ handle: me.handle, displayName: me.displayName, ...patch });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: qk.profile });
      await client.invalidateQueries({ queryKey: qk.social });
    },
  });
}

/** S13 上傳證明（照片或 5 秒影片＋遮臉頭貼）→ 動態牆重抓 */
export function useShareProof() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (input: {
      taskId: string;
      kind: 'repay_proof' | 'duo_photo';
      media: { uri: string; type: 'image' | 'video' };
      overlay: ProofOverlay;
      visibility: Visibility;
      caption: string | null;
    }) => repos.social.shareProof(input),
    onSuccess: () => refresh(),
  });
}

/** S14 升級：分享成動態 */
export function useShareLevelUp() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: (input: { level: number; visibility: Visibility; caption: string }) =>
      repos.social.shareLevelUp(input),
    onSuccess: () => refresh(),
  });
}

/** 換角色（v3 整隻公仔）：只改 profiles.avatar */
export function useSaveAvatar() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (avatar: AvatarConfig) => {
      const me = await repos.profile.getMe();
      if (!me) throw new Error('尚未登入');
      return repos.profile.upsertMe({ handle: me.handle, displayName: me.displayName, avatar });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: qk.profile });
      await client.invalidateQueries({ queryKey: qk.social });
    },
  });
}

/** S17 本週排行 */
export function useBoard(kind: BoardKind) {
  return useQuery({ queryKey: qk.board(kind), queryFn: () => repos.social.board(kind) });
}

/** 搜尋結果該顯示哪個按鈕：已是好友／已送出／對方邀請你／加好友 */
export function relationTo(
  person: PublicProfile,
  myId: string | undefined,
  lists: { friends?: Friend[]; requests?: FriendRequest[]; sent?: PublicProfile[] },
): Relation {
  if (person.id === myId) return 'self';
  if (lists.friends?.some((f) => f.id === person.id)) return 'friend';
  if (lists.requests?.some((r) => r.from.id === person.id)) return 'received';
  if (lists.sent?.some((p) => p.id === person.id)) return 'sent';
  return 'none';
}

/** 社交錯誤 → 友善文案 */
export function socialErrorMessage(error: unknown): string {
  if (error instanceof SocialError) return t.friends.errors[error.code];
  return t.common.genericError;
}
