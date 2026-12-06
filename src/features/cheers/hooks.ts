import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { repos } from '@/data/repos';
import { CheerError } from '@/data/repos/errors';
import { CHEER_LIMIT } from '@/domain/social';
import type { CheerKind, WatchDetail } from '@/domain/types';
import { qk } from '@/lib/queryClient';

// ---------------------------------------------------------------------------
// F3 圍觀＋加油（0011_cheers.sql）
// ---------------------------------------------------------------------------

/** 動態牆上方的圍觀列：15 秒更新一次（好友的進度百分比會變） */
export function useWatching() {
  return useQuery({
    queryKey: qk.watching,
    queryFn: () => repos.cheers.watching(),
    refetchInterval: 15_000,
  });
}

/**
 * 圍觀頁：10 秒更新一次（同時刷新「我正在圍觀」）。
 * 任務結束或對方不公開了（not_watchable）就不再重試，畫面改顯示結束。
 */
export function useWatch(taskId: string | undefined) {
  return useQuery({
    queryKey: qk.watch(taskId ?? ''),
    queryFn: () => repos.cheers.watch(taskId ?? ''),
    enabled: !!taskId,
    refetchInterval: (q) => (q.state.error instanceof CheerError ? false : 10_000),
    retry: (count, error) => !(error instanceof CheerError) && count < 2,
  });
}

/** 送加油：成功後直接更新「我送過幾次」，再讓圍觀列重抓 */
export function useSendCheer(taskId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (kind: CheerKind) => repos.cheers.send(taskId, kind),
    onSuccess: (left) => {
      client.setQueryData<WatchDetail>(qk.watch(taskId), (d) =>
        d ? { ...d, myCheers: CHEER_LIMIT - left } : d,
      );
      void client.invalidateQueries({ queryKey: qk.watching });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: qk.watch(taskId) });
    },
  });
}

/**
 * 任務主人這邊：誰在看、收到哪些加油。
 * 15 秒輪詢一次；收到新加油（Realtime／Demo 模擬）時立刻重抓。
 */
export function useAudience(taskId: string | undefined, enabled = true) {
  const client = useQueryClient();
  const on = enabled && !!taskId;

  useEffect(() => {
    if (!on || !taskId) return;
    return repos.cheers.subscribe(() => {
      void client.invalidateQueries({ queryKey: qk.audience(taskId) });
    });
  }, [on, taskId, client]);

  return useQuery({
    queryKey: qk.audience(taskId ?? ''),
    queryFn: () => repos.cheers.audience(taskId ?? ''),
    enabled: on,
    refetchInterval: 15_000,
  });
}
