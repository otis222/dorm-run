// Edge Function `game`（docs/02 §10）
// App 只送「意圖」；所有規則數字來自 ../_shared/rules.ts（由 src/domain/rules.ts 同步，勿手改）。
// 寫入用 service role（tasks、game_state、debt_ledger、exp_ledger、profiles.level/exp 只有伺服器能寫）。
//
// 部署：npx supabase functions deploy game
// 注意：supabase-js 沒有多表交易；依序寫入，失敗時回 500 讓 App 重試（之後可改成 SQL function）。
// M4：acceptTasks 可帶 partnerId（揪 1 位好友）、respondInvite、completeTask 的雙人加成與補發。
// 2026-12-09：invitePartner＝已經接下的任務再邀 1 位好友（自己「還債中」的貼文 →「邀請」）。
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
  'id, kind, title, target, progress, repay_points, status, source_meal_id, partner_id, pair_task_id, accepted_at, deadline_at, postponed, completed_at, user_id';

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
  pair_task_id: string | null;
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

/** 任何人的任務（service role；只用在伺服器端的雙人判斷） */
async function getTaskById(db: SupabaseClient, id: string): Promise<TaskRow | null> {
  const { data, error } = await db
    .from('tasks')
    .select(TASK_COLUMNS)
    .eq('id', id)
    .maybeSingle<TaskRow>();
  if (error) throw error;
  return data;
}

/** 已接受的好友、而且互相沒有封鎖 */
async function isFriend(db: SupabaseClient, a: string, b: string): Promise<boolean> {
  const { data, error } = await db
    .from('friendships')
    .select('user_id')
    .eq('user_id', a)
    .eq('friend_id', b)
    .eq('status', 'accepted')
    .maybeSingle();
  if (error) throw error;
  if (!data) return false;
  const { data: blocks, error: blockError } = await db
    .from('blocks')
    .select('blocker')
    .or(`and(blocker.eq.${a},blocked.eq.${b}),and(blocker.eq.${b},blocked.eq.${a})`)
    .limit(1);
  if (blockError) throw blockError;
  return (blocks ?? []).length === 0;
}

const gameDayStart = (day: string) => new Date(`${day}T04:00:00+08:00`).toISOString();

async function countActive(db: SupabaseClient, uid: string, now: Date): Promise<number> {
  const { count } = await db
    .from('tasks')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', uid)
    .eq('status', 'accepted')
    .gt('deadline_at', now.toISOString());
  return count ?? 0;
}

/** 同一遊戲日已計入的跟練組數／爬樓梯點數（防同日連開超過每日上限） */
async function todayExerciseUsed(
  db: SupabaseClient,
  uid: string,
  now: Date,
): Promise<R.DailyExerciseUsed> {
  const today = R.gameDay(now);
  const { data, error } = await db
    .from('tasks')
    .select('kind, status, target, progress, repay_points, accepted_at, deadline_at')
    .eq('user_id', uid)
    .in('kind', ['home_workout', 'stairs'])
    .gte('accepted_at', gameDayStart(today))
    .returns<
      {
        kind: R.TaskKind;
        status: string;
        target: R.TaskTarget;
        progress: R.TaskProgress | null;
        repay_points: number;
        accepted_at: string | null;
        deadline_at: string | null;
      }[]
    >();
  if (error) throw error;
  return R.dailyExerciseUsed(
    (data ?? []).map((t) => ({
      kind: t.kind,
      status: t.status,
      target: t.target,
      progress: t.progress ?? {},
      repayPoints: t.repay_points,
      acceptedAt: t.accepted_at,
      deadlineAt: t.deadline_at,
    })),
    today,
    now,
  );
}

/** 還款寫進債的流水帳＋遊戲狀態（applied ≤ 0 就不動） */
async function applyRepay(
  db: SupabaseClient,
  uid: string,
  game: GameRow,
  s: R.Settlement,
  ref: string,
  now: Date,
): Promise<GameRow> {
  if (s.applied <= 0) return game;
  const { error: ledgerError } = await db
    .from('debt_ledger')
    .insert({ user_id: uid, delta: -s.applied, reason: 'task', ref_id: ref });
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

async function addExp(
  db: SupabaseClient,
  uid: string,
  entries: { amount: number; reason: string; ref?: string }[],
) {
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
    const { data: meal } = await db
      .from('meals')
      .select('id')
      .eq('id', mealId)
      .eq('user_id', uid)
      .maybeSingle();
    if (!meal) throw new BadRequest('mealId');
  }
  // 揪朋友一起（只配 1 位）：必須是好友；邀請綁在走路／跟練／樓梯其中一個（飲食替代不能雙人）
  const partnerId = typeof body.partnerId === 'string' ? body.partnerId : null;
  const duoKind = partnerId ? R.duoTaskKind(kinds as R.TaskKind[]) : null;
  if (partnerId && (partnerId === uid || !duoKind || !(await isFriend(db, uid, partnerId)))) {
    throw new RuleError('bad_partner');
  }
  const now = new Date();
  const [game, activeCount, dailyUsed] = await Promise.all([
    getGame(db, uid),
    countActive(db, uid, now),
    todayExerciseUsed(db, uid, now),
  ]);
  const plan = R.planTasks({
    debt: game.debt_points,
    kinds: kinds as R.TaskKind[],
    deadlineHours: Number(body.deadlineHours),
    activeCount,
    now,
    dailyUsed,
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
  const duoTask = duoKind ? data.find((t) => t.kind === duoKind) : undefined;
  if (partnerId && duoTask) {
    const { error: inviteError } = await db.from('invites').insert({
      from_user: uid,
      to_user: partnerId,
      kind: 'move_together',
      task_id: duoTask.id,
      status: 'pending',
    });
    if (inviteError) throw inviteError;
  }
  return { tasks: data };
}

type InviteRow = {
  id: string;
  from_user: string;
  to_user: string;
  kind: string;
  task_id: string | null;
  status: string;
};

/**
 * 回覆「一起動」邀請：接受 → 幫受邀者建立同內容、同期限的任務，兩份任務互指（partner_id、pair_task_id）；
 * 任務已結束、已經有人一起、不是好友了 → invite_gone。同一個任務的其他邀請一起失效（只配 1 位）。
 */
async function respondInvite(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  if (typeof body.inviteId !== 'string') throw new BadRequest('inviteId');
  const { data: invite, error } = await db
    .from('invites')
    .select('id, from_user, to_user, kind, task_id, status')
    .eq('id', body.inviteId)
    .eq('to_user', uid)
    .maybeSingle<InviteRow>();
  if (error) throw error;
  if (!invite || invite.status !== 'pending' || invite.kind !== 'move_together') {
    throw new RuleError('invite_gone');
  }
  const setStatus = async (status: string) => {
    const { error: e } = await db.from('invites').update({ status }).eq('id', invite.id);
    if (e) throw e;
  };
  if (body.accept !== true) {
    await setStatus('declined');
    return { task: null };
  }
  const now = new Date();
  const original = invite.task_id ? await getTaskById(db, invite.task_id) : null;
  const open =
    original !== null &&
    original.user_id === invite.from_user &&
    original.partner_id === null &&
    R.isTaskActive(taskLike(original), now) &&
    (await isFriend(db, uid, invite.from_user));
  if (!open || !original) {
    await setStatus('expired');
    throw new RuleError('invite_gone');
  }
  if ((await countActive(db, uid, now)) >= R.MAX_ACTIVE_TASKS) {
    throw new RuleError('too_many_tasks');
  }
  // 受邀者那一份照自己今天剩下的跟練／樓梯額度（docs/03 §9-11 每日上限），不能疊超過
  const plan = R.duoAcceptPlan(
    {
      kind: original.kind as R.TaskKind,
      target: original.target,
      repayPoints: original.repay_points,
      title: original.title,
    },
    await todayExerciseUsed(db, uid, now),
  );
  if (!plan.ok) throw new RuleError(plan.error);
  const { data: mine, error: insertError } = await db
    .from('tasks')
    .insert({
      user_id: uid,
      kind: original.kind,
      title: plan.title,
      target: plan.target,
      progress: {},
      repay_points: plan.repayPoints,
      status: 'accepted',
      partner_id: invite.from_user,
      pair_task_id: original.id,
      offered_at: now.toISOString(),
      accepted_at: now.toISOString(),
      deadline_at: original.deadline_at,
    })
    .select(TASK_COLUMNS)
    .single<TaskRow>();
  if (insertError) throw insertError;
  // 搶「一起」的位置：兩個人同時接受時只有一個成功
  const { data: claimed, error: claimError } = await db
    .from('tasks')
    .update({ partner_id: uid, pair_task_id: mine.id })
    .eq('id', original.id)
    .is('partner_id', null)
    .select('id')
    .maybeSingle();
  if (claimError) throw claimError;
  if (!claimed) {
    await db.from('tasks').delete().eq('id', mine.id);
    await setStatus('expired');
    throw new RuleError('invite_gone');
  }
  await setStatus('accepted');
  await db
    .from('invites')
    .update({ status: 'expired' })
    .eq('task_id', original.id)
    .eq('status', 'pending');
  return { task: mine };
}

/**
 * 已經接下的任務再邀 1 位好友一起：任務要是自己的、還在進行、還沒有人一起、走路／跟練／樓梯；
 * 對象要是好友（沒有封鎖）。建立的邀請跟 acceptTasks 帶 partnerId 時一模一樣，之後一樣走 respondInvite。
 * 同一個任務已經邀過同一個人、還沒回覆 → 不重複建立（重按、網路重送都安全）；婉拒過的人不再邀；
 * 同時待回覆最多 3 位（R.invitePartnerLimit）。先接受的人一起，其他邀請在 respondInvite 一起失效。
 */
async function invitePartner(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  const task = await getOwnTask(db, uid, body.taskId);
  const partnerId = typeof body.partnerId === 'string' ? body.partnerId : null;
  if (!partnerId) throw new BadRequest('partnerId');
  const check = R.invitePartnerCheck(
    { ...taskLike(task), kind: task.kind as R.TaskKind, partnerId: task.partner_id },
    new Date(),
  );
  if (!check.ok) throw new RuleError(check.error);
  if (partnerId === uid || !(await isFriend(db, uid, partnerId))) {
    throw new RuleError('bad_partner');
  }
  // 這個任務我送過的邀請：同一人待回覆不重送、婉拒過不再邀、同時待回覆最多 3 個
  const { data: sent, error: findError } = await db
    .from('invites')
    .select('to_user, status')
    .eq('task_id', task.id)
    .eq('from_user', uid)
    .eq('kind', 'move_together')
    .returns<{ to_user: string; status: string }[]>();
  if (findError) throw findError;
  const limit = R.invitePartnerLimit(
    (sent ?? []).map((i) => ({ toId: i.to_user, status: i.status })),
    partnerId,
  );
  if (limit === 'invite_limit') throw new RuleError('invite_limit');
  if (limit === 'ok') {
    const { error } = await db.from('invites').insert({
      from_user: uid,
      to_user: partnerId,
      kind: 'move_together',
      task_id: task.id,
      status: 'pending',
    });
    if (error) throw error;
  }
  return { ok: true };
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
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0)
      incoming[k] = Math.min(v, PROGRESS_MAX[k]);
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
  // 雙人加成：這次完整完成，而且夥伴那一份已經完整完成 → 這次用 ×1.5 結算，並補發給夥伴
  const partial = body.partial === true;
  const pair = task.pair_task_id ? await getTaskById(db, task.pair_task_id) : null;
  const fullNow =
    !partial &&
    R.earnedPoints(task.kind, task.progress ?? {}, task.repay_points) >= task.repay_points;
  const duo = fullNow && pair !== null && R.isFullCompletion(taskLike(pair));
  const plan = R.completionPlan({
    task: taskLike(task),
    partial,
    debt: game.debt_points,
    duo,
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
  const gameState = await applyRepay(db, uid, game, s, task.id, now);
  const exp = await addExp(db, uid, [
    { amount: s.breakdown.task, reason: 'task_completed', ref: task.id },
    { amount: s.breakdown.duo, reason: 'duo_bonus', ref: task.id },
    { amount: s.breakdown.over, reason: 'over_repay', ref: task.id },
  ]);
  if (duo && pair) {
    // 先完成的夥伴：補上 ×1.5 的差額與 30 EXP（跟一次用 duo 結算的總數一樣）
    const partnerGame = await getGame(db, pair.user_id);
    const top = R.duoTopUp({
      debt: partnerGame.debt_points,
      earned: R.earnedPoints(pair.kind, pair.progress ?? {}, pair.repay_points),
    });
    await applyRepay(db, pair.user_id, partnerGame, top, pair.id, now);
    await addExp(db, pair.user_id, [
      { amount: top.breakdown.task + top.breakdown.duo, reason: 'duo_bonus', ref: pair.id },
      { amount: top.breakdown.over, reason: 'over_repay', ref: pair.id },
    ]);
  }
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

/** 開始後 24 小時內可以上傳團體照（同 src/domain/events.ts 的 EVENT_PHOTO_WINDOW_MS） */
const EVENT_PHOTO_WINDOW_MS = 24 * 3_600_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * S19 揪團團體照：參加的人在開始後 24 小時內上傳（App 先建好 event_photo 貼文）→
 * 活動標成 done（同時上傳只有一個會成功）→ 參加的人各 +25 EXP（event_joined，每個活動每人一次）。
 */
async function eventPhoto(db: SupabaseClient, uid: string, body: Record<string, unknown>) {
  const eventId = body.eventId;
  const postId = body.postId;
  if (typeof eventId !== 'string' || !UUID_RE.test(eventId)) throw new BadRequest('eventId');
  if (typeof postId !== 'string' || !UUID_RE.test(postId)) throw new BadRequest('postId');

  const { data: ev, error } = await db
    .from('events')
    .select('id, starts_at, status')
    .eq('id', eventId)
    .maybeSingle<{ id: string; starts_at: string; status: string }>();
  if (error) throw error;
  if (!ev) throw new RuleError('event_not_found');
  if (ev.status === 'cancelled') throw new RuleError('event_closed');
  if (ev.status === 'done') throw new RuleError('photo_done');
  const start = Date.parse(ev.starts_at);
  const now = Date.now();
  if (now < start || now - start > EVENT_PHOTO_WINDOW_MS) throw new RuleError('event_not_started');

  const { data: members, error: membersError } = await db
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .returns<{ user_id: string }[]>();
  if (membersError) throw membersError;
  const ids = (members ?? []).map((m) => m.user_id);
  if (!ids.includes(uid)) throw new RuleError('not_member');

  const { data: post, error: postError } = await db
    .from('posts')
    .select('id, user_id, kind, media_path, event_id')
    .eq('id', postId)
    .maybeSingle<{
      id: string;
      user_id: string;
      kind: string;
      media_path: string | null;
      event_id: string | null;
    }>();
  if (postError) throw postError;
  if (
    !post ||
    post.user_id !== uid ||
    post.kind !== 'event_photo' ||
    !post.media_path ||
    post.event_id !== eventId
  ) {
    throw new BadRequest('postId');
  }

  // 搶「第一張」：只有 status 還是 open 的那一次會更新成功
  const { data: claimed, error: claimError } = await db
    .from('events')
    .update({ status: 'done' })
    .eq('id', eventId)
    .eq('status', 'open')
    .select('id');
  if (claimError) throw claimError;
  if (!claimed || claimed.length === 0) throw new RuleError('photo_done');

  const { data: already, error: ledgerError } = await db
    .from('exp_ledger')
    .select('user_id')
    .eq('reason', 'event_joined')
    .eq('ref_id', eventId)
    .returns<{ user_id: string }[]>();
  if (ledgerError) throw ledgerError;
  const got = new Set((already ?? []).map((r) => r.user_id));
  let mine = { exp: 0, leveledUp: false };
  for (const member of ids) {
    if (got.has(member)) continue;
    const r = await addExp(db, member, [
      { amount: R.EXP.eventJoined, reason: 'event_joined', ref: eventId },
    ]);
    if (member === uid) mine = { exp: R.EXP.eventJoined, leveledUp: r.leveledUp };
  }
  return mine;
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
      case 'respondInvite':
        return json(await respondInvite(db, user.id, body));
      case 'invitePartner':
        return json(await invitePartner(db, user.id, body));
      case 'eventPhoto':
        return json(await eventPhoto(db, user.id, body));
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
