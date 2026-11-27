import type { GameError } from '@/domain/rules';

const GAME_ERRORS: readonly GameError[] = [
  'no_debt',
  'bad_kinds',
  'bad_deadline',
  'too_many_tasks',
  'not_active',
  'already_postponed',
  'not_done',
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
