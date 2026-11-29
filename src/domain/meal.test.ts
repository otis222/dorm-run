import {
  DEFAULT_IMPACT,
  DEFAULT_SUGGESTION,
  MAX_MEAL_ITEMS,
  effectiveGoalMode,
  filterAiText,
  mealOutcome,
  mealTags,
  mealTotals,
  ruleSuggestion,
  sanitizeMealAnalysis,
  scaleMealItem,
  slotAt,
  slotForHour,
  streakDays,
  taipeiYear,
  type MealItem,
  type MealOutcomeInput,
} from './rules';

const MCD = {
  is_food: true,
  brand: '麥當勞',
  items: [
    {
      name: '大麥克',
      portion: '1 個',
      kcal: 530,
      protein_g: 25,
      fat_g: 27,
      carbs_g: 46,
      flags: ['processed'],
      confidence: 0.85,
    },
    {
      name: '薯條（中）',
      portion: '1 份',
      kcal: 330,
      protein_g: 4,
      fat_g: 16,
      carbs_g: 42,
      flags: ['fried'],
      confidence: 0.8,
    },
    {
      name: '可樂（中）',
      portion: '1 杯',
      kcal: 210,
      protein_g: 0,
      fat_g: 0,
      carbs_g: 53,
      flags: ['sugary_drink', 'yummy'],
      confidence: 0.9,
    },
  ],
  suggestion: '薯條可以換成玉米杯，飲料改無糖～',
  impact: '常吃油炸配含糖飲料，熱量和油脂容易超標，也比較容易覺得累。',
};

describe('sanitizeMealAnalysis（AI 輸出驗證）', () => {
  it('keeps valid items, drops unknown flags, keeps brand and texts', () => {
    const a = sanitizeMealAnalysis(MCD);
    expect(a?.isFood).toBe(true);
    expect(a?.brand).toBe('麥當勞');
    expect(a?.items).toHaveLength(3);
    expect(a?.items[2]?.flags).toEqual(['sugary_drink']);
    expect(a?.items[0]?.scale).toBe(1);
    expect(a?.suggestion).toBe(MCD.suggestion);
  });

  it('clamps numbers, parses numeric strings, truncates long names, drops nameless items', () => {
    const a = sanitizeMealAnalysis({
      items: [
        { name: '超大份量的豪華海陸雙拼鐵板麵加起司加蛋加熱狗', kcal: 5000, protein_g: -3 },
        { name: '  ', kcal: 100 },
        { name: '白飯', kcal: '280.4', carbs_g: '62' },
      ],
    });
    expect(a?.items).toHaveLength(2);
    expect(Array.from(a?.items[0]?.name ?? '')).toHaveLength(20);
    expect(a?.items[0]?.kcal).toBe(3000);
    expect(a?.items[0]?.protein_g).toBe(0);
    expect(a?.items[0]?.portion).toBe('1 份');
    expect(a?.items[1]).toMatchObject({ name: '白飯', kcal: 280, carbs_g: 62, confidence: 0.5 });
  });

  it('caps the number of items', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ name: `菜${i}`, kcal: 10 }));
    expect(sanitizeMealAnalysis({ items: many })?.items).toHaveLength(MAX_MEAL_ITEMS);
  });

  it('not food → no items; garbage → null', () => {
    expect(sanitizeMealAnalysis({ ...MCD, is_food: false })).toMatchObject({
      isFood: false,
      items: [],
    });
    expect(sanitizeMealAnalysis({ is_food: true, items: [] })?.isFood).toBe(false);
    expect(sanitizeMealAnalysis('{"is_food":true}')).toBeNull();
    expect(sanitizeMealAnalysis(null)).toBeNull();
  });

  it('banned words or over-long texts fall back to the default sentence', () => {
    const a = sanitizeMealAnalysis({ ...MCD, suggestion: '晚餐不吃就好', impact: '胖子要小心' });
    expect(a?.suggestion).toBe(DEFAULT_SUGGESTION);
    expect(a?.impact).toBe(DEFAULT_IMPACT);
    expect(filterAiText('先餓一下再說', 'x', 40)).toBe('x');
    expect(filterAiText('吃了要跑步抵銷', 'x', 40)).toBe('x');
    expect(filterAiText('別有罪惡感，明天不要吃就好', 'x', 40)).toBe('x');
    expect(filterAiText('這是懲罰你的警告', 'x', 40)).toBe('x');
    expect(filterAiText('今天失敗了，改禁食一天', 'x', 40)).toBe('x');
    expect(filterAiText('一'.repeat(41), 'x', 40)).toBe('x');
    expect(filterAiText(42, 'x', 40)).toBe('x');
    expect(filterAiText(' 加一份燙青菜 ', 'x', 40)).toBe('加一份燙青菜');
  });

  it('taipeiYear follows Asia/Taipei New Year boundary', () => {
    expect(taipeiYear('2026-12-31T15:59:59Z')).toBe(2026);
    expect(taipeiYear('2026-12-31T16:00:00Z')).toBe(2027);
  });
});

describe('品項：份量、加總、標籤、餐別', () => {
  const fries = sanitizeMealAnalysis(MCD)?.items[1] as MealItem;

  it('scales from the original estimate and can be scaled again', () => {
    const big = scaleMealItem(fries, 1.5);
    expect(big).toMatchObject({ kcal: 495, fat_g: 24, scale: 1.5 });
    const half = scaleMealItem(big, 0.5);
    expect(half).toMatchObject({ kcal: 165, fat_g: 8, scale: 0.5 });
    expect(scaleMealItem(fries, 3).scale).toBe(1);
  });

  it('totals and tags (late night adds a tag)', () => {
    const items = sanitizeMealAnalysis(MCD)?.items ?? [];
    expect(mealTotals(items)).toEqual({ kcal: 1070, protein_g: 29, fat_g: 43, carbs_g: 141 });
    expect(mealTags(items, 'lunch')).toEqual(['fried', 'sugary_drink', 'processed']);
    expect(mealTags(items, 'late_night')).toContain('late_night');
  });

  it('rule suggestion for manual meals never says eat less', () => {
    expect(ruleSuggestion(['sugary_drink', 'fried'])).toContain('無糖');
    expect(ruleSuggestion(['fried'])).toContain('青菜');
    expect(ruleSuggestion([])).toContain('青菜');
    expect(ruleSuggestion(['veggie'])).toBe('這餐有菜有料，繼續保持～');
    for (const tags of [['sugary_drink'], ['fried'], ['dessert'], [], ['veggie']]) {
      expect(filterAiText(ruleSuggestion(tags), 'x', 40)).not.toBe('x');
    }
  });

  it('slot by Taipei hour', () => {
    expect([4, 5, 9, 10, 13, 14, 16, 17, 20, 21, 23, 0].map(slotForHour)).toEqual([
      'late_night',
      'breakfast',
      'breakfast',
      'lunch',
      'lunch',
      'snack',
      'snack',
      'dinner',
      'dinner',
      'late_night',
      'late_night',
      'late_night',
    ]);
    expect(slotAt('2026-11-27T04:40:00Z')).toBe('lunch'); // 台北 12:40
    expect(slotAt('2026-11-27T15:30:00Z')).toBe('late_night'); // 台北 23:30
    expect(slotAt('2026-11-26T22:00:00Z')).toBe('breakfast'); // 台北 06:00
  });
});

describe('effectiveGoalMode（伺服器重新判斷，不信任 App）', () => {
  it('underweight or under 18 → energy no matter what was chosen', () => {
    expect(effectiveGoalMode('lose', 17.9, 20)).toBe('energy');
    expect(effectiveGoalMode('lose', 25, 17)).toBe('energy');
  });
  it('chosen mode is kept only when allowed', () => {
    expect(effectiveGoalMode('lose', 22, 20)).toBe('lose');
    expect(effectiveGoalMode('energy', 22, 20)).toBe('maintain');
    expect(effectiveGoalMode(null, 26, 20)).toBe('lose');
  });
  it('missing body data → energy (no debt)', () => {
    expect(effectiveGoalMode('lose', null, 20)).toBe('energy');
  });
});

describe('streakDays', () => {
  it('counts back from today until a gap', () => {
    expect(streakDays(['2026-11-25', '2026-11-26', '2026-11-27'], '2026-11-27')).toBe(3);
    expect(streakDays(['2026-11-24', '2026-11-26', '2026-11-27'], '2026-11-27')).toBe(2);
    expect(streakDays(['2026-11-26'], '2026-11-27')).toBe(0);
    expect(streakDays(['2026-11-30', '2026-12-01'], '2026-12-01')).toBe(2); // 跨月
  });
});

describe('mealOutcome（一餐的結果）', () => {
  const items = sanitizeMealAnalysis(MCD)?.items ?? [];
  const base: MealOutcomeInput = {
    items,
    slot: 'lunch',
    goalMode: 'maintain',
    dailyBudget: 2000,
    debt: 0,
    addedDayOther: 0,
    previousApplied: 0,
    loggedTodayOther: 0,
    rewarded: false,
    loggedDays: [],
    mealDay: '2026-11-27',
    today: '2026-11-27',
  };

  it('McDonald’s lunch: 3 over-budget + sugary + fried = 5 points', () => {
    // 午餐預算 2000 × 0.35 × 1.15 = 805；超過 265 → 3 點
    const o = mealOutcome(base);
    expect(o).toMatchObject({
      kcal: 1070,
      deserved: 5,
      points: 5,
      debtDelta: 5,
      debtAfter: 5,
      puffLevel: 2,
      reaction: 'sugary',
      exp: 10,
      streak: 1,
      streakExp: 0,
    });
  });

  it('daily cap 10 and total cap 15', () => {
    expect(mealOutcome({ ...base, addedDayOther: 8 })).toMatchObject({ deserved: 2, points: 2 });
    expect(mealOutcome({ ...base, addedDayOther: 10 })).toMatchObject({
      deserved: 0,
      debtDelta: 0,
    });
    expect(mealOutcome({ ...base, debt: 14 })).toMatchObject({
      deserved: 5,
      points: 1,
      debtDelta: 1,
      debtAfter: 15,
    });
  });

  it('energy mode never creates debt', () => {
    const o = mealOutcome({ ...base, goalMode: 'energy' });
    expect(o).toMatchObject({ deserved: 0, points: 0, debtDelta: 0, reaction: 'energy' });
  });

  it('editing items gives back the difference', () => {
    const salad = sanitizeMealAnalysis({
      items: [{ name: '雞胸沙拉', kcal: 380, flags: ['veggie', 'high_protein'] }],
    })?.items;
    const o = mealOutcome({
      ...base,
      items: salad ?? [],
      debt: 7,
      previousApplied: 5,
      rewarded: true,
    });
    expect(o).toMatchObject({
      deserved: 0,
      points: 0,
      debtDelta: -5,
      debtAfter: 2,
      reaction: 'proud',
      exp: 0,
    });
  });

  it('meal EXP stops after 5 a day; streak bonus on day 3', () => {
    expect(mealOutcome({ ...base, loggedTodayOther: 5 }).exp).toBe(0);
    const o = mealOutcome({ ...base, loggedDays: ['2026-11-25', '2026-11-26'] });
    expect(o).toMatchObject({ streak: 3, streakExp: 30 });
    // 今天已經記錄過 → 不再發連續獎勵
    expect(mealOutcome({ ...base, loggedDays: ['2026-11-26', '2026-11-27'] }).streakExp).toBe(0);
    // 補拍昨天的餐 → 不算今天第一次
    expect(mealOutcome({ ...base, mealDay: '2026-11-26' }).streakExp).toBe(0);
  });
});
