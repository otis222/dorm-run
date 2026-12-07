/**
 * G3／F06「我的」身體資料：小目標摘要、編輯表單、體型進化判斷。
 * 只呼叫 rules.ts（BMI、下限、模式資格都在那裡），這裡只負責組合；不 import React Native。
 * 這些結果只給本人看（好友頁、動態、分享卡都不能用）。
 */
import {
  ADULT_AGE,
  HEIGHT_RANGE,
  WEIGHT_RANGE,
  age,
  bmi,
  clampTargetWeight,
  effectiveGoalMode,
  goalModeEligibility,
  healthyRange,
  idealWeight,
  minTargetWeight,
  roundTo,
  roundToStep,
  suggestedTarget,
  type BodyBase,
  type GoalMode,
} from './rules';
import type { BodyInput, BodyProfile } from './types';

export type EnergyReason = 'age' | 'bmi';

export type BodyGoalSummary =
  | {
      mode: 'lose';
      /** 第一階段目標（一定 ≥ BMI 18.5 下限） */
      target: number;
      /** 目前體重已經 ≤ 目標：中性提示「可以設下一階段或改維持」，不顯示減了多少 */
      reached: boolean;
      range: { min: number; max: number };
      ideal: number;
    }
  | { mode: 'maintain'; range: { min: number; max: number } }
  | { mode: 'energy'; reason: EnergyReason };

function energyReason(ageYears: number): EnergyReason {
  return ageYears < ADULT_AGE ? 'age' : 'bmi';
}

/** 身體資料卡的小目標：依目前（伺服器會重新判斷的）模式決定要顯示什麼；能量模式不給任何減重數字 */
export function bodyGoalSummary(input: {
  heightCm: number;
  weightKg: number;
  goalMode: GoalMode;
  targetWeightKg: number | null;
  birthYear: number | null;
  currentYear: number;
}): BodyGoalSummary {
  const { heightCm, weightKg } = input;
  const ageYears = age(input.birthYear, input.currentYear);
  const mode = effectiveGoalMode(input.goalMode, bmi(heightCm, weightKg), ageYears);
  if (mode === 'energy') return { mode, reason: energyReason(ageYears) };
  const range = healthyRange(heightCm);
  if (mode === 'maintain') return { mode, range };
  const target = Math.max(
    input.targetWeightKg ?? suggestedTarget(heightCm, weightKg),
    minTargetWeight(heightCm),
  );
  return {
    mode,
    target,
    reached: weightKg <= target,
    range,
    ideal: roundTo(idealWeight(heightCm), 1),
  };
}

/** 身高輸入：整數公分、在 HEIGHT_RANGE 內，否則 null */
export function parseHeight(text: string): number | null {
  const v = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(v) || text.trim() === '') return null;
  const snapped = roundToStep(v, HEIGHT_RANGE.step);
  return snapped >= HEIGHT_RANGE.min && snapped <= HEIGHT_RANGE.max ? snapped : null;
}

export type BodyEditState = {
  /** 能量模式＝不能選、不顯示目標 */
  allowed: GoalMode[];
  mode: GoalMode;
  energyReason: EnergyReason | null;
  /** 目標下限（BMI 18.5）與上限（目前體重） */
  minTarget: number;
  maxTarget: number;
  /** 已夾回合法範圍的目標（只在 lose 有意義） */
  target: number;
};

/**
 * 編輯表單目前的狀態：身高改了 → 下限跟著變，舊目標自動夾回 [下限, 目前體重]
 * （不然 DB 的 body_profiles_target_min 會拒絕）。BMI < 18.5 或未滿 18 → 只有能量模式。
 */
export function bodyEditState(input: {
  heightCm: number;
  weightKg: number;
  birthYear: number | null;
  currentYear: number;
  chosenMode: GoalMode;
  target: number;
}): BodyEditState {
  const { heightCm, weightKg } = input;
  const ageYears = age(input.birthYear, input.currentYear);
  const eligibility = goalModeEligibility(bmi(heightCm, weightKg), ageYears);
  const mode = eligibility.allowed.includes(input.chosenMode)
    ? input.chosenMode
    : eligibility.suggested;
  const minTarget = minTargetWeight(heightCm);
  return {
    allowed: eligibility.allowed,
    mode,
    energyReason: mode === 'energy' ? energyReason(ageYears) : null,
    minTarget,
    maxTarget: Math.max(minTarget, roundToStep(weightKg, WEIGHT_RANGE.step)),
    target: clampTargetWeight(heightCm, weightKg, input.target),
  };
}

/** ±0.5 kg 步進；碰到下限（BMI 18.5）或上限（目前體重）時不動，並回報被擋在哪一邊 */
export function stepTargetWeight(
  heightCm: number,
  weightKg: number,
  target: number,
  dir: 1 | -1,
): { target: number; blocked: 'floor' | 'ceiling' | null } {
  const current = clampTargetWeight(heightCm, weightKg, target);
  const next = clampTargetWeight(heightCm, weightKg, current + dir * WEIGHT_RANGE.step);
  if (next !== current) return { target: next, blocked: null };
  return { target: current, blocked: dir < 0 ? 'floor' : 'ceiling' };
}

/** 存檔前的最後檢查：目標低於下限一律擋（理論上步進鍵到不了，這裡防呆） */
export function isTargetAllowed(heightCm: number, target: number): boolean {
  return target >= minTargetWeight(heightCm);
}

/** 編輯完要寫進 DB 的身體資料：性別、活動量沿用；模式用伺服器同一套判斷；只有減重模式有目標 */
export function bodyEditInput(
  body: Pick<BodyProfile, 'sex' | 'activityLevel' | 'birthYear'>,
  state: BodyEditState,
  heightCm: number,
  weightKg: number,
): BodyInput {
  return {
    heightCm,
    sex: body.sex,
    birthYear: body.birthYear,
    activityLevel: body.activityLevel,
    goalMode: state.mode,
    targetWeightKg:
      state.mode === 'lose' ? clampTargetWeight(heightCm, weightKg, state.target) : null,
  };
}

const BASE_ORDER: Record<BodyBase, number> = { normal: 0, chubby: 1, round: 2 };

/** 體型往健康方向變（round → chubby、chubby → normal、round → normal）才播「體型進化」 */
export function isHealthierBase(from: BodyBase, to: BodyBase): boolean {
  return BASE_ORDER[to] < BASE_ORDER[from];
}
