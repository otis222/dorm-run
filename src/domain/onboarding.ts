/**
 * 進入判斷（PRD §6）：沒登入 → S01；登入但沒有 profile 或 body → 從 onboarding 未完成的那一步繼續；否則主頁。
 * 純函式，畫面路由由 app/_layout.tsx 依結果切換。
 */

export type EntryState = {
  signedIn: boolean;
  hasProfile: boolean;
  hasBody: boolean;
};

export type EntryRoute = 'auth' | 'onboarding' | 'tabs';

export function entryRoute(state: EntryState): EntryRoute {
  if (!state.signedIn) return 'auth';
  if (!state.hasProfile || !state.hasBody) return 'onboarding';
  return 'tabs';
}

/** profiles.handle 的格式（與 DB check 一致）：小寫英數與底線，3–20 字 */
export const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;

export function isValidHandle(handle: string): boolean {
  return HANDLE_PATTERN.test(handle);
}
