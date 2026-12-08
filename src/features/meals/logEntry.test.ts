import { addMealHref } from './logEntry';

describe('addMealHref（S15 補拍／再記一餐）', () => {
  const today = '2026-12-09';

  it('今天、已經有餐點：「再記一餐」開相機', () => {
    expect(addMealHref(today, today, 'camera')).toBe('/meal/camera');
  });

  it('今天、空狀態：「補拍」照舊開相簿', () => {
    expect(addMealHref(today, today)).toBe('/meal/camera?mode=album');
  });

  it('昨天：開相簿，預設記在昨天（不管從哪個按鈕進來）', () => {
    const href = '/meal/camera?mode=album&day=yesterday';
    expect(addMealHref('2026-12-08', today)).toBe(href);
    expect(addMealHref('2026-12-08', today, 'camera')).toBe(href);
  });

  it('跨月的昨天也算昨天', () => {
    expect(addMealHref('2026-11-30', '2026-12-01')).toBe('/meal/camera?mode=album&day=yesterday');
  });

  it('更早：開相簿，不指定日子', () => {
    expect(addMealHref('2026-12-01', today, 'camera')).toBe('/meal/camera?mode=album');
  });

  it('未來：不給記', () => {
    expect(addMealHref('2026-12-10', today)).toBeNull();
    expect(addMealHref('2026-12-10', today, 'camera')).toBeNull();
  });
});
