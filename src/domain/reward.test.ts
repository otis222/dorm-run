import { hasReward, rewardSummary } from './reward';
import { expForLevel, settleTask } from './rules';
import type { Task } from './types';

const task = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  kind: 'steps',
  title: '走路',
  target: { steps: 4000 },
  progress: { steps: 4000 },
  repayPoints: 4,
  status: 'completed',
  sourceMealId: null,
  partnerId: null,
  acceptedAt: null,
  deadlineAt: null,
  postponed: false,
  completedAt: null,
  ...over,
});

const game = (debtPoints: number) => ({
  debtPoints,
  puffLevel: 0 as const,
  healthScore: 0,
  streakDays: 0,
  updatedAt: '2026-12-16T00:00:00Z',
});

describe('hasReward', () => {
  const settlement = settleTask({ debt: 6, earned: 4 });
  it('opens the gift only for a finished task that earned EXP', () => {
    expect(hasReward({ task: task(), settlement })).toBe(true);
  });
  it('keeps the plain sparkles for “先還一部分”', () => {
    expect(hasReward({ task: task({ progress: { steps: 2500 } }), settlement })).toBe(false);
  });
  it('no gift without EXP', () => {
    expect(hasReward({ task: task(), settlement: { ...settlement, exp: 0 } })).toBe(false);
  });
});

describe('rewardSummary', () => {
  it('shows EXP, repaid points and how far the next level is', () => {
    const settlement = settleTask({ debt: 6, earned: 4 });
    const exp = expForLevel(3) + 40; // Lv.3 本級要 200 EXP
    const r = rewardSummary({ settlement, gameState: game(2), exp, level: 3, leveledUp: false });
    expect(r).toMatchObject({
      exp: settlement.exp,
      duo: false,
      repaid: 4,
      cleared: false,
      level: 3,
      toNext: 160,
    });
    expect(r.progress).toBeCloseTo(0.2);
  });

  it('duo and cleared', () => {
    const settlement = settleTask({ debt: 4, earned: 4, duo: true });
    const r = rewardSummary({
      settlement,
      gameState: game(0),
      exp: 50,
      level: 1,
      leveledUp: false,
    });
    expect(r.duo).toBe(true);
    expect(r.cleared).toBe(true);
  });

  it('energy mode never mentions debt', () => {
    const settlement = settleTask({ debt: 4, earned: 4 });
    const r = rewardSummary(
      { settlement, gameState: game(0), exp: 50, level: 1, leveledUp: false },
      { energy: true },
    );
    expect(r.repaid).toBe(0);
    expect(r.cleared).toBe(false);
    expect(r.exp).toBeGreaterThan(0);
  });
});
