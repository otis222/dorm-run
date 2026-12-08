/**
 * Demo 版的 Edge Function `game`：同一套 rules.ts（planTasks／postponePlan／completionPlan），
 * 只是資料存在本機。正式版邏輯在 supabase/functions/game/index.ts。
 */
import {
  MAX_ACTIVE_TASKS,
  addDebt,
  dailyDecay,
  dailyExerciseUsed,
  dailyStepsExp,
  decaysBetween,
  duoAcceptPlan,
  duoTaskKind,
  earnedPoints,
  gameDay,
  invitePartnerCheck,
  invitePartnerLimit,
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
import { incomingDemoInvite, isDemoFriend, settleDuos } from './duo';
import { DEMO_PARTNER_FINISH_MS } from './seed';
import { loadDemoState, updateDemoState, type DemoInvite, type DemoState } from './store';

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

/** 讀之前先補上雙人的模擬（好友接受、好友完成 → 補發），存回本機 */
function settled(): Promise<DemoState> {
  return mutate((s) => {
    const next = settleDuos(s);
    return { state: next, value: next };
  });
}

export function createDemoGame(): {
  game: GameRepo;
  activity: ActivityRepo;
  dev: Omit<DevRepo, 'reset'>;
} {
  const game: GameRepo = {
    async getState() {
      const s = await settled();
      return s.session ? s.game : null;
    },

    async listActiveTasks() {
      const s = await settled();
      if (!s.session) return [];
      const now = Date.now();
      return s.tasks.filter((t) => isTaskActive(t, now));
    },

    async listTodayTasks() {
      const s = await settled();
      if (!s.session) return [];
      const today = gameDay(Date.now());
      return s.tasks.filter((t) => t.acceptedAt !== null && gameDay(t.acceptedAt) === today);
    },

    async getTask(id) {
      const s = await settled();
      return s.tasks.find((t) => t.id === id) ?? null;
    },

    acceptTasks({ kinds, deadlineHours, mealId, partnerId }) {
      return mutate((s) => {
        const g = requireGame(s);
        const now = Date.now();
        // 揪 1 位好友：邀請綁在走路／跟練／樓梯其中一個（飲食替代不能雙人）
        const duoKind = partnerId ? duoTaskKind(kinds) : null;
        if (partnerId && (!duoKind || !isDemoFriend(s, partnerId))) {
          throw new GameRuleError('bad_partner');
        }
        const plan = planTasks({
          debt: g.debtPoints,
          kinds,
          deadlineHours,
          activeCount: s.tasks.filter((t) => isTaskActive(t, now)).length,
          now,
          hourMs: hourMs(),
          dailyUsed: dailyExerciseUsed(s.tasks, gameDay(now), now),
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
        const duoTask = duoKind ? created.find((t) => t.kind === duoKind) : undefined;
        const invite: DemoInvite | null =
          partnerId && duoTask && s.session
            ? {
                id: `demo-invite-${now}`,
                fromId: s.session.userId,
                toId: partnerId,
                taskId: duoTask.id,
                task: null,
                status: 'pending',
                createdAt: new Date(now).toISOString(),
              }
            : null;
        return {
          state: {
            ...s,
            tasks: [...created, ...s.tasks].slice(0, MAX_KEPT_TASKS),
            invites: invite ? [...s.invites, invite] : s.invites,
          },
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
      return mutate((s0) => {
        const s = settleDuos(s0);
        const g = requireGame(s);
        if (!s.me) throw new Error('尚未登入');
        const task = findTask(s, taskId);
        const partial = opts?.partial ?? false;
        // 雙人：這次完整完成、而且好友已經完成 → ×1.5（好友還沒完成 → 先單人結算，好友完成時補發）
        const pair = s.duos.find((d) => d.taskId === task.id && !d.settled);
        const fullNow =
          !partial && earnedPoints(task.kind, task.progress, task.repayPoints) >= task.repayPoints;
        const duo = !!pair && fullNow && Date.parse(pair.partnerDoneAt) <= Date.now();
        const plan = completionPlan({
          task,
          partial,
          debt: g.debtPoints,
          duo,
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
            duos: duo ? s.duos.map((d) => (d === pair ? { ...d, settled: true } : d)) : s.duos,
          },
          value: result,
        };
      });
    },

    respondInvite(inviteId, accept) {
      return mutate((s0) => {
        const s = settleDuos(s0);
        const me = s.session?.userId;
        const inv = s.invites.find((i) => i.id === inviteId && i.toId === me);
        if (!me || !inv || inv.status !== 'pending') throw new GameRuleError('invite_gone');
        const setStatus = (status: DemoInvite['status']) =>
          s.invites.map((i) => (i.id === inv.id ? { ...i, status } : i));
        if (!accept) return { state: { ...s, invites: setStatus('declined') }, value: null };
        const now = Date.now();
        const snap = inv.task;
        if (
          !snap?.deadlineAt ||
          Date.parse(snap.deadlineAt) <= now ||
          !isDemoFriend(s, inv.fromId)
        ) {
          throw new GameRuleError('invite_gone');
        }
        if (s.tasks.filter((t) => isTaskActive(t, now)).length >= MAX_ACTIVE_TASKS) {
          throw new GameRuleError('too_many_tasks');
        }
        // 受邀者那一份照自己今天剩下的跟練／樓梯額度（跟 Edge Function 一樣）
        const plan = duoAcceptPlan(snap, dailyExerciseUsed(s.tasks, gameDay(now), now));
        if (!plan.ok) throw new GameRuleError(plan.error);
        const task: Task = {
          id: uuid(),
          kind: snap.kind,
          title: plan.title,
          target: plan.target,
          progress: {},
          repayPoints: plan.repayPoints,
          status: 'accepted',
          sourceMealId: null,
          partnerId: inv.fromId,
          acceptedAt: new Date(now).toISOString(),
          deadlineAt: snap.deadlineAt,
          postponed: false,
          completedAt: null,
        };
        return {
          state: {
            ...s,
            tasks: [task, ...s.tasks].slice(0, MAX_KEPT_TASKS),
            invites: setStatus('accepted'),
            duos: [
              ...s.duos,
              {
                taskId: task.id,
                partnerId: inv.fromId,
                partnerDoneAt: new Date(now + DEMO_PARTNER_FINISH_MS).toISOString(),
                settled: false,
              },
            ],
          },
          value: task,
        };
      });
    },

    invitePartner(taskId, partnerId) {
      return mutate((s0) => {
        const s = settleDuos(s0);
        const me = s.session?.userId;
        const task = findTask(s, taskId);
        const now = Date.now();
        const check = invitePartnerCheck(task, now);
        if (!check.ok) throw new GameRuleError(check.error);
        if (!me || partnerId === me || !isDemoFriend(s, partnerId)) {
          throw new GameRuleError('bad_partner');
        }
        // 同一人待回覆不重送、婉拒過不再邀、同時待回覆最多 3 個（跟 Edge Function 一樣）
        const limit = invitePartnerLimit(
          s.invites.filter((i) => i.taskId === task.id && i.fromId === me),
          partnerId,
        );
        if (limit === 'invite_limit') throw new GameRuleError('invite_limit');
        if (limit === 'duplicate') return { state: s, value: undefined };
        const invite: DemoInvite = {
          id: `demo-invite-${now}`,
          fromId: me,
          toId: partnerId,
          taskId: task.id,
          task: null,
          status: 'pending',
          createdAt: new Date(now).toISOString(),
        };
        // 好友 4 秒後自動接受（settleDuos），跟接任務時就揪的一樣
        return { state: { ...s, invites: [...s.invites, invite] }, value: undefined };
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
        return settleDuos({ ...s, game, tasks, lastScheduleAt: now }, now);
      });
    },

    async simulateInvite() {
      await updateDemoState((s) => {
        const invite = incomingDemoInvite(s, Date.now(), hourMs());
        return invite ? { ...s, invites: [...s.invites, invite] } : s;
      });
    },
  };

  return { game, activity, dev };
}
