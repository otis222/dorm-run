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

export function useTask(id: string | undefined) {
  return useQuery({
    queryKey: qk.task(id ?? ''),
    queryFn: () => repos.game.getTask(id ?? ''),
    enabled: !!id,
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
