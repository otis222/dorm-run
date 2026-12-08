import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { repos } from '@/data/repos';
import type { AcceptTasksInput } from '@/data/repos/types';
import type { Task, TaskProgress, TaskResult } from '@/domain/types';
import { qk } from '@/lib/queryClient';
import { cancelTaskReminders, scheduleTaskReminders } from '@/lib/notifications';

export function useGameState() {
  return useQuery({ queryKey: qk.gameState, queryFn: () => repos.game.getState() });
}

export function useMyProfile() {
  return useQuery({ queryKey: qk.profile, queryFn: () => repos.profile.getMe() });
}

export function useActiveTasks() {
  return useQuery({ queryKey: qk.activeTasks, queryFn: () => repos.game.listActiveTasks() });
}

/** 今天接過的任務（含已完成）：S11 扣每日跟練／樓梯上限用（接、完成任務後跟著 ['tasks'] 重抓） */
export function useTodayTasks() {
  return useQuery({ queryKey: qk.todayTasks, queryFn: () => repos.game.listTodayTasks() });
}

export function useTask(id: string | undefined) {
  return useQuery({
    queryKey: qk.task(id ?? ''),
    queryFn: () => repos.game.getTask(id ?? ''),
    enabled: !!id,
    // 揪的朋友接受了 → 任務上會出現夥伴（Demo 是 4 秒後模擬接受）
    refetchInterval: 10_000,
  });
}

/** 任何遊戲寫入後：重抓遊戲狀態、任務、profile（EXP／等級） */
function useRefreshGame() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: qk.gameState }),
      client.invalidateQueries({ queryKey: ['tasks'] }),
      client.invalidateQueries({ queryKey: qk.profile }),
    ]);
}

export function useAcceptTasks() {
  const refresh = useRefreshGame();
  return useMutation({
    mutationFn: (input: AcceptTasksInput) => repos.game.acceptTasks(input),
    onSuccess: async (tasks) => {
      await Promise.all(tasks.map((t) => scheduleTaskReminders(t)));
      await refresh();
    },
  });
}

export function usePostponeTask() {
  const refresh = useRefreshGame();
  return useMutation({
    mutationFn: (taskId: string) => repos.game.postponeTask(taskId),
    onSuccess: async (task) => {
      await scheduleTaskReminders(task);
      await refresh();
    },
  });
}

export function useReportProgress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, progress }: { taskId: string; progress: TaskProgress }) =>
      repos.game.reportProgress(taskId, progress),
    onSuccess: (task: Task) => {
      client.setQueryData(qk.task(task.id), task);
      void client.invalidateQueries({ queryKey: qk.activeTasks });
    },
  });
}

export function useCompleteTask() {
  const refresh = useRefreshGame();
  return useMutation({
    mutationFn: ({ taskId, partial }: { taskId: string; partial?: boolean }) =>
      repos.game.completeTask(taskId, { partial }),
    onSuccess: async (result: TaskResult) => {
      await cancelTaskReminders(result.task.id);
      await refresh();
    },
  });
}

/** S23 回覆「一起動」邀請：接受 → 多一份任務（排提醒）；收件匣與任務列表重抓 */
export function useRespondInvite() {
  const client = useQueryClient();
  const refresh = useRefreshGame();
  return useMutation({
    mutationFn: ({ inviteId, accept }: { inviteId: string; accept: boolean }) =>
      repos.game.respondInvite(inviteId, accept),
    onSuccess: async (task) => {
      if (task) await scheduleTaskReminders(task);
      await refresh();
    },
    onSettled: () => client.invalidateQueries({ queryKey: qk.invites }),
  });
}

/** 已經接下的任務再邀 1 位好友一起（自己「還債中」的貼文 →「邀請」→ 任務頁選朋友） */
export function useInvitePartner() {
  const refresh = useRefreshGame();
  return useMutation({
    mutationFn: ({ taskId, partnerId }: { taskId: string; partnerId: string }) =>
      repos.game.invitePartner(taskId, partnerId),
    onSuccess: () => refresh(),
  });
}

/** Demo：「模擬好友揪我一起」 */
export function useDevSimulateInvite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!repos.dev) throw new Error('demo only');
      return repos.dev.simulateInvite();
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.invites }),
  });
}

/** Demo：製造 4 點債（跑驗收用） */
export function useDevAddDebt() {
  const refresh = useRefreshGame();
  return useMutation({
    mutationFn: (points: number) => {
      if (!repos.dev) throw new Error('demo only');
      return repos.dev.addDebt(points);
    },
    onSuccess: () => refresh(),
  });
}

/**
 * Demo 模式：開 App、回到前景時補做「04:00 減半」與「任務到期」（正式版由 Supabase Cron 做）。
 */
export function useDemoSchedules() {
  const refresh = useRefreshGame();
  useEffect(() => {
    if (!repos.dev) return;
    const run = () => void repos.dev?.runSchedules().then(refresh);
    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
    // refresh 每次 render 都是新函式；只在掛載時註冊一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** 每秒更新的「現在」（倒數用） */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
