import type { GameError } from '@/domain/rules';

const GAME_ERRORS: readonly GameError[] = [
  'no_debt',
  'bad_kinds',
  'bad_deadline',
  'too_many_tasks',
  'not_active',
  'already_postponed',
  'not_done',
  'bad_partner',
  'invite_gone',
  'already_paired',
  'invite_limit',
  'exercise_full',
  'event_not_found',
  'event_closed',
  'event_not_started',
  'not_member',
  'photo_done',
];

/** 遊戲規則錯誤（Demo 與 Edge Function 共用 code）：畫面用 code 換成友善文案 */
export class GameRuleError extends Error {
  constructor(public code: GameError) {
    super(code);
    this.name = 'GameRuleError';
  }
}

export function isGameError(code: unknown): code is GameError {
  return typeof code === 'string' && (GAME_ERRORS as readonly string[]).includes(code);
}

/** 餐點分析的錯誤（Edge Function analyze-meal 的 HTTP 狀態 → code） */
export type MealErrorCode = 'daily_limit' | 'provider' | 'not_found' | 'bad_request';

const MEAL_STATUS: Record<number, MealErrorCode> = {
  400: 'bad_request',
  403: 'not_found',
  404: 'not_found',
  429: 'daily_limit',
  // F04：伺服器內部錯誤也當作「辨識服務出錯」，畫面給重試＋手動登記（不再每 30 秒自動重送）
  500: 'provider',
  502: 'provider',
};

export class MealError extends Error {
  constructor(public code: MealErrorCode) {
    super(code);
    this.name = 'MealError';
  }
}

export function mealErrorFromStatus(status: number): MealError | null {
  const code = MEAL_STATUS[status];
  return code ? new MealError(code) : null;
}

/** 揪團的錯誤（join_event 等 RPC 的例外、Demo 共用 code） */
export type EventErrorCode = 'full' | 'closed' | 'not_found';

export class EventError extends Error {
  constructor(public code: EventErrorCode) {
    super(code);
    this.name = 'EventError';
  }
}

/** 0001 join_event 的 raise exception → code */
export function eventErrorFromMessage(message: string): EventError | null {
  const m = message.toLowerCase();
  if (m.includes('event full')) return new EventError('full');
  if (m.includes('event closed')) return new EventError('closed');
  if (m.includes('event not found')) return new EventError('not_found');
  return null;
}

/** 圍觀＋加油的錯誤（0011 RPC 的 raise exception、Demo 共用 code） */
export type CheerErrorCode = 'not_watchable' | 'cheer_limit';

export class CheerError extends Error {
  constructor(public code: CheerErrorCode) {
    super(code);
    this.name = 'CheerError';
  }
}

export function cheerErrorFromMessage(message: string): CheerError | null {
  if (message.includes('cheer_limit')) return new CheerError('cheer_limit');
  if (message.includes('not_watchable')) return new CheerError('not_watchable');
  return null;
}

/** 社交操作的錯誤（Demo 與 Supabase RPC 共用 code） */
export type SocialErrorCode =
  | 'user_not_found'
  | 'self'
  | 'unavailable'
  | 'no_request'
  /** 對方吐槽強度 0：不能按 🤨 */
  | 'roast_off'
  /** S13 證明的檔案超過 5 MB */
  | 'too_large';

export class SocialError extends Error {
  constructor(public code: SocialErrorCode) {
    super(code);
    this.name = 'SocialError';
  }
}

/** Supabase RPC 的例外訊息（0001_init.sql 的 raise exception）→ code */
export function socialErrorFromMessage(message: string): SocialError | null {
  const m = message.toLowerCase();
  if (m.includes('user not found')) return new SocialError('user_not_found');
  if (m.includes('cannot add yourself')) return new SocialError('self');
  if (m.includes('unavailable')) return new SocialError('unavailable');
  if (m.includes('no pending request')) return new SocialError('no_request');
  return null;
}
