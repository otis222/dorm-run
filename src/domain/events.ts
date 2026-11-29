/**
 * S18／S19 動友與揪團的規則（純函式，不可 import React Native）。
 * 安全：地點只存名稱、提示只約公共場所；不存任何人的位置；可檢舉與封鎖。
 * 跟資料庫一致：人數 2–30（events.capacity check）、開始後 1 小時內還能加入（join_event）。
 */
import type { EventSport, GroupEvent, NewEvent } from './types';

export const EVENT_SPORTS: readonly EventSport[] = [
  'badminton',
  'basketball',
  'jogging',
  'walking',
  'gym',
  'yoga',
  'other',
];

export const EVENT_CAPACITY_MIN = 2;
export const EVENT_CAPACITY_MAX = 30;
export const EVENT_CAPACITY_DEFAULT = 6;
export const EVENT_TITLE_MAX = 40;
export const EVENT_PLACE_MAX = 60;
export const EVENT_NOTE_MAX = 200;
/** 最早 15 分鐘後、最晚 14 天內 */
export const EVENT_LEAD_MIN_MS = 15 * 60_000;
export const EVENT_LEAD_MAX_MS = 14 * 24 * 3_600_000;
/** 開始後 1 小時內還能加入（同 join_event） */
export const EVENT_JOIN_GRACE_MS = 3_600_000;
/** 開始後 24 小時內可以上傳團體照 */
export const EVENT_PHOTO_WINDOW_MS = 24 * 3_600_000;
/** 動友列表：開始後 24 小時內的活動還會留著（給上傳團體照） */
export const EVENT_LIST_PAST_MS = EVENT_PHOTO_WINDOW_MS;

/** 建議的公共場所（學校附近；也可以自己輸入） */
export const PUBLIC_PLACES: readonly string[] = [
  '大同大學操場',
  '大同大學體育館',
  '中山運動中心',
  '榮星花園公園',
  '花博公園',
  '大佳河濱公園',
];

export function isEventSport(v: unknown): v is EventSport {
  return typeof v === 'string' && (EVENT_SPORTS as readonly string[]).includes(v);
}

export type EventInputError =
  | 'bad_sport'
  | 'no_place'
  | 'place_too_long'
  | 'title_too_long'
  | 'note_too_long'
  | 'bad_capacity'
  | 'too_soon'
  | 'too_far';

/** 建立活動前檢查（伺服器的 check constraint 也會擋長度與人數） */
export function validateEvent(input: NewEvent, nowMs: number): EventInputError | null {
  if (!isEventSport(input.sport)) return 'bad_sport';
  const place = input.placeName.trim();
  if (place.length === 0) return 'no_place';
  if (place.length > EVENT_PLACE_MAX) return 'place_too_long';
  if ((input.title?.trim().length ?? 0) > EVENT_TITLE_MAX) return 'title_too_long';
  if ((input.note?.trim().length ?? 0) > EVENT_NOTE_MAX) return 'note_too_long';
  if (
    !Number.isInteger(input.capacity) ||
    input.capacity < EVENT_CAPACITY_MIN ||
    input.capacity > EVENT_CAPACITY_MAX
  ) {
    return 'bad_capacity';
  }
  const at = Date.parse(input.startsAt);
  if (!Number.isFinite(at) || at < nowMs + EVENT_LEAD_MIN_MS) return 'too_soon';
  if (at > nowMs + EVENT_LEAD_MAX_MS) return 'too_far';
  return null;
}

/** 送出前整理：去頭尾空白、空字串變 null */
export function cleanEvent(input: NewEvent): NewEvent {
  const title = input.title?.trim() ?? '';
  const note = input.note?.trim() ?? '';
  return {
    ...input,
    placeName: input.placeName.trim(),
    title: title.length > 0 ? title : null,
    note: note.length > 0 ? note : null,
  };
}

export type EventPhase = 'upcoming' | 'started' | 'past';

/** 還沒開始／開始後 24 小時內（可以上傳團體照）／更久以前 */
export function eventPhase(ev: Pick<GroupEvent, 'startsAt'>, nowMs: number): EventPhase {
  const at = Date.parse(ev.startsAt);
  if (nowMs < at) return 'upcoming';
  return nowMs - at <= EVENT_PHOTO_WINDOW_MS ? 'started' : 'past';
}

export function isFull(ev: Pick<GroupEvent, 'memberCount' | 'capacity'>): boolean {
  return ev.memberCount >= ev.capacity;
}

export function canJoin(ev: GroupEvent, nowMs: number): boolean {
  return (
    ev.status === 'open' &&
    !ev.joined &&
    !isFull(ev) &&
    nowMs < Date.parse(ev.startsAt) + EVENT_JOIN_GRACE_MS
  );
}

/** 主辦人不能退出（要退就取消活動） */
export function canLeave(ev: GroupEvent, nowMs: number): boolean {
  return ev.joined && !ev.isHost && ev.status === 'open' && nowMs < Date.parse(ev.startsAt);
}

export function canCancel(ev: GroupEvent, nowMs: number): boolean {
  return ev.isHost && ev.status === 'open' && nowMs < Date.parse(ev.startsAt);
}

/** 參加的人在開始後 24 小時內可以上傳團體照（每個活動一次） */
export function canUploadPhoto(ev: GroupEvent, nowMs: number): boolean {
  return (
    ev.joined && ev.status !== 'cancelled' && !ev.hasPhoto && eventPhase(ev, nowMs) === 'started'
  );
}

/** 動友列表的排序：還沒開始的照時間；已經開始的排後面 */
export function sortEvents(events: readonly GroupEvent[], nowMs: number): GroupEvent[] {
  return [...events].sort((a, b) => {
    const pa = eventPhase(a, nowMs) === 'upcoming' ? 0 : 1;
    const pb = eventPhase(b, nowMs) === 'upcoming' ? 0 : 1;
    return pa - pb || a.startsAt.localeCompare(b.startsAt);
  });
}

const TAIPEI = 8 * 3_600_000;

/**
 * 建立活動的時間選項：dayOffset 天後（台北）的 HH:MM。
 * 回傳 ISO；畫面用 −30／+30 分鐘調整。
 */
export function startTimeAt(nowMs: number, dayOffset: number, minutesOfDay: number): string {
  const local = new Date(nowMs + TAIPEI);
  const midnight =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - TAIPEI;
  return new Date(midnight + dayOffset * 24 * 3_600_000 + minutesOfDay * 60_000).toISOString();
}

/** 預設開始時間：至少 1 小時後、對齊到半點 */
export function defaultStart(nowMs: number): { dayOffset: number; minutes: number } {
  const local = new Date(nowMs + TAIPEI + 3_600_000);
  let minutes = local.getUTCHours() * 60 + Math.ceil(local.getUTCMinutes() / 30) * 30;
  let dayOffset = 0;
  if (minutes >= 24 * 60) {
    minutes -= 24 * 60;
    dayOffset = 1;
  }
  const today = new Date(nowMs + TAIPEI).getUTCDate();
  if (local.getUTCDate() !== today) dayOffset += 1;
  return { dayOffset, minutes };
}
