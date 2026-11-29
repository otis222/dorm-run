import { dailyExerciseUsed, gameDay, repayOptions } from '@/domain/rules';
import { DEFAULT_AVATAR } from '@/domain/types';

import { GameRuleError } from '../errors';
import { createDemoRepos } from './index';

describe('demo game flow (M2 acceptance: 欠 4 點 → 走路 → 完成 → 消風＋EXP)', () => {
  const repos = createDemoRepos();

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'tester', displayName: '測試', avatar: DEFAULT_AVATAR });
  });

  it('debt → accept walking task → progress → complete', async () => {
    const g = await repos.dev!.addDebt(4);
    expect(g).toMatchObject({ debtPoints: 4, puffLevel: 1 });

    const [task] = await repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 12 });
    expect(task).toMatchObject({
      kind: 'steps',
      target: { steps: 4000 },
      repayPoints: 4,
      status: 'accepted',
    });
    expect(await repos.game.listActiveTasks()).toHaveLength(1);

    await expect(repos.game.completeTask(task!.id)).rejects.toEqual(new GameRuleError('not_done'));
    await repos.game.reportProgress(task!.id, { steps: 4200 });
    // 進度不能倒退
    const back = await repos.game.reportProgress(task!.id, { steps: 100 });
    expect(back.progress.steps).toBe(4200);

    const result = await repos.game.completeTask(task!.id);
    expect(result.gameState).toMatchObject({ debtPoints: 0, puffLevel: 0 });
    expect(result.settlement.exp).toBe(40);
    expect(result).toMatchObject({ exp: 40, level: 1, leveledUp: false });
    expect(await repos.game.listActiveTasks()).toHaveLength(0);
    expect((await repos.profile.getMe())?.exp).toBe(40);
  });

  it('postpone only once', async () => {
    await repos.dev!.addDebt(2);
    const [task] = await repos.game.acceptTasks({ kinds: ['home_workout'], deadlineHours: 3 });
    const p = await repos.game.postponeTask(task!.id);
    expect(Date.parse(p.deadlineAt!) - Date.parse(task!.deadlineAt!)).toBe(12 * 3_600_000);
    await expect(repos.game.postponeTask(task!.id)).rejects.toEqual(
      new GameRuleError('already_postponed'),
    );
  });

  it('expired tasks just expire — no EXP lost, no debt added', async () => {
    await repos.dev!.addDebt(3);
    const [task] = await repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 3 });
    jest.useFakeTimers({ now: Date.now() + 4 * 3_600_000 });
    try {
      await repos.dev!.runSchedules();
      expect(await repos.game.listActiveTasks()).toHaveLength(0);
      expect((await repos.game.getTask(task!.id))?.status).toBe('expired');
      expect((await repos.game.getState())?.debtPoints).toBeLessThanOrEqual(3);
      expect((await repos.profile.getMe())?.exp).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('daily steps EXP is claimed once per day', async () => {
    await repos.activity.upsertDaily({ day: '2026-11-27', steps: 6500, source: 'demo' });
    await repos.activity.upsertDaily({ day: '2026-11-27', steps: 100, source: 'demo' }); // 不會變少
    expect((await repos.activity.getRange('2026-11-27', '2026-11-27'))[0]?.steps).toBe(6500);
    expect(await repos.game.claimDailySteps('2026-11-27')).toEqual({ exp: 15 });
    expect(await repos.game.claimDailySteps('2026-11-27')).toEqual({ exp: 0 });
  });

  it('accepting without debt is refused', async () => {
    await expect(repos.game.acceptTasks({ kinds: ['steps'], deadlineHours: 12 })).rejects.toEqual(
      new GameRuleError('no_debt'),
    );
  });

  it('caps home_workout sets at 3 per game day across repeated tasks', async () => {
    await repos.dev!.addDebt(10);
    const [first] = await repos.game.acceptTasks({ kinds: ['home_workout'], deadlineHours: 12 });
    expect(first?.target).toEqual({ sets: 3 });
    await repos.game.reportProgress(first!.id, { sets: 3 });
    await repos.game.completeTask(first!.id);
    // S11 用今天接過的任務（含已完成）算上限 → 畫面上也不會再出現跟練
    const today = await repos.game.listTodayTasks();
    expect(today.map((t) => t.id)).toContain(first!.id);
    const now = Date.now();
    const debt = (await repos.game.getState())?.debtPoints ?? 0;
    expect(debt).toBe(4);
    const kinds = repayOptions(debt, dailyExerciseUsed(today, gameDay(now), now)).map(
      (o) => o.kind,
    );
    expect(kinds).not.toContain('home_workout');
    // 還有 4 點債，但今天跟練 3 組上限已滿 → 不能再接跟練
    await expect(
      repos.game.acceptTasks({ kinds: ['home_workout'], deadlineHours: 12 }),
    ).rejects.toEqual(new GameRuleError('bad_kinds'));
  });
});
