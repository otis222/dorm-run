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

  describe('G3：改身高／出生年進入能量模式時清債（對應 0014）', () => {
    const body = {
      heightCm: 160,
      sex: 'unspecified' as const,
      birthYear: 2000,
      activityLevel: 'light' as const,
      goalMode: 'maintain' as const,
      targetWeightKg: null,
    };

    async function setup() {
      await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
      await repos.profile.upsertMe({
        handle: 'dorm_me',
        displayName: '我',
        avatar: DEFAULT_AVATAR,
      });
      await repos.body.logWeight(50); // 160 cm → BMI 19.5
      await repos.body.saveBody(body);
      await repos.dev?.addDebt(5);
      expect((await repos.game.getState())?.debtPoints).toBeGreaterThan(0);
    }

    it('keeps debt when the new height still gives BMI ≥ 18.5', async () => {
      await setup();
      const before = (await repos.game.getState())?.debtPoints;
      await repos.body.saveBody({ ...body, heightCm: 162, goalMode: 'lose', targetWeightKg: 49 });
      expect((await repos.game.getState())?.debtPoints).toBe(before);
    });

    it('clears debt and puff when a taller height drops BMI below 18.5', async () => {
      await setup();
      await repos.body.saveBody({ ...body, heightCm: 170 }); // BMI 17.3
      expect(await repos.game.getState()).toMatchObject({ debtPoints: 0, puffLevel: 0 });
    });

    it('clears debt when the birth year makes the user under 18', async () => {
      await setup();
      await repos.body.saveBody({ ...body, birthYear: new Date().getFullYear() - 16 });
      expect(await repos.game.getState()).toMatchObject({ debtPoints: 0, puffLevel: 0 });
    });
  });
});
