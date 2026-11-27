/**
 * docs/03 §10 測試數據（遊戲規則部分）——原封不動。
 * 身體計算的測試在 rules.test.ts。
 */
import {
  addDebt,
  applyDailyDebtCap,
  complexion,
  dailyBudget,
  dailyDecay,
  dailyStepsExp,
  decaysBetween,
  earnedPoints,
  estimateActiveKcal,
  estimateDistanceM,
  expForLevel,
  gameDay,
  healthScore,
  levelFromExp,
  levelProgress,
  mealDebtPoints,
  mealLoggedExp,
  mergeProgress,
  nextDecayAt,
  puffLevel,
  repayOptions,
  settleTask,
  spriteReaction,
  streakExp,
  taipeiDate,
  taskProgressRatio,
  type MealSlot,
} from './rules';

// 女、20 歲、158 cm、60 kg、輕度、lose → 1326.5
const BUDGET = dailyBudget({
  sex: 'female',
  ageYears: 20,
  heightCm: 158,
  weightKg: 60,
  activityLevel: 'light',
  goalMode: 'lose',
});

describe('meal → debt points (docs/03 §10)', () => {
  it('uses the 1326.5 kcal budget from the BMR table', () => {
    expect(BUDGET).toBeCloseTo(1326.5, 1);
  });

  const MEALS: {
    name: string;
    slot: MealSlot;
    kcal: number;
    tags: string[];
    points: number;
    sprite: string;
  }[] = [
    {
      name: '麥當勞套餐',
      slot: 'lunch',
      kcal: 720,
      tags: ['fried', 'sugary_drink'],
      points: 4,
      sprite: 'sugary',
    },
    {
      name: '全糖珍奶 700ml',
      slot: 'snack',
      kcal: 550,
      tags: ['sugary_drink'],
      points: 5,
      sprite: 'sugary',
    },
    { name: '宵夜雞排', slot: 'late_night', kcal: 650, tags: ['fried'], points: 6, sprite: 'late' },
    {
      name: '自助餐（多菜）',
      slot: 'lunch',
      kcal: 450,
      tags: ['veggie'],
      points: 0,
      sprite: 'proud',
    },
    { name: '宵夜蘋果', slot: 'late_night', kcal: 90, tags: [], points: 0, sprite: 'ok' },
  ];

  it.each(MEALS)('$name → $points 點、$sprite', (m) => {
    const points = mealDebtPoints({
      kcal: m.kcal,
      slot: m.slot,
      tags: m.tags,
      dailyBudget: BUDGET,
      goalMode: 'lose',
    });
    expect(points).toBe(m.points);
    expect(spriteReaction({ goalMode: 'lose', points, tags: m.tags, slot: m.slot })).toBe(m.sprite);
  });

  it('daily cap: 麥當勞 4、珍奶 5、雞排 6 → 實際新增 4、5、1', () => {
    let added = 0;
    const actual = [4, 5, 6].map((p) => {
      const a = applyDailyDebtCap(p, added);
      added += a;
      return a;
    });
    expect(actual).toEqual([4, 5, 1]);
  });

  it('energy mode: any meal → 0 points and the energy sprite', () => {
    const points = mealDebtPoints({
      kcal: 1500,
      slot: 'late_night',
      tags: ['fried', 'sugary_drink'],
      dailyBudget: BUDGET,
      goalMode: 'energy',
    });
    expect(points).toBe(0);
    expect(
      spriteReaction({ goalMode: 'energy', points, tags: ['fried'], slot: 'late_night' }),
    ).toBe('energy');
  });

  it('total debt is capped at 15', () => {
    expect(addDebt(12, 6)).toBe(15);
    expect(addDebt(3, 4)).toBe(7);
  });
});

describe('puff and decay (docs/03 §10)', () => {
  it.each([
    [0, 0],
    [1, 1],
    [4, 1],
    [5, 2],
    [9, 2],
    [10, 3],
    [15, 3],
  ])('puffLevel(%i) = %i', (debt, puff) => {
    expect(puffLevel(debt)).toBe(puff);
  });

  it.each([
    [7, 3],
    [3, 1],
    [1, 0],
    [15, 7],
  ])('dailyDecay(%i) = %i', (debt, remain) => {
    expect(dailyDecay(debt)).toBe(remain);
  });
});

describe('repay options (docs/03 §10)', () => {
  it('repayOptions(5) → 走路 5,000 步｜跟練 3 組｜飲食替代 2 點｜樓梯 20 層', () => {
    const o = repayOptions(5);
    expect(o.map((x) => x.target)).toEqual([
      { steps: 5000 },
      { sets: 3 },
      { swaps: 2 },
      { floors: 20 },
    ]);
    expect(o[1]?.pairWithWalk).toBeUndefined();
  });

  it('repayOptions(8) → 走路 8,000 步｜跟練 3 組（附註可搭配走路）｜飲食替代 2 點｜樓梯 20 層', () => {
    const o = repayOptions(8);
    expect(o.map((x) => x.target)).toEqual([
      { steps: 8000 },
      { sets: 3 },
      { swaps: 2 },
      { floors: 20 },
    ]);
    expect(o[1]?.pairWithWalk).toBe(true);
  });

  it('walking is capped at 15,000 steps and no options without debt', () => {
    expect(repayOptions(15)[0]?.target).toEqual({ steps: 15000 });
    expect(repayOptions(0)).toEqual([]);
  });
});

describe('task progress and settlement', () => {
  it('earned points floor the progress and respect daily caps', () => {
    expect(earnedPoints('steps', { steps: 3999 }, 4)).toBe(3);
    expect(earnedPoints('steps', { steps: 9000 }, 4)).toBe(4);
    expect(earnedPoints('home_workout', { sets: 5 }, 6)).toBe(6);
    expect(earnedPoints('stairs', { floors: 26 }, 4)).toBe(4);
    expect(earnedPoints('meal_swap', { swaps: 1 }, 2)).toBe(1);
  });

  it('progress only goes up', () => {
    expect(mergeProgress({ steps: 3000 }, { steps: 1200 })).toEqual({ steps: 3000 });
    expect(mergeProgress({ steps: 3000 }, { steps: 3500.7 })).toEqual({ steps: 3500 });
  });

  it('progress ratio', () => {
    expect(taskProgressRatio('steps', { steps: 2000 }, { steps: 4000 })).toBe(0.5);
    expect(taskProgressRatio('stairs', { floors: 40 }, { floors: 20 })).toBe(1);
  });

  it('雙人：債 4、走完 4,000 步且夥伴也完成 → 還 6、債歸 0、超額 2 → EXP 80', () => {
    const s = settleTask({ debt: 4, earned: 4, duo: true });
    expect(s).toMatchObject({ applied: 4, newDebt: 0, overRepay: 2, exp: 80 });
  });

  it('solo: 20 + 5 × applied; debt never goes negative; over-repay → 5 EXP each', () => {
    expect(settleTask({ debt: 4, earned: 4 })).toMatchObject({ newDebt: 0, exp: 40 });
    expect(settleTask({ debt: 5, earned: 6 })).toMatchObject({
      applied: 5,
      newDebt: 0,
      overRepay: 1,
      exp: 50,
    });
    expect(settleTask({ debt: 4, earned: 2 })).toMatchObject({ applied: 2, newDebt: 2, exp: 30 });
  });

  it('「先還這些」with no progress gives nothing', () => {
    expect(settleTask({ debt: 4, earned: 0 })).toMatchObject({ applied: 0, newDebt: 4, exp: 0 });
  });
});

describe('health score and complexion (docs/03 §10)', () => {
  it('3 天、記錄 5 餐、平均 4,500 步、債 4 → 74（glow）', () => {
    const s = healthScore({ days: 3, meals: 5, avgSteps: 4500, debt: 4 });
    expect(s).toBe(74);
    expect(complexion(s, 4)).toEqual({ complexion: 'glow', pimples: false });
  });

  it('3 天、記錄 1 餐、平均 1,000 步、債 12 → 12（tired＋痘痘）', () => {
    const s = healthScore({ days: 3, meals: 1, avgSteps: 1000, debt: 12 });
    expect(s).toBe(12);
    expect(complexion(s, 12)).toEqual({ complexion: 'tired', pimples: true });
  });

  it('normal band and new users with fewer days', () => {
    expect(complexion(55, 2)).toEqual({ complexion: 'normal', pimples: false });
    expect(healthScore({ days: 1, meals: 2, avgSteps: 6000, debt: 0 })).toBe(100);
  });
});

describe('EXP and levels (docs/03 §10)', () => {
  it.each([
    [0, 1],
    [99, 1],
    [100, 2],
    [249, 2],
    [250, 3],
    [700, 5],
    [2700, 10],
    [10450, 20],
  ])('levelFromExp(%i) = %i', (exp, level) => {
    expect(levelFromExp(exp)).toBe(level);
  });

  it('level progress uses 100 + 50 × (L − 1) per level', () => {
    expect(levelProgress(120)).toEqual({ level: 2, into: 20, needed: 150 });
    expect(expForLevel(1)).toBe(0);
  });

  it('meal / steps / streak EXP', () => {
    expect(mealLoggedExp(4)).toBe(10);
    expect(mealLoggedExp(5)).toBe(0);
    expect(dailyStepsExp(5999)).toBe(0);
    expect(dailyStepsExp(6000)).toBe(15);
    expect([1, 2, 3, 4, 7, 10, 14, 21].map(streakExp)).toEqual([0, 0, 30, 0, 80, 0, 80, 80]);
  });
});

describe('estimates (docs/03 §10)', () => {
  it('estimateActiveKcal', () => {
    expect(estimateActiveKcal(10000, 60)).toBe(300);
    expect(estimateActiveKcal(3000, 60)).toBe(90);
    expect(estimateActiveKcal(10000, 80)).toBe(400);
  });

  it('estimateDistanceM', () => {
    expect(estimateDistanceM(10000, 160)).toBe(6640);
  });
});

describe('game day (docs/03 §10)', () => {
  it('台北 2026-11-26 01:30 → 遊戲日 2026-11-25', () => {
    expect(gameDay('2026-11-26T01:30:00+08:00')).toBe('2026-11-25');
  });

  it('台北 2026-11-26 04:00 → 2026-11-26', () => {
    expect(gameDay('2026-11-26T04:00:00+08:00')).toBe('2026-11-26');
  });

  it('calendar day and next 04:00 decay', () => {
    expect(taipeiDate('2026-11-26T01:30:00+08:00')).toBe('2026-11-26');
    expect(nextDecayAt('2026-11-26T01:30:00+08:00').toISOString()).toBe('2026-11-25T20:00:00.000Z');
    expect(nextDecayAt('2026-11-26T04:00:00+08:00').toISOString()).toBe('2026-11-26T20:00:00.000Z');
  });

  it('decaysBetween counts 04:00 crossings', () => {
    expect(decaysBetween('2026-11-26T03:00:00+08:00', '2026-11-26T05:00:00+08:00')).toBe(1);
    expect(decaysBetween('2026-11-26T05:00:00+08:00', '2026-11-28T05:00:00+08:00')).toBe(2);
    expect(decaysBetween('2026-11-26T05:00:00+08:00', '2026-11-26T23:00:00+08:00')).toBe(0);
  });
});
