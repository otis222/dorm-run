import { EXP } from '@/domain/rules';

import { EventError, GameRuleError } from '../errors';
import { createDemoRepos } from './index';
import { DEMO_FRIENDS, DEMO_STRANGERS } from './seed';

// AsyncStorage 的 mock 在 jest.setup.js

describe('demo events（S18／S19 動友與揪團）', () => {
  const repos = createDemoRepos();
  const t0 = Date.parse('2026-12-01T04:00:00Z');

  beforeEach(async () => {
    jest.useFakeTimers({ advanceTimers: true, now: t0 });
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('lists friends’ and public events, upcoming first, without coordinates', async () => {
    const list = await repos.events.list();
    expect(list.map((e) => e.id)).toEqual([
      'demo-event-3',
      'demo-event-4',
      'demo-event-1',
      'demo-event-2',
      'demo-event-5',
    ]);
    const run = list.find((e) => e.id === 'demo-event-2');
    expect(run).toMatchObject({ visibility: 'public', memberCount: 5, capacity: 8, joined: false });
    expect(run?.host.id).toBe(DEMO_STRANGERS[0]?.id);
    for (const e of list) {
      expect(e).not.toHaveProperty('placeLat');
      expect(Object.keys(e.host).sort()).toEqual(
        ['avatar', 'displayName', 'handle', 'id', 'level', 'roastLevel'].sort(),
      );
    }
  });

  it('joins and leaves; full events refuse', async () => {
    await repos.events.join('demo-event-2');
    const joined = await repos.events.get('demo-event-2');
    expect(joined).toMatchObject({ joined: true, memberCount: 6 });
    expect(joined?.members.some((m) => m.displayName === '我')).toBe(true);
    await repos.events.leave('demo-event-2');
    expect(await repos.events.get('demo-event-2')).toMatchObject({ joined: false, memberCount: 5 });
    await expect(repos.events.join('demo-event-4')).rejects.toEqual(new EventError('full'));
  });

  it('creates an event with me as host; cancelling hides it', async () => {
    const created = await repos.events.create({
      sport: 'jogging',
      title: '  夜跑  ',
      startsAt: new Date(t0 + 2 * 3_600_000).toISOString(),
      placeName: ' 大同大學操場 ',
      capacity: 5,
      visibility: 'public',
      note: '',
    });
    expect(created).toMatchObject({
      title: '夜跑',
      placeName: '大同大學操場',
      note: null,
      isHost: true,
      joined: true,
      memberCount: 1,
    });
    await repos.events.leave(created.id);
    expect((await repos.events.get(created.id))?.joined).toBe(true);
    await repos.events.cancel(created.id);
    expect((await repos.events.list()).some((e) => e.id === created.id)).toBe(false);
  });

  it('rejects invalid events', async () => {
    await expect(
      repos.events.create({
        sport: 'yoga',
        title: null,
        startsAt: new Date(t0 + 60_000).toISOString(),
        placeName: '中山運動中心',
        capacity: 6,
        visibility: 'friends',
        note: null,
      }),
    ).rejects.toThrow('too_soon');
  });

  it('hides events from blocked hosts', async () => {
    await repos.social.block(DEMO_FRIENDS[1]?.id ?? '');
    expect((await repos.events.list()).some((e) => e.id === 'demo-event-1')).toBe(false);
    await expect(repos.events.join('demo-event-1')).rejects.toEqual(new EventError('not_found'));
  });

  // F09（12/04 回饋）：動友 → 陌生人只看得到公開活動；好友限定活動只給好友；封鎖兩邊都看不到
  it('F09: events from non-friends are always public (strangers never see friends-only)', async () => {
    const friendIds = new Set(DEMO_FRIENDS.map((f) => f.id));
    const fromOthers = (await repos.events.list()).filter((e) => !friendIds.has(e.host.id));
    expect(fromOthers.length).toBeGreaterThan(0);
    expect(fromOthers.every((e) => e.visibility === 'public')).toBe(true);
  });

  it('F09: unfriending hides that person’s friends-only events (and they cannot be joined)', async () => {
    const acheng = DEMO_FRIENDS[1]?.id ?? '';
    expect(await repos.events.get('demo-event-1')).toMatchObject({ visibility: 'friends' });
    await repos.social.removeFriend(acheng);
    expect((await repos.events.list()).some((e) => e.id === 'demo-event-1')).toBe(false);
    expect(await repos.events.get('demo-event-1')).toBeNull();
    await expect(repos.events.join('demo-event-1')).rejects.toEqual(new EventError('not_found'));
  });

  it('F09: blocking a stranger hides their public event too', async () => {
    const club = DEMO_STRANGERS[0]?.id ?? '';
    expect((await repos.events.list()).some((e) => e.id === 'demo-event-2')).toBe(true);
    await repos.social.block(club);
    expect((await repos.events.list()).some((e) => e.id === 'demo-event-2')).toBe(false);
    expect(await repos.events.get('demo-event-2')).toBeNull();
    await expect(repos.events.join('demo-event-2')).rejects.toEqual(new EventError('not_found'));
  });

  // F09 B1（0015）：已經加入的活動，封鎖主辦人後也看不到；成員資格保留，解除封鎖就恢復
  it('F09 B1: a joined event disappears after blocking its host and comes back after unblocking', async () => {
    const club = DEMO_STRANGERS[0]?.id ?? '';
    await repos.events.join('demo-event-2');
    await repos.social.block(club);
    expect((await repos.events.list()).some((e) => e.id === 'demo-event-2')).toBe(false);
    expect(await repos.events.get('demo-event-2')).toBeNull();
    await repos.social.unblock(club);
    expect(await repos.events.get('demo-event-2')).toMatchObject({ joined: true });
  });

  it('F09 B1: a joined friends-only event of a blocked friend is hidden too', async () => {
    const star = DEMO_FRIENDS[0]?.id ?? '';
    expect(await repos.events.get('demo-event-5')).toMatchObject({ joined: true });
    await repos.social.block(star);
    expect((await repos.events.list()).some((e) => e.id === 'demo-event-5')).toBe(false);
    await repos.social.unblock(star);
    // 解除封鎖不會變回好友，但我仍是成員 → 照原本規則看得到
    expect(await repos.events.get('demo-event-5')).toMatchObject({ joined: true });
  });

  it('F09 B1: third-party events hide the blocked person from the member list', async () => {
    const star = DEMO_FRIENDS[0]?.id ?? '';
    const before = await repos.events.get('demo-event-4');
    expect(before?.members.some((m) => m.id === star)).toBe(true);
    await repos.social.block(star);
    const after = await repos.events.get('demo-event-4');
    expect(after).not.toBeNull();
    expect(after?.members.some((m) => m.id === star)).toBe(false);
    expect(after?.memberCount).toBe((before?.memberCount ?? 0) - 1);
    await repos.social.unblock(star);
    expect((await repos.events.get('demo-event-4'))?.members.some((m) => m.id === star)).toBe(true);
  });

  it('a group photo after the start gives +25 EXP once and shows in the feed', async () => {
    const before = (await repos.profile.getMe())?.exp ?? 0;
    const r = await repos.events.groupPhoto('demo-event-5', 'sample:salad');
    expect(r.exp).toBe(EXP.eventJoined);
    expect((await repos.profile.getMe())?.exp).toBe(before + EXP.eventJoined);
    expect(await repos.events.get('demo-event-5')).toMatchObject({
      status: 'done',
      hasPhoto: true,
    });
    const feed = await repos.social.feed(null);
    expect(feed.posts[0]).toMatchObject({ kind: 'event_photo', badge: null });
    await expect(repos.events.groupPhoto('demo-event-5', 'sample:salad')).rejects.toEqual(
      new GameRuleError('photo_done'),
    );
  });

  it('no group photo before the start or for non-members', async () => {
    await expect(repos.events.groupPhoto('demo-event-1', 'sample:salad')).rejects.toEqual(
      new GameRuleError('event_not_started'),
    );
    jest.setSystemTime(t0 + 2 * 24 * 3_600_000);
    await expect(repos.events.groupPhoto('demo-event-3', 'sample:salad')).rejects.toEqual(
      new GameRuleError('event_not_started'),
    );
  });
});
