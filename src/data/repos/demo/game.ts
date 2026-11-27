/**
 * Demo 版的 Edge Function `game`：同一套 rules.ts（planTasks／postponePlan／completionPlan），
 * 只是資料存在本機。正式版邏輯在 supabase/functions/game/index.ts。
 */
import {
  addDebt,
  dailyDecay,
  dailyStepsExp,
  decaysBetween,
  isExpired,
  isTaskActive,
  levelFromExp,
  mergeProgress,
  planTasks,
  postponePlan,
  completionPlan,
  puffLevel,
} from '@/domain/rules';
import type { GameState, Task, TaskProgress, TaskResult } from '@/domain/types';
import { useDevSettings } from '@/stores/dev';

import { GameRuleError } from '../errors';
import type { ActivityRepo, DevRepo, GameRepo } from '../types';
import { loadDemoState, updateDemoState, type DemoState } from './store';

const HOUR = 3_600_000;
const MAX_KEPT_TASKS = 50;

const nowIso = () => new Date().toISOString();
/** Demo 加速：timeScale 60 → 1 小時只要 1 分鐘 */
const hourMs = () => HOUR / useDevSettings.getState().timeScale;
const uuid = () => `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function withDebt(game: GameState, debt: number): GameState {
  return { ...game, debtPoints: debt, puffLevel: puffLevel(debt), updatedAt: nowIso() };
}

function requireGame(s: DemoState): GameState {
  if (!s.session || !s.game) throw new Error('尚未登入');
  return s.game;
}

function findTask(s: DemoState, id: string): Task {
  const task = s.tasks.find((t) => t.id === id);
  if (!task) throw new GameRuleError('not_active');
  return task;
}

const replaceTask = (s: DemoState, task: Task): Task[] =>
  s.tasks.map((t) => (t.id === task.id ? task : t));

/** 改本機資料並帶回一個結果（同一個交易裡算完） */
async function mutate<T>(fn: (s: DemoState) => { state: DemoState; value: T }): Promise<T> {
  let value!: T;
  await updateDemoState((s) => {
    const r = fn(s);
    value = r.value;
    return r.state;
  });
  return value;
}

export function createDemoGame(): {
  game: GameRepo;
  activity: ActivityRepo;
  dev: Omit<DevRepo, 'reset'>;
} {
  const game: GameRepo = {
    async getState() {
      const s = await loadDemoState();
      return s.session ? s.game : null;
    },

    async listActiveTasks() {
      const s = await loadDemoState();
      if (!s.session) return [];
      const now = Date.now();
      return s.tasks.filter((t) => isTaskActive(t, now));
    },

    async getTask(id) {
      const s = await loadDemoState();
      return s.tasks.find((t) => t.id === id) ?? null;
    },

    acceptTasks({ kinds, deadlineHours, mealId }) {
      return mutate((s) => {
        const g = requireGame(s);
        const now = Date.now();
        const plan = planTasks({
          debt: g.debtPoints,
          kinds,
          deadlineHours,
          activeCount: s.tasks.filter((t) => isTaskActive(t, now)).length,
          now,
          hourMs: hourMs(),
        });
        if (!plan.ok) throw new GameRuleError(plan.error);
        const created: Task[] = plan.tasks.map((d) => ({
          id: uuid(),
          kind: d.kind,
          title: d.title,
          target: d.target,
          progress: {},
          repayPoints: d.repayPoints,
          status: 'accepted',
          sourceMealId: mealId ?? null,
          partnerId: null,
          acceptedAt: d.acceptedAt,
          deadlineAt: d.deadlineAt,
          postponed: false,
          completedAt: null,
        }));
        return {
          state: { ...s, tasks: [...created, ...s.tasks].slice(0, MAX_KEPT_TASKS) },
          value: created,
        };
      });
    },

    postponeTask(taskId) {
      return mutate((s) => {
        const task = findTask(s, taskId);
        const plan = postponePlan(task, Date.now(), hourMs());
        if (!plan.ok) throw new GameRuleError(plan.error);
        const updated: Task = { ...task, deadlineAt: plan.deadlineAt, postponed: true };
        return { state: { ...s, tasks: replaceTask(s, updated) }, value: updated };
      });
    },

    reportProgress(taskId, progress: TaskProgress) {
      return mutate((s) => {
        const task = findTask(s, taskId);
        if (!isTaskActive(task, Date.now())) throw new GameRuleError('not_active');
        const updated: Task = { ...task, progress: mergeProgress(task.progress, progress) };
        return { state: { ...s, tasks: replaceTask(s, updated) }, value: updated };
      });
    },

    completeTask(taskId, opts) {
      return mutate((s) => {
        const g = requireGame(s);
        if (!s.me) throw new Error('尚未登入');
        const task = findTask(s, taskId);
        const plan = completionPlan({
          task,
          partial: opts?.partial ?? false,
          debt: g.debtPoints,
          now: Date.now(),
        });
        if (!plan.ok) throw new GameRuleError(plan.error);
        const doneTask: Task = { ...task, status: plan.status, completedAt: nowIso() };
        const gameState = withDebt(g, plan.settlement.newDebt);
        const exp = s.me.exp + plan.settlement.exp;
        const level = levelFromExp(exp);
        const result: TaskResult = {
          task: doneTask,
          settlement: plan.settlement,
          gameState,
          level,
          exp,
          leveledUp: level > s.me.level,
        };
        return {
          state: {
            ...s,
            game: gameState,
            me: { ...s.me, exp, level },
            tasks: replaceTask(s, doneTask),
          },
          value: result,
        };
      });
    },

    claimDailySteps(day) {
      return mutate((s) => {
        if (!s.me || s.stepClaims.includes(day)) return { state: s, value: { exp: 0 } };
        const steps = s.activity.find((a) => a.day === day)?.steps ?? 0;
        const gained = dailyStepsExp(steps);
        if (gained === 0) return { state: s, value: { exp: 0 } };
        const exp = s.me.exp + gained;
        return {
          state: {
            ...s,
            me: { ...s.me, exp, level: levelFromExp(exp) },
            stepClaims: [...s.stepClaims, day].slice(-30),
          },
          value: { exp: gained },
        };
      });
    },
  };

  const activity: ActivityRepo = {
    async upsertDaily({ day, steps, source }) {
      await updateDemoState((s) => {
        const others = s.activity.filter((a) => a.day !== day);
        const prev = s.activity.find((a) => a.day === day)?.steps ?? 0;
        // 同一天只會變多（跟伺服器一樣：計步器重開不會把今天歸零）
        return {
          ...s,
          activity: [...others, { day, steps: Math.max(prev, steps), source }].slice(-14),
        };
      });
    },
    async getRange(fromDay, toDay) {
      const s = await loadDemoState();
      return s.activity
        .filter((a) => a.day >= fromDay && a.day <= toDay)
        .sort((a, b) => a.day.localeCompare(b.day));
    },
  };

  const dev = {
    async addDebt(points: number) {
      const next = await updateDemoState((s) => {
        const g = requireGame(s);
        return { ...s, game: withDebt(g, addDebt(g.debtPoints, points)) };
      });
      return next.game as GameState;
    },

    /** 補跑排程：經過幾次台北 04:00 就減半幾次；過期任務改 expired（不扣 EXP、不加債） */
    async runSchedules() {
      await updateDemoState((s) => {
        if (!s.session || !s.game) return s;
        const now = Date.now();
        const last = s.lastScheduleAt ?? now;
        let debt = s.game.debtPoints;
        for (let i = decaysBetween(last, now); i > 0 && debt > 0; i--) debt = dailyDecay(debt);
        const tasks = s.tasks.map((t) =>
          isExpired(t, now) ? { ...t, status: 'expired' as const } : t,
        );
        const game = debt === s.game.debtPoints ? s.game : withDebt(s.game, debt);
        return { ...s, game, tasks, lastScheduleAt: now };
      });
    },
  };

  return { game, activity, dev };
}
