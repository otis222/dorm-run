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
