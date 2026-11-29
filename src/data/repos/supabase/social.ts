import type { SupabaseClient } from '@supabase/supabase-js';

import { normalizeAvatar } from '@/domain/avatar';
import type {
  AvatarConfig,
  Friend,
  FriendRequestResult,
  PublicProfile,
  RoastLevel,
} from '@/domain/types';

import { socialErrorFromMessage } from '../errors';
import type { SocialRepo } from '../types';

// ---- DB row 型別（snake_case，對應 0001_init.sql） ----
export type PublicRow = {
  id: string;
  handle: string;
  display_name: string;
  avatar: AvatarConfig | Record<string, never> | null;
  level: number;
  roast_level: number;
};

/** 別人看得到的 profile 欄位（不含隱私開關以外的任何身體資料） */
export const PUBLIC_COLUMNS = 'id, handle, display_name, avatar, level, roast_level';

export const toPublic = (r: PublicRow): PublicProfile => ({
  id: r.id,
  handle: r.handle,
  displayName: r.display_name,
  avatar: normalizeAvatar(r.avatar),
  level: r.level,
  roastLevel: Math.min(2, Math.max(0, r.roast_level)) as RoastLevel,
});

type FriendshipRow = { user_id: string; friend_id: string; is_close: boolean; created_at: string };

/** RPC 的例外（user not found…）換成 SocialError，其他照原樣丟出 */
function rethrow(error: { message: string }): never {
  throw socialErrorFromMessage(error.message) ?? error;
}

export function createSupabaseSocial(
  db: () => SupabaseClient,
  userId: () => Promise<string>,
): SocialRepo {
  /** 一次查多個人的公開資料 */
  async function profilesByIds(ids: string[]): Promise<Map<string, PublicProfile>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const { data, error } = await db()
      .from('profiles')
      .select(PUBLIC_COLUMNS)
      .in('id', unique)
      .returns<PublicRow[]>();
    if (error) throw error;
    return new Map((data ?? []).map((r) => [r.id, toPublic(r)]));
  }

  return {
    async listFriends() {
      const me = await userId();
      const { data, error } = await db()
        .from('friendships')
        .select('user_id, friend_id, is_close, created_at')
        .eq('user_id', me)
        .eq('status', 'accepted')
        .returns<FriendshipRow[]>();
      if (error) throw error;
      const rows = data ?? [];
      const people = await profilesByIds(rows.map((r) => r.friend_id));
      const friends: Friend[] = [];
      for (const r of rows) {
        const p = people.get(r.friend_id);
        if (p) friends.push({ ...p, isClose: r.is_close, since: r.created_at });
      }
      return friends.sort((a, b) => a.displayName.localeCompare(b.displayName, 'zh-Hant'));
    },

    async listRequests() {
      const me = await userId();
      const { data, error } = await db()
        .from('friendships')
        .select('user_id, friend_id, is_close, created_at')
        .eq('friend_id', me)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .returns<FriendshipRow[]>();
      if (error) throw error;
      const rows = data ?? [];
      const people = await profilesByIds(rows.map((r) => r.user_id));
      return rows.flatMap((r) => {
        const from = people.get(r.user_id);
        return from ? [{ from, createdAt: r.created_at }] : [];
      });
    },

    async listSent() {
      const me = await userId();
      const { data, error } = await db()
        .from('friendships')
        .select('user_id, friend_id, is_close, created_at')
        .eq('user_id', me)
        .eq('status', 'pending')
        .returns<FriendshipRow[]>();
      if (error) throw error;
      const people = await profilesByIds((data ?? []).map((r) => r.friend_id));
      return [...people.values()];
    },

    async findByHandle(handle) {
      const me = await userId();
      const { data, error } = await db()
        .from('profiles')
        .select(PUBLIC_COLUMNS)
        .eq('handle', handle.trim().toLowerCase())
        .maybeSingle<PublicRow>();
      if (error) throw error;
      if (!data || data.id === me) return null;
      // 我封鎖的人搜尋不到（對方封鎖我時，送邀請會被 RPC 擋下）
      const blocked = await db()
        .from('blocks')
        .select('blocked')
        .eq('blocker', me)
        .eq('blocked', data.id)
        .maybeSingle();
      if (blocked.error) throw blocked.error;
      return blocked.data ? null : toPublic(data);
    },

    async sendRequest(handle) {
      const { data, error } = await db().rpc('send_friend_request', {
        target_handle: handle.trim().toLowerCase(),
      });
      if (error) rethrow(error);
      return (data === 'accepted' ? 'accepted' : 'pending') as FriendRequestResult;
    },

    async acceptRequest(requester) {
      const { error } = await db().rpc('accept_friend_request', { requester });
      if (error) rethrow(error);
    },

    async ignoreRequest(requester) {
      const me = await userId();
      // RLS friendships_delete：被邀請的人可以刪掉送給自己的那一列
      const { error } = await db()
        .from('friendships')
        .delete()
        .eq('user_id', requester)
        .eq('friend_id', me)
        .eq('status', 'pending');
      if (error) throw error;
    },

    async removeFriend(other) {
      const { error } = await db().rpc('remove_friend', { other });
      if (error) rethrow(error);
    },

    async setCloseFriend(friend, close) {
      const { error } = await db().rpc('set_close_friend', { friend, make_close: close });
      if (error) rethrow(error);
    },

    async block(other) {
      const me = await userId();
      const { error } = await db()
        .from('blocks')
        .upsert({ blocker: me, blocked: other }, { onConflict: 'blocker,blocked' });
      if (error) throw error;
      // 封鎖同時解除好友與待確認的邀請（兩個方向）
      const removed = await db().rpc('remove_friend', { other });
      if (removed.error) rethrow(removed.error);
    },

    async unblock(other) {
      const me = await userId();
      const { error } = await db().from('blocks').delete().eq('blocker', me).eq('blocked', other);
      if (error) throw error;
    },

    async listBlocked() {
      const me = await userId();
      const { data, error } = await db()
        .from('blocks')
        .select('blocked')
        .eq('blocker', me)
        .returns<{ blocked: string }[]>();
      if (error) throw error;
      const people = await profilesByIds((data ?? []).map((r) => r.blocked));
      return [...people.values()];
    },
  };
}
