import { DEFAULT_AVATAR } from '@/domain/types';

import { CheerError } from '../errors';
import { createDemoRepos } from './index';
import { DEMO_FRIENDS } from './seed';
import { updateDemoState } from './store';

// AsyncStorage 的 mock 在 jest.setup.js

describe('demo cheers (F3 圍觀＋加油)', () => {
  const repos = createDemoRepos();
  const [star, cheng, mimi] = DEMO_FRIENDS;

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'tester', displayName: '測試', avatar: DEFAULT_AVATAR });
  });

  it('lists moving friends who share puff, with kind and percent only', async () => {
    const list = await repos.cheers.watching();
    expect(list.map((w) => w.person.id).sort()).toEqual([star?.id, cheng?.id].sort());
    expect(list.some((w) => w.person.id === mimi?.id)).toBe(false);
    for (const w of list) {
      expect(Object.keys(w).sort()).toEqual(
        ['deadlineAt', 'kind', 'myCheers', 'percent', 'person', 'taskId'].sort(),
      );
      expect(w.percent).toBeGreaterThanOrEqual(0);
      expect(w.percent).toBeLessThanOrEqual(100);
      expect(w.percent % 10).toBe(0);
    }
  });

  it('three cheers per friend per task, then the limit', async () => {
    const [first] = await repos.cheers.watching();
    const id = first!.taskId;
    expect(await repos.cheers.send(id, 'fire')).toBe(2);
    expect(await repos.cheers.send(id, 'clap')).toBe(1);
    expect(await repos.cheers.send(id, 'muscle')).toBe(0);
    await expect(repos.cheers.send(id, 'fire')).rejects.toEqual(new CheerError('cheer_limit'));
    expect((await repos.cheers.watch(id)).myCheers).toBe(3);
  });

  it('blocking a friend hides their task and stops cheers', async () => {
    const target = (await repos.cheers.watching()).find((w) => w.person.id === star?.id)!;
    await repos.social.block(star!.id);
    expect((await repos.cheers.watching()).some((w) => w.person.id === star?.id)).toBe(false);
    await expect(repos.cheers.send(target.taskId, 'fire')).rejects.toEqual(
      new CheerError('not_watchable'),
    );
  });

  it('friends watch and cheer my moving task after a while', async () => {
    await repos.dev!.addDebt(4);
    const [task] = await repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 12 });
    expect(await repos.cheers.audience(task!.id)).toEqual([]);
    await updateDemoState((s) => ({
      ...s,
      tasks: s.tasks.map((x) =>
        x.id === task!.id ? { ...x, acceptedAt: new Date(Date.now() - 40_000).toISOString() } : x,
      ),
    }));
    const audience = await repos.cheers.audience(task!.id);
    expect(audience.filter((e) => e.type === 'cheer').map((e) => e.cheer)).toEqual([
      'fire',
      'clap',
      'muscle',
    ]);
    expect(audience.some((e) => e.type === 'watch' && e.person.id === star?.id)).toBe(true);
  });

  it('nobody watches when I turn off sharing puff', async () => {
    await repos.profile.upsertMe({ handle: 'tester', displayName: '測試', sharePuff: false });
    await repos.dev!.addDebt(4);
    const [task] = await repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 12 });
    await updateDemoState((s) => ({
      ...s,
      tasks: s.tasks.map((x) =>
        x.id === task!.id ? { ...x, acceptedAt: new Date(Date.now() - 40_000).toISOString() } : x,
      ),
    }));
    expect(await repos.cheers.audience(task!.id)).toEqual([]);
  });
});
