/**
 * 這餐的食物金字塔（S09 營養素卡；2026-12-12 同學與老師回饋）。
 * 只用現有的品項估計值（三大營養素＋標籤）分成三層，不叫 AI 判斷、不影響還債點與 EXP。
 * 純邏輯，不 import React Native。
 *
 * 份量參考國健署「每日飲食指南」的代換：全穀雜糧 1 份 ≈ 醣類 15 克、豆魚蛋肉 1 份 ≈ 蛋白質 7 克。
 */
import type { MealItem, MealSlot } from './rules';

/** 主食：1 份算有一點、2 份算有吃到 */
export const GRAIN_SOME_G = 15;
export const GRAIN_OK_G = 30;
/** 蛋白質：1 份算有一點、2 份算有吃到 */
export const PROTEIN_SOME_G = 7;
export const PROTEIN_OK_G = 14;
/** 炸物只有一點點（例：炸蒜片）不算偏油 */
export const FRIED_MIN_FAT_G = 10;
export const FRIED_MIN_KCAL = 150;
/** 只有一小口甜的不算偏甜（含糖飲料一律算，跟還債規則一致） */
export const DESSERT_MIN_CARBS_G = 10;
/** 蔬果的醣不算主食，除非本身就是主食等級（玉米、自助餐整盒） */
export const VEGGIE_GRAIN_G = 30;
/** 沒有炸物也可能很油：脂肪 ≥ 40 克而且佔熱量 ≥ 45% */
export const FAT_HIGH_G = 40;
export const FAT_HIGH_SHARE = 0.45;
/** 少於這個不稱讚「均衡」（不稱讚吃很少，docs/03 §9-7）；點心、宵夜時段就當成點心，不用湊滿三層 */
export const LIGHT_MEAL_KCAL = 250;

export type LayerLevel = 'ok' | 'some' | 'none';
export type Layer = { level: LayerLevel; items: string[] };
export type TopLayer = { oily: boolean; sweet: boolean; items: string[] };

/**
 * balanced 三層都有、油糖不多｜rich 偏油或偏甜｜partial 還缺一層｜light 點心飲料
 * energy 能量模式：只看有沒有吃到，不標偏油偏甜（docs/03 §9-2）
 */
export type PyramidTone = 'balanced' | 'rich' | 'partial' | 'light' | 'energy';
export type Missing = 'grain' | 'protein' | 'veg';

export type Pyramid = {
  tone: PyramidTone;
  top: TopLayer;
  protein: Layer;
  grain: Layer;
  veg: Layer;
  /** 還沒吃夠 2 份的主食、蛋白質，或沒有蔬果 */
  missing: Missing[];
  /** 可以撒亮片：三層都有、份量也夠。能量模式一樣拿得到；看有沒有吃到，不看吃得少 */
  celebrate: boolean;
};

const MAX_NAMES = 2;

/** 「薯條（中）」→「薯條」，金字塔旁邊位置小 */
export function shortFoodName(name: string): string {
  return name.replace(/\s*[（(][^（()）]*[)）]\s*$/, '').trim() || name;
}

function namesOf(items: readonly MealItem[], key?: 'protein_g' | 'fat_g' | 'carbs_g'): string[] {
  const sorted = key ? [...items].sort((a, b) => b[key] - a[key]) : items;
  return [...new Set(sorted.map((i) => shortFoodName(i.name)))].slice(0, MAX_NAMES);
}

const sumOf = (items: readonly MealItem[], key: 'kcal' | 'protein_g' | 'fat_g' | 'carbs_g') =>
  items.reduce((acc, i) => acc + i[key], 0);

const levelOf = (grams: number, some: number, ok: number): LayerLevel =>
  grams >= ok ? 'ok' : grams >= some ? 'some' : 'none';

/** 含糖飲料、甜點的醣不算主食 */
const isSweet = (i: MealItem) => i.flags.includes('sugary_drink') || i.flags.includes('dessert');
const isRealSweet = (i: MealItem) =>
  i.flags.includes('sugary_drink') ||
  (i.flags.includes('dessert') && i.carbs_g >= DESSERT_MIN_CARBS_G);
const isStarchy = (i: MealItem) =>
  !isSweet(i) && (!i.flags.includes('veggie') || i.carbs_g >= VEGGIE_GRAIN_G);
const isRealFried = (i: MealItem) =>
  i.flags.includes('fried') && (i.fat_g >= FRIED_MIN_FAT_G || i.kcal >= FRIED_MIN_KCAL);

export function mealPyramid(
  items: readonly MealItem[],
  { energyMode, slot }: { energyMode: boolean; slot: MealSlot },
): Pyramid {
  const kcal = sumOf(items, 'kcal');
  const fat = sumOf(items, 'fat_g');

  // 最上層：油脂與糖
  const fried = items.filter(isRealFried);
  const sweets = items.filter(isRealSweet);
  const fatty = fat >= FAT_HIGH_G && kcal > 0 && (fat * 9) / kcal >= FAT_HIGH_SHARE;
  const oily = !energyMode && (fried.length > 0 || fatty);
  const sweet = !energyMode && sweets.length > 0;
  const reasons = [...(fried.length > 0 || !fatty ? fried : items), ...sweets];
  const top: TopLayer = {
    oily,
    sweet,
    items:
      oily || sweet
        ? namesOf(reasons, fried.length === 0 && fatty ? 'fat_g' : undefined)
        : namesOf(
            items.filter((i) => i.fat_g >= 3),
            'fat_g',
          ).slice(0, 1),
  };

  // 中間層：蛋白質
  const proteinItems = items.filter((i) => i.protein_g >= PROTEIN_SOME_G);
  const protein: Layer = {
    level: levelOf(sumOf(items, 'protein_g'), PROTEIN_SOME_G, PROTEIN_OK_G),
    items: namesOf(proteinItems, 'protein_g'),
  };

  // 最下層：主食｜蔬果
  const starchy = items.filter(isStarchy);
  const grain: Layer = {
    level: levelOf(sumOf(starchy, 'carbs_g'), GRAIN_SOME_G, GRAIN_OK_G),
    items: namesOf(
      starchy.filter((i) => i.carbs_g >= GRAIN_SOME_G),
      'carbs_g',
    ),
  };
  const veggies = items.filter((i) => i.flags.includes('veggie'));
  const veg: Layer = { level: veggies.length > 0 ? 'ok' : 'none', items: namesOf(veggies) };

  const missing: Missing[] = [];
  if (grain.level !== 'ok') missing.push('grain');
  if (protein.level !== 'ok') missing.push('protein');
  if (veg.level === 'none') missing.push('veg');

  const complete = missing.length === 0 && kcal >= LIGHT_MEAL_KCAL;
  const tone: PyramidTone = energyMode
    ? 'energy'
    : oily || sweet
      ? 'rich'
      : complete
        ? 'balanced'
        : kcal < LIGHT_MEAL_KCAL && (slot === 'snack' || slot === 'late_night')
          ? 'light'
          : 'partial';

  const celebrate = complete && (tone === 'balanced' || tone === 'energy');

  return { tone, top, protein, grain, veg, missing, celebrate };
}
