import type { SupabaseClient } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';

import { normalizeAvatar } from '@/domain/avatar';
import { PROOF_CAPTION_MAX, isProofSizeOk, makeOverlay, parseOverlay } from '@/domain/proof';
import type {
  AvatarConfig,
  BoardEntry,
  Friend,
  FriendRequestResult,
  InboxActivity,
  MealShare,
  MoveInvite,
  Post,
  PostBadge,
  PostKind,
  PostComment,
  PostMedia,
  ProofOverlay,
  PublicProfile,
  ReactionKind,
  RoastLevel,
  TaskKind,
  TaskTarget,
  Visibility,
} from '@/domain/types';

import { SocialError, socialErrorFromMessage } from '../errors';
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

/** public.feed_page 的一列（0004_feed.sql） */
type FeedRow = {
  id: string;
  user_id: string;
  kind: PostKind;
  visibility: Visibility;
  caption: string | null;
  media_bucket: PostMedia['bucket'] | null;
  media_path: string | null;
  media_type: PostMedia['type'] | null;
  meal_id: string | null;
  created_at: string;
  author_handle: string;
  author_name: string;
  author_avatar: AvatarConfig | Record<string, never> | null;
  author_level: number;
  author_roast: number;
  badge: PostBadge | null;
  reactions: Partial<Record<ReactionKind, number>> | null;
  my_reactions: ReactionKind[] | null;
  comment_count: number;
};

export const FEED_PAGE_SIZE = 20;
const SIGNED_URL_SECONDS = 60 * 60;

const toPost = (r: FeedRow): Post => ({
  id: r.id,
  author: toPublic({
    id: r.user_id,
    handle: r.author_handle,
    display_name: r.author_name,
    avatar: r.author_avatar,
    level: r.author_level,
    roast_level: r.author_roast,
  }),
  kind: r.kind,
  visibility: r.visibility,
  caption: r.caption,
  media:
    r.media_bucket && r.media_path
      ? { bucket: r.media_bucket, path: r.media_path, type: r.media_type ?? 'image' }
      : null,
  mealId: r.meal_id,
  overlay: null,
  badge: r.badge,
  reactions: r.reactions ?? {},
  myReactions: r.my_reactions ?? [],
  commentCount: r.comment_count,
  createdAt: r.created_at,
});

type MealPostRow = { id: string; visibility: Visibility; caption: string | null };

type CommentRow = {
  id: string;
  post_id: string;
  user_id: string;
  body: string | null;
  sticker: string | null;
  created_at: string;
};
const COMMENT_COLUMNS = 'id, post_id, user_id, body, sticker, created_at';

/** public.my_invites 的一列（0005_duo_inbox.sql） */
type InviteRow = {
  id: string;
  created_at: string;
  message: string | null;
  from_id: string;
  from_handle: string;
  from_name: string;
  from_avatar: AvatarConfig | Record<string, never> | null;
  from_level: number;
  from_roast: number;
  task_kind: TaskKind | null;
  task_target: TaskTarget | null;
  task_points: number | null;
  task_deadline: string | null;
  task_open: boolean;
};

/** public.inbox_activity 的一列 */
type ActivityRow = {
  kind: 'reaction' | 'comment';
  post_id: string;
  created_at: string;
  reaction: ReactionKind | null;
  body: string | null;
  actor_id: string;
  actor_handle: string;
  actor_name: string;
  actor_avatar: AvatarConfig | Record<string, never> | null;
  actor_level: number;
  actor_roast: number;
};

/** public.weekly_board 的一列（0001_init.sql）；bigint 可能回字串 */
type BoardRow = {
  user_id: string;
  display_name: string;
  avatar: AvatarConfig | Record<string, never> | null;
  level: number;
  score: number | string;
  rank: number | string;
};

/** Postgres：重複按（主鍵衝突）／RLS 擋下 */
const UNIQUE_VIOLATION = '23505';
const RLS_VIOLATION = '42501';

/** RPC 的例外（user not found…）換成 SocialError，其他照原樣丟出 */
function rethrow(error: { message: string }): never {
  throw socialErrorFromMessage(error.message) ?? error;
}

/** 一次查多個人的公開資料（雷達、動友也用） */
export async function publicProfilesByIds(
  db: () => SupabaseClient,
  ids: string[],
): Promise<Map<string, PublicProfile>> {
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

export function createSupabaseSocial(
  db: () => SupabaseClient,
  userId: () => Promise<string>,
): SocialRepo {
  const profilesByIds = (ids: string[]) => publicProfilesByIds(db, ids);

  /** 證明貼文的遮臉貼紙（feed_page 沒帶 overlay，另外查；posts 的 RLS 一樣只放行看得到的貼文） */
  async function overlaysOf(rows: FeedRow[]): Promise<Map<string, ProofOverlay>> {
    const ids = rows
      .filter((r) => r.kind === 'repay_proof' || r.kind === 'duo_photo')
      .map((r) => r.id);
    if (ids.length === 0) return new Map();
    const { data, error } = await db()
      .from('posts')
      .select('id, overlay')
      .in('id', ids)
      .returns<{ id: string; overlay: unknown }[]>();
    if (error) throw error;
    return new Map(
      (data ?? []).flatMap((r) => {
        const overlay = parseOverlay(r.overlay);
        return overlay ? [[r.id, overlay] as const] : [];
      }),
    );
  }

  async function mealShareOf(mealId: string): Promise<MealShare | null> {
    const me = await userId();
    const { data, error } = await db()
      .from('posts')
      .select('id, visibility, caption')
      .eq('user_id', me)
      .eq('meal_id', mealId)
      .eq('kind', 'meal')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<MealPostRow>();
    if (error) throw error;
    return data ? { postId: data.id, visibility: data.visibility, caption: data.caption } : null;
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
      // 走伺服器 RPC：排除自己與雙向封鎖（被封鎖者也搜不到對方，不暴露封鎖狀態）
      const { data, error } = await db().rpc('find_user_by_handle', {
        target_handle: handle.trim().toLowerCase(),
      });
      if (error) throw error;
      const rows = (data ?? []) as PublicRow[];
      const row = rows[0];
      return row ? toPublic(row) : null;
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

    mealShare: mealShareOf,

    async shareMeal({ mealId, visibility, caption }) {
      const me = await userId();
      const existing = await mealShareOf(mealId);
      if (visibility === null) {
        if (existing) {
          const { error } = await db().from('posts').delete().eq('id', existing.postId);
          if (error) throw error;
        }
        return null;
      }
      const fields = { visibility, caption: caption?.trim().slice(0, 140) || null };
      if (existing) {
        const { data, error } = await db()
          .from('posts')
          .update(fields)
          .eq('id', existing.postId)
          .select('id, visibility, caption')
          .single<MealPostRow>();
        if (error) throw error;
        return { postId: data.id, visibility: data.visibility, caption: data.caption };
      }
      // 照片直接引用餐點照片（meal-photos/{userId}/{mealId}.jpg）：看得到這則動態的人才讀得到
      const meal = await db()
        .from('meals')
        .select('photo_path')
        .eq('id', mealId)
        .maybeSingle<{ photo_path: string | null }>();
      if (meal.error) throw meal.error;
      const photo = meal.data?.photo_path ?? null;
      const { data, error } = await db()
        .from('posts')
        .insert({
          user_id: me,
          kind: 'meal',
          meal_id: mealId,
          ...fields,
          media_bucket: photo ? 'meal-photos' : null,
          media_path: photo,
          media_type: photo ? 'image' : null,
        })
        .select('id, visibility, caption')
        .single<MealPostRow>();
      if (error) throw error;
      return { postId: data.id, visibility: data.visibility, caption: data.caption };
    },

    async feed(cursor) {
      const { data, error } = await db().rpc('feed_page', {
        before: cursor,
        page_size: FEED_PAGE_SIZE,
      });
      if (error) throw error;
      const rows = (data ?? []) as FeedRow[];
      const last = rows[rows.length - 1];
      const overlays = await overlaysOf(rows);
      return {
        posts: rows.map((r) => ({ ...toPost(r), overlay: overlays.get(r.id) ?? null })),
        nextCursor: rows.length === FEED_PAGE_SIZE && last ? last.created_at : null,
      };
    },

    async postPhoto(post) {
      if (!post.media) return null;
      const { data, error } = await db()
        .storage.from(post.media.bucket)
        .createSignedUrl(post.media.path, SIGNED_URL_SECONDS);
      if (error) throw error;
      return { uri: data.signedUrl };
    },

    async setReaction(postId, kind, on) {
      const me = await userId();
      if (!on) {
        const { error } = await db()
          .from('post_reactions')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', me)
          .eq('kind', kind);
        if (error) throw error;
        return;
      }
      const { error } = await db()
        .from('post_reactions')
        .insert({ post_id: postId, user_id: me, kind });
      if (!error || error.code === UNIQUE_VIOLATION) return;
      // RLS：🤨 需要發文者吐槽強度 ≥ 1
      if (kind === 'sus' && error.code === RLS_VIOLATION) throw new SocialError('roast_off');
      throw error;
    },

    async listComments(postId) {
      const { data, error } = await db()
        .from('post_comments')
        .select(COMMENT_COLUMNS)
        .eq('post_id', postId)
        .order('created_at', { ascending: true })
        .limit(200)
        .returns<CommentRow[]>();
      if (error) throw error;
      const rows = data ?? [];
      const people = await profilesByIds(rows.map((r) => r.user_id));
      return rows.flatMap((r) => {
        const author = people.get(r.user_id);
        return author ? [toComment(r, author)] : [];
      });
    },

    async addComment(postId, body) {
      const me = await userId();
      const text = body.trim().slice(0, 200);
      if (!text) throw new Error('empty comment');
      const { data, error } = await db()
        .from('post_comments')
        .insert({ post_id: postId, user_id: me, body: text })
        .select(COMMENT_COLUMNS)
        .single<CommentRow>();
      if (error) throw error;
      const author = (await profilesByIds([me])).get(me);
      if (!author) throw new Error('profile missing');
      return toComment(data, author);
    },

    async listInvites() {
      const { data, error } = await db().rpc('my_invites');
      if (error) throw error;
      return ((data ?? []) as InviteRow[]).map((r): MoveInvite => ({
        id: r.id,
        from: toPublic({
          id: r.from_id,
          handle: r.from_handle,
          display_name: r.from_name,
          avatar: r.from_avatar,
          level: r.from_level,
          roast_level: r.from_roast,
        }),
        createdAt: r.created_at,
        message: r.message,
        task:
          r.task_kind && r.task_target && r.task_points !== null
            ? {
                kind: r.task_kind,
                target: r.task_target,
                repayPoints: r.task_points,
                deadlineAt: r.task_deadline,
              }
            : null,
        open: r.task_open,
      }));
    },

    async inboxActivity() {
      const { data, error } = await db().rpc('inbox_activity', { lim: 30 });
      if (error) throw error;
      return ((data ?? []) as ActivityRow[]).map((r): InboxActivity => ({
        kind: r.kind,
        postId: r.post_id,
        actor: toPublic({
          id: r.actor_id,
          handle: r.actor_handle,
          display_name: r.actor_name,
          avatar: r.actor_avatar,
          level: r.actor_level,
          roast_level: r.actor_roast,
        }),
        reaction: r.reaction,
        body: r.body,
        createdAt: r.created_at,
      }));
    },

    async shareProof({ taskId, kind, media, overlay, visibility, caption }) {
      const me = await userId();
      const { File } = await import('expo-file-system');
      const file = new File(media.uri);
      if (!isProofSizeOk(file.size ?? 0)) throw new SocialError('too_large');
      const ext = media.type === 'image' ? 'jpg' : /\.mov$/i.test(media.uri) ? 'mov' : 'mp4';
      const contentType =
        media.type === 'image' ? 'image/jpeg' : ext === 'mov' ? 'video/quicktime' : 'video/mp4';
      const path = `${me}/${Crypto.randomUUID()}.${ext}`;
      const upload = await db()
        .storage.from('post-media')
        .upload(path, await file.arrayBuffer(), { contentType, upsert: false });
      if (upload.error) throw upload.error;
      const { data, error } = await db()
        .from('posts')
        .insert({
          user_id: me,
          kind,
          visibility,
          caption: caption?.trim().slice(0, PROOF_CAPTION_MAX) || null,
          media_bucket: 'post-media',
          media_path: path,
          media_type: media.type,
          overlay: makeOverlay(overlay.stickers),
          task_id: taskId,
        })
        .select('id')
        .single<{ id: string }>();
      if (error) {
        // 貼文沒建成功：把剛上傳的檔案刪掉，不留看不到的孤兒檔
        await db().storage.from('post-media').remove([path]);
        throw error;
      }
      return { postId: data.id };
    },

    async shareLevelUp({ visibility, caption }) {
      const me = await userId();
      const { error } = await db()
        .from('posts')
        .insert({
          user_id: me,
          kind: 'level_up',
          visibility,
          caption: caption.trim().slice(0, 140) || null,
          badge: 'level_up',
        });
      if (error) throw error;
    },

    async board(kind) {
      const { data, error } = await db().rpc('weekly_board', { board: kind });
      if (error) throw error;
      return ((data ?? []) as BoardRow[]).map((r): BoardEntry => ({
        userId: r.user_id,
        displayName: r.display_name,
        avatar: normalizeAvatar(r.avatar),
        level: r.level,
        score: Number(r.score),
        rank: Number(r.rank),
      }));
    },

    subscribeInbox(onChange) {
      // Realtime（RLS 照常套用）：送給我的邀請、別人按的反應與留言（看得到的貼文才會收到；畫面再過濾）
      const channel = db()
        .channel(`inbox-${Date.now()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'invites' }, () =>
          onChange(),
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'post_reactions' },
          () => onChange(),
        )
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments' }, () =>
          onChange(),
        )
        .subscribe();
      return () => {
        void db().removeChannel(channel);
      };
    },

    async deleteComment(commentId) {
      // RLS：自己的留言，或自己貼文下的留言
      const { error } = await db().from('post_comments').delete().eq('id', commentId);
      if (error) throw error;
    },
  };
}

const toComment = (r: CommentRow, author: PublicProfile): PostComment => ({
  id: r.id,
  postId: r.post_id,
  author,
  body: r.body,
  sticker: r.sticker,
  createdAt: r.created_at,
});
