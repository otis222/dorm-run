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
