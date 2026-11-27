/**
 * S15 紀錄週曆：日期一律用台北日曆日（00:00 換日；跟遊戲日的 04:00 不同）。
 * 純函式，不可 import React Native。
 */
import { addDays, taipeiDate, type MealSlot } from './rules';

const TAIPEI = '+08:00';

/** 星期幾（0＝週日） */
export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** day 所在的那一週（週日到週六） */
export function weekOf(day: string): string[] {
  const start = addDays(day, -weekday(day));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** 台北日曆日 [00:00, 隔天 00:00) 的 UTC 時間（查詢 eaten_at 用） */
export function dayRange(day: string): { from: string; to: string } {
  return {
    from: new Date(`${day}T00:00:00${TAIPEI}`).toISOString(),
    to: new Date(`${addDays(day, 1)}T00:00:00${TAIPEI}`).toISOString(),
  };
}

/** 連續幾天的範圍（第一天 00:00 到最後一天隔天 00:00） */
export function daysRange(days: readonly string[]): { from: string; to: string } {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) throw new Error('daysRange: empty');
  return { from: dayRange(first).from, to: dayRange(last).to };
}

export function yearMonth(day: string): { year: number; month: number } {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

export const SLOT_ORDER: readonly MealSlot[] = [
  'breakfast',
  'lunch',
  'snack',
  'dinner',
  'late_night',
];

type Datable = { eatenAt: string };

/** 某一天的餐，依時間排序 */
export function mealsOnDay<T extends Datable>(meals: readonly T[], day: string): T[] {
  return meals
    .filter((m) => taipeiDate(m.eatenAt) === day)
    .sort((a, b) => a.eatenAt.localeCompare(b.eatenAt));
}

export type WeekSummary = {
  /** 有記錄的天數 */
  loggedDays: number;
  /** 這週的餐點產生的還債點 */
  debtPoints: number;
  /** 平均步數（只算今天以前有資料的日子；沒有資料＝null） */
  avgSteps: number | null;
};

/** 週摘要：不放體重（PRD S15） */
export function weekSummary(
  days: readonly string[],
  meals: readonly (Datable & { debtPoints: number; status: string })[],
  steps: readonly { day: string; steps: number }[],
  today: string,
): WeekSummary {
  const inWeek = new Set(days);
  const logged = meals.filter(
    (m) => inWeek.has(taipeiDate(m.eatenAt)) && (m.status === 'ready' || m.status === 'manual'),
  );
  const stepDays = steps.filter((s) => inWeek.has(s.day) && s.day <= today);
  return {
    loggedDays: new Set(logged.map((m) => taipeiDate(m.eatenAt))).size,
    debtPoints: logged.reduce((sum, m) => sum + m.debtPoints, 0),
    avgSteps: stepDays.length
      ? Math.round(stepDays.reduce((sum, s) => sum + s.steps, 0) / stepDays.length)
      : null,
  };
}

/** 台北時間 HH:MM */
export function taipeiClock(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(11, 16);
}

/**
 * 相簿照片的 EXIF 拍攝時間（"2026:11:27 12:40:03"，手機當地時間，視為台北）→ ISO。
 * 格式不對或沒有 → null（改用使用者選的日子＋餐別）。
 */
export function exifDateToIso(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value.trim());
  if (!m) return null;
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}${TAIPEI}`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** 補拍沒有拍攝時間：用那一天、那一餐的代表時間（不會晚於現在） */
const SLOT_TIME: Record<MealSlot, string> = {
  breakfast: '08:00',
  lunch: '12:30',
  snack: '15:30',
  dinner: '18:30',
  late_night: '22:30',
};

export function slotTimeOn(day: string, slot: MealSlot, now: number): string {
  const t = Date.parse(`${day}T${SLOT_TIME[slot]}:00${TAIPEI}`);
  return new Date(Math.min(t, now)).toISOString();
}
