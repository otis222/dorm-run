import { DEMO_AUTO_ACCEPT_MS, DEMO_FRIENDS, DEMO_OTHERS, DEMO_PARTNER_FINISH_MS } from './seed';
import { createDemoRepos } from './index';

// AsyncStorage 的 mock 在 jest.setup.js。用假時鐘跳過「好友 4 秒後接受、30 秒後完成」。
describe('demo duo (揪朋友一起還債)', () => {
  const repos = createDemoRepos();
  const star = DEMO_FRIENDS[0];
  const t0 = Date.parse('2026-11-29T12:00:00+08:00');

  beforeEach(async () => {
    jest.useFakeTimers({ advanceTimers: true, now: t0 });
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'dorm_me', displayName: '我' });
    await repos.dev?.addDebt(4);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const walkWithStar = async () => {
    const [task] = await repos.game.acceptTasks({
      kinds: ['steps'],
      deadlineHours: 12,
      partnerId: star?.id,
    });
    if (!task) throw new Error('no task');
    return task;
  };
  const walkAll = async (taskId: string) => {
    await repos.game.reportProgress(taskId, { steps: 4000 });
    return repos.game.completeTask(taskId);
  };

  it('rejects partners who are not friends, and meal-swap-only duos', async () => {
    await expect(
      repos.game.acceptTasks({
        kinds: ['steps'],
        deadlineHours: 12,
        partnerId: DEMO_OTHERS[1]?.id,
      }),
    ).rejects.toMatchObject({ code: 'bad_partner' });
    await expect(
      repos.game.acceptTasks({ kinds: ['meal_swap'], deadlineHours: 12, partnerId: star?.id }),
    ).rejects.toMatchObject({ code: 'bad_partner' });
  });

  it('the friend accepts after a few seconds and the task shows the partner', async () => {
    const task = await walkWithStar();
    expect((await repos.game.getTask(task.id))?.partnerId).toBeNull();
    jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + 1_000);
    expect((await repos.game.getTask(task.id))?.partnerId).toBe(star?.id);
  });

  it('finishing after the friend gives ×1.5 and the duo bonus (docs/03: EXP 80)', async () => {
    const task = await walkWithStar();
    jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + DEMO_PARTNER_FINISH_MS + 1_000);
    const r = await walkAll(task.id);
    expect(r.settlement).toMatchObject({ applied: 4, overRepay: 2, exp: 80 });
    expect(r.settlement.breakdown.duo).toBe(30);
  });

  it('finishing first is solo now, then topped up when the friend finishes (40 + 40)', async () => {
    const task = await walkWithStar();
    jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + 1_000);
    await repos.game.getTask(task.id); // 好友接受
    const r = await walkAll(task.id);
    expect(r.settlement).toMatchObject({ applied: 4, exp: 40 });
    expect(r.settlement.breakdown.duo).toBe(0);
    const expAfterSolo = (await repos.profile.getMe())?.exp ?? 0;
    jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + DEMO_PARTNER_FINISH_MS + 1_000);
    await repos.game.getState(); // 好友完成 → 補發
    expect((await repos.profile.getMe())?.exp).toBe(expAfterSolo + 40);
    await repos.game.getState(); // 只補一次
    expect((await repos.profile.getMe())?.exp).toBe(expAfterSolo + 40);
  });

  it('partial completion never gets the duo bonus', async () => {
    const task = await walkWithStar();
    jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + DEMO_PARTNER_FINISH_MS + 1_000);
    await repos.game.reportProgress(task.id, { steps: 2000 });
    const r = await repos.game.completeTask(task.id, { partial: true });
    expect(r.settlement.breakdown.duo).toBe(0);
  });

  it('incoming invites can be accepted (I get the same task) or declined', async () => {
    await repos.dev?.simulateInvite();
    const [inv] = await repos.social.listInvites();
    expect(inv?.from.id).toBe(star?.id);
    expect(inv?.open).toBe(true);
    const mine = await repos.game.respondInvite(inv?.id ?? '', true);
    expect(mine).toMatchObject({ kind: 'steps', partnerId: star?.id, status: 'accepted' });
    expect(await repos.social.listInvites()).toEqual([]);
    await expect(repos.game.respondInvite(inv?.id ?? '', true)).rejects.toMatchObject({
      code: 'invite_gone',
    });

    await repos.dev?.simulateInvite();
    const [second] = await repos.social.listInvites();
    expect(await repos.game.respondInvite(second?.id ?? '', false)).toBeNull();
    expect(await repos.social.listInvites()).toEqual([]);
  });

  it('inbox activity lists friends reacting to my posts, newest first', async () => {
    await repos.social.shareMeal({ mealId: 'm1', visibility: 'friends', caption: null });
    expect(await repos.social.inboxActivity()).toEqual([]);
    jest.setSystemTime(t0 + 16_000);
    const items = await repos.social.inboxActivity();
    expect(items.map((i) => i.kind)).toEqual(['comment', 'reaction', 'reaction']);
    expect(items.every((i) => i.actor.id !== undefined)).toBe(true);
  });
});
