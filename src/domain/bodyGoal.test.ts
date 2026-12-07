import {
  bodyEditInput,
  bodyEditState,
  bodyGoalSummary,
  isHealthierBase,
  isTargetAllowed,
  parseHeight,
  stepTargetWeight,
} from './bodyGoal';
import { minTargetWeight } from './rules';

const YEAR = 2026;
const adult = { birthYear: 2000, currentYear: YEAR };

describe('bodyGoalSummary', () => {
  it('lose mode shows the stage target, healthy range and ideal weight', () => {
    const s = bodyGoalSummary({
      heightCm: 165,
      weightKg: 80,
      goalMode: 'lose',
      targetWeightKg: 72,
      ...adult,
    });
    expect(s).toEqual({
      mode: 'lose',
      target: 72,
      reached: false,
      range: { min: 50.4, max: 65.3 },
      ideal: 59.9,
    });
  });

  it('lose mode without a stored target falls back to the suggested target (≥ floor)', () => {
    const s = bodyGoalSummary({
      heightCm: 165,
      weightKg: 80,
      goalMode: 'lose',
      targetWeightKg: null,
      ...adult,
    });
    expect(s.mode === 'lose' && s.target).toBe(72);
  });

  it('marks the target as reached without any weight-change number', () => {
    const s = bodyGoalSummary({
      heightCm: 165,
      weightKg: 71,
      goalMode: 'lose',
      targetWeightKg: 72,
      ...adult,
    });
    expect(s).toMatchObject({ mode: 'lose', reached: true });
    expect(Object.keys(s)).not.toContain('lost');
  });

  it('never shows a target below the BMI 18.5 floor even if an old value was stored', () => {
    const s = bodyGoalSummary({
      heightCm: 175,
      weightKg: 70,
      goalMode: 'lose',
      targetWeightKg: 50,
      ...adult,
    });
    expect(s.mode === 'lose' && s.target).toBe(minTargetWeight(175));
  });

  it('maintain mode shows only the healthy range', () => {
    const s = bodyGoalSummary({
      heightCm: 165,
      weightKg: 60,
      goalMode: 'maintain',
      targetWeightKg: null,
      ...adult,
    });
    expect(s).toEqual({ mode: 'maintain', range: { min: 50.4, max: 65.3 } });
  });

  it('energy mode (BMI < 18.5) has no weight numbers at all', () => {
    const s = bodyGoalSummary({
      heightCm: 170,
      weightKg: 50,
      goalMode: 'lose',
      targetWeightKg: 55,
      ...adult,
    });
    expect(s).toEqual({ mode: 'energy', reason: 'bmi' });
  });

  it('energy mode for under 18 regardless of chosen mode', () => {
    const s = bodyGoalSummary({
      heightCm: 165,
      weightKg: 80,
      goalMode: 'lose',
      targetWeightKg: 72,
      birthYear: YEAR - 16,
      currentYear: YEAR,
    });
    expect(s).toEqual({ mode: 'energy', reason: 'age' });
  });
});

describe('parseHeight', () => {
  it('accepts whole centimetres inside HEIGHT_RANGE', () => {
    expect(parseHeight('170')).toBe(170);
    expect(parseHeight(' 165.4 ')).toBe(165);
  });
  it('rejects empty, non-numbers and out-of-range values', () => {
    expect(parseHeight('')).toBeNull();
    expect(parseHeight('abc')).toBeNull();
    expect(parseHeight('119')).toBeNull();
    expect(parseHeight('221')).toBeNull();
  });
});

describe('bodyEditState', () => {
  it('only allows energy mode when BMI < 18.5', () => {
    const s = bodyEditState({
      heightCm: 170,
      weightKg: 50,
      ...adult,
      chosenMode: 'lose',
      target: 50,
    });
    expect(s.allowed).toEqual(['energy']);
    expect(s.mode).toBe('energy');
    expect(s.energyReason).toBe('bmi');
  });

  it('only allows energy mode for under 18', () => {
    const s = bodyEditState({
      heightCm: 165,
      weightKg: 80,
      birthYear: YEAR - 17,
      currentYear: YEAR,
      chosenMode: 'lose',
      target: 72,
    });
    expect(s.allowed).toEqual(['energy']);
    expect(s.energyReason).toBe('age');
  });

  it('lets a healthy adult pick lose or maintain', () => {
    const s = bodyEditState({
      heightCm: 165,
      weightKg: 60,
      ...adult,
      chosenMode: 'lose',
      target: 58,
    });
    expect(s.allowed).toEqual(['maintain', 'lose']);
    expect(s.mode).toBe('lose');
    expect(s.target).toBe(58);
  });

  it('clamps an old target up to the new floor after a taller height', () => {
    // 160 cm 下限 47.5；改 175 cm 下限 57 → 舊目標 50 自動夾到 57
    const s = bodyEditState({
      heightCm: 175,
      weightKg: 70,
      ...adult,
      chosenMode: 'lose',
      target: 50,
    });
    expect(s.minTarget).toBe(57);
    expect(s.target).toBe(57);
    expect(isTargetAllowed(175, s.target)).toBe(true);
  });

  it('never lets the target go above the current weight', () => {
    const s = bodyEditState({
      heightCm: 165,
      weightKg: 70,
      ...adult,
      chosenMode: 'lose',
      target: 80,
    });
    expect(s.maxTarget).toBe(70);
    expect(s.target).toBe(70);
  });
});

describe('stepTargetWeight', () => {
  it('steps by 0.5 kg', () => {
    expect(stepTargetWeight(165, 70, 60, -1)).toEqual({ target: 59.5, blocked: null });
    expect(stepTargetWeight(165, 70, 60, 1)).toEqual({ target: 60.5, blocked: null });
  });
  it('blocks at the BMI 18.5 floor', () => {
    const floor = minTargetWeight(165);
    expect(stepTargetWeight(165, 70, floor, -1)).toEqual({ target: floor, blocked: 'floor' });
  });
  it('blocks at the current weight', () => {
    expect(stepTargetWeight(165, 70, 70, 1)).toEqual({ target: 70, blocked: 'ceiling' });
  });
});

describe('isTargetAllowed', () => {
  it('rejects targets below BMI 18.5', () => {
    expect(isTargetAllowed(170, 53)).toBe(false);
    expect(isTargetAllowed(170, minTargetWeight(170))).toBe(true);
  });
});

describe('bodyEditInput', () => {
  const body = { sex: 'female' as const, activityLevel: 'light' as const, birthYear: 2000 };
  it('keeps a clamped target only in lose mode', () => {
    const state = bodyEditState({
      heightCm: 165,
      weightKg: 70,
      ...adult,
      chosenMode: 'lose',
      target: 40,
    });
    expect(bodyEditInput(body, state, 165, 70)).toEqual({
      heightCm: 165,
      sex: 'female',
      birthYear: 2000,
      activityLevel: 'light',
      goalMode: 'lose',
      targetWeightKg: minTargetWeight(165),
    });
  });
  it('drops the target in maintain and energy mode', () => {
    const maintain = bodyEditState({
      heightCm: 165,
      weightKg: 60,
      ...adult,
      chosenMode: 'maintain',
      target: 58,
    });
    expect(bodyEditInput(body, maintain, 165, 60).targetWeightKg).toBeNull();
    const energy = bodyEditState({
      heightCm: 180,
      weightKg: 55,
      ...adult,
      chosenMode: 'lose',
      target: 55,
    });
    expect(bodyEditInput(body, energy, 180, 55)).toMatchObject({
      goalMode: 'energy',
      targetWeightKg: null,
    });
  });
});

describe('isHealthierBase', () => {
  it('is true only when moving toward normal', () => {
    expect(isHealthierBase('round', 'chubby')).toBe(true);
    expect(isHealthierBase('chubby', 'normal')).toBe(true);
    expect(isHealthierBase('round', 'normal')).toBe(true);
    expect(isHealthierBase('normal', 'normal')).toBe(false);
    expect(isHealthierBase('normal', 'chubby')).toBe(false);
    expect(isHealthierBase('chubby', 'round')).toBe(false);
  });
});
