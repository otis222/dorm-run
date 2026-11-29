import { SocialError } from '../errors';
import { createDemoRepos } from './index';
import { DEMO_AUTO_ACCEPT_MS, DEMO_FRIENDS, DEMO_OTHERS, initialDemoSocial } from './seed';
import { settleDemoSocial } from './social';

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

  it('close-friends posts follow the star; blocking hides everything', async () => {
    const closePost = (await repos.social.feed(null)).posts.find(
      (p) => p.visibility === 'close_friends',
    );
    expect(closePost?.author.id).toBe(star?.id);
    await repos.social.setCloseFriend(star?.id ?? '', false);
    expect((await repos.social.feed(null)).posts.some((p) => p.id === closePost?.id)).toBe(false);
    await repos.social.block(star?.id ?? '');
    expect(await authors()).not.toContain(star?.id);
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
