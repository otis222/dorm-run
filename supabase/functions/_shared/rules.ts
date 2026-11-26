// ⚠️ 自動產生，請勿手改。來源：src/domain/rules.ts（npm run sync:rules）

/**
 * 遊戲規則與健康計算（唯一來源）。
 * - 純函式、零 import：會被 `npm run sync:rules` 複製到 supabase/functions/_shared/rules.ts。
 * - 公式與測試數據見 docs/03_GAME_RULES_遊戲規則與健康計算.md；數字要改，先改文件、再改這裡、再改測試。
 * - BMI、理想體重、熱量預算一律用這裡的公式，不交給 AI。
 */

// ---------------------------------------------------------------------------
// 共用
// ---------------------------------------------------------------------------

/** 把數值夾在 [min, max]。 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 浮點誤差容忍（避免 46.5 被算成 46.4999…） */
const EPS = 1e-9;

/** 四捨五入到小數 `digits` 位 */
export function roundTo(value: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round((value + Math.sign(value) * EPS) * f) / f;
}

/** 四捨五入到 step 的倍數（例：0.5 kg、10 kcal） */
export function roundToStep(value: number, step: number): number {
  return Math.round(value / step + EPS) * step;
}

/** 無條件進位到 step 的倍數 */
export function ceilToStep(value: number, step: number): number {
  return Math.ceil(value / step - EPS) * step;
}

const heightM2 = (heightCm: number): number => (heightCm / 100) ** 2;

// ---------------------------------------------------------------------------
// §2 身體計算（衛福部國健署成人標準）
// ---------------------------------------------------------------------------

export type BmiCategory =
  | 'underweight' // 過輕
  | 'healthy' // 健康體位
  | 'overweight' // 過重
  | 'obese1' // 輕度肥胖
  | 'obese2' // 中度肥胖
  | 'obese3'; // 重度肥胖

export type BodyBase = 'normal' | 'chubby' | 'round';
export type AppleStage = 0 | 1 | 2;
export type GoalMode = 'lose' | 'maintain' | 'energy';
export type Sex = 'male' | 'female' | 'unspecified';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';

/** 輸入範圍（與 S03 滑桿、DB check 一致） */
export const HEIGHT_RANGE = { min: 120, max: 220, step: 1, default: 165 } as const;
export const WEIGHT_RANGE = { min: 30, max: 200, step: 0.5, default: 60 } as const;

/** 未填出生年時視為 20 歲 */
export const DEFAULT_AGE = 20;
/** 成年門檻：未滿 18 歲只能用能量模式 */
export const ADULT_AGE = 18;

export const BMI_UNDERWEIGHT = 18.5;
export const BMI_OVERWEIGHT = 24;
export const BMI_OBESE = 27;
export const BMI_IDEAL = 22;

/** BMI 原始值（kg ÷ m²） */
export function bmi(heightCm: number, weightKg: number): number {
  return weightKg / heightM2(heightCm);
}

/** 顯示用 BMI（小數一位）；分級也用這個值，畫面數字與分級才會一致 */
export function bmiDisplay(heightCm: number, weightKg: number): number {
  return roundTo(bmi(heightCm, weightKg), 1);
}

/** 國健署分級：以四捨五入到一位後的 BMI 判斷 */
export function bmiCategory(bmiValue: number): BmiCategory {
  const b = roundTo(bmiValue, 1);
  if (b < BMI_UNDERWEIGHT) return 'underweight';
  if (b < BMI_OVERWEIGHT) return 'healthy';
  if (b < BMI_OBESE) return 'overweight';
  if (b < 30) return 'obese1';
  if (b < 35) return 'obese2';
  return 'obese3';
}

/** 健康體重範圍 [18.5 × m², 24 × m²)，顯示到小數一位 */
export function healthyRange(heightCm: number): { min: number; max: number } {
  const m2 = heightM2(heightCm);
  return { min: roundTo(BMI_UNDERWEIGHT * m2, 1), max: roundTo(BMI_OVERWEIGHT * m2, 1) };
}

/** 理想體重 22 × m²（原始值；顯示時用 roundTo(…, 1)） */
export function idealWeight(heightCm: number): number {
  return BMI_IDEAL * heightM2(heightCm);
}

/** 初始體型（只有本人看得到）：< 24 normal｜24–< 27 chubby｜≥ 27 round（過輕也用 normal） */
export function bodyBase(bmiValue: number): BodyBase {
  const b = roundTo(bmiValue, 1);
  if (b < BMI_OVERWEIGHT) return 'normal';
  if (b < BMI_OBESE) return 'chubby';
  return 'round';
}

/** S03 蘋果：≥ 27 → 0 完整大蘋果｜24–< 27 → 1 咬一口｜< 24 → 2 健康亮面 */
export function appleStage(bmiValue: number): AppleStage {
  const b = roundTo(bmiValue, 1);
  if (b >= BMI_OBESE) return 0;
  if (b >= BMI_OVERWEIGHT) return 1;
  return 2;
}

/** 年齡＝今年 − 出生年；未填視為 20 */
export function age(birthYear: number | null | undefined, currentYear: number): number {
  if (birthYear == null) return DEFAULT_AGE;
  return currentYear - birthYear;
}

export type GoalEligibility = {
  /** 可以選的模式 */
  allowed: GoalMode[];
  /** 建議（預設）模式 */
  suggested: GoalMode;
};

/**
 * 可選模式：BMI < 18.5 或未滿 18 歲 → 只能 energy｜18.5–< 24 → 預設 maintain、可選 lose｜≥ 24 → 預設 lose、可選 maintain。
 * 伺服器每次都要重新判斷，不信任 App 傳的模式。
 */
export function goalModeEligibility(bmiValue: number, ageYears: number): GoalEligibility {
  const b = roundTo(bmiValue, 1);
  if (b < BMI_UNDERWEIGHT || ageYears < ADULT_AGE) {
    return { allowed: ['energy'], suggested: 'energy' };
  }
  if (b < BMI_OVERWEIGHT) return { allowed: ['maintain', 'lose'], suggested: 'maintain' };
  return { allowed: ['lose', 'maintain'], suggested: 'lose' };
}

/** 目標體重下限：18.5 × m² 無條件進位到 0.5 kg */
export function minTargetWeight(heightCm: number): number {
  return ceilToStep(BMI_UNDERWEIGHT * heightM2(heightCm), 0.5);
}

/** 建議目標（只在 lose 模式顯示）：max(理想體重, 目前 × 0.9) 四捨五入到 0.5 kg，且不低於下限 */
export function suggestedTarget(heightCm: number, weightKg: number): number {
  const raw = Math.max(idealWeight(heightCm), weightKg * 0.9);
  return Math.max(roundToStep(raw, 0.5), minTargetWeight(heightCm));
}

/** 使用者調整的目標：夾在 [下限, 目前體重]，並對齊 0.5 kg */
export function clampTargetWeight(heightCm: number, weightKg: number, target: number): number {
  const min = minTargetWeight(heightCm);
  const max = Math.max(min, roundToStep(weightKg, 0.5));
  return clamp(roundToStep(target, 0.5), min, max);
}

const SEX_OFFSET: Record<Sex, number> = { male: 5, female: -161, unspecified: -78 };

/** 基礎代謝（Mifflin–St Jeor）：10W + 6.25H − 5A + s */
export function bmr(sex: Sex, ageYears: number, heightCm: number, weightKg: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + SEX_OFFSET[sex];
}

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

export function activityFactor(level: ActivityLevel): number {
  return ACTIVITY_FACTOR[level];
}

/** 熱量下限（不論如何都不建議低於這個值） */
export const MIN_DAILY_KCAL = 1200;
export const LOSE_DEFICIT_KCAL = 500;

export type BudgetInput = {
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goalMode: GoalMode;
};

/** 每日熱量預算（原始值）：lose → max(TDEE − 500, BMR, 1200)｜maintain、energy → TDEE */
export function dailyBudget(input: BudgetInput): number {
  const base = bmr(input.sex, input.ageYears, input.heightCm, input.weightKg);
  const tdee = base * activityFactor(input.activityLevel);
  if (input.goalMode === 'lose') return Math.max(tdee - LOSE_DEFICIT_KCAL, base, MIN_DAILY_KCAL);
  return tdee;
}

/** 顯示用預算：四捨五入到 10 kcal */
export function dailyBudgetDisplay(input: BudgetInput): number {
  return roundToStep(dailyBudget(input), 10);
}
