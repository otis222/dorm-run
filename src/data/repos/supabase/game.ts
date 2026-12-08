import type { SupabaseClient } from '@supabase/supabase-js';

import {
  gameDay,
  type PuffLevel,
  type Settlement,
  type TaskKind,
  type TaskProgress,
  type TaskTarget,
} from '@/domain/rules';
import type {
  ActivityDay,
  ActivitySource,
  GameState,
  Task,
  TaskResult,
  TaskStatus,
} from '@/domain/types';

import { GameRuleError, isGameError } from '../errors';
import type { ActivityRepo, GameRepo } from '../types';

// ---- DB row 型別（snake_case，對應 0001_init.sql） ----
export type GameRow = {
  debt_points: number;
  puff_level: number;
  health_score: number;
  streak_days: number;
  updated_at: string;
};

type TaskRow = {
  id: string;
  kind: TaskKind;
  title: string;
  target: TaskTarget;
  progress: TaskProgress | null;
  repay_points: number;
  status: TaskStatus;
  source_meal_id: string | null;
  partner_id: string | null;
  accepted_at: string | null;
  deadline_at: string | null;
  postponed: boolean;
  completed_at: string | null;
};

type ActivityRow = { day: string; steps: number; source: ActivitySource };

export const toGame = (r: GameRow): GameState => ({
  debtPoints: r.debt_points,
  puffLevel: Math.min(3, Math.max(0, r.puff_level)) as PuffLevel,
  healthScore: r.health_score,
  streakDays: r.streak_days,
  updatedAt: r.updated_at,
});

const toTask = (r: TaskRow): Task => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  target: r.target,
  progress: r.progress ?? {},
  repayPoints: r.repay_points,
  status: r.status,
  sourceMealId: r.source_meal_id,
  partnerId: r.partner_id,
  acceptedAt: r.accepted_at,
  deadlineAt: r.deadline_at,
  postponed: r.postponed,
  completedAt: r.completed_at,
});

const TASK_COLUMNS =
  'id, kind, title, target, progress, repay_points, status, source_meal_id, partner_id, accepted_at, deadline_at, postponed, completed_at';

/**
 * 遊戲寫入：一律呼叫 Edge Function `game`（App 只送意圖，伺服器用 rules.ts 計算）。
 * 讀取：直接查表（RLS：本人＋雙人夥伴）。
 */
/** 呼叫 Edge Function game；規則錯誤（409 { error: code }）→ GameRuleError（揪團團體照也用） */
export async function callGameFunction<T>(
  db: () => SupabaseClient,
  action: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await db().functions.invoke<T>('game', {
    body: { action, ...payload },
  });
  if (error) {
    // FunctionsHttpError.context 是 Response：伺服器回 { error: code }
    const ctx = (error as { context?: Response }).context;
    const body = ctx ? ((await ctx.json().catch(() => null)) as { error?: unknown } | null) : null;
    if (isGameError(body?.error)) throw new GameRuleError(body.error);
    throw error;
  }
  if (data === null) throw new Error('game: empty response');
  return data;
}

export function createSupabaseGame(
  db: () => SupabaseClient,
  userId: () => Promise<string>,
): { game: GameRepo; activity: ActivityRepo } {
  const callGame = <T>(action: string, payload: Record<string, unknown>) =>
    callGameFunction<T>(db, action, payload);

  const game: GameRepo = {
    async getState() {
      const id = await userId().catch(() => null);
      if (!id) return null;
      const { data, error } = await db()
        .from('game_state')
        .select('debt_points, puff_level, health_score, streak_days, updated_at')
        .eq('user_id', id)
        .maybeSingle<GameRow>();
      if (error) throw error;
      return data ? toGame(data) : null;
    },

    async listActiveTasks() {
      const id = await userId();
      const { data, error } = await db()
        .from('tasks')
        .select(TASK_COLUMNS)
        .eq('user_id', id)
        .eq('status', 'accepted')
        .gt('deadline_at', new Date().toISOString())
        .order('accepted_at', { ascending: false })
        .returns<TaskRow[]>();
      if (error) throw error;
      return (data ?? []).map(toTask);
    },

    async listTodayTasks() {
      const id = await userId();
      const now = Date.now();
      // 遊戲日剛好 24 小時（台灣沒有日光節約）：抓 24 小時內接的，再篩成同一個遊戲日
      const { data, error } = await db()
        .from('tasks')
        .select(TASK_COLUMNS)
        .eq('user_id', id)
        .gte('accepted_at', new Date(now - 24 * 3_600_000).toISOString())
        .order('accepted_at', { ascending: false })
        .returns<TaskRow[]>();
      if (error) throw error;
      const today = gameDay(now);
      return (data ?? [])
        .map(toTask)
        .filter((t) => t.acceptedAt !== null && gameDay(t.acceptedAt) === today);
    },

    async getTask(taskId) {
      const { data, error } = await db()
        .from('tasks')
        .select(TASK_COLUMNS)
        .eq('id', taskId)
        .maybeSingle<TaskRow>();
      if (error) throw error;
      return data ? toTask(data) : null;
    },

    async acceptTasks({ kinds, deadlineHours, mealId, partnerId }) {
      const r = await callGame<{ tasks: TaskRow[] }>('acceptTasks', {
        kinds,
        deadlineHours,
        mealId,
        partnerId,
      });
      return r.tasks.map(toTask);
    },

    async postponeTask(taskId) {
      const r = await callGame<{ task: TaskRow }>('postponeTask', { taskId });
      return toTask(r.task);
    },

    async reportProgress(taskId, progress) {
      const r = await callGame<{ task: TaskRow }>('reportProgress', { taskId, progress });
      return toTask(r.task);
    },

    async completeTask(taskId, opts) {
      const r = await callGame<{
        task: TaskRow;
        settlement: Settlement;
        gameState: GameRow;
        level: number;
        exp: number;
        leveledUp: boolean;
      }>('completeTask', { taskId, partial: opts?.partial ?? false });
      const result: TaskResult = {
        task: toTask(r.task),
        settlement: r.settlement,
        gameState: toGame(r.gameState),
        level: r.level,
        exp: r.exp,
        leveledUp: r.leveledUp,
      };
      return result;
    },

    claimDailySteps(day) {
      return callGame<{ exp: number }>('claimDailySteps', { day });
    },

    async respondInvite(inviteId, accept) {
      const r = await callGame<{ task: TaskRow | null }>('respondInvite', { inviteId, accept });
      return r.task ? toTask(r.task) : null;
    },

    async invitePartner(taskId, partnerId) {
      await callGame<{ ok: true }>('invitePartner', { taskId, partnerId });
    },
  };

  const activity: ActivityRepo = {
    async upsertDaily({ day, steps, source }) {
      const id = await userId();
      // 同一天只會變多：計步器重開（Android 前景計步）不能把今天歸零
      const { data: prev } = await db()
        .from('activity_daily')
        .select('steps')
        .eq('user_id', id)
        .eq('day', day)
        .maybeSingle<{ steps: number }>();
      if (prev && prev.steps >= steps) return;
      const { error } = await db()
        .from('activity_daily')
        .upsert({ user_id: id, day, steps, source, updated_at: new Date().toISOString() });
      if (error) throw error;
    },

    async getRange(fromDay, toDay) {
      const id = await userId();
      const { data, error } = await db()
        .from('activity_daily')
        .select('day, steps, source')
        .eq('user_id', id)
        .gte('day', fromDay)
        .lte('day', toDay)
        .order('day')
        .returns<ActivityRow[]>();
      if (error) throw error;
      return (data ?? []) satisfies ActivityDay[];
    },
  };

  return { game, activity };
}
