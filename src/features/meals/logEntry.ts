import { addDays } from '@/domain/rules';

/**
 * S15 紀錄頁「補拍／再記一餐」要開哪一頁（F02：一天可以記很多餐）。
 * - 今天：via='camera' 開相機（可拍、可從相簿選、可手動輸入）；via='album' 直接開相簿（空狀態的「補拍」）
 * - 昨天：直接開相簿，沒有拍攝時間的照片預設記在「昨天」
 * - 更早：開相簿；有拍攝時間就記在那天，沒有就照相機頁的「今天／昨天」選（沿用既有的補拍窗口）
 * - 未來：不給記
 */
export function addMealHref(
  selected: string,
  today: string,
  via: 'camera' | 'album' = 'album',
): string | null {
  if (selected > today) return null;
  if (selected === today) return via === 'camera' ? '/meal/camera' : '/meal/camera?mode=album';
  if (selected === addDays(today, -1)) return '/meal/camera?mode=album&day=yesterday';
  return '/meal/camera?mode=album';
}
