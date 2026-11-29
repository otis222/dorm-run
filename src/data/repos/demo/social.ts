import { mealAssets, type MealAssetName } from '@/components/avatar/assetMap';
import { normalizeAvatar } from '@/domain/avatar';
import type { Friend, MealShare, Post, PostBadge, Profile, PublicProfile } from '@/domain/types';

import { SocialError } from '../errors';
import type { SocialRepo } from '../types';
import { DEMO_AUTO_ACCEPT_MS, DEMO_PEOPLE } from './seed';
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

/** 先補上自動接受的邀請（會存回本機），再回傳最新的好友關係 */
async function currentSocial(): Promise<DemoSocial> {
  return mutateDemo((s) => {
    const social = settleDemoSocial(signedIn(s).social);
    return { state: social === s.social ? s : { ...s, social }, value: social };
  });
}

const without = <T extends { userId: string }>(list: T[], id: string) =>
  list.filter((x) => x.userId !== id);

/** 我的貼文：依「這一餐」的任務狀態算徽章（跟伺服器 post_badge 一樣） */
function myBadge(s: DemoState, post: DemoPost): PostBadge | null {
  if (post.badge === 'level_up') return 'level_up';
  if (!post.mealId) return null;
  const tasks = s.tasks.filter((t) => t.sourceMealId === post.mealId);
  if (tasks.some((t) => t.status === 'accepted')) return 'repaying';
  if (tasks.some((t) => t.status === 'completed')) return 'repaid';
  return null;
}

/**
 * 看得到的動態：自己的全部；好友的「好友」範圍；「摯友」範圍只有我也把他設成 ☆ 時看得到
 * （Demo 沒有對方那一邊的設定，用我的設定代替）；封鎖、非好友、私人一律看不到。
 */
function visiblePosts(s: DemoState, social: DemoSocial): DemoPost[] {
  const me = s.session?.userId;
  const blocked = new Set(social.blocked.map((b) => b.userId));
  const friends = new Map(social.friends.map((f) => [f.userId, f]));
  return s.posts.filter((p) => {
    if (p.authorId === me) return true;
    const f = friends.get(p.authorId);
    if (!f || blocked.has(p.authorId)) return false;
    if (p.visibility === 'friends') return true;
    return p.visibility === 'close_friends' && f.isClose;
  });
}

function toPost(s: DemoState, p: DemoPost): Post | null {
  const mine = p.authorId === s.session?.userId;
  const person = mine ? s.me : demoPerson(p.authorId);
  if (!person) return null;
  return {
    id: p.id,
    author: toPublic(person),
    kind: p.kind,
    visibility: p.visibility,
    caption: p.caption,
    media: p.media,
    mealId: p.mealId,
    // 發文者關掉「讓好友看見膨脹狀態」→ 別人看不到徽章
    badge: mine ? myBadge(s, p) : person.sharePuff || p.badge === 'level_up' ? p.badge : null,
    reactions: {},
    myReactions: [],
    commentCount: 0,
    createdAt: p.createdAt,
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
      await updateSocial((social) => ({
        friends: without(social.friends, other),
        requestsIn: without(social.requestsIn, other),
        requestsOut: without(social.requestsOut, other),
        blocked: social.blocked.some((b) => b.userId === other)
          ? social.blocked
          : [...social.blocked, { userId: other, createdAt: new Date().toISOString() }],
      }));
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
      const social = await currentSocial();
      const s = await loadDemoState();
      const all = visiblePosts(s, social)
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
      if (!post.media || post.media.type !== 'image') return null;
      const path = post.media.path;
      if (path.startsWith('sample:')) {
        const key = `sample_${path.slice(7)}`;
        return key in mealAssets ? mealAssets[key as MealAssetName] : null;
      }
      return { uri: path };
    },
  };
}
