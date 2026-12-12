import { FOOD_PRESETS, presetToItem } from './foods';
import { mealPyramid as build, shortFoodName } from './pyramid';
import type { MealItem, MealSlot, MealTag } from './rules';

const food = (name: string): MealItem => {
  const p = FOOD_PRESETS.find((f) => f.name === name);
  if (!p) throw new Error(name);
  return presetToItem(p);
};
const made = (
  name: string,
  kcal: number,
  [protein_g, fat_g, carbs_g]: [number, number, number],
  flags: MealTag[] = [],
): MealItem => ({ ...food('白飯'), name, kcal, protein_g, fat_g, carbs_g, flags });

// 跟 Demo 樣本同樣的數字（domain 不能 import demo）
const SAMPLES = {
  mcd: [
    made('大麥克', 530, [25, 27, 46], ['processed']),
    made('薯條（中）', 330, [4, 16, 42], ['fried']),
    made('可樂（中）', 210, [0, 0, 53], ['sugary_drink']),
  ],
  boba: [made('珍珠奶茶（全糖）', 650, [5, 15, 120], ['sugary_drink'])],
  chicken: [made('炸雞排', 650, [40, 38, 35], ['fried'])],
  buffet: [
    made('白飯（半碗）', 140, [2.5, 0.3, 31]),
    made('滷雞腿', 280, [26, 18, 3], ['high_protein']),
    made('炒高麗菜', 80, [1.5, 6, 5], ['veggie']),
    made('番茄炒蛋', 150, [8, 11, 6]),
  ],
};
const sample = (id: keyof typeof SAMPLES) => SAMPLES[id];

const mealPyramid = (items: readonly MealItem[], energyMode: boolean, slot: MealSlot = 'lunch') =>
  build(items, { energyMode, slot });

describe('mealPyramid', () => {
  it('buffet with rice, chicken and veggies is balanced', () => {
    const p = mealPyramid(sample('buffet'), false);
    expect(p.tone).toBe('balanced');
    expect(p.missing).toEqual([]);
    expect(p.protein.items[0]).toBe('滷雞腿');
    expect(p.grain.items).toEqual(['白飯']);
    expect(p.veg.items).toEqual(['炒高麗菜']);
  });

  it('fast food is rich in oil and sugar and still misses vegetables', () => {
    const p = mealPyramid(sample('mcd'), false);
    expect(p.tone).toBe('rich');
    expect(p.top).toMatchObject({ oily: true, sweet: true, items: ['薯條', '可樂'] });
    expect(p.protein.level).toBe('ok');
    expect(p.missing).toEqual(['veg']);
  });

  it('sugar in a drink does not count as a staple', () => {
    const p = mealPyramid(sample('boba'), false);
    expect(p.top).toMatchObject({ oily: false, sweet: true });
    expect(p.grain.level).toBe('none');
  });

  it('a pinch of something fried does not make the meal oily', () => {
    const garlic: MealItem = {
      ...food('薯條'),
      name: '炸蒜片',
      kcal: 40,
      fat_g: 3,
      carbs_g: 3,
      protein_g: 0.5,
    };
    const p = mealPyramid([...sample('buffet'), garlic], false);
    expect(p.top.oily).toBe(false);
    expect(p.tone).toBe('balanced');
  });

  it('very fatty meals count as oily even without the fried tag', () => {
    const hotpot: MealItem = { ...food('滷雞腿'), name: '麻辣鍋', kcal: 900, fat_g: 60 };
    const p = mealPyramid([hotpot], false);
    expect(p.top).toMatchObject({ oily: true, items: ['麻辣鍋'] });
  });

  it('rice and chicken without vegetables is partial', () => {
    const p = mealPyramid([food('白飯'), food('滷雞腿')], false);
    expect(p.tone).toBe('partial');
    expect(p.missing).toEqual(['veg']);
  });

  it('small snacks are light, but a small main meal gets a kind "add some more"', () => {
    for (const items of [[food('茶葉蛋')], [food('無糖茶')], [food('燙青菜')]]) {
      expect(mealPyramid(items, false, 'snack').tone).toBe('light');
      expect(mealPyramid(items, false, 'late_night').tone).toBe('light');
      expect(mealPyramid(items, false, 'dinner').tone).toBe('partial');
    }
  });

  it.each([
    [['燙青菜', '生菜沙拉', '水果']],
    [['燙青菜', '拿鐵']],
    [['豆腐', '燙青菜', '無糖豆漿']],
    [['豆腐', '生菜沙拉', '水果']],
    [['白飯', '燙青菜']],
    [['玉米', '茶葉蛋']],
  ])('eating little or only greens is never praised as balanced: %j', (names) => {
    for (const slot of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
      const p = mealPyramid(names.map(food), false, slot);
      expect(p.tone).not.toBe('balanced');
      expect(p.celebrate).toBe(false);
    }
  });

  it('one bite of dessert is not "sweet", a slice of cake is', () => {
    const bite = made('一口餅乾', 30, [0.3, 1, 4], ['dessert']);
    expect(mealPyramid([...sample('buffet'), bite], false).tone).toBe('balanced');
    expect(mealPyramid([food('蛋糕')], false).top.sweet).toBe(true);
  });

  it('energy mode can also celebrate a complete meal', () => {
    expect(mealPyramid(sample('buffet'), true).celebrate).toBe(true);
    expect(mealPyramid([food('燙青菜')], true).celebrate).toBe(false);
  });

  it('energy mode never marks food as oily or sweet', () => {
    for (const id of ['mcd', 'boba', 'chicken', 'buffet'] as const) {
      const p = mealPyramid(sample(id), true);
      expect(p.tone).toBe('energy');
      expect(p.top.oily || p.top.sweet).toBe(false);
    }
  });

  it('shortens names that end with a size in brackets', () => {
    expect(shortFoodName('薯條（中）')).toBe('薯條');
    expect(shortFoodName('珍珠奶茶（全糖）')).toBe('珍珠奶茶');
    expect(shortFoodName('（測試）')).toBe('（測試）');
  });
});
