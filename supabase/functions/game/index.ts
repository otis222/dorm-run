// Edge Function `game`（docs/02 §10）
// App 只送「意圖」；所有規則數字來自 ../_shared/rules.ts（由 src/domain/rules.ts 同步，勿手改）。
// 寫入用 service role（tasks、game_state、debt_ledger、exp_ledger、profiles.level/exp 只有伺服器能寫）。
//
// 部署：npx supabase functions deploy game
// 注意：supabase-js 沒有多表交易；M2 依序寫入，失敗時回 500 讓 App 重試（之後可改成 SQL function）。
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import * as R from '../_shared/rules.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

class RuleError extends Error {
  constructor(public code: R.GameError) {
    super(code);
  }
}

class BadRequest extends Error {}

const TASK_COLUMNS =
  'id, kind, title, target, progress, repay_points, status, source_meal_id, partner_id, accepted_at, deadline_at, postponed, completed_at, user_id';

type TaskRow = {
  id: string;
  user_id: string;
  kind: R.TaskKind;
  title: string;
  target: R.TaskTarget;
  progress: R.TaskProgress | null;
  repay_points: number;
  status: string;
  source_meal_id: string | null;
  partner_id: string | null;
  accepted_at: string | null;
  deadline_at: string | null;
  postponed: boolean;
  completed_at: string | null;
};

type GameRow = {
  debt_points: number;
  puff_level: number;
  health_score: number;
  streak_days: number;
  updated_at: string;
};

const TASK_KINDS: readonly R.TaskKind[] = ['steps', 'home_workout', 'stairs', 'meal_swap'];
/** 進度的合理上限（防止亂送） */
const PROGRESS_MAX: Required<R.TaskProgress> = { steps: 100_000, sets: 10, floors: 200, swaps: 5 };

const taskLike = (t: TaskRow) => ({
  status: t.status,
  deadlineAt: t.deadline_at,
  postponed: t.postponed,
  kind: t.kind,
  progress: t.progress ?? {},
  repayPoints: t.repay_points,
});

async function getGame(db: SupabaseClient, uid: string): Promise<GameRow> {
  const { data, error } = await db
    .from('game_state')
    .select('debt_points, puff_level, health_score, streak_days, updated_at')
    .eq('user_id', uid)
    .single<GameRow>();
  if (error) throw error;
  return data;
}

async function getOwnTask(db: SupabaseClient, uid: string, taskId: unknown): Promise<TaskRow> {
  if (typeof taskId !== 'string') throw new BadRequest('taskId');
  const { data, error } = await db
    .from('tasks')
    .select(TASK_COLUMNS)
    .eq('id', taskId)
    .eq('user_id', uid)
    .maybeSingle<TaskRow>();
  if (error) throw error;
  if (!data) throw new RuleError('not_active');
  return data;
}

async function addExp(db: SupabaseClient, uid: string, entries: { amount: number; reason: string; ref?: string }[]) {
  const rows = entries
    .filter((e) => e.amount > 0)
    .map((e) => ({ user_id: uid, amount: e.amount, reason: e.reason, ref_id: e.ref ?? null }));
  const { data: profile, error } = await db
    .from('profiles')
    .select('exp, level')
    .eq('id', uid)
    .single<{ exp: number; level: number }>();
  if (error) throw error;
  if (rows.length === 0) return { exp: profile.exp, level: profile.level, leveledUp: false };
  const { error: ledgerError } = await db.from('exp_ledger').insert(rows);
  if (ledgerError) throw ledgerError;
  const exp = profile.exp + rows.reduce((sum, r) => sum + r.amount, 0);
  const level = R.levelFromExp(exp);
  const { error: updError } = await db.from('profiles').update({ exp, level }).eq('id', uid);
  if (updError) throw updError;
  return { exp, level, leveledUp: level > profile.level };
}

// ---------------------------------------------------------------------------
// actions
// ---------------------------------------------------------------------------

async function acceptTasks(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  const kinds = body.kinds;
  if (!Array.isArray(kinds) || !kinds.every((k) => TASK_KINDS.includes(k as R.TaskKind))) {
    throw new RuleError('bad_kinds');
  }
  const mealId = typeof body.mealId === 'string' ? body.mealId : null;
  if (mealId) {
    const { data: meal } = await db.from('meals').select('id').eq('id', mealId).eq('user_id', uid).maybeSingle();
    if (!meal) throw new BadRequest('mealId');
  }
  const now = new Date();
  const game = await getGame(db, uid);
  const { count } = await db
    .from('tasks')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', uid)
    .eq('status', 'accepted')
    .gt('deadline_at', now.toISOString());
  const plan = R.planTasks({
    debt: game.debt_points,
    kinds: kinds as R.TaskKind[],
    deadlineHours: Number(body.deadlineHours),
    activeCount: count ?? 0,
    now,
  });
  if (!plan.ok) throw new RuleError(plan.error);
  const { data, error } = await db
    .from('tasks')
    .insert(
      plan.tasks.map((t) => ({
        user_id: uid,
        kind: t.kind,
        title: t.title,
        target: t.target,
        progress: {},
        repay_points: t.repayPoints,
        status: 'accepted',
        source_meal_id: mealId,
        offered_at: t.acceptedAt,
        accepted_at: t.acceptedAt,
        deadline_at: t.deadlineAt,
      })),
    )
    .select(TASK_COLUMNS)
    .returns<TaskRow[]>();
  if (error) throw error;
  return { tasks: data };
}

async function postponeTask(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  const task = await getOwnTask(db, uid, body.taskId);
  const plan = R.postponePlan(taskLike(task), new Date());
  if (!plan.ok) throw new RuleError(plan.error);
  const { data, error } = await db
    .from('tasks')
    .update({ deadline_at: plan.deadlineAt, postponed: true })
    .eq('id', task.id)
    .select(TASK_COLUMNS)
    .single<TaskRow>();
  if (error) throw error;
  return { task: data };
}

async function reportProgress(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  const task = await getOwnTask(db, uid, body.taskId);
  if (!R.isTaskActive(taskLike(task), new Date())) throw new RuleError('not_active');
  const raw = (body.progress ?? {}) as Record<string, unknown>;
  const incoming: R.TaskProgress = {};
  for (const k of ['steps', 'sets', 'floors', 'swaps'] as const) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) incoming[k] = Math.min(v, PROGRESS_MAX[k]);
  }
  const progress = R.mergeProgress(task.progress ?? {}, incoming);
  const { data, error } = await db
    .from('tasks')
    .update({ progress })
    .eq('id', task.id)
    .select(TASK_COLUMNS)
    .single<TaskRow>();
  if (error) throw error;
  return { task: data };
}

async function completeTask(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  const task = await getOwnTask(db, uid, body.taskId);
  const game = await getGame(db, uid);
  const now = new Date();
  // 雙人加成（partner 也完成）在 M4 加入；M2 一律單人結算
  const plan = R.completionPlan({
    task: taskLike(task),
    partial: body.partial === true,
    debt: game.debt_points,
    duo: false,
    now,
  });
  if (!plan.ok) throw new RuleError(plan.error);

  const { data: doneTask, error: taskError } = await db
    .from('tasks')
    .update({ status: plan.status, completed_at: now.toISOString() })
    .eq('id', task.id)
    .eq('status', 'accepted') // 防重複結算
    .select(TASK_COLUMNS)
    .maybeSingle<TaskRow>();
  if (taskError) throw taskError;
  if (!doneTask) throw new RuleError('not_active');

  const s = plan.settlement;
  let gameState = game;
  if (s.applied > 0) {
    const { error: ledgerError } = await db
      .from('debt_ledger')
      .insert({ user_id: uid, delta: -s.applied, reason: 'task', ref_id: task.id });
    if (ledgerError) throw ledgerError;
    const { data, error } = await db
      .from('game_state')
      .update({
        debt_points: s.newDebt,
        puff_level: R.puffLevel(s.newDebt),
        updated_at: now.toISOString(),
      })
      .eq('user_id', uid)
      .select('debt_points, puff_level, health_score, streak_days, updated_at')
      .single<GameRow>();
    if (error) throw error;
    gameState = data;
  }
  const exp = await addExp(db, uid, [
    { amount: s.breakdown.task, reason: 'task_completed', ref: task.id },
    { amount: s.breakdown.duo, reason: 'duo_bonus', ref: task.id },
    { amount: s.breakdown.over, reason: 'over_repay', ref: task.id },
  ]);
  return { task: doneTask, settlement: s, gameState, ...exp };
}

async function claimDailySteps(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  const day = body.day;
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new BadRequest('day');
  const { data: row } = await db
    .from('activity_daily')
    .select('steps')
    .eq('user_id', uid)
    .eq('day', day)
    .maybeSingle<{ steps: number }>();
  const amount = R.dailyStepsExp(row?.steps ?? 0);
  if (amount === 0) return { exp: 0 };
  // 每日一次：那一天（台北）有沒有領過
  const start = new Date(`${day}T00:00:00+08:00`);
  const end = new Date(start.getTime() + 24 * 3_600_000);
  const { count } = await db
    .from('exp_ledger')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', uid)
    .eq('reason', 'daily_steps')
    .gte('created_at', start.toISOString())
    .lt('created_at', end.toISOString());
  if ((count ?? 0) > 0) return { exp: 0 };
  await addExp(db, uid, [{ amount, reason: 'daily_steps' }]);
  return { exp: amount };
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const auth = req.headers.get('Authorization');
  if (!auth) return json({ error: 'unauthorized' }, 401);
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();
  if (authError || !user) return json({ error: 'unauthorized' }, 401);

  const db = createClient(url, service, { auth: { persistSession: false } });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'bad_request' }, 400);
  }

  try {
    switch (body.action) {
      case 'acceptTasks':
        return json(await acceptTasks(db, user.id, body));
      case 'postponeTask':
        return json(await postponeTask(db, user.id, body));
      case 'reportProgress':
        return json(await reportProgress(db, user.id, body));
      case 'completeTask':
        return json(await completeTask(db, user.id, body));
      case 'claimDailySteps':
        return json(await claimDailySteps(db, user.id, body));
      // respondInvite（揪他一起動）在 M4 加入
      default:
        return json({ error: 'unknown_action' }, 400);
    }
  } catch (e) {
    if (e instanceof RuleError) return json({ error: e.code }, 409);
    if (e instanceof BadRequest) return json({ error: 'bad_request', field: e.message }, 400);
    console.error('game error', e);
    return json({ error: 'server' }, 500);
  }
});
