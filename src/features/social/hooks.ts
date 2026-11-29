import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { repos } from '@/data/repos';
import { SocialError } from '@/data/repos/errors';
import type { Friend, FriendRequest, PublicProfile, Relation } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { qk } from '@/lib/queryClient';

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

export function useSetCloseFriend() {
  const refresh = useRefreshSocial();
  return useMutation({
    mutationFn: ({ userId, close }: { userId: string; close: boolean }) =>
      repos.social.setCloseFriend(userId, close),
    onSettled: () => refresh(),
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
