import AsyncStorage from '@react-native-async-storage/async-storage';

import { defaultStickers, makeOverlay } from '@/domain/proof';
import { DEFAULT_AVATAR } from '@/domain/types';

import { SocialError } from '../errors';
import { createDemoRepos } from './index';
import {
  DEMO_AUTO_ACCEPT_MS,
  DEMO_FRIENDS,
  DEMO_OTHERS,
  DEMO_USER_ID,
  initialDemoSocial,
} from './seed';
import { settleDemoResponses, settleDemoSocial } from './social';
import { emptyDemoState, updateDemoState, type DemoPost } from './store';

// AsyncStorage 的 mock 在 jest.setup.js

describe('demo social', () => {
  const repos = createDemoRepos();
  const pudding = DEMO_OTHERS[0];
  const kai = DEMO_OTHERS[1];
  const star = DEMO_FRIENDS[0];

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  it('seeds three friends (one close) and one incoming request', async () => {
    const friends = await repos.social.listFriends();
    expect(friends.map((f) => f.handle).sort()).toEqual(DEMO_FRIENDS.map((f) => f.handle).sort());
    expect(friends.find((f) => f.id === star?.id)?.isClose).toBe(true);
    const requests = await repos.social.listRequests();
    expect(requests.map((r) => r.from.id)).toEqual([pudding?.id]);
  });

  it('public profiles never carry body or privacy data', async () => {
    const [friend] = await repos.social.listFriends();
    expect(Object.keys(friend ?? {}).sort()).toEqual(
      ['avatar', 'displayName', 'handle', 'id', 'isClose', 'level', 'roastLevel', 'since'].sort(),
    );
  });

  it('finds people only by the full handle', async () => {
    expect(await repos.social.findByHandle('kai')).toBeNull();
    expect((await repos.social.findByHandle(' KAI_WALKS '))?.id).toBe(kai?.id);
  });

  it('accepts and ignores incoming requests', async () => {
    await repos.social.acceptRequest(pudding?.id ?? '');
    expect((await repos.social.listFriends()).some((f) => f.id === pudding?.id)).toBe(true);
    expect(await repos.social.listRequests()).toEqual([]);
    await expect(repos.social.acceptRequest(pudding?.id ?? '')).rejects.toBeInstanceOf(SocialError);
  });

  it('sending to someone who already asked me makes us friends right away', async () => {
    expect(await repos.social.sendRequest(pudding?.handle ?? '')).toBe('accepted');
    expect(await repos.social.listRequests()).toEqual([]);
  });

  it('a sent request waits, then the demo friend accepts', async () => {
    expect(await repos.social.sendRequest('kai_walks')).toBe('pending');
    expect((await repos.social.listSent()).map((p) => p.id)).toEqual([kai?.id]);
    const social = initialDemoSocial();
    const sentAt = Date.parse('2026-11-29T00:00:00.000Z');
    const next = settleDemoSocial(
      {
        ...social,
        requestsOut: [{ userId: kai?.id ?? '', createdAt: new Date(sentAt).toISOString() }],
      },
      sentAt + DEMO_AUTO_ACCEPT_MS,
    );
    expect(next.requestsOut).toEqual([]);
    expect(next.friends.some((f) => f.userId === kai?.id)).toBe(true);
  });

  it('rejects unknown handles and my own handle', async () => {
    await expect(repos.social.sendRequest('nobody_here')).rejects.toMatchObject({
      code: 'user_not_found',
    });
    await expect(repos.social.sendRequest('dorm_me')).rejects.toMatchObject({ code: 'self' });
  });

  it('toggles close friends and removes friends', async () => {
    const id = DEMO_FRIENDS[1]?.id ?? '';
    await repos.social.setCloseFriend(id, true);
    expect((await repos.social.listFriends()).find((f) => f.id === id)?.isClose).toBe(true);
    await repos.social.removeFriend(id);
    expect((await repos.social.listFriends()).some((f) => f.id === id)).toBe(false);
  });

  it('blocking unfriends, hides from search and refuses new requests', async () => {
    const id = star?.id ?? '';
    await repos.social.block(id);
    expect((await repos.social.listFriends()).some((f) => f.id === id)).toBe(false);
    expect(await repos.social.findByHandle(star?.handle ?? '')).toBeNull();
    await expect(repos.social.sendRequest(star?.handle ?? '')).rejects.toMatchObject({
      code: 'unavailable',
    });
    expect((await repos.social.listBlocked()).map((p) => p.id)).toEqual([id]);
    await repos.social.unblock(id);
    expect(await repos.social.listBlocked()).toEqual([]);
  });
});

describe('demo feed and sharing', () => {
  const repos = createDemoRepos();
  const star = DEMO_FRIENDS[0];
  const mimi = DEMO_FRIENDS[2];
  const pudding = DEMO_OTHERS[0];

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  const authors = async () => (await repos.social.feed(null)).posts.map((p) => p.author.id);

  it('shows friends posts newest first, not strangers', async () => {
    const page = await repos.social.feed(null);
    const times = page.posts.map((p) => p.createdAt);
    expect([...times].sort().reverse()).toEqual(times);
    expect(page.posts.some((p) => p.author.id === pudding?.id)).toBe(false);
    await repos.social.acceptRequest(pudding?.id ?? '');
    expect(await authors()).toContain(pudding?.id);
  });

  /** 塞一則某人的貼文進本機資料（模擬對方手機發的） */
  const addPost = (authorId: string, id: string, visibility: DemoPost['visibility']) =>
    updateDemoState((s) => ({
      ...s,
      posts: [
        {
          id,
          authorId,
          kind: 'meal',
          visibility,
          caption: id,
          media: null,
          mealId: null,
          badge: null,
          createdAt: new Date().toISOString(),
        },
        ...s.posts,
      ],
    }));
  const feedIds = async () => (await repos.social.feed(null)).posts.map((p) => p.id);

  // F03：摯友動態看的是「發文的人有沒有把我設成摯友」，不是我的 ☆
  it('close-friends posts follow the author’s star on me, not mine', async () => {
    const closePost = (await repos.social.feed(null)).posts.find(
      (p) => p.visibility === 'close_friends',
    );
    // 小星星把我設成摯友（DEMO_CLOSE_TO_ME）→ 看得到
    expect(closePost?.author.id).toBe(star?.id);
    // 我取消她的 ☆ 只影響她看不看得到「我的」摯友動態，她的照樣看得到
    await repos.social.setCloseFriend(star?.id ?? '', false);
    expect(await feedIds()).toContain(closePost?.id);
  });

  it('starring someone on my side alone does not reveal their close-friends posts', async () => {
    const cheng = DEMO_FRIENDS[1];
    await addPost(cheng?.id ?? '', 'cheng-close', 'close_friends');
    await addPost(cheng?.id ?? '', 'cheng-friends', 'friends');
    expect(await feedIds()).not.toContain('cheng-close');
    await repos.social.setCloseFriend(cheng?.id ?? '', true);
    const ids = await feedIds();
    expect(ids).toContain('cheng-friends');
    expect(ids).not.toContain('cheng-close');
  });

  it('private posts and blocked people never show', async () => {
    await addPost(star?.id ?? '', 'star-private', 'private');
    await addPost(star?.id ?? '', 'star-friends', 'friends');
    let ids = await feedIds();
    expect(ids).not.toContain('star-private');
    expect(ids).toContain('star-friends');
    await repos.social.block(star?.id ?? '');
    ids = await feedIds();
    expect(ids).not.toContain('star-friends');
    expect(await authors()).not.toContain(star?.id);
  });

  it('the star is saved on the phone, so it survives an app restart', async () => {
    const mimiId = mimi?.id ?? '';
    await repos.social.setCloseFriend(mimiId, true);
    const raw = await AsyncStorage.getItem('dorm-run/demo/v1');
    const saved = JSON.parse(raw ?? '{}') as { social?: ReturnType<typeof initialDemoSocial> };
    expect(saved.social?.friends.find((f) => f.userId === mimiId)?.isClose).toBe(true);
    await repos.social.setCloseFriend(mimiId, false);
    const raw2 = await AsyncStorage.getItem('dorm-run/demo/v1');
    const saved2 = JSON.parse(raw2 ?? '{}') as { social?: ReturnType<typeof initialDemoSocial> };
    expect(saved2.social?.friends.find((f) => f.userId === mimiId)?.isClose).toBe(false);
  });

  it('hides badges of people who do not share their puff state', async () => {
    const posts = (await repos.social.feed(null)).posts;
    const mimiPosts = posts.filter((p) => p.author.id === mimi?.id);
    expect(mimiPosts.length).toBeGreaterThan(0);
    expect(mimiPosts.every((p) => p.badge === null)).toBe(true);
    expect(posts.some((p) => p.author.id === star?.id && p.badge === 'repaying')).toBe(true);
  });

  it('shares a meal once, updates it, derives my badge from tasks, and unshares', async () => {
    const mealId = 'meal-share-test';
    expect(await repos.social.mealShare(mealId)).toBeNull();
    const shared = await repos.social.shareMeal({
      mealId,
      visibility: 'close_friends',
      caption: '  ',
    });
    expect(shared).toMatchObject({ visibility: 'close_friends', caption: null });
    const again = await repos.social.shareMeal({ mealId, visibility: 'friends', caption: '午餐' });
    expect(again?.postId).toBe(shared?.postId);
    let mine = (await repos.social.feed(null)).posts.find((p) => p.id === shared?.postId);
    expect(mine).toMatchObject({ visibility: 'friends', caption: '午餐', badge: null });

    await repos.dev?.addDebt(4);
    await repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 12, mealId });
    mine = (await repos.social.feed(null)).posts.find((p) => p.id === shared?.postId);
    expect(mine?.badge).toBe('repaying');

    expect(await repos.social.shareMeal({ mealId, visibility: null, caption: null })).toBeNull();
    expect(await repos.social.mealShare(mealId)).toBeNull();
  });

  it('pages with a cursor', async () => {
    const first = await repos.social.feed(null);
    const cursor = first.posts[2]?.createdAt ?? null;
    const rest = await repos.social.feed(cursor);
    expect(rest.posts.every((p) => p.createdAt < (cursor ?? ''))).toBe(true);
    expect(rest.posts.length).toBe(first.posts.length - 3);
  });
});

describe('demo reactions and comments', () => {
  const repos = createDemoRepos();
  const mimi = DEMO_FRIENDS[2];

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  const findPost = async (id: string) =>
    (await repos.social.feed(null)).posts.find((p) => p.id === id);

  it('toggles reactions and counts them', async () => {
    const before = (await findPost('demo-post-1'))?.reactions.fire ?? 0;
    await repos.social.setReaction('demo-post-1', 'fire', true);
    let p = await findPost('demo-post-1');
    expect(p?.reactions.fire).toBe(before + 1);
    expect(p?.myReactions).toContain('fire');
    await repos.social.setReaction('demo-post-1', 'fire', false);
    p = await findPost('demo-post-1');
    expect(p?.reactions.fire ?? 0).toBe(before);
  });

  it('refuses sus when the author does not allow roasting', async () => {
    const mimiPost = (await repos.social.feed(null)).posts.find((p) => p.author.id === mimi?.id);
    expect(mimi?.roastLevel).toBe(0);
    await expect(repos.social.setReaction(mimiPost?.id ?? '', 'sus', true)).rejects.toMatchObject({
      code: 'roast_off',
    });
    await repos.social.setReaction('demo-post-1', 'sus', true);
  });

  it('adds, lists and deletes comments with owner rules', async () => {
    const c = await repos.social.addComment('demo-post-2', '  一起走操場！ ');
    expect(c.body).toBe('一起走操場！');
    const list = await repos.social.listComments('demo-post-2');
    expect(list.map((x) => x.id)).toContain(c.id);
    expect((await findPost('demo-post-2'))?.commentCount).toBe(list.length);
    // 別人貼文下別人的留言：不能刪
    await expect(repos.social.deleteComment('demo-comment-1')).rejects.toThrow();
    await repos.social.deleteComment(c.id);
    expect((await repos.social.listComments('demo-post-2')).some((x) => x.id === c.id)).toBe(false);
  });

  it('hides comments and reactions from blocked users on other posts', async () => {
    const cheng = DEMO_FRIENDS[1]!;
    // demo-post-1 是小星星的貼文，阿誠有按 fire 與留 demo-comment-1
    expect(
      (await repos.social.listComments('demo-post-1')).some((c) => c.author.id === cheng.id),
    ).toBe(true);
    expect((await findPost('demo-post-1'))?.reactions.fire).toBe(1);
    await repos.social.block(cheng.id);
    expect(
      (await repos.social.listComments('demo-post-1')).some((c) => c.author.id === cheng.id),
    ).toBe(false);
    const after = await findPost('demo-post-1');
    expect(after?.commentCount).toBe(0);
    expect(after?.reactions.fire ?? 0).toBe(0);
  });
});

describe('simulated friend responses on my posts', () => {
  const t0 = Date.parse('2026-11-29T12:00:00+08:00');
  const myPost = (visibility: 'friends' | 'close_friends' | 'private') => ({
    ...emptyDemoState(),
    session: { userId: DEMO_USER_ID, email: null },
    posts: [
      {
        id: 'mine',
        authorId: DEMO_USER_ID,
        kind: 'meal' as const,
        visibility,
        caption: null,
        media: null,
        mealId: null,
        badge: null,
        createdAt: new Date(t0).toISOString(),
      },
    ],
  });
  const kinds = (s: ReturnType<typeof settleDemoResponses>) =>
    s.reactions
      .filter((r) => r.postId === 'mine')
      .map((r) => r.kind)
      .sort();

  it('friends watch, cheer and comment a few seconds later', () => {
    const s = myPost('friends');
    expect(settleDemoResponses(s, t0 + 1000)).toBe(s);
    const later = settleDemoResponses(s, t0 + 16_000);
    expect(kinds(later)).toEqual(['fire', 'watching']);
    expect(later.comments.filter((c) => c.postId === 'mine')).toHaveLength(1);
    expect(settleDemoResponses(later, t0 + 60_000)).toBe(later);
  });

  // F03：我的摯友動態只有「我設成 ☆ 的人」看得到；取消 ☆ 就看不到
  it('my close-friends post reaches only the friends I starred', () => {
    const withStars = (closeIdx: number[]) => {
      const s = myPost('close_friends');
      return {
        ...s,
        social: {
          ...s.social,
          friends: s.social.friends.map((f, i) => ({ ...f, isClose: closeIdx.includes(i) })),
        },
      };
    };
    // 小星星（☆）會圍觀，阿誠（沒 ☆）不會加油也不會留言
    expect(kinds(settleDemoResponses(withStars([0]), t0 + 16_000))).toEqual(['watching']);
    // 把阿誠設成 ☆ → 他也看得到了
    const both = settleDemoResponses(withStars([0, 1]), t0 + 16_000);
    expect(kinds(both)).toEqual(['fire', 'watching']);
    expect(both.comments.some((c) => c.postId === 'mine')).toBe(true);
    // 全部取消 ☆ → 沒人看得到
    expect(kinds(settleDemoResponses(withStars([]), t0 + 16_000))).toEqual([]);
  });

  it('only friends who can see the post respond, and deleted comments stay deleted', () => {
    expect(kinds(settleDemoResponses(myPost('close_friends'), t0 + 16_000))).toEqual(['watching']);
    expect(kinds(settleDemoResponses(myPost('private'), t0 + 16_000))).toEqual([]);
    const later = settleDemoResponses(myPost('friends'), t0 + 16_000);
    const pruned = { ...later, comments: later.comments.filter((c) => c.postId !== 'mine') };
    expect(settleDemoResponses(pruned, t0 + 60_000).comments.some((c) => c.postId === 'mine')).toBe(
      false,
    );
  });
});

describe('demo weekly board', () => {
  const repos = createDemoRepos();
  const [star, cheng, mimi] = DEMO_FRIENDS;

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  it('ranks me with my friends on repay and steps', async () => {
    const repay = await repos.social.board('repay');
    expect(repay[0]).toMatchObject({ userId: mimi?.id, rank: 1 });
    expect(repay.find((r) => r.displayName === '我')).toMatchObject({ score: 0, rank: 4 });
    const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
    await repos.activity.upsertDaily({ day: today, steps: 60_000, source: 'demo' });
    const steps = await repos.social.board('steps');
    expect(steps[0]).toMatchObject({ displayName: '我', score: 60_000, rank: 1 });
  });

  it('puff board only lists people who joined and share their puff state (without debt points)', async () => {
    let puff = await repos.social.board('puff');
    expect(puff.map((r) => r.userId)).toEqual([cheng?.id]);
    expect(puff.every((r) => r.score % 100 === 0)).toBe(true);
    await repos.dev?.addDebt(7);
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我', joinPuffBoard: true });
    puff = await repos.social.board('puff');
    const mine = puff.find((r) => r.displayName === '我');
    expect(mine?.score).toBe(200);
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我', sharePuff: false });
    puff = await repos.social.board('puff');
    expect(puff.some((r) => r.displayName === '我')).toBe(false);
  });

  it('blocked people drop off the board', async () => {
    await repos.social.block(star?.id ?? '');
    expect((await repos.social.board('repay')).some((r) => r.userId === star?.id)).toBe(false);
  });
});

describe('demo level-up sharing', () => {
  const repos = createDemoRepos();

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  it('shares a level-up post with the level-up badge and no photo', async () => {
    await repos.social.shareLevelUp({ level: 3, visibility: 'friends', caption: '升到 Lv.3 了！' });
    const [first] = (await repos.social.feed(null)).posts;
    expect(first).toMatchObject({
      kind: 'level_up',
      badge: 'level_up',
      media: null,
      caption: '升到 Lv.3 了！',
    });
  });
});

describe('S13 proof posts', () => {
  const repos = createDemoRepos();

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  it('shares a proof with face stickers; the badge follows the task status', async () => {
    await repos.dev!.addDebt(2);
    const [task] = await repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 12 });
    const overlay = makeOverlay(defaultStickers('photo', DEFAULT_AVATAR, null));
    const { postId } = await repos.social.shareProof({
      taskId: task!.id,
      kind: 'repay_proof',
      media: { uri: 'sample:salad', type: 'image' },
      overlay,
      visibility: 'friends',
      caption: '  走完一半了  ',
    });
    const find = async () => (await repos.social.feed(null)).posts.find((p) => p.id === postId);
    const post = await find();
    expect(post).toMatchObject({
      kind: 'repay_proof',
      caption: '走完一半了',
      badge: 'repaying',
      media: { bucket: 'post-media', type: 'image' },
      overlay,
    });
    expect(await repos.social.postPhoto(post!)).not.toBeNull();

    await repos.game.reportProgress(task!.id, { steps: 2_000 });
    await repos.game.completeTask(task!.id);
    expect((await find())?.badge).toBe('repaid');
  });
});
