/**
 * 雙人（揪朋友一起還債）：先完成的人在夥伴完成時補發，總數要跟「一次用 duo 結算」一樣。
 */
import { duoTaskKind, duoTopUp, isFullCompletion, settleTask } from './rules';

describe('duoTaskKind', () => {
  it('binds walking first, then workout, then stairs; meal swap cannot be duo', () => {
    expect(duoTaskKind(['meal_swap', 'home_workout'])).toBe('home_workout');
    expect(duoTaskKind(['stairs', 'steps'])).toBe('steps');
    expect(duoTaskKind(['meal_swap'])).toBeNull();
  });
});

describe('isFullCompletion', () => {
  const base = { kind: 'steps' as const, repayPoints: 4 };
  it('only counts completed tasks that reached the target', () => {
    expect(isFullCompletion({ ...base, status: 'completed', progress: { steps: 4000 } })).toBe(
      true,
    );
    expect(isFullCompletion({ ...base, status: 'completed', progress: { steps: 2500 } })).toBe(
      false,
    );
    expect(isFullCompletion({ ...base, status: 'accepted', progress: { steps: 9000 } })).toBe(
      false,
    );
  });
});

describe('duoTopUp', () => {
  it('docs/03 雙人範例：先完成 40 EXP，夥伴完成時補 40 → 共 80', () => {
    const first = settleTask({ debt: 4, earned: 4 });
    expect(first).toMatchObject({ applied: 4, newDebt: 0, exp: 40 });
    const top = duoTopUp({ debt: first.newDebt, earned: 4 });
    expect(top).toMatchObject({ applied: 0, overRepay: 2, exp: 40 });
  });

  it('solo + top-up always equals one duo settlement (no new debt in between)', () => {
    for (let debt = 0; debt <= 15; debt++) {
      for (let earned = 1; earned <= 8; earned++) {
        const duo = settleTask({ debt, earned, duo: true });
        const solo = settleTask({ debt, earned });
        const top = duoTopUp({ debt: solo.newDebt, earned });
        expect(solo.exp + top.exp).toBe(duo.exp);
        expect(top.newDebt).toBe(duo.newDebt);
        expect(solo.applied + top.applied).toBe(duo.applied);
      }
    }
  });

  it('never makes debt negative and gives nothing without progress', () => {
    expect(duoTopUp({ debt: 1, earned: 4 })).toMatchObject({
      applied: 1,
      newDebt: 0,
      overRepay: 1,
    });
    expect(duoTopUp({ debt: 5, earned: 0 }).exp).toBe(0);
  });
});
