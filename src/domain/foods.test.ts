import { FOOD_CATEGORIES, FOOD_PRESETS, presetToItem, searchFoods } from './foods';
import { sanitizeMealItem } from './rules';

describe('food presets（手動輸入）', () => {
  it('every preset is already a valid meal item (passes the server validation unchanged)', () => {
    for (const p of FOOD_PRESETS) {
      const item = presetToItem(p);
      expect(sanitizeMealItem(item)).toEqual(item);
    }
  });

  it('every category has foods; names are unique', () => {
    for (const c of FOOD_CATEGORIES) expect(searchFoods('', c).length).toBeGreaterThan(0);
    expect(new Set(FOOD_PRESETS.map((p) => p.name)).size).toBe(FOOD_PRESETS.length);
  });

  it('search by name', () => {
    expect(searchFoods('珍珠').map((p) => p.name)).toEqual([
      '珍珠奶茶（全糖）',
      '珍珠奶茶（微糖）',
    ]);
    expect(searchFoods('飯', 'bento').map((p) => p.name)).toEqual([
      '自助餐（三菜一飯）',
      '超商飯糰',
    ]);
  });
});
