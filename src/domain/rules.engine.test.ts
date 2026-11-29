import {
  MAX_ACTIVE_TASKS,
  completionPlan,
  dailyExerciseUsed,
  gameDay,
  isExpired,
  isTaskActive,
  planTasks,
  postponePlan,
  repayOptions,
  taskTitle,
} from './rules';

const NOW = Date.parse('2026-11-27T12:00:00+08:00');
const HOUR = 3_600_000;

describe('planTasks', () => {
  it('rebuilds targets from the current debt (does not trust the app)', () => {
    const r = planTasks({
      debt: 4,
      kinds: ['steps', 'meal_swap'],
      deadlineHours: 12,
      activeCount: 0,
      now: NOW,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.tasks.map((t) => [t.kind, t.target, t.repayPoints])).toEqual([
      ['steps', { steps: 4000 }, 4],
      ['meal_swap', { swaps: 2 }, 2],
    ]);
    expect(Date.parse(r.tasks[0]!.deadlineAt) - NOW).toBe(12 * HOUR);
    expect(r.tasks[0]!.title).toBe('走路 4,000 步');
  });

  it('rejects bad deadlines, duplicate kinds, no debt and too many tasks', () => {
    expect(
      planTasks({ debt: 4, kinds: ['steps'], deadlineHours: 5, activeCount: 0, now: NOW }),
    ).toEqual({ ok: false, error: 'bad_deadline' });
    expect(
      planTasks({ debt: 4, kinds: ['steps', 'steps'], deadlineHours: 3, activeCount: 0, now: NOW }),
    ).toEqual({ ok: false, error: 'bad_kinds' });
    expect(
      planTasks({ debt: 0, kinds: ['steps'], deadlineHours: 3, activeCount: 0, now: NOW }),
    ).toEqual({ ok: false, error: 'no_debt' });
    expect(
      planTasks({
        debt: 4,
        kinds: ['steps'],
        deadlineHours: 3,
        activeCount: MAX_ACTIVE_TASKS,
        now: NOW,
      }),
    ).toEqual({ ok: false, error: 'too_many_tasks' });
  });

  it('demo speed-up shortens the clock', () => {
    const r = planTasks({
      debt: 2,
      kinds: ['steps'],
      deadlineHours: 12,
      activeCount: 0,
      now: NOW,
      hourMs: 60_000,
    });
    expect(r.ok && Date.parse(r.tasks[0]!.deadlineAt) - NOW).toBe(12 * 60_000);
  });

  it('enforces daily exercise caps across multiple tasks on the same game day', () => {
    const today = gameDay(NOW);
    const used = dailyExerciseUsed(
      [
        {
          kind: 'home_workout',
          status: 'completed',
          target: { sets: 2 },
          progress: { sets: 2 },
          repayPoints: 4,
          acceptedAt: new Date(NOW - HOUR).toISOString(),
          deadlineAt: new Date(NOW + 2 * HOUR).toISOString(),
        },
        {
          kind: 'stairs',
          status: 'accepted',
          target: { floors: 15 },
          progress: {},
          repayPoints: 3,
          acceptedAt: new Date(NOW - HOUR).toISOString(),
          deadlineAt: new Date(NOW + 2 * HOUR).toISOString(),
        },
        // 昨天的任務與已取消任務不計入今天
        {
          kind: 'home_workout',
          status: 'completed',
          target: { sets: 3 },
          progress: { sets: 3 },
          repayPoints: 6,
          acceptedAt: new Date(NOW - 24 * HOUR).toISOString(),
          deadlineAt: new Date(NOW - 12 * HOUR).toISOString(),
        },
        {
          kind: 'home_workout',
          status: 'declined',
          target: { sets: 3 },
          progress: {},
          repayPoints: 6,
          acceptedAt: new Date(NOW - HOUR).toISOString(),
          deadlineAt: new Date(NOW + 2 * HOUR).toISOString(),
        },
      ],
      today,
      NOW,
    );
    expect(used).toEqual({ sets: 2, stairsPoints: 3 });
    const opts = repayOptions(6, used);
    expect(opts.find((o) => o.kind === 'home_workout')).toMatchObject({
      target: { sets: 1 },
      repayPoints: 2,
      pairWithWalk: true,
    });
    expect(opts.find((o) => o.kind === 'stairs')).toMatchObject({
      target: { floors: 5 },
      repayPoints: 1,
    });

    // 今天已滿 3 組跟練與 4 點樓梯 → 拒絕再開同類任務
    expect(
      planTasks({
        debt: 4,
        kinds: ['home_workout'],
        deadlineHours: 12,
        activeCount: 0,
        now: NOW,
        dailyUsed: { sets: 3, stairsPoints: 4 },
      }),
    ).toEqual({ ok: false, error: 'bad_kinds' });
    expect(
      planTasks({
        debt: 4,
        kinds: ['stairs'],
        deadlineHours: 12,
        activeCount: 0,
        now: NOW,
        dailyUsed: { sets: 3, stairsPoints: 4 },
      }),
    ).toEqual({ ok: false, error: 'bad_kinds' });
  });
});

const active = {
  status: 'accepted',
  deadlineAt: new Date(NOW + 2 * HOUR).toISOString(),
  postponed: false,
  kind: 'steps' as const,
  progress: { steps: 2500 },
  repayPoints: 4,
};

describe('postponePlan', () => {
  it('adds 12 hours once', () => {
    const r = postponePlan(active, NOW);
    expect(r).toEqual({ ok: true, deadlineAt: new Date(NOW + 14 * HOUR).toISOString() });
    expect(postponePlan({ ...active, postponed: true }, NOW)).toEqual({
      ok: false,
      error: 'already_postponed',
    });
  });

  it('cannot postpone an expired task', () => {
    expect(postponePlan(active, NOW + 3 * HOUR)).toEqual({ ok: false, error: 'not_active' });
  });
});

describe('completionPlan', () => {
  it('requires the target unless partial', () => {
    expect(completionPlan({ task: active, partial: false, debt: 4, now: NOW })).toEqual({
      ok: false,
      error: 'not_done',
    });
    const done = completionPlan({
      task: { ...active, progress: { steps: 4100 } },
      partial: false,
      debt: 4,
      now: NOW,
    });
    expect(done).toMatchObject({
      ok: true,
      status: 'completed',
      earned: 4,
      settlement: { newDebt: 0, exp: 40 },
    });
  });

  it('「先還這些」floors the progress (2,500 步 → 2 點)', () => {
    const r = completionPlan({ task: active, partial: true, debt: 4, now: NOW });
    expect(r).toMatchObject({
      ok: true,
      status: 'completed',
      earned: 2,
      settlement: { applied: 2, newDebt: 2, exp: 30 },
    });
  });

  it('partial with no progress ends the task with nothing (declined)', () => {
    const r = completionPlan({
      task: { ...active, progress: {} },
      partial: true,
      debt: 4,
      now: NOW,
    });
    expect(r).toMatchObject({
      ok: true,
      status: 'declined',
      earned: 0,
      settlement: { exp: 0, newDebt: 4 },
    });
  });

  it('expired tasks cannot be completed and are only marked expired (no penalty)', () => {
    expect(completionPlan({ task: active, partial: true, debt: 4, now: NOW + 3 * HOUR })).toEqual({
      ok: false,
      error: 'not_active',
    });
    expect(isExpired(active, NOW + 3 * HOUR)).toBe(true);
    expect(isTaskActive(active, NOW)).toBe(true);
  });
});

describe('taskTitle', () => {
  it('formats titles for each kind', () => {
    expect(taskTitle('home_workout', { sets: 2 })).toBe('居家跟練 2 組');
    expect(taskTitle('stairs', { floors: 20 })).toBe('爬樓梯 20 層');
    expect(taskTitle('meal_swap', { swaps: 2 })).toBe('飲食替代 2 次');
  });
});
