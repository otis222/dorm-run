import { CAMPUS_CENTER, PRESENCE_TTL_MS, distanceM } from '@/domain/presence';

import { createDemoRepos } from './index';
import { DEMO_AUTO_ACCEPT_MS, DEMO_FRIENDS, DEMO_OTHERS } from './seed';

// AsyncStorage 的 mock 在 jest.setup.js

describe('demo presence（S20 雷達）', () => {
  const repos = createDemoRepos();
  const star = DEMO_FRIENDS[0];
  const cheng = DEMO_FRIENDS[1];
  const mimi = DEMO_FRIENDS[2];
  const kai = DEMO_OTHERS[1];
  const t0 = Date.parse('2026-12-01T10:00:00Z');

  beforeEach(async () => {
    jest.useFakeTimers({ advanceTimers: true, now: t0 });
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is off by default', async () => {
    expect(await repos.presence.getMine()).toBeNull();
  });

  it('fuzzes my location before storing it and expires after 60 minutes', async () => {
    const mine = await repos.presence.share({
      lat: 25.067123,
      lng: 121.520987,
      status: 'want_move',
      todaySteps: 6432.4,
    });
    expect(mine).toMatchObject({
      lat: 25.068,
      lng: 121.521,
      status: 'want_move',
      todaySteps: 6432,
    });
    expect(await repos.presence.getMine()).toMatchObject({ lat: 25.068, lng: 121.521 });
    jest.setSystemTime(t0 + PRESENCE_TTL_MS + 1_000);
    expect(await repos.presence.getMine()).toBeNull();
  });

  it('updating the location keeps the 60-minute session', async () => {
    const first = await repos.presence.share({
      lat: 25.06,
      lng: 121.52,
      status: 'want_move',
      todaySteps: 100,
    });
    jest.setSystemTime(t0 + 20 * 60_000);
    const moved = await repos.presence.share({
      lat: 25.07,
      lng: 121.53,
      status: 'moving',
      todaySteps: 2_000,
      expiresAt: first.expiresAt,
    });
    expect(moved).toMatchObject({
      lat: 25.071,
      lng: 121.53,
      status: 'moving',
      expiresAt: first.expiresAt,
    });
  });

  it('stopping removes my location right away', async () => {
    await repos.presence.share({ lat: 25.06, lng: 121.52, status: 'moving', todaySteps: null });
    await repos.presence.stop();
    expect(await repos.presence.getMine()).toBeNull();
  });

  it('rejects impossible coordinates', async () => {
    await expect(
      repos.presence.share({ lat: 120, lng: 0, status: 'moving', todaySteps: null }),
    ).rejects.toThrow('bad_location');
  });

  it('shows only friends who share (Mimi does not), around the campus by default', async () => {
    const list = await repos.presence.listFriends();
    expect(list.map((f) => f.person.id).sort()).toEqual([star?.id, cheng?.id].sort());
    expect(list.some((f) => f.person.id === mimi?.id)).toBe(false);
    for (const f of list) {
      expect(distanceM(CAMPUS_CENTER, f)).toBeLessThan(1_500);
      expect(Object.keys(f.person).sort()).toEqual(
        ['avatar', 'displayName', 'handle', 'id', 'level', 'roastLevel'].sort(),
      );
      expect(f).not.toHaveProperty('todayActiveKcal');
    }
  });

  it('places friends around my shared location', async () => {
    const far = { lat: 24.15, lng: 120.67 };
    await repos.presence.share({ ...far, status: 'want_move', todaySteps: 0 });
    const list = await repos.presence.listFriends();
    expect(list.length).toBe(2);
    for (const f of list) expect(distanceM(far, f)).toBeLessThan(1_500);
  });

  it('a new friend appears after accepting; blocking hides them', async () => {
    await repos.social.sendRequest(kai?.handle ?? '');
    jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + 1_000);
    expect((await repos.presence.listFriends()).some((f) => f.person.id === kai?.id)).toBe(true);
    await repos.social.block(cheng?.id ?? '');
    expect((await repos.presence.listFriends()).some((f) => f.person.id === cheng?.id)).toBe(false);
  });
});
