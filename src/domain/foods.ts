/**
 * 手動輸入用的台灣常見食物（AI 失敗、不是食物、或想自己加品項時；PRD S08／S09）。
 * 數字是一般份量的「估計值」（參考衛福部食品營養成分資料庫與常見店家標示，取整數），畫面一律標「估計」。
 * 純資料＋純函式，不可 import React Native。
 */
import type { MealItem, MealTag } from './rules';

export type FoodCategory =
  'staple' | 'bento' | 'breakfast' | 'protein' | 'veggie' | 'snack' | 'drink';

export type FoodPreset = {
  name: string;
  portion: string;
  kcal: number;
  protein_g: number;
  fat_g: number;
  carbs_g: number;
  flags: MealTag[];
  category: FoodCategory;
};

const f = (
  category: FoodCategory,
  name: string,
  portion: string,
  kcal: number,
  [protein_g, fat_g, carbs_g]: [number, number, number],
  flags: MealTag[] = [],
): FoodPreset => ({ category, name, portion, kcal, protein_g, fat_g, carbs_g, flags });

export const FOOD_PRESETS: readonly FoodPreset[] = [
  f('staple', '白飯', '1 碗', 280, [5, 0.6, 62]),
  f('staple', '糙米飯', '1 碗', 270, [6, 2, 56]),
  f('staple', '滷肉飯', '小碗', 450, [12, 20, 55]),
  f('staple', '雞肉飯', '1 碗', 380, [18, 9, 56]),
  f('staple', '陽春麵', '1 碗', 350, [11, 6, 62]),
  f('staple', '牛肉麵', '1 碗', 650, [35, 20, 80]),
  f('staple', '水餃', '10 顆', 500, [20, 22, 55]),
  f('staple', '鍋貼', '10 顆', 600, [20, 30, 60], ['fried']),
  f('staple', '炒飯', '1 盤', 700, [18, 28, 92], ['fried']),
  f('staple', '涼麵', '1 份', 450, [12, 15, 65]),
  f('bento', '排骨便當', '1 個', 850, [32, 34, 100], ['fried']),
  f('bento', '雞腿便當', '1 個', 820, [40, 32, 95]),
  f('bento', '自助餐（三菜一飯）', '1 盒', 650, [28, 26, 75], ['veggie']),
  f('bento', '超商飯糰', '1 個', 230, [6, 6, 38], ['processed']),
  f('breakfast', '蛋餅', '1 份', 300, [10, 14, 33]),
  f('breakfast', '超商三明治', '1 份', 300, [12, 14, 32], ['processed']),
  f('breakfast', '蘿蔔糕', '2 片', 250, [3, 10, 36], ['fried']),
  f('breakfast', '饅頭夾蛋', '1 個', 380, [14, 12, 54]),
  f('protein', '滷雞腿', '1 支', 280, [26, 18, 3], ['high_protein']),
  f('protein', '雞胸肉', '100 克', 165, [31, 4, 0], ['high_protein']),
  f('protein', '茶葉蛋', '1 顆', 75, [7, 5, 1], ['high_protein']),
  f('protein', '豆腐', '1 份', 90, [9, 5, 3], ['high_protein']),
  f('veggie', '燙青菜', '1 份', 60, [2, 3, 6], ['veggie']),
  f('veggie', '生菜沙拉', '1 盒', 150, [5, 8, 14], ['veggie']),
  f('veggie', '水果', '1 份', 60, [0.5, 0.2, 15], ['veggie']),
  f('veggie', '玉米', '1 根', 150, [5, 2, 31], ['veggie']),
  f('veggie', '地瓜', '1 條', 180, [2.5, 0.3, 42]),
  f('snack', '雞排', '1 片', 650, [40, 38, 35], ['fried']),
  f('snack', '鹹酥雞', '1 份', 500, [25, 30, 30], ['fried']),
  f('snack', '薯條', '中份', 330, [4, 16, 42], ['fried']),
  f('snack', '炸雞', '1 塊', 300, [18, 18, 14], ['fried']),
  f('snack', '泡麵', '1 碗', 450, [9, 18, 63], ['processed']),
  f('snack', '洋芋片', '1 包', 300, [3, 19, 30], ['fried', 'processed']),
  f('snack', '蛋糕', '1 片', 350, [5, 18, 42], ['dessert']),
  f('snack', '冰淇淋', '1 支', 200, [3, 10, 25], ['dessert']),
  f('snack', '餅乾', '1 包', 250, [3, 12, 32], ['dessert', 'processed']),
  f('drink', '珍珠奶茶（全糖）', '700ml', 650, [5, 15, 120], ['sugary_drink']),
  f('drink', '珍珠奶茶（微糖）', '700ml', 450, [5, 15, 75], ['sugary_drink']),
  f('drink', '無糖茶', '1 杯', 0, [0, 0, 0], ['no_sugar']),
  f('drink', '拿鐵', '中杯', 190, [10, 9, 15]),
  f('drink', '無糖豆漿', '1 杯', 110, [10, 5, 6], ['no_sugar', 'high_protein']),
  f('drink', '可樂', '1 罐', 140, [0, 0, 35], ['sugary_drink']),
  f('drink', '運動飲料', '1 瓶', 150, [0, 0, 37], ['sugary_drink']),
];

export const FOOD_CATEGORIES: readonly FoodCategory[] = [
  'staple',
  'bento',
  'breakfast',
  'protein',
  'veggie',
  'snack',
  'drink',
];

/** 選了常見食物 → 品項（使用者自己選的，信心 1） */
export function presetToItem(p: FoodPreset): MealItem {
  return {
    name: p.name,
    portion: p.portion,
    kcal: p.kcal,
    protein_g: p.protein_g,
    fat_g: p.fat_g,
    carbs_g: p.carbs_g,
    flags: [...p.flags],
    confidence: 1,
    scale: 1,
  };
}

/** 搜尋（名稱包含關鍵字；空字串＝全部） */
export function searchFoods(query: string, category?: FoodCategory): FoodPreset[] {
  const q = query.trim();
  return FOOD_PRESETS.filter(
    (p) => (!category || p.category === category) && (!q || p.name.includes(q)),
  );
}
