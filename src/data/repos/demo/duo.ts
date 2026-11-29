/**
 * Demo 的「揪朋友一起還債」（模擬另一支手機）：
 * 我送出的邀請 4 秒後好友自動接受，一起之後 30 秒好友完整完成他那一份；
 * 我後完成 → 結算時直接 ×1.5；我先完成 → 好友完成時補發差額＋30 EXP。
 * 計算一律用 rules.ts（跟 Edge Function `game` 一樣）。
 */
import {
  duoTopUp,
  earnedPoints,
  isFullCompletion,
  isTaskActive,
  levelFromExp,
  planTasks,
  puffLevel,
} from '@/domain/rules';

import { DEMO_AUTO_ACCEPT_MS, DEMO_FRIENDS, DEMO_PARTNER_FINISH_MS } from './seed';
import type { DemoInvite, DemoState } from './store';

/** 還是好友、而且沒有封鎖 */
export const isDemoFriend = (s: DemoState, id: string): boolean =>
  s.social.friends.some((f) => f.userId === id) && !s.social.blocked.some((b) => b.userId === id);

/** 補上「好友接受了我的邀請」與「好友完成了 → 補發雙人加成」（沒有變化就回傳同一個物件） */
export function settleDuos(s: DemoState, nowMs: number = Date.now()): DemoState {
  const me = s.session?.userId;
  if (!me || !s.game || !s.me) return s;
  let changed = false;
  let tasks = s.tasks;
  let duos = s.duos;
  let game = s.game;
  let profile = s.me;

  const invites = s.invites.map((inv): DemoInvite => {
    if (inv.fromId !== me || inv.status !== 'pending') return inv;
    const sentAt = Date.parse(inv.createdAt);
    if (nowMs - sentAt < DEMO_AUTO_ACCEPT_MS) return inv;
    changed = true;
    const task = tasks.find((t) => t.id === inv.taskId);
    if (!task || task.partnerId || !isTaskActive(task, nowMs) || !isDemoFriend(s, inv.toId)) {
      return { ...inv, status: 'expired' };
    }
    const acceptedAt = sentAt + DEMO_AUTO_ACCEPT_MS;
    tasks = tasks.map((t) => (t.id === task.id ? { ...t, partnerId: inv.toId } : t));
    duos = [
      ...duos,
      {
        taskId: task.id,
        partnerId: inv.toId,
        partnerDoneAt: new Date(acceptedAt + DEMO_PARTNER_FINISH_MS).toISOString(),
        settled: false,
      },
    ];
    return { ...inv, status: 'accepted' };
  });

  duos = duos.map((d) => {
    if (d.settled || Date.parse(d.partnerDoneAt) > nowMs) return d;
    const task = tasks.find((t) => t.id === d.taskId);
    // 我還沒完成（或只是「先還這些」）→ 等我完成時再看
    if (!task || !isFullCompletion(task)) return d;
    const top = duoTopUp({
      debt: game.debtPoints,
      earned: earnedPoints(task.kind, task.progress, task.repayPoints),
    });
    game = {
      ...game,
      debtPoints: top.newDebt,
      puffLevel: puffLevel(top.newDebt),
      updatedAt: new Date(nowMs).toISOString(),
    };
    const exp = profile.exp + top.exp;
    profile = { ...profile, exp, level: levelFromExp(exp) };
    changed = true;
    return { ...d, settled: true };
  });

  return changed ? { ...s, tasks, invites, duos, game, me: profile } : s;
}

/** 「模擬好友揪我一起」：第一位還是好友的示範好友送來一個走路 3 點的邀請（期限 6 小時） */
export function incomingDemoInvite(s: DemoState, nowMs: number, hourMs: number): DemoInvite | null {
  const me = s.session?.userId;
  const from = DEMO_FRIENDS.find((f) => isDemoFriend(s, f.id));
  if (!me || !from) return null;
  const plan = planTasks({
    debt: 3,
    kinds: ['steps'],
    deadlineHours: 6,
    activeCount: 0,
    now: nowMs,
    hourMs,
  });
  const draft = plan.ok ? plan.tasks[0] : undefined;
  if (!draft) return null;
  return {
    id: `demo-invite-${nowMs}`,
    fromId: from.id,
    toId: me,
    taskId: null,
    task: {
      kind: draft.kind,
      title: draft.title,
      target: draft.target,
      repayPoints: draft.repayPoints,
      deadlineAt: draft.deadlineAt,
    },
    status: 'pending',
    createdAt: new Date(nowMs).toISOString(),
  };
}
