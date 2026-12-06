/** 台北時區的時間工具（純函式；台灣沒有日光節約） */
const HOUR = 3_600_000;
const TAIPEI_OFFSET = 8 * HOUR;

/** 台北今天 00:00（日曆日） */
export function startOfTaipeiDay(now: Date = new Date()): Date {
  const shifted = now.getTime() + TAIPEI_OFFSET;
  const dayStart = Math.floor(shifted / (24 * HOUR)) * 24 * HOUR;
  return new Date(dayStart - TAIPEI_OFFSET);
}

/** 倒數：HH:MM:SS（超過 99 小時就顯示 99:59:59） */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total >= 100 * 3600) return '99:59:59';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** 千分位 */
export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** 台北本週一 00:00（排行榜每週一重置） */
export function startOfTaipeiWeek(now: Date = new Date()): Date {
  const day = startOfTaipeiDay(now);
  const weekday = new Date(day.getTime() + TAIPEI_OFFSET).getUTCDay(); // 0＝週日
  const sinceMonday = (weekday + 6) % 7;
  return new Date(day.getTime() - sinceMonday * 24 * HOUR);
}

/** 台北日曆日 YYYY-MM-DD */
export function taipeiDayString(at: Date): string {
  return new Date(at.getTime() + TAIPEI_OFFSET).toISOString().slice(0, 10);
}

export type Ago =
  | { unit: 'now' }
  | { unit: 'minutes'; n: number }
  | { unit: 'hours'; n: number }
  | { unit: 'yesterday' }
  | { unit: 'date'; month: number; day: number };

/** 動態的相對時間（台北日曆）：剛剛／N 分鐘前／N 小時前／昨天／M/D（文字見 i18n time.ago） */
export function timeAgo(iso: string, nowMs: number = Date.now()): Ago {
  const at = Date.parse(iso);
  const minutes = Math.floor((nowMs - at) / 60_000);
  if (minutes < 1) return { unit: 'now' };
  if (minutes < 60) return { unit: 'minutes', n: minutes };
  if (minutes < 24 * 60) return { unit: 'hours', n: Math.floor(minutes / 60) };
  const today = startOfTaipeiDay(new Date(nowMs)).getTime();
  if (at >= today - 24 * HOUR) return { unit: 'yesterday' };
  const local = new Date(at + TAIPEI_OFFSET);
  return { unit: 'date', month: local.getUTCMonth() + 1, day: local.getUTCDate() };
}

/** 台北時間的月、日、星期（0＝日）、時、分（S18／S19 活動時間；文字在 i18n events.when） */
export function taipeiParts(iso: string): {
  month: number;
  day: number;
  weekday: number;
  hours: number;
  minutes: number;
} {
  const local = new Date(Date.parse(iso) + TAIPEI_OFFSET);
  return {
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
    weekday: local.getUTCDay(),
    hours: local.getUTCHours(),
    minutes: local.getUTCMinutes(),
  };
}

/** 宵夜夜色的時段：台北 21:00（含）到 05:00（不含） */
export const NIGHT_START_HOUR = 21;
export const NIGHT_END_HOUR = 5;

/** 台北目前幾點（0–23） */
export function taipeiHour(at: Date = new Date()): number {
  return new Date(at.getTime() + TAIPEI_OFFSET).getUTCHours();
}

/** 背景要用晨光還是宵夜夜色 */
export function dayPhase(at: Date = new Date()): 'day' | 'night' {
  const h = taipeiHour(at);
  return h >= NIGHT_START_HOUR || h < NIGHT_END_HOUR ? 'night' : 'day';
}
