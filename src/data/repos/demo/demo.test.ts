import { DEFAULT_AVATAR } from '@/domain/types';

import { createDemoRepos } from './index';
import { DEMO_USER_ID } from './seed';

// AsyncStorage 的 mock 在 jest.setup.js

describe('demo repos', () => {
  const repos = createDemoRepos();

  beforeEach(async () => {
    await repos.dev?.reset();
  });

  it('starts signed out and needs onboarding after sign-in', async () => {
    expect(await repos.auth.getSession()).toBeNull();
    const session = await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    expect(session.userId).toBe(DEMO_USER_ID);
    expect(await repos.profile.getMe()).toBeNull();
    expect(await repos.body.getBody()).toBeNull();
  });

  it('creates profile with server defaults and game state', async () => {
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    const me = await repos.profile.upsertMe({
      handle: 'dorm_me',
      displayName: '我',
      avatar: DEFAULT_AVATAR,
    });
    expect(me.level).toBe(1);
    expect(me.exp).toBe(0);
    expect(await repos.game.getState()).toMatchObject({ debtPoints: 0, puffLevel: 0 });
  });

  it('rejects taken or invalid handles', async () => {
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    expect(await repos.profile.isHandleAvailable('xiao_xing')).toBe(false);
    expect(await repos.profile.isHandleAvailable('Bad Handle')).toBe(false);
    expect(await repos.profile.isHandleAvailable('new_handle')).toBe(true);
  });

  it('hides personal data after sign-out', async () => {
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.body.saveBody({
      heightCm: 160,
      sex: 'unspecified',
      birthYear: null,
      activityLevel: 'light',
      goalMode: 'maintain',
      targetWeightKg: null,
    });
    await repos.body.logWeight(55);
    await repos.auth.signOut();
    expect(await repos.body.getBody()).toBeNull();
    expect(await repos.body.latestWeight()).toBeNull();
  });
});
