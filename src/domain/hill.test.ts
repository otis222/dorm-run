import { HILL_MAX_LAYERS, hillLayers, hillSway } from './hill';
import { TOTAL_DEBT_CAP, dailyDecay } from './rules';

describe('hillLayers', () => {
  it.each([
    [0, 0],
    [1, 1],
    [3, 1],
    [4, 2],
    [6, 2],
    [7, 3],
    [9, 3],
    [10, 4],
    [12, 4],
    [13, 5],
    [15, 5],
  ])('%i 點 → %i 層', (debt, layers) => {
    expect(hillLayers(debt)).toBe(layers);
  });

  it('總債上限剛好是最高層，超過也不會再高', () => {
    expect(hillLayers(TOTAL_DEBT_CAP)).toBe(HILL_MAX_LAYERS);
    expect(hillLayers(99)).toBe(HILL_MAX_LAYERS);
  });

  it('負數、NaN 當作沒有小山', () => {
    expect(hillLayers(-2)).toBe(0);
    expect(hillLayers(Number.NaN)).toBe(0);
  });

  it('每日減半一定不會讓小山變高', () => {
    for (let debt = 0; debt <= TOTAL_DEBT_CAP; debt += 1) {
      expect(hillLayers(dailyDecay(debt))).toBeLessThanOrEqual(hillLayers(debt));
    }
  });
});

describe('hillSway', () => {
  it('兩層以下不晃，三層起越高晃越大，最多 2 度', () => {
    expect([0, 1, 2].map(hillSway)).toEqual([0, 0, 0]);
    expect(hillSway(3)).toBeGreaterThan(0);
    expect(hillSway(4)).toBeGreaterThan(hillSway(3));
    expect(hillSway(5)).toBeGreaterThan(hillSway(4));
    expect(hillSway(5)).toBeLessThanOrEqual(2);
  });
});
