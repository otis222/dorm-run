/**
 * Demo 版的 Edge Function `analyze-meal`：假 AI（mealSamples）＋跟伺服器同一套 rules
 * （sanitizeMealAnalysis → mealOutcome → healthScore），資料存在本機。
 * 正式版在 supabase/functions/analyze-meal/index.ts。
 */
import { mealAssets, type MealAssetName } from '@/components/avatar/assetMap';
import {
  MAX_MEAL_ITEMS,
  addDays,
  age,
  bmi,
  clamp,
  dailyBudget,
  effectiveGoalMode,
  gameDay,
  healthScore,
  levelFromExp,
  mealOutcome,
  ruleSuggestion,
  sanitizeMealAnalysis,
  sanitizeMealItem,
  taipeiDate,
  type GoalMode,
  type MealItem,
} from '@/domain/rules';
import type { GameState, Meal, MealResult } from '@/domain/types';
import { useDevSettings } from '@/stores/dev';

import { MealError } from '../errors';
import type { MealRepo } from '../types';
import { DEMO_SAMPLES, isDemoSampleId } from './mealSamples';
import { loadDemoState, mutateDemo, type DemoMeal, type DemoState } from './store';

const MAX_KEPT_MEALS = 200;
const DAY = 86_400_000;
/** 假 AI 的思考時間（讓「分析中」看得到） */
const ANALYZE_MS = process.env.NODE_ENV === 'test' ? 0 : 1400;

const nowIso = () => new Date().toISOString();
const isLogged = (m: { status: string }) => m.status === 'ready' || m.status === 'manual';

function toMeal(m: DemoMeal): Meal {
  const { sample: _sample, ...meal } = m;
  return meal;
}

function requireMeal(s: DemoState, id: string): DemoMeal {
  if (!s.session || !s.me || !s.game) throw new Error('尚未登入');
  const meal = s.meals.find((m) => m.id === id);
  if (!meal) throw new MealError('not_found');
  return meal;
}

/** 這個人的模式與每日預算（跟伺服器一樣用 rules 重新判斷，不信任畫面上的設定） */
function budgetOf(s: DemoState, now: number): { goalMode: GoalMode; budget: number } {
  const weight = s.weights[0]?.weightKg;
  if (!s.body || weight == null) return { goalMode: 'energy', budget: 2000 };
  const ageYears = age(s.body.birthYear, new Date(now).getFullYear());
  const goalMode = effectiveGoalMode(s.body.goalMode, bmi(s.body.heightCm, weight), ageYears);
  const budget = dailyBudget({
    sex: s.body.sex,
    ageYears,
    heightCm: s.body.heightCm,
    weightKg: weight,
    activityLevel: s.body.activityLevel,
    goalMode,
  });
  return { goalMode, budget };
}

/** 依品項結算：熱量、債（單餐／單日／總額上限）、小精靈、EXP、健康值、連續天數 */
function settle(
  s: DemoState,
  meal: DemoMeal,
  items: MealItem[],
  patch: Partial<DemoMeal>,
): { state: DemoState; value: MealResult } {
  const me = s.me as NonNullable<DemoState['me']>;
  const game = s.game as GameState;
  const now = Date.now();
  const { goalMode, budget } = budgetOf(s, now);
  const mealDay = gameDay(meal.eatenAt);
  const today = gameDay(now);
  const others = s.meals.filter((m) => m.id !== meal.id && isLogged(m));
  const o = mealOutcome({
    items,
    slot: meal.slot,
    goalMode,
    dailyBudget: budget,
    debt: game.debtPoints,
    addedDayOther: others
      .filter((m) => gameDay(m.eatenAt) === mealDay)
      .reduce((sum, m) => sum + m.debtPoints, 0),
    previousApplied: meal.debtPoints,
    loggedTodayOther: s.mealRewards.filter((r) => r.day === today && r.exp > 0).length,
    rewarded: s.mealRewards.some((r) => r.mealId === meal.id),
    loggedDays: [...new Set(others.map((m) => gameDay(m.eatenAt)))],
    mealDay,
    today,
  });

  const updated: DemoMeal = {
    ...meal,
    ...patch,
    items,
    kcal: o.kcal,
    proteinG: o.protein_g,
    fatG: o.fat_g,
    carbsG: o.carbs_g,
    tags: o.tags,
    spriteReaction: o.reaction,
    debtPoints: o.points,
  };
  const meals = s.meals.map((m) => (m.id === meal.id ? updated : m));

  // 健康值：近 3 個遊戲日的記錄數＋近 3 天平均步數＋目前的債
  const recentDays = [today, addDays(today, -1), addDays(today, -2)];
  const recentMeals = meals.filter((m) => isLogged(m) && recentDays.includes(gameDay(m.eatenAt)));
  const stepDays = [0, 1, 2].map((d) => taipeiDate(now - d * DAY));
  const steps = s.activity.filter((a) => stepDays.includes(a.day));
  const avgSteps = steps.length ? steps.reduce((sum, a) => sum + a.steps, 0) / steps.length : 0;
  const daysSinceJoin = Math.floor((now - Date.parse(me.createdAt)) / DAY) + 1;
  const gameState: GameState = {
    ...game,
    debtPoints: o.debtAfter,
    puffLevel: o.puffLevel,
    healthScore: healthScore({
      days: clamp(daysSinceJoin, 1, 3),
      meals: recentMeals.length,
      avgSteps,
      debt: o.debtAfter,
    }),
    streakDays: o.streak > 0 ? o.streak : game.streakDays,
    updatedAt: nowIso(),
  };

  const gained = o.exp + o.streakExp;
  const exp = me.exp + gained;
  const level = levelFromExp(exp);
  const firstTime = !s.mealRewards.some((r) => r.mealId === meal.id);
  return {
    state: {
      ...s,
      meals,
      game: gameState,
      me: { ...me, exp, level },
      mealRewards: firstTime
        ? [...s.mealRewards, { mealId: meal.id, day: today, exp: o.exp }].slice(-400)
        : s.mealRewards,
    },
    value: {
      meal: toMeal(updated),
      debtDelta: o.debtDelta,
      gameState,
      expGained: gained,
      level,
      leveledUp: level > me.level,
    },
  };
}

/** 沒有變動的結果（重複呼叫 analyze、或不是食物） */
function unchanged(s: DemoState, meal: DemoMeal): MealResult {
  const me = s.me as NonNullable<DemoState['me']>;
  return {
    meal: toMeal(meal),
    debtDelta: 0,
    gameState: s.game as GameState,
    expGained: 0,
    level: me.level,
    leveledUp: false,
  };
}

export function createDemoMeals(): MealRepo {
  const repo: MealRepo = {
    create(input) {
      return mutateDemo((s) => {
        if (!s.session) throw new Error('尚未登入');
        const existing = s.meals.find((m) => m.id === input.id);
        if (existing) return { state: s, value: toMeal(existing) };
        const fromSample = input.photoUri?.startsWith('sample:') ? input.photoUri.slice(7) : null;
        const configured = useDevSettings.getState().mealSample;
        const sample = fromSample ?? configured;
        const meal: DemoMeal = {
          id: input.id,
          slot: input.slot,
          eatenAt: input.eatenAt,
          photoPath: input.photoUri,
          note: input.note ?? null,
          status: 'analyzing',
          brand: null,
          items: [],
          kcal: null,
          proteinG: null,
          fatG: null,
          carbsG: null,
          tags: [],
          suggestion: null,
          impact: null,
          spriteReaction: null,
          debtPoints: 0,
          userEdited: false,
          createdAt: nowIso(),
          sample: isDemoSampleId(sample) ? sample : 'bento',
        };
        return {
          state: { ...s, meals: [meal, ...s.meals].slice(0, MAX_KEPT_MEALS) },
          value: toMeal(meal),
        };
      });
    },

    async analyze(mealId) {
      await new Promise((r) => setTimeout(r, ANALYZE_MS));
      return mutateDemo((s) => {
        const meal = requireMeal(s, mealId);
        if (meal.status !== 'analyzing') return { state: s, value: unchanged(s, meal) };
        const raw = DEMO_SAMPLES[isDemoSampleId(meal.sample) ? meal.sample : 'bento'];
        const analysis = sanitizeMealAnalysis(raw);
        if (!analysis?.isFood) {
          const failed: DemoMeal = { ...meal, status: 'failed' };
          const next = { ...s, meals: s.meals.map((m) => (m.id === mealId ? failed : m)) };
          return { state: next, value: unchanged(next, failed) };
        }
        return settle(s, meal, analysis.items, {
          status: 'ready',
          brand: analysis.brand,
          suggestion: analysis.suggestion,
          impact: analysis.impact,
        });
      });
    },

    async recompute(mealId, items) {
      await new Promise((r) => setTimeout(r, ANALYZE_MS / 4));
      return mutateDemo((s) => {
        const meal = requireMeal(s, mealId);
        const clean = items
          .map((i) => sanitizeMealItem(i))
          .filter((i): i is MealItem => i !== null)
          .slice(0, MAX_MEAL_ITEMS);
        if (clean.length === 0) throw new MealError('bad_request');
        const manual = meal.status !== 'ready';
        const result = settle(s, meal, clean, {
          status: manual ? 'manual' : 'ready',
          userEdited: true,
        });
        if (!manual) return result;
        // 手動輸入沒有 AI 建議：用規則給一句（不顯示影響卡）
        const withTip: DemoMeal = {
          ...(result.state.meals.find((m) => m.id === mealId) as DemoMeal),
          suggestion: ruleSuggestion(result.value.meal.tags),
          impact: null,
        };
        return {
          state: {
            ...result.state,
            meals: result.state.meals.map((m) => (m.id === mealId ? withTip : m)),
          },
          value: { ...result.value, meal: toMeal(withTip) },
        };
      });
    },

    updateMeta(mealId, meta) {
      return mutateDemo((s) => {
        const meal = requireMeal(s, mealId);
        const updated: DemoMeal = {
          ...meal,
          slot: meta.slot ?? meal.slot,
          eatenAt: meta.eatenAt ?? meal.eatenAt,
          note: meta.note === undefined ? meal.note : meta.note,
        };
        return {
          state: { ...s, meals: s.meals.map((m) => (m.id === mealId ? updated : m)) },
          value: toMeal(updated),
        };
      });
    },

    async get(mealId) {
      const s = await loadDemoState();
      const meal = s.session ? s.meals.find((m) => m.id === mealId) : undefined;
      return meal ? toMeal(meal) : null;
    },

    async listRange(fromIso, toIso) {
      const s = await loadDemoState();
      if (!s.session) return [];
      const from = Date.parse(fromIso);
      const to = Date.parse(toIso);
      return s.meals
        .filter((m) => {
          const t = Date.parse(m.eatenAt);
          return t >= from && t < to;
        })
        .sort((a, b) => a.eatenAt.localeCompare(b.eatenAt))
        .map(toMeal);
    },

    async photo(meal) {
      if (!meal.photoPath) return null;
      if (meal.photoPath.startsWith('sample:')) {
        const key = `sample_${meal.photoPath.slice(7)}`;
        return key in mealAssets ? mealAssets[key as MealAssetName] : null;
      }
      return { uri: meal.photoPath };
    },
  };
  return repo;
}
