/**
 * 進入判斷（PRD §6）：沒登入 → S01；登入但開場沒完成 → 從未完成的那一步繼續；否則主頁。
 * 開場步驟：補 profile（暱稱／ID）→ S02–S04（寫入身體資料）→ S05–S06（S06 完成時才寫入頭像）。
 * 純函式，畫面路由由 app/_layout.tsx 依結果切換。
 */

export type EntryState = {
  signedIn: boolean;
  hasProfile: boolean;
  hasBody: boolean;
  /** profiles.avatar 已存（S06 完成） */
  hasAvatar: boolean;
};

export type EntryRoute = 'auth' | 'onboarding' | 'tabs';

/** 開場要從哪一頁繼續 */
export type OnboardingStart = 'profile' | 'intro' | 'avatar';

export function entryRoute(state: EntryState): EntryRoute {
  if (!state.signedIn) return 'auth';
  if (!state.hasProfile || !state.hasBody || !state.hasAvatar) return 'onboarding';
  return 'tabs';
}

export function onboardingStart(state: EntryState): OnboardingStart {
  if (!state.hasProfile) return 'profile';
  if (!state.hasBody) return 'intro';
  return 'avatar';
}

/** profiles.handle 的格式（與 DB check 一致）：小寫英數與底線，3–20 字 */
export const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;

export function isValidHandle(handle: string): boolean {
  return HANDLE_PATTERN.test(handle);
}

/** 預設 ID：Email 前綴（轉小寫、非英數換底線、最多 14 字）＋ 4 位數字 */
export function suggestHandle(email: string, rand: () => number = Math.random): string {
  let prefix = (email.split('@')[0] ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 14);
  if (prefix.length < 3) prefix = `user${prefix}`.slice(0, 14);
  const digits = String(Math.floor(rand() * 10000))
    .padStart(4, '0')
    .slice(0, 4);
  return `${prefix}${digits}`;
}

/** 暱稱：去頭尾空白後 1–20 字（與 DB check 一致） */
export function isValidNickname(name: string): boolean {
  const n = name.trim();
  return n.length >= 1 && [...n].length <= 20;
}

/** 很寬鬆的 Email 檢查（真正的驗證交給 Supabase） */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export const MIN_PASSWORD_LENGTH = 6;
