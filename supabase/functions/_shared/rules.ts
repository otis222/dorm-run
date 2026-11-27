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

// ---------------------------------------------------------------------------
// §1 時間與日界線（Asia/Taipei，UTC+8、無日光節約）
// ---------------------------------------------------------------------------

const HOUR = 3_600_000;
const TAIPEI_OFFSET = 8 * HOUR;
/** 遊戲日在台北 04:00 換日 */
export const GAME_DAY_START_HOUR = 4;

type Instant = Date | number | string;
const toMs = (t: Instant): number => (t instanceof Date ? t.getTime() : new Date(t).getTime());

/** 遊戲日（YYYY-MM-DD）：台北時間 − 4 小時的日期；凌晨 1 點的宵夜算前一天 */
export function gameDay(t: Instant): string {
  return new Date(toMs(t) + TAIPEI_OFFSET - GAME_DAY_START_HOUR * HOUR).toISOString().slice(0, 10);
}

/** 台北日曆日（YYYY-MM-DD）：步數用手機給的日曆日 */
export function taipeiDate(t: Instant): string {
  return new Date(toMs(t) + TAIPEI_OFFSET).toISOString().slice(0, 10);
}

/** 下一次台北 04:00（每日債務減半的時間點） */
export function nextDecayAt(t: Instant): Date {
  const ms = toMs(t);
  const shifted = ms + TAIPEI_OFFSET - GAME_DAY_START_HOUR * HOUR;
  const dayStart = Math.floor(shifted / (24 * HOUR)) * 24 * HOUR;
  return new Date(dayStart + 24 * HOUR - TAIPEI_OFFSET + GAME_DAY_START_HOUR * HOUR);
}

/** 從 from 到 to 之間經過了幾次台北 04:00（App 關著的期間要補做幾次減半） */
export function decaysBetween(from: Instant, to: Instant): number {
  const a = toMs(from);
  const b = toMs(to);
  if (b <= a) return 0;
  let n = 0;
  let next = nextDecayAt(a).getTime();
  while (next <= b && n < 60) {
    n += 1;
    next += 24 * HOUR;
  }
  return n;
}

// ---------------------------------------------------------------------------
// §3 餐點 → 還債點
// ---------------------------------------------------------------------------

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'late_night';
export type MealTag =
  'fried' | 'sugary_drink' | 'dessert' | 'veggie' | 'no_sugar' | 'high_protein' | 'processed';

export const SLOT_SHARE: Record<MealSlot, number> = {
  breakfast: 0.25,
  lunch: 0.35,
  dinner: 0.3,
  snack: 0.1,
  late_night: 0.1,
};

/** 容許誤差：餐別預算 × 1.15 */
export const SLOT_TOLERANCE = 1.15;
export const MEAL_DEBT_CAP = 6;
export const DAILY_DEBT_CAP = 10;
export const TOTAL_DEBT_CAP = 15;

export type MealDebtInput = {
  kcal: number;
  slot: MealSlot;
  tags: readonly string[];
  /** dailyBudget() 的原始值 */
  dailyBudget: number;
  goalMode: GoalMode;
};

/** 一餐產生的還債點（未套單日上限）。能量模式永遠 0。 */
export function mealDebtPoints({
  kcal,
  slot,
  tags,
  dailyBudget: budget,
  goalMode,
}: MealDebtInput): number {
  if (goalMode === 'energy') return 0;
  const over = kcal - budget * SLOT_SHARE[slot] * SLOT_TOLERANCE;
  let points = over > 0 ? Math.ceil(over / 100 - EPS) : 0;
  if (tags.includes('sugary_drink')) points += 1;
  if (tags.includes('fried')) points += 1;
  if (slot === 'late_night' && kcal > 150) points += 1;
  return Math.min(MEAL_DEBT_CAP, points);
}

/** 套用單日新增上限 10：同一遊戲日已新增 addedToday 點 */
export function applyDailyDebtCap(points: number, addedToday: number): number {
  return Math.max(0, Math.min(points, DAILY_DEBT_CAP - addedToday));
}

/** 加債後的總債（上限 15） */
export function addDebt(current: number, add: number): number {
  return clamp(current + add, 0, TOTAL_DEBT_CAP);
}

export type SpriteReaction = 'energy' | 'proud' | 'ok' | 'late' | 'sugary' | 'oily' | 'full';

/** 小精靈反應（依序判斷）：能量 → 青菜零債 → 零債 → 宵夜 → 含糖 → 油炸 → 吃飽 */
export function spriteReaction(input: {
  goalMode: GoalMode;
  points: number;
  tags: readonly string[];
  slot: MealSlot;
}): SpriteReaction {
  if (input.goalMode === 'energy') return 'energy';
  if (input.points === 0 && input.tags.includes('veggie')) return 'proud';
  if (input.points === 0) return 'ok';
  if (input.slot === 'late_night') return 'late';
  if (input.tags.includes('sugary_drink')) return 'sugary';
  if (input.tags.includes('fried')) return 'oily';
  return 'full';
}

// ---------------------------------------------------------------------------
// §4 膨脹、氣色、健康值
// ---------------------------------------------------------------------------

export type PuffLevel = 0 | 1 | 2 | 3;

export function puffLevel(debt: number): PuffLevel {
  if (debt <= 0) return 0;
  if (debt <= 4) return 1;
  if (debt <= 9) return 2;
  return 3;
}

/** 每日 04:00 減半：剩下 floor(debt ÷ 2) */
export function dailyDecay(debt: number): number {
  return Math.floor(Math.max(0, debt) / 2);
}

export type HealthInput = {
  /** 近幾個遊戲日（最多 3；新使用者用已有天數，至少 1） */
  days: number;
  meals: number;
  avgSteps: number;
  debt: number;
};

/** 健康值 0–100：記錄 40＋活動 30＋債務 30 */
export function healthScore({ days, meals, avgSteps, debt }: HealthInput): number {
  const d = clamp(days, 1, 3);
  const record = Math.min(1, meals / (2 * d)) * 40;
  const activity = Math.min(1, avgSteps / 6000) * 30;
  const debtPart = Math.max(0, 30 - debt * 3);
  return clamp(Math.round(record + activity + debtPart + EPS), 0, 100);
}

export type Complexion = 'glow' | 'normal' | 'tired';

/** 氣色：≥ 70 glow｜40–69 normal｜< 40 tired；tired 且債 ≥ 10 加痘痘 */
export function complexion(
  score: number,
  debt: number,
): { complexion: Complexion; pimples: boolean } {
  if (score >= 70) return { complexion: 'glow', pimples: false };
  if (score >= 40) return { complexion: 'normal', pimples: false };
  return { complexion: 'tired', pimples: debt >= 10 };
}

// ---------------------------------------------------------------------------
// §5 還債任務
// ---------------------------------------------------------------------------

export type TaskKind = 'steps' | 'home_workout' | 'stairs' | 'meal_swap';

export const STEPS_PER_POINT = 1000;
export const MAX_TASK_STEPS = 15_000;
export const POINTS_PER_SET = 2;
export const MAX_SETS_PER_DAY = 3;
export const FLOORS_PER_POINT = 5;
export const MAX_STAIRS_POINTS_PER_DAY = 4;
export const MAX_SWAP_POINTS = 2;
export const DUO_MULTIPLIER = 1.5;
export const DEADLINE_HOURS = [3, 6, 12, 24] as const;
export type DeadlineHours = (typeof DEADLINE_HOURS)[number];
export const DEFAULT_DEADLINE_HOURS: DeadlineHours = 12;
export const POSTPONE_HOURS = 12;

/** 任務目標（與 tasks.target jsonb 一致） */
export type TaskTarget =
  { steps: number } | { sets: number } | { floors: number } | { swaps: number };

/** 任務進度（與 tasks.progress jsonb 一致；單調遞增） */
export type TaskProgress = { steps?: number; sets?: number; floors?: number; swaps?: number };

export type TaskOption = {
  kind: TaskKind;
  target: TaskTarget;
  /** 這個選項全部完成可以還幾點 */
  repayPoints: number;
  /** 跟練：債 > 6 時附註「可以搭配走路一起還」 */
  pairWithWalk?: boolean;
};

/** S11 的還債選項：走路、居家跟練、飲食替代、爬樓梯（收在「更多」） */
export function repayOptions(debt: number): TaskOption[] {
  if (debt <= 0) return [];
  const steps = Math.min(debt * STEPS_PER_POINT, MAX_TASK_STEPS);
  const sets = Math.min(Math.ceil(debt / POINTS_PER_SET), MAX_SETS_PER_DAY);
  const swaps = Math.min(MAX_SWAP_POINTS, debt);
  const stairsPoints = Math.min(debt, MAX_STAIRS_POINTS_PER_DAY);
  return [
    { kind: 'steps', target: { steps }, repayPoints: steps / STEPS_PER_POINT },
    {
      kind: 'home_workout',
      target: { sets },
      repayPoints: sets * POINTS_PER_SET,
      ...(debt > MAX_SETS_PER_DAY * POINTS_PER_SET ? { pairWithWalk: true } : {}),
    },
    { kind: 'meal_swap', target: { swaps }, repayPoints: swaps },
    {
      kind: 'stairs',
      target: { floors: stairsPoints * FLOORS_PER_POINT },
      repayPoints: stairsPoints,
    },
  ];
}

/** 目標數字（步數、組數、樓層、次數） */
export function targetAmount(target: TaskTarget): number {
  if ('steps' in target) return target.steps;
  if ('sets' in target) return target.sets;
  if ('floors' in target) return target.floors;
  return target.swaps;
}

/** 進度數字（同 targetAmount 的單位） */
export function progressAmount(kind: TaskKind, progress: TaskProgress): number {
  switch (kind) {
    case 'steps':
      return progress.steps ?? 0;
    case 'home_workout':
      return progress.sets ?? 0;
    case 'stairs':
      return progress.floors ?? 0;
    case 'meal_swap':
      return progress.swaps ?? 0;
  }
}

/** 目前進度換算成點數（無條件捨去），最多到任務的 repayPoints */
export function earnedPoints(kind: TaskKind, progress: TaskProgress, repayPoints: number): number {
  let raw = 0;
  switch (kind) {
    case 'steps':
      raw = Math.floor((progress.steps ?? 0) / STEPS_PER_POINT);
      break;
    case 'home_workout':
      raw = Math.min(progress.sets ?? 0, MAX_SETS_PER_DAY) * POINTS_PER_SET;
      break;
    case 'stairs':
      raw = Math.min(
        Math.floor((progress.floors ?? 0) / FLOORS_PER_POINT),
        MAX_STAIRS_POINTS_PER_DAY,
      );
      break;
    case 'meal_swap':
      raw = Math.min(progress.swaps ?? 0, MAX_SWAP_POINTS);
      break;
  }
  return clamp(raw, 0, repayPoints);
}

/** 進度 0–1（給進度條） */
export function taskProgressRatio(
  kind: TaskKind,
  progress: TaskProgress,
  target: TaskTarget,
): number {
  const goal = targetAmount(target);
  return goal > 0 ? clamp(progressAmount(kind, progress) / goal, 0, 1) : 0;
}

/** 進度只能變多（伺服器拒絕倒退） */
export function mergeProgress(prev: TaskProgress, next: TaskProgress): TaskProgress {
  const keys = ['steps', 'sets', 'floors', 'swaps'] as const;
  const out: TaskProgress = { ...prev };
  for (const k of keys) {
    const n = next[k];
    if (n !== undefined && Number.isFinite(n)) out[k] = Math.max(prev[k] ?? 0, Math.floor(n));
  }
  return out;
}

// ---------------------------------------------------------------------------
// §6 EXP 與等級（與體重完全無關）
// ---------------------------------------------------------------------------

export const EXP = {
  mealLogged: 10,
  mealLoggedDailyMax: 5,
  taskBase: 20,
  taskPerPoint: 5,
  duoBonus: 30,
  overRepayPerPoint: 5,
  dailySteps: 15,
  dailyStepsThreshold: 6000,
  streak3: 30,
  streak7: 80,
  eventJoined: 25,
} as const;

export type Settlement = {
  /** 實際抵掉的債（不會讓債變負數） */
  applied: number;
  /** 還款後的債 */
  newDebt: number;
  /** 超出債的點數（每點轉 5 EXP） */
  overRepay: number;
  /** 這次得到的 EXP（task_completed＋duo_bonus＋over_repay） */
  exp: number;
  breakdown: { task: number; duo: number; over: number };
};

/**
 * 任務結算：雙人兩人都完成 → 還款 × 1.5（無條件進位）＋ 30 EXP；
 * 還款不能讓債變負數，超出的每點 +5 EXP；完成任務 20 + 5 × 抵掉的債點數。
 * earned = 0（「先還這些」但還沒有進度）→ 不給 EXP。
 */
export function settleTask({
  debt,
  earned,
  duo = false,
}: {
  debt: number;
  earned: number;
  duo?: boolean;
}): Settlement {
  if (earned <= 0) {
    return {
      applied: 0,
      newDebt: debt,
      overRepay: 0,
      exp: 0,
      breakdown: { task: 0, duo: 0, over: 0 },
    };
  }
  const repaid = duo ? Math.ceil(earned * DUO_MULTIPLIER - EPS) : earned;
  const applied = Math.min(Math.max(0, debt), repaid);
  const overRepay = repaid - applied;
  const task = EXP.taskBase + EXP.taskPerPoint * applied;
  const duoExp = duo ? EXP.duoBonus : 0;
  const over = EXP.overRepayPerPoint * overRepay;
  return {
    applied,
    newDebt: debt - applied,
    overRepay,
    exp: task + duoExp + over,
    breakdown: { task, duo: duoExp, over },
  };
}

/** 拍照記錄一餐的 EXP（每遊戲日最多 5 次） */
export function mealLoggedExp(loggedToday: number): number {
  return loggedToday < EXP.mealLoggedDailyMax ? EXP.mealLogged : 0;
}

/** 單日 ≥ 6,000 步 +15（每日一次，呼叫端負責「一次」） */
export function dailyStepsExp(steps: number): number {
  return steps >= EXP.dailyStepsThreshold ? EXP.dailySteps : 0;
}

/** 連續記錄：第 3 天 +30；第 7 天 +80；之後每滿 7 天 +80 */
export function streakExp(streakDays: number): number {
  if (streakDays === 3) return EXP.streak3;
  if (streakDays >= 7 && streakDays % 7 === 0) return EXP.streak7;
  return 0;
}

/** 累積到 L 級需要的 EXP：100(L−1) + 25(L−1)(L−2) */
export function expForLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return 100 * (l - 1) + 25 * (l - 1) * (l - 2);
}

export function levelFromExp(exp: number): number {
  let level = 1;
  while (expForLevel(level + 1) <= exp) level += 1;
  return level;
}

/** 等級進度：本級已累積 into／升下一級需要 needed（100 + 50 × (L − 1)） */
export function levelProgress(exp: number): { level: number; into: number; needed: number } {
  const level = levelFromExp(exp);
  return {
    level,
    into: exp - expForLevel(level),
    needed: expForLevel(level + 1) - expForLevel(level),
  };
}

// ---------------------------------------------------------------------------
// §7 估算（畫面一律標「估計」；不拿來跟餐點熱量一比一抵銷）
// ---------------------------------------------------------------------------

export function estimateActiveKcal(steps: number, weightKg: number): number {
  return roundToStep(steps * weightKg * 0.0005, 10);
}

export function estimateDistanceM(steps: number, heightCm: number): number {
  return Math.round(steps * (heightCm / 100) * 0.415);
}

// ---------------------------------------------------------------------------
// 任務流程（Demo repo 與 Edge Function `game` 共用；只做計算，不碰資料庫）
// ---------------------------------------------------------------------------

export type GameError =
  | 'no_debt'
  | 'bad_kinds'
  | 'bad_deadline'
  | 'too_many_tasks'
  | 'not_active'
  | 'already_postponed'
  | 'not_done';

export const MAX_ACTIVE_TASKS = 4;

/** 伺服器存的任務標題（App 顯示時用自己的 i18n） */
export function taskTitle(kind: TaskKind, target: TaskTarget): string {
  const n = targetAmount(target).toLocaleString('en-US');
  switch (kind) {
    case 'steps':
      return `走路 ${n} 步`;
    case 'home_workout':
      return `居家跟練 ${n} 組`;
    case 'stairs':
      return `爬樓梯 ${n} 層`;
    case 'meal_swap':
      return `飲食替代 ${n} 次`;
  }
}

export type TaskDraft = {
  kind: TaskKind;
  title: string;
  target: TaskTarget;
  repayPoints: number;
  acceptedAt: string;
  deadlineAt: string;
};

/**
 * 接任務：目標一律依「目前的債」重算（不信任 App 傳的目標）；期限只能 3／6／12／24 小時。
 * hourMs 給 Demo 加速用（正式版固定 1 小時）。
 */
export function planTasks(input: {
  debt: number;
  kinds: readonly TaskKind[];
  deadlineHours: number;
  activeCount: number;
  now: Instant;
  hourMs?: number;
}): { ok: true; tasks: TaskDraft[] } | { ok: false; error: GameError } {
  const { debt, kinds, deadlineHours, activeCount } = input;
  const hourMs = input.hourMs ?? HOUR;
  if (debt <= 0) return { ok: false, error: 'no_debt' };
  if (!(DEADLINE_HOURS as readonly number[]).includes(deadlineHours)) {
    return { ok: false, error: 'bad_deadline' };
  }
  const unique = [...new Set(kinds)];
  const options = repayOptions(debt);
  if (unique.length === 0 || unique.length !== kinds.length)
    return { ok: false, error: 'bad_kinds' };
  if (activeCount + unique.length > MAX_ACTIVE_TASKS) return { ok: false, error: 'too_many_tasks' };
  const now = toMs(input.now);
  const tasks: TaskDraft[] = [];
  for (const kind of unique) {
    const opt = options.find((o) => o.kind === kind);
    if (!opt) return { ok: false, error: 'bad_kinds' };
    tasks.push({
      kind,
      title: taskTitle(kind, opt.target),
      target: opt.target,
      repayPoints: opt.repayPoints,
      acceptedAt: new Date(now).toISOString(),
      deadlineAt: new Date(now + deadlineHours * hourMs).toISOString(),
    });
  }
  return { ok: true, tasks };
}

export type TaskLike = {
  status: string;
  deadlineAt: string | null;
  postponed: boolean;
};

/** 任務還在進行中（accepted 且還沒到期） */
export function isTaskActive(task: TaskLike, now: Instant): boolean {
  return (
    task.status === 'accepted' && task.deadlineAt !== null && toMs(task.deadlineAt) > toMs(now)
  );
}

/** 延後一次：+12 小時 */
export function postponePlan(
  task: TaskLike,
  now: Instant,
  hourMs: number = HOUR,
): { ok: true; deadlineAt: string } | { ok: false; error: GameError } {
  if (!isTaskActive(task, now)) return { ok: false, error: 'not_active' };
  if (task.postponed) return { ok: false, error: 'already_postponed' };
  return {
    ok: true,
    deadlineAt: new Date(toMs(task.deadlineAt as string) + POSTPONE_HOURS * hourMs).toISOString(),
  };
}

/**
 * 完成任務：達標才算完成；partial（先還這些）依目前進度換算並結束。
 * partial 但還沒有任何進度 → 任務結束（declined），不加不減。
 */
export function completionPlan(input: {
  task: TaskLike & { kind: TaskKind; progress: TaskProgress; repayPoints: number };
  partial: boolean;
  debt: number;
  duo?: boolean;
  now: Instant;
}):
  | { ok: true; status: 'completed' | 'declined'; earned: number; settlement: Settlement }
  | { ok: false; error: GameError } {
  const { task, partial, debt } = input;
  if (!isTaskActive(task, input.now)) return { ok: false, error: 'not_active' };
  const earned = earnedPoints(task.kind, task.progress, task.repayPoints);
  if (!partial && earned < task.repayPoints) return { ok: false, error: 'not_done' };
  const settlement = settleTask({ debt, earned, duo: input.duo ?? false });
  return { ok: true, status: earned > 0 ? 'completed' : 'declined', earned, settlement };
}

/** 過期任務：狀態改 expired，不扣 EXP、不加債（只改狀態） */
export function isExpired(task: TaskLike, now: Instant): boolean {
  return (
    task.status === 'accepted' && task.deadlineAt !== null && toMs(task.deadlineAt) <= toMs(now)
  );
}
