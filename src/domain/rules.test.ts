import {
  age,
  appleStage,
  bmi,
  bmiCategory,
  bmiDisplay,
  bmr,
  bodyBase,
  clamp,
  clampTargetWeight,
  dailyBudget,
  dailyBudgetDisplay,
  goalModeEligibility,
  healthyRange,
  idealWeight,
  minTargetWeight,
  roundTo,
  suggestedTarget,
  type ActivityLevel,
  type BmiCategory,
  type GoalMode,
  type Sex,
} from './rules';

describe('clamp', () => {
  it('keeps values inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });
});

// docs/03 §10「BMI 與目標」——原封不動
type BmiRow = {
  h: number;
  w: number;
  bmi: number;
  cat: BmiCategory;
  ideal: number;
  range: [number, number];
  mode: GoalMode;
  target: number | null;
};

const BMI_TABLE: BmiRow[] = [
  {
    h: 158,
    w: 60,
    bmi: 24.0,
    cat: 'overweight',
    ideal: 54.9,
    range: [46.2, 59.9],
    mode: 'lose',
    target: 55.0,
  },
  {
    h: 185,
    w: 60,
    bmi: 17.5,
    cat: 'underweight',
    ideal: 75.3,
    range: [63.3, 82.1],
    mode: 'energy',
    target: null,
  },
  {
    h: 170,
    w: 68,
    bmi: 23.5,
    cat: 'healthy',
    ideal: 63.6,
    range: [53.5, 69.4],
    mode: 'maintain',
    target: null,
  },
  {
    h: 165,
    w: 80,
    bmi: 29.4,
    cat: 'obese1',
    ideal: 59.9,
    range: [50.4, 65.3],
    mode: 'lose',
    target: 72.0,
  },
  {
    h: 175,
    w: 95,
    bmi: 31.0,
    cat: 'obese2',
    ideal: 67.4,
    range: [56.7, 73.5],
    mode: 'lose',
    target: 85.5,
  },
  {
    h: 160,
    w: 45,
    bmi: 17.6,
    cat: 'underweight',
    ideal: 56.3,
    range: [47.4, 61.4],
    mode: 'energy',
    target: null,
  },
];

describe('body calculations (docs/03 §10)', () => {
  it.each(BMI_TABLE)('$h cm / $w kg', (row) => {
    const b = bmi(row.h, row.w);
    expect(bmiDisplay(row.h, row.w)).toBe(row.bmi);
    expect(bmiCategory(b)).toBe(row.cat);
    expect(roundTo(idealWeight(row.h), 1)).toBe(row.ideal);
    expect(healthyRange(row.h)).toEqual({ min: row.range[0], max: row.range[1] });
    expect(goalModeEligibility(b, 20).suggested).toBe(row.mode);
    if (row.target !== null) expect(suggestedTarget(row.h, row.w)).toBe(row.target);
  });

  it('minTargetWeight(158) rounds 46.18 up to 46.5', () => {
    expect(minTargetWeight(158)).toBe(46.5);
  });

  it('158 cm / 45 kg is BMI 18.0 (sketch "ideal 45 kg" is the underweight edge)', () => {
    expect(bmiDisplay(158, 45)).toBe(18.0);
  });

  it('under 18 is always energy mode (born 2010, BMI 26)', () => {
    const a = age(2010, 2026);
    expect(a).toBe(16);
    expect(goalModeEligibility(26, a)).toEqual({ allowed: ['energy'], suggested: 'energy' });
  });

  it('age defaults to 20 when birth year is missing', () => {
    expect(age(null, 2026)).toBe(20);
  });

  it('BMI < 18.5 only allows energy; healthy allows maintain or lose; ≥ 24 prefers lose', () => {
    expect(goalModeEligibility(18.4, 25).allowed).toEqual(['energy']);
    expect(goalModeEligibility(18.5, 25)).toEqual({
      allowed: ['maintain', 'lose'],
      suggested: 'maintain',
    });
    expect(goalModeEligibility(24, 25)).toEqual({
      allowed: ['lose', 'maintain'],
      suggested: 'lose',
    });
  });

  it('uses the rounded BMI so number and category agree (18.46 → 18.5 healthy)', () => {
    expect(bmiCategory(18.46)).toBe('healthy');
    expect(bmiCategory(23.96)).toBe('overweight');
  });

  it.each([
    [17, 'underweight'],
    [18.5, 'healthy'],
    [23.9, 'healthy'],
    [24, 'overweight'],
    [26.9, 'overweight'],
    [27, 'obese1'],
    [30, 'obese2'],
    [35, 'obese3'],
  ] as const)('bmiCategory(%s) = %s', (b, cat) => {
    expect(bmiCategory(b)).toBe(cat);
  });

  it.each([
    [17, 'normal', 2],
    [23.9, 'normal', 2],
    [24, 'chubby', 1],
    [26.9, 'chubby', 1],
    [27, 'round', 0],
    [40, 'round', 0],
  ] as const)('BMI %s → body %s, apple %s', (b, base, stage) => {
    expect(bodyBase(b)).toBe(base);
    expect(appleStage(b)).toBe(stage);
  });

  it('target never goes below BMI 18.5 and never above current weight', () => {
    expect(clampTargetWeight(158, 60, 40)).toBe(46.5);
    expect(clampTargetWeight(158, 60, 70)).toBe(60);
    expect(clampTargetWeight(158, 60, 52.3)).toBe(52.5);
    expect(suggestedTarget(158, 50)).toBeGreaterThanOrEqual(minTargetWeight(158));
  });
});

// docs/03 §10「BMR／每日預算」
type BudgetRow = {
  sex: Sex;
  age: number;
  h: number;
  w: number;
  act: ActivityLevel;
  mode: GoalMode;
  bmr: number;
  budget: number;
  display: number;
};

const BUDGET_TABLE: BudgetRow[] = [
  {
    sex: 'female',
    age: 20,
    h: 158,
    w: 60,
    act: 'light',
    mode: 'lose',
    bmr: 1326.5,
    budget: 1326.5,
    display: 1330,
  },
  {
    sex: 'male',
    age: 20,
    h: 175,
    w: 80,
    act: 'moderate',
    mode: 'lose',
    bmr: 1798.75,
    budget: 2288.1,
    display: 2290,
  },
  {
    sex: 'unspecified',
    age: 21,
    h: 165,
    w: 70,
    act: 'light',
    mode: 'lose',
    bmr: 1548.25,
    budget: 1628.8,
    display: 1630,
  },
  {
    sex: 'female',
    age: 20,
    h: 150,
    w: 48,
    act: 'sedentary',
    mode: 'maintain',
    bmr: 1156.5,
    budget: 1387.8,
    display: 1390,
  },
];

describe('BMR and daily budget (docs/03 §10)', () => {
  it.each(BUDGET_TABLE)('$sex $age y $h cm $w kg $act $mode', (row) => {
    const input = {
      sex: row.sex,
      ageYears: row.age,
      heightCm: row.h,
      weightKg: row.w,
      activityLevel: row.act,
      goalMode: row.mode,
    };
    expect(bmr(row.sex, row.age, row.h, row.w)).toBeCloseTo(row.bmr, 2);
    expect(roundTo(dailyBudget(input), 1)).toBe(row.budget);
    expect(dailyBudgetDisplay(input)).toBe(row.display);
  });

  it('lose budget is never below max(BMR, 1200)', () => {
    const input = {
      sex: 'female' as const,
      ageYears: 40,
      heightCm: 145,
      weightKg: 40,
      activityLevel: 'sedentary' as const,
      goalMode: 'lose' as const,
    };
    const base = bmr(input.sex, input.ageYears, input.heightCm, input.weightKg);
    expect(dailyBudget(input)).toBeGreaterThanOrEqual(Math.max(base, 1200));
  });
});
