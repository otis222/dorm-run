import { Platform } from 'react-native';

import { mealAssets, type MealAssetName } from '@/components/avatar/assetMap';
import { normalizeAvatar } from '@/domain/avatar';
import { PROOF_CAPTION_MAX, isProofSizeOk, makeOverlay } from '@/domain/proof';
import type {
  Friend,
  InboxActivity,
  MealShare,
  MoveInvite,
  Post,
  PostBadge,
  PostComment,
  Profile,
  PublicProfile,
  ReactionKind,
} from '@/domain/types';

import { SocialError } from '../errors';
import { rankEntries } from '@/domain/social';
import { earnedPoints } from '@/domain/rules';
import { startOfTaipeiWeek, taipeiDayString } from '@/lib/time';

import { isDemoFriend } from './duo';
import type { SocialRepo } from '../types';
import {
  DEMO_AUTO_ACCEPT_MS,
  DEMO_BOARD_SCORES,
  DEMO_CLOSE_TO_ME,
  DEMO_FRIEND_RESPONSES,
  DEMO_FRIENDS,
  DEMO_PEOPLE,
  type DemoComment,
} from './seed';
import { loadDemoState, mutateDemo, type DemoPost, type DemoSocial, type DemoState } from './store';

const PAGE_SIZE = 20;

/** 模擬網路延遲，讓載入狀態在 Demo 也看得到 */
const tick = () => new Promise<void>((r) => setTimeout(r, 120));

/** 公開資料（跟 Supabase 的 PUBLIC_COLUMNS 一樣：不含身體資料） */
export const toPublic = (p: Profile): PublicProfile => ({
  id: p.id,
  handle: p.handle,
  displayName: p.displayName,
  avatar: normalizeAvatar(p.avatar),
  level: p.level,
  roastLevel: p.roastLevel,
});

export const demoPerson = (id: string): Profile | null =>
  DEMO_PEOPLE.find((p) => p.id === id) ?? null;

function signedIn(s: DemoState): DemoState {
  if (!s.session) throw new Error('尚未登入');
  return s;
}

/** 送出超過 DEMO_AUTO_ACCEPT_MS 的邀請 → 對方「接受」了（模擬朋友在另一支手機按接受） */
export function settleDemoSocial(social: DemoSocial, nowMs = Date.now()): DemoSocial {
  const ready = social.requestsOut.filter(
    (r) => nowMs - Date.parse(r.createdAt) >= DEMO_AUTO_ACCEPT_MS,
  );
  if (ready.length === 0) return social;
  const ids = new Set(ready.map((r) => r.userId));
  const since = new Date(nowMs).toISOString();
  return {
    ...social,
    requestsOut: social.requestsOut.filter((r) => !ids.has(r.userId)),
    friends: [
      ...social.friends.filter((f) => !ids.has(f.userId)),
      ...ready.map((r) => ({ userId: r.userId, isClose: false, since })),
    ],
  };
}

/** 好友看不看得到我的這則動態（摯友範圍＝我設成 ☆ 的人；私人＝只有我） */
function friendCanSee(social: DemoSocial, friendId: string, post: DemoPost): boolean {
  const f = social.friends.find((x) => x.userId === friendId);
  if (!f || social.blocked.some((b) => b.userId === friendId)) return false;
  return post.visibility === 'friends' || (post.visibility === 'close_friends' && f.isClose);
}

/**
 * 我發的動態過幾秒，看得到的好友會來圍觀、加油、留言（模擬另一支手機）。
 * 每個回應只模擬一次（記在 responded；刪掉留言不會再冒出來）。
 */
export function settleDemoResponses(s: DemoState, nowMs = Date.now()): DemoState {
  const me = s.session?.userId;
  if (!me) return s;
  let { reactions, comments, responded } = s;
  for (const post of s.posts) {
    if (post.authorId !== me) continue;
    const created = Date.parse(post.createdAt);
    DEMO_FRIEND_RESPONSES.forEach((r, i) => {
      const key = `${post.id}:${i}`;
      const friend = DEMO_FRIENDS[r.friend];
      if (nowMs - created < r.afterMs || responded.includes(key) || !friend) return;
      if (!friendCanSee(s.social, friend.id, post)) return;
      const at = new Date(created + r.afterMs).toISOString();
      responded = [...responded, key];
      if ('kind' in r) {
        reactions = [
          ...reactions,
          { postId: post.id, userId: friend.id, kind: r.kind, createdAt: at },
        ];
      } else {
        comments = [
          ...comments,
          {
            id: `demo-comment-${key}`,
            postId: post.id,
            userId: friend.id,
            body: r.comment,
            sticker: null,
            createdAt: at,
          },
        ];
      }
    });
  }
  return responded === s.responded ? s : { ...s, reactions, comments, responded };
}

/** 補上「自動接受的好友邀請」與「好友的回應」（會存回本機），回傳最新的本機資料 */
async function settled(): Promise<DemoState> {
  return mutateDemo((s) => {
    const base = signedIn(s);
    const social = settleDemoSocial(base.social);
    const next = settleDemoResponses(social === base.social ? base : { ...base, social });
    return { state: next, value: next };
  });
}

async function currentSocial(): Promise<DemoSocial> {
  return (await settled()).social;
}

const without = <T extends { userId: string }>(list: T[], id: string) =>
  list.filter((x) => x.userId !== id);

/** 我的貼文：依「這一餐」的任務狀態算徽章（跟伺服器 post_badge 一樣） */
function myBadge(s: DemoState, post: DemoPost): PostBadge | null {
  if (post.badge === 'level_up') return 'level_up';
  if (!post.mealId && !post.taskId) return null;
  const tasks = s.tasks.filter((t) =>
    post.taskId ? t.id === post.taskId : t.sourceMealId === post.mealId,
  );
  if (tasks.some((t) => t.status === 'accepted')) return 'repaying';
  if (tasks.some((t) => t.status === 'completed')) return 'repaid';
  return null;
}

/**
 * 看得到的動態（跟 posts_read RLS 一樣）：自己的全部；好友的「好友」範圍；
 * 「摯友」範圍要「發文的人把我設成摯友」才看得到（DEMO_CLOSE_TO_ME 模擬對方那一邊的設定）——
 * 我把他設成 ☆ 不算（F03：單方面設摯友不能拿到對方的摯友內容）；封鎖、非好友、私人一律看不到。
 */
export function visiblePosts(s: DemoState, social: DemoSocial): DemoPost[] {
  const me = s.session?.userId;
  const blocked = new Set(social.blocked.map((b) => b.userId));
  const friends = new Set(social.friends.map((f) => f.userId));
  return s.posts.filter((p) => {
    if (p.authorId === me) return true;
    if (!friends.has(p.authorId) || blocked.has(p.authorId)) return false;
    if (p.visibility === 'friends') return true;
    return p.visibility === 'close_friends' && DEMO_CLOSE_TO_ME.has(p.authorId);
  });
}

function toPost(s: DemoState, p: DemoPost): Post | null {
  const mine = p.authorId === s.session?.userId;
  const person = mine ? s.me : demoPerson(p.authorId);
  if (!person) return null;
  const blocked = new Set(s.social.blocked.map((b) => b.userId));
  return {
    id: p.id,
    author: toPublic(person),
    kind: p.kind,
    visibility: p.visibility,
    caption: p.caption,
    media: p.media,
    mealId: p.mealId,
    overlay: p.overlay ?? null,
    // 發文者關掉「讓好友看見膨脹與還債進度」→ 別人看不到徽章
    badge: mine ? myBadge(s, p) : person.sharePuff || p.badge === 'level_up' ? p.badge : null,
    reactions: countReactions(s, p.id),
    myReactions: s.reactions
      .filter((r) => r.postId === p.id && r.userId === s.session?.userId)
      .map((r) => r.kind),
    commentCount: s.comments.filter((c) => c.postId === p.id && !blocked.has(c.userId)).length,
    createdAt: p.createdAt,
  };
}

function countReactions(s: DemoState, postId: string): Partial<Record<ReactionKind, number>> {
  const blocked = new Set(s.social.blocked.map((b) => b.userId));
  const counts: Partial<Record<ReactionKind, number>> = {};
  for (const r of s.reactions) {
    if (r.postId === postId && !blocked.has(r.userId)) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  }
  return counts;
}

function authorOf(s: DemoState, userId: string): Profile | null {
  return userId === s.session?.userId ? s.me : demoPerson(userId);
}

function toComment(s: DemoState, c: DemoComment): PostComment | null {
  const author = authorOf(s, c.userId);
  if (!author) return null;
  return {
    id: c.id,
    postId: c.postId,
    author: toPublic(author),
    body: c.body,
    sticker: c.sticker,
    createdAt: c.createdAt,
  };
}

const toShare = (p: DemoPost): MealShare => ({
  postId: p.id,
  visibility: p.visibility,
  caption: p.caption,
});

function updateSocial(fn: (social: DemoSocial, s: DemoState) => DemoSocial): Promise<void> {
  return mutateDemo((s) => {
    const state = signedIn(s);
    return { state: { ...state, social: fn(state.social, state) }, value: undefined };
  });
}

/** Demo 好友：3 位好友＋1 個待確認邀請＋1 位找得到的陌生人（seed.ts） */
export function createDemoSocial(): SocialRepo {
  return {
    async listFriends() {
      await tick();
      const social = await currentSocial();
      const friends: Friend[] = social.friends.flatMap((f) => {
        const p = demoPerson(f.userId);
        return p ? [{ ...toPublic(p), isClose: f.isClose, since: f.since }] : [];
      });
      return friends.sort((a, b) => a.displayName.localeCompare(b.displayName, 'zh-Hant'));
    },

    async listRequests() {
      await tick();
      const social = await currentSocial();
      return [...social.requestsIn]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .flatMap((r) => {
          const p = demoPerson(r.userId);
          return p ? [{ from: toPublic(p), createdAt: r.createdAt }] : [];
        });
    },

    async listSent() {
      await tick();
      const social = await currentSocial();
      return social.requestsOut.flatMap((r) => {
        const p = demoPerson(r.userId);
        return p ? [toPublic(p)] : [];
      });
    },

    async findByHandle(handle) {
      await tick();
      const s = signedIn(await loadDemoState());
      const p = DEMO_PEOPLE.find((x) => x.handle === handle.trim().toLowerCase());
      if (!p || s.social.blocked.some((b) => b.userId === p.id)) return null;
      return toPublic(p);
    },

    async sendRequest(handle) {
      await tick();
      const key = handle.trim().toLowerCase();
      return mutateDemo((s) => {
        const state = signedIn(s);
        if (state.me?.handle === key) throw new SocialError('self');
        const p = DEMO_PEOPLE.find((x) => x.handle === key);
        if (!p) throw new SocialError('user_not_found');
        const social = state.social;
        if (social.blocked.some((b) => b.userId === p.id)) throw new SocialError('unavailable');
        if (social.friends.some((f) => f.userId === p.id)) {
          return { state, value: 'accepted' as const };
        }
        const at = new Date().toISOString();
        // 對方已經邀請我 → 直接成為好友（跟 send_friend_request 一樣）
        if (social.requestsIn.some((r) => r.userId === p.id)) {
          const next: DemoSocial = {
            ...social,
            requestsIn: without(social.requestsIn, p.id),
            friends: [...social.friends, { userId: p.id, isClose: false, since: at }],
          };
          return { state: { ...state, social: next }, value: 'accepted' as const };
        }
        const requestsOut = social.requestsOut.some((r) => r.userId === p.id)
          ? social.requestsOut
          : [...social.requestsOut, { userId: p.id, createdAt: at }];
        return {
          state: { ...state, social: { ...social, requestsOut } },
          value: 'pending' as const,
        };
      });
    },

    async acceptRequest(requester) {
      await tick();
      await updateSocial((social) => {
        if (!social.requestsIn.some((r) => r.userId === requester)) {
          throw new SocialError('no_request');
        }
        return {
          ...social,
          requestsIn: without(social.requestsIn, requester),
          friends: [
            ...without(social.friends, requester),
            { userId: requester, isClose: false, since: new Date().toISOString() },
          ],
        };
      });
    },

    async ignoreRequest(requester) {
      await tick();
      await updateSocial((social) => ({
        ...social,
        requestsIn: without(social.requestsIn, requester),
      }));
    },

    async removeFriend(other) {
      await tick();
      await updateSocial((social) => ({
        ...social,
        friends: without(social.friends, other),
        requestsIn: without(social.requestsIn, other),
        requestsOut: without(social.requestsOut, other),
      }));
    },

    async setCloseFriend(friend, close) {
      await tick();
      await updateSocial((social) => ({
        ...social,
        friends: social.friends.map((f) => (f.userId === friend ? { ...f, isClose: close } : f)),
      }));
    },

    async block(other) {
      await tick();
      await mutateDemo((s) => {
        const state = signedIn(s);
        const me = state.session?.userId;
        const social = state.social;
        const nextSocial: DemoSocial = {
          friends: without(social.friends, other),
          requestsIn: without(social.requestsIn, other),
          requestsOut: without(social.requestsOut, other),
          blocked: social.blocked.some((b) => b.userId === other)
            ? social.blocked
            : [...social.blocked, { userId: other, createdAt: new Date().toISOString() }],
        };
        const invites = state.invites.map((i) =>
          i.status === 'pending' &&
          ((i.fromId === me && i.toId === other) || (i.fromId === other && i.toId === me))
            ? { ...i, status: 'expired' as const }
            : i,
        );
        return { state: { ...state, social: nextSocial, invites }, value: undefined };
      });
    },

    async unblock(other) {
      await tick();
      await updateSocial((social) => ({ ...social, blocked: without(social.blocked, other) }));
    },

    async listBlocked() {
      await tick();
      const s = signedIn(await loadDemoState());
      return s.social.blocked.flatMap((b) => {
        const p = demoPerson(b.userId);
        return p ? [toPublic(p)] : [];
      });
    },

    async mealShare(mealId) {
      const s = signedIn(await loadDemoState());
      const me = s.session?.userId;
      const post = s.posts.find(
        (p) => p.authorId === me && p.mealId === mealId && p.kind === 'meal',
      );
      return post ? toShare(post) : null;
    },

    async shareMeal({ mealId, visibility, caption }) {
      await tick();
      return mutateDemo((s) => {
        const state = signedIn(s);
        const me = state.session?.userId ?? '';
        const existing = state.posts.find(
          (p) => p.authorId === me && p.mealId === mealId && p.kind === 'meal',
        );
        if (visibility === null) {
          const posts = existing ? state.posts.filter((p) => p.id !== existing.id) : state.posts;
          return { state: { ...state, posts }, value: null };
        }
        const text = caption?.trim().slice(0, 140) || null;
        if (existing) {
          const next = { ...existing, visibility, caption: text };
          return {
            state: { ...state, posts: state.posts.map((p) => (p.id === existing.id ? next : p)) },
            value: toShare(next),
          };
        }
        const photo = state.meals.find((m) => m.id === mealId)?.photoPath ?? null;
        const post: DemoPost = {
          id: `demo-post-${Date.now()}`,
          authorId: me,
          kind: 'meal',
          visibility,
          caption: text,
          media: photo ? { bucket: 'meal-photos', path: photo, type: 'image' } : null,
          mealId,
          badge: null,
          createdAt: new Date().toISOString(),
        };
        return { state: { ...state, posts: [post, ...state.posts] }, value: toShare(post) };
      });
    },

    async feed(cursor) {
      await tick();
      const s = await settled();
      const all = visiblePosts(s, s.social)
        .filter((p) => cursor === null || p.createdAt < cursor)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const page = all.slice(0, PAGE_SIZE);
      const last = page[page.length - 1];
      return {
        posts: page.flatMap((p) => toPost(s, p) ?? []),
        nextCursor: all.length > PAGE_SIZE && last ? last.createdAt : null,
      };
    },

    async postPhoto(post) {
      if (!post.media) return null;
      const path = post.media.path;
      if (path.startsWith('sample:')) {
        const key = `sample_${path.slice(7)}`;
        return key in mealAssets ? mealAssets[key as MealAssetName] : null;
      }
      return { uri: path };
    },

    async setReaction(postId, kind, on) {
      await tick();
      await mutateDemo((s) => {
        const state = signedIn(s);
        const me = state.session?.userId ?? '';
        const post = visiblePosts(state, state.social).find((p) => p.id === postId);
        if (!post) throw new Error('post not found');
        const author = authorOf(state, post.authorId);
        // 跟 RLS 一樣：🤨 要發文者吐槽強度 ≥ 1（也不能質疑自己）
        if (on && kind === 'sus' && (post.authorId === me || (author?.roastLevel ?? 0) < 1)) {
          throw new SocialError('roast_off');
        }
        const others = state.reactions.filter(
          (r) => !(r.postId === postId && r.userId === me && r.kind === kind),
        );
        const reactions = on
          ? [...others, { postId, userId: me, kind, createdAt: new Date().toISOString() }]
          : others;
        return { state: { ...state, reactions }, value: undefined };
      });
    },

    async listComments(postId) {
      await tick();
      const s = await settled();
      const blocked = new Set(s.social.blocked.map((b) => b.userId));
      return s.comments
        .filter((c) => c.postId === postId && !blocked.has(c.userId))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .flatMap((c) => toComment(s, c) ?? []);
    },

    async addComment(postId, body) {
      await tick();
      const text = body.trim().slice(0, 200);
      if (!text) throw new Error('empty comment');
      return mutateDemo((s) => {
        const state = signedIn(s);
        if (!visiblePosts(state, state.social).some((p) => p.id === postId)) {
          throw new Error('post not found');
        }
        const c: DemoComment = {
          id: `demo-comment-${Date.now()}`,
          postId,
          userId: state.session?.userId ?? '',
          body: text,
          sticker: null,
          createdAt: new Date().toISOString(),
        };
        const comment = toComment(state, c);
        if (!comment) throw new Error('profile missing');
        return { state: { ...state, comments: [...state.comments, c] }, value: comment };
      });
    },

    async listInvites() {
      await tick();
      const s = await settled();
      const me = s.session?.userId;
      const now = Date.now();
      return s.invites
        .filter((i) => i.toId === me && i.status === 'pending' && isDemoFriend(s, i.fromId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .flatMap((i): MoveInvite[] => {
          const from = demoPerson(i.fromId);
          if (!from) return [];
          const deadline = i.task?.deadlineAt ?? null;
          return [
            {
              id: i.id,
              from: toPublic(from),
              createdAt: i.createdAt,
              message: null,
              task: i.task
                ? {
                    kind: i.task.kind,
                    target: i.task.target,
                    repayPoints: i.task.repayPoints,
                    deadlineAt: deadline,
                  }
                : null,
              open: deadline !== null && Date.parse(deadline) > now,
            },
          ];
        });
    },

    async inboxActivity() {
      await tick();
      const s = await settled();
      const me = s.session?.userId;
      const mine = new Set(s.posts.filter((p) => p.authorId === me).map((p) => p.id));
      const blocked = new Set(s.social.blocked.map((b) => b.userId));
      const items: InboxActivity[] = [];
      for (const r of s.reactions) {
        if (!mine.has(r.postId) || r.userId === me || blocked.has(r.userId)) continue;
        const actor = demoPerson(r.userId);
        if (actor) {
          items.push({
            kind: 'reaction',
            postId: r.postId,
            actor: toPublic(actor),
            reaction: r.kind,
            body: null,
            createdAt: r.createdAt,
          });
        }
      }
      for (const c of s.comments) {
        if (!mine.has(c.postId) || c.userId === me || blocked.has(c.userId)) continue;
        const actor = demoPerson(c.userId);
        if (actor) {
          items.push({
            kind: 'comment',
            postId: c.postId,
            actor: toPublic(actor),
            reaction: null,
            body: c.body,
            createdAt: c.createdAt,
          });
        }
      }
      return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
    },

    async shareProof({ taskId, kind, media, overlay, visibility, caption }) {
      await tick();
      // 手機上的 Demo 一樣檢查 5 MB（樣本圖、網頁預覽沒有檔案系統就略過）
      if (Platform.OS !== 'web' && !media.uri.startsWith('sample:')) {
        const { File } = await import('expo-file-system');
        if (!isProofSizeOk(new File(media.uri).size ?? 0)) throw new SocialError('too_large');
      }
      return mutateDemo((s) => {
        const state = signedIn(s);
        const post: DemoPost = {
          id: `demo-post-${Date.now()}`,
          authorId: state.session?.userId ?? '',
          kind,
          visibility,
          caption: caption?.trim().slice(0, PROOF_CAPTION_MAX) || null,
          media: { bucket: 'post-media', path: media.uri, type: media.type },
          mealId: null,
          taskId,
          overlay: makeOverlay(overlay.stickers),
          badge: null,
          createdAt: new Date().toISOString(),
        };
        return { state: { ...state, posts: [post, ...state.posts] }, value: { postId: post.id } };
      });
    },

    async shareLevelUp({ visibility, caption }) {
      await tick();
      await mutateDemo((s) => {
        const state = signedIn(s);
        const post: DemoPost = {
          id: `demo-post-${Date.now()}`,
          authorId: state.session?.userId ?? '',
          kind: 'level_up',
          visibility,
          caption: caption.trim().slice(0, 140) || null,
          media: null,
          mealId: null,
          badge: 'level_up',
          createdAt: new Date().toISOString(),
        };
        return { state: { ...state, posts: [post, ...state.posts] }, value: undefined };
      });
    },

    async board(kind) {
      await tick();
      const s = await settled();
      const me = s.me;
      if (!me || !s.game) return [];
      const week = startOfTaipeiWeek(new Date());
      const weekDay = taipeiDayString(week);
      // 我的分數：還債＝本週完成的任務換算的點數（Demo 沒有流水帳，用進度換算）；步數＝本週每日步數
      const mine =
        kind === 'repay'
          ? s.tasks
              .filter(
                (t) => t.status === 'completed' && (t.completedAt ?? '') >= week.toISOString(),
              )
              .reduce((sum, t) => sum + earnedPoints(t.kind, t.progress, t.repayPoints), 0)
          : kind === 'steps'
            ? s.activity.filter((a) => a.day >= weekDay).reduce((sum, a) => sum + a.steps, 0)
            : me.joinPuffBoard && me.sharePuff
              ? s.game.puffLevel * 100
              : null;
      const people = s.social.friends.flatMap((f) => {
        const p = demoPerson(f.userId);
        return p && isDemoFriend(s, p.id) ? [p] : [];
      });
      const entries = [
        ...(mine === null ? [] : [{ profile: me, score: mine }]),
        ...people.flatMap((p) => {
          const score = DEMO_BOARD_SCORES[p.id]?.[kind] ?? (kind === 'puff' ? null : 0);
          // 膨脹榜：只列自願加入且公開膨脹狀態的人
          if (score === null || (kind === 'puff' && !(p.joinPuffBoard && p.sharePuff))) return [];
          return [{ profile: p, score }];
        }),
      ];
      return rankEntries(
        entries.map(({ profile, score }) => ({
          userId: profile.id,
          displayName: profile.displayName,
          avatar: normalizeAvatar(profile.avatar),
          level: profile.level,
          score,
        })),
      );
    },

    subscribeInbox() {
      // Demo 沒有即時推送：收件匣與鈴鐺定時重抓（好友的模擬回應是讀取時補上的）
      return () => undefined;
    },

    async deleteComment(commentId) {
      await tick();
      await mutateDemo((s) => {
        const state = signedIn(s);
        const me = state.session?.userId;
        const c = state.comments.find((x) => x.id === commentId);
        const post = c ? state.posts.find((p) => p.id === c.postId) : undefined;
        // 跟 RLS 一樣：自己的留言，或自己貼文下的留言
        if (!c || (c.userId !== me && post?.authorId !== me)) throw new Error('not allowed');
        return {
          state: { ...state, comments: state.comments.filter((x) => x.id !== commentId) },
          value: undefined,
        };
      });
    },
  };
}
