import { DEMO_AUTO_ACCEPT_MS, DEMO_FRIENDS, DEMO_OTHERS, DEMO_PARTNER_FINISH_MS } from './seed';
import { createDemoRepos } from './index';
import { loadDemoState, updateDemoState } from './store';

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

  describe('invitePartner（已接的任務再邀朋友）', () => {
    const walkAlone = async () => {
      const [task] = await repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 12 });
      if (!task) throw new Error('no task');
      return task;
    };

    it('invites a friend to a task I already took; they accept like a normal duo', async () => {
      const task = await walkAlone();
      await repos.game.invitePartner(task.id, star?.id ?? '');
      expect((await repos.game.getTask(task.id))?.partnerId).toBeNull();
      jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + 1_000);
      expect((await repos.game.getTask(task.id))?.partnerId).toBe(star?.id);
      jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + DEMO_PARTNER_FINISH_MS + 1_000);
      const r = await walkAll(task.id);
      expect(r.settlement.breakdown.duo).toBe(30);
    });

    it('pressing twice does not send two invites', async () => {
      const task = await walkAlone();
      await repos.game.invitePartner(task.id, star?.id ?? '');
      await repos.game.invitePartner(task.id, star?.id ?? '');
      const s = await loadDemoState();
      expect(s.invites.filter((i) => i.taskId === task.id)).toHaveLength(1);
    });

    it('accepting a workout invite only takes what is left of my daily 3 sets', async () => {
      // 我今天先接了 2 組跟練（債 4 → 2 組），朋友邀我一起做 3 組 → 我那份只剩 1 組
      await repos.game.acceptTasks({ kinds: ['home_workout'], deadlineHours: 12 });
      await updateDemoState((s) => ({
        ...s,
        invites: [
          ...s.invites,
          {
            id: 'in-workout',
            fromId: star?.id ?? '',
            toId: s.session?.userId ?? '',
            taskId: null,
            task: {
              kind: 'home_workout',
              title: '居家跟練 3 組',
              target: { sets: 3 },
              repayPoints: 6,
              deadlineAt: new Date(t0 + 3_600_000).toISOString(),
            },
            status: 'pending',
            createdAt: new Date(t0).toISOString(),
          },
        ],
      }));
      const mine = await repos.game.respondInvite('in-workout', true);
      expect(mine?.target).toEqual({ sets: 1 });
      expect(mine?.repayPoints).toBe(2);
    });

    it('rejects strangers, meal swaps and tasks that already have a partner', async () => {
      const task = await walkAlone();
      await expect(
        repos.game.invitePartner(task.id, DEMO_OTHERS[1]?.id ?? ''),
      ).rejects.toMatchObject({ code: 'bad_partner' });
      const [swap] = await repos.game.acceptTasks({ kinds: ['meal_swap'], deadlineHours: 12 });
      await expect(repos.game.invitePartner(swap?.id ?? '', star?.id ?? '')).rejects.toMatchObject({
        code: 'bad_partner',
      });
      const paired = await walkWithStar();
      jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + 1_000);
      await expect(repos.game.invitePartner(paired.id, star?.id ?? '')).rejects.toMatchObject({
        code: 'already_paired',
      });
    });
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

  // F10（12/04 回饋）：邀請、接受／拒絕、完成，獎勵不重複發——受邀那一端也要驗
  const acceptIncoming = async () => {
    await repos.dev?.simulateInvite();
    const [inv] = await repos.social.listInvites();
    const mine = await repos.game.respondInvite(inv?.id ?? '', true);
    if (!mine) throw new Error('no task');
    return { inviteId: inv?.id ?? '', task: mine };
  };
  const expOf = async () => (await repos.profile.getMe())?.exp ?? 0;

  it('F10: the invitee finishing after the friend gets ×1.5 once; completing again is refused', async () => {
    const { task } = await acceptIncoming();
    jest.setSystemTime(t0 + DEMO_PARTNER_FINISH_MS + 1_000);
    await repos.game.reportProgress(task.id, { steps: 3000 });
    const before = await expOf();
    const r = await repos.game.completeTask(task.id);
    expect(r.settlement.breakdown.duo).toBe(30);
    expect(await expOf()).toBe(before + r.settlement.exp);
    await expect(repos.game.completeTask(task.id)).rejects.toMatchObject({ code: 'not_active' });
    await repos.game.getState(); // 已經用 ×1.5 結算過：之後不會再補發
    expect(await expOf()).toBe(before + r.settlement.exp);
  });

  it('F10: the invitee finishing first is topped up exactly once when the friend finishes', async () => {
    const { task } = await acceptIncoming();
    await repos.game.reportProgress(task.id, { steps: 3000 });
    const solo = await repos.game.completeTask(task.id);
    expect(solo.settlement.breakdown.duo).toBe(0);
    const afterSolo = await expOf();
    jest.setSystemTime(t0 + DEMO_PARTNER_FINISH_MS + 1_000);
    await repos.game.getState();
    const afterTopUp = await expOf();
    expect(afterTopUp).toBeGreaterThan(afterSolo);
    await repos.game.getState();
    await repos.profile.getMe();
    expect(await expOf()).toBe(afterTopUp);
  });

  it('F10: declining creates no task and no reward', async () => {
    const activeBefore = await repos.game.listActiveTasks();
    const expBefore = await expOf();
    await repos.dev?.simulateInvite();
    const [inv] = await repos.social.listInvites();
    expect(await repos.game.respondInvite(inv?.id ?? '', false)).toBeNull();
    const activeAfter = await repos.game.listActiveTasks();
    expect(activeAfter.length).toBe(activeBefore.length);
    expect(await expOf()).toBe(expBefore);
    await expect(repos.game.respondInvite(inv?.id ?? '', true)).rejects.toMatchObject({
      code: 'invite_gone',
    });
  });

  it('F10: an invite from a friend I then block disappears and cannot be accepted', async () => {
    await repos.dev?.simulateInvite();
    const [inv] = await repos.social.listInvites();
    await repos.social.block(star?.id ?? '');
    expect(await repos.social.listInvites()).toEqual([]);
    await expect(repos.game.respondInvite(inv?.id ?? '', true)).rejects.toMatchObject({
      code: 'invite_gone',
    });
  });

  it('F10: blocking the friend I invited before they accept leaves me solo (no bonus later)', async () => {
    const task = await walkWithStar();
    await repos.social.block(star?.id ?? '');
    jest.setSystemTime(t0 + DEMO_AUTO_ACCEPT_MS + DEMO_PARTNER_FINISH_MS + 1_000);
    expect((await repos.game.getTask(task.id))?.partnerId).toBeNull();
    const r = await walkAll(task.id);
    expect(r.settlement.breakdown.duo).toBe(0);
    const exp = await expOf();
    await repos.game.getState();
    expect(await expOf()).toBe(exp);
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
