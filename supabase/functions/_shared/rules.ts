// ⚠️ 自動產生，請勿手改。來源：src/domain/rules.ts（npm run sync:rules）

/**
 * 遊戲規則與健康計算（唯一來源）。
 * - 純函式、零 import：會被 `npm run sync:rules` 複製到 supabase/functions/_shared/rules.ts。
 * - 公式與測試數據見 docs/03_GAME_RULES_遊戲規則與健康計算.md（M1 T1.1 起實作）。
 */

/** 把數值夾在 [min, max]。 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
