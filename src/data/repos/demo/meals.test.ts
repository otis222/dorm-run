import { presetToItem, searchFoods } from '@/domain/foods';
import { age, dailyBudget, ruleSuggestion, scaleMealItem, type MealSlot } from '@/domain/rules';
import { DEFAULT_AVATAR, type BodyInput } from '@/domain/types';

import { MealError } from '../errors';
import { createDemoRepos } from './index';

const YEAR = new Date().getFullYear();
const BODY: BodyInput = {
  heightCm: 170,
  sex: 'male',
  birthYear: YEAR - 20,
  activityLevel: 'light',
  goalMode: 'maintain',
  targetWeightKg: null,
};
/** 台北 12:40（午餐） */
const LUNCH_AT = new Date(
  Date.now() - ((Date.now() + 8 * 3600_000) % 86_400_000) + 4 * 3600_000 + 40 * 60_000,
).toISOString();

describe('demo meals (M3：拍照 → 假 AI → 債／EXP／小精靈)', () => {
  const repos = createDemoRepos();
  let n = 0;
  const newMeal = (photoUri: string | null, slot: MealSlot = 'lunch') =>
    repos.meals.create({ id: `meal-${++n}`, slot, eatenAt: LUNCH_AT, photoUri });

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'tester', displayName: '測試', avatar: DEFAULT_AVATAR });
    await repos.body.saveBody(BODY);
    await repos.body.logWeight(65);
  });

  it('McDonald’s lunch → debt, puff, sugary sprite, +10 EXP (estimate numbers from rules)', async () => {
    const meal = await newMeal('sample:mcd');
    expect(meal.status).toBe('analyzing');

    const r = await repos.meals.analyze(meal.id);
    // 午餐預算＝每日預算 × 0.35 × 1.15；麥當勞 1070 大卡＋含糖＋油炸
    const budget = dailyBudget({ ...BODY, ageYears: age(BODY.birthYear, YEAR), weightKg: 65 });
    const over = Math.max(0, Math.ceil((1070 - budget * 0.35 * 1.15) / 100));
    const expected = Math.min(6, over + 2);
    expect(r.meal).toMatchObject({
      status: 'ready',
      brand: '麥當勞',
      kcal: 1070,
      spriteReaction: 'sugary',
      debtPoints: expected,
    });
    expect(r.meal.items).toHaveLength(3);
    expect(r).toMatchObject({ debtDelta: expected, expGained: 10 });
    expect(r.gameState.debtPoints).toBe(expected);
    expect((await repos.game.getState())?.debtPoints).toBe(expected);
    expect((await repos.profile.getMe())?.exp).toBe(10);

    // 重複呼叫 analyze（離線重送）不會重複加債、加 EXP
    const again = await repos.meals.analyze(meal.id);
    expect(again).toMatchObject({ debtDelta: 0, expGained: 0 });
    expect((await repos.game.getState())?.debtPoints).toBe(expected);
  });

  it('editing items gives the difference back (3 taps: fries ×0.5, drop the cola)', async () => {
    const meal = await newMeal('sample:mcd');
    const first = await repos.meals.analyze(meal.id);
    const [burger, fries] = first.meal.items;
    const edited = await repos.meals.recompute(meal.id, [burger!, scaleMealItem(fries!, 0.5)]);
    expect(edited.meal).toMatchObject({ status: 'ready', userEdited: true, kcal: 530 + 165 });
    expect(edited.meal.tags).not.toContain('sugary_drink');
    expect(edited.debtDelta).toBeLessThan(0);
    expect(edited.gameState.debtPoints).toBe(first.gameState.debtPoints + edited.debtDelta);
    expect(edited.expGained).toBe(0); // 同一餐不會再拿 meal_logged
  });

  it('not food → failed → manual entry from the common foods list', async () => {
    const meal = await newMeal('sample:not_food');
    const r = await repos.meals.analyze(meal.id);
    expect(r.meal.status).toBe('failed');
    expect(r).toMatchObject({ debtDelta: 0, expGained: 0 });

    const boba = searchFoods('珍珠奶茶（全糖）')[0]!;
    const manual = await repos.meals.recompute(meal.id, [presetToItem(boba)]);
    expect(manual.meal).toMatchObject({ status: 'manual', kcal: 650, impact: null });
    expect(manual.meal.suggestion).toBe(ruleSuggestion(manual.meal.tags));
    expect(manual.expGained).toBe(10);
    await expect(repos.meals.recompute(meal.id, [])).rejects.toEqual(new MealError('bad_request'));
  });

  it('energy mode (BMI < 18.5): no debt, encouraging sprite, clears lingering debt', async () => {
    await repos.dev!.addDebt(4);
    expect((await repos.game.getState())?.debtPoints).toBe(4);
    await repos.body.logWeight(50); // BMI 17.3 → 進入能量模式，既有債清零
    expect((await repos.game.getState())?.debtPoints).toBe(0);
    const meal = await newMeal('sample:chicken');
    const r = await repos.meals.analyze(meal.id);
    expect(r.meal).toMatchObject({ debtPoints: 0, spriteReaction: 'energy' });
    expect(r.gameState.debtPoints).toBe(0);
  });

  it('lists by time range and shows the sample photo', async () => {
    const meal = await newMeal('sample:salad');
    await repos.meals.analyze(meal.id);
    const from = new Date(Date.parse(LUNCH_AT) - 3600_000).toISOString();
    const to = new Date(Date.parse(LUNCH_AT) + 3600_000).toISOString();
    expect((await repos.meals.listRange(from, to)).map((m) => m.id)).toEqual([meal.id]);
    expect(await repos.meals.photo(meal)).not.toBeNull(); // 打包的樣本圖
    expect(await repos.meals.get('nope')).toBeNull();
  });
});
