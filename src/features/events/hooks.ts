import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { repos } from '@/data/repos';
import { EventError, GameRuleError } from '@/data/repos/errors';
import type { NewEvent } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { qk } from '@/lib/queryClient';

/** S18 動友：看得到的活動（每分鐘更新人數） */
export function useEvents() {
  return useQuery({
    queryKey: qk.events,
    queryFn: () => repos.events.list(),
    refetchInterval: 60_000,
  });
}

/** S19 活動詳情 */
export function useEvent(id: string | undefined) {
  return useQuery({
    queryKey: qk.event(id ?? ''),
    queryFn: () => repos.events.get(id ?? ''),
    enabled: !!id,
  });
}

function useRefreshEvents() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: qk.events });
}

export function useCreateEvent() {
  const refresh = useRefreshEvents();
  return useMutation({
    mutationFn: (input: NewEvent) => repos.events.create(input),
    onSuccess: () => refresh(),
  });
}

export function useJoinEvent() {
  const refresh = useRefreshEvents();
  return useMutation({
    mutationFn: (id: string) => repos.events.join(id),
    onSettled: () => refresh(),
  });
}

export function useLeaveEvent() {
  const refresh = useRefreshEvents();
  return useMutation({
    mutationFn: (id: string) => repos.events.leave(id),
    onSettled: () => refresh(),
  });
}

export function useCancelEvent() {
  const refresh = useRefreshEvents();
  return useMutation({
    mutationFn: (id: string) => repos.events.cancel(id),
    onSettled: () => refresh(),
  });
}

export function useReportEvent() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => repos.events.report(id, reason),
  });
}

/** 團體照：+25 EXP（伺服器發）→ 活動、等級、動態牆都要重抓 */
export function useGroupPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, uri }: { id: string; uri: string }) => repos.events.groupPhoto(id, uri),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: qk.events }),
        client.invalidateQueries({ queryKey: qk.profile }),
        client.invalidateQueries({ queryKey: qk.social }),
      ]),
  });
}

export function eventErrorMessage(error: unknown): string {
  if (error instanceof EventError) return t.events.errors[error.code];
  if (error instanceof GameRuleError) return t.task.errors[error.code];
  return t.common.genericError;
}
