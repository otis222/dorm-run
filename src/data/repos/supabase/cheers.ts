import type { SupabaseClient } from '@supabase/supabase-js';

import { normalizeAvatar } from '@/domain/avatar';
import type { AudienceEntry, CheerKind, TaskKind, WatchDetail, WatchTarget } from '@/domain/types';

import { cheerErrorFromMessage } from '../errors';
import type { CheersRepo } from '../types';

// ---- RPC 回傳列（0011_cheers.sql） ----
type WatchRow = {
  task_id: string;
  user_id: string;
  handle: string;
  display_name: string;
  avatar: unknown;
  level: number;
  kind: TaskKind;
  percent: number;
  deadline_at: string;
  my_cheers: number;
};
type WatchDetailRow = WatchRow & { watchers: number };
type AudienceRow = {
  kind: 'watch' | 'cheer';
  user_id: string;
  display_name: string;
  avatar: unknown;
  cheer: CheerKind | null;
  at: string;
};

const toTarget = (r: WatchRow): WatchTarget => ({
  taskId: r.task_id,
  person: {
    id: r.user_id,
    handle: r.handle,
    displayName: r.display_name,
    avatar: normalizeAvatar(r.avatar),
    level: r.level,
  },
  kind: r.kind,
  percent: Number(r.percent),
  deadlineAt: r.deadline_at,
  myCheers: Number(r.my_cheers),
});

/** RPC 的例外（raise exception 'not_watchable' 等）→ CheerError；其他照丟 */
function rethrow(error: { message: string }): never {
  throw cheerErrorFromMessage(error.message) ?? error;
}

export function createSupabaseCheers(
  db: () => SupabaseClient,
  userId: () => Promise<string>,
): CheersRepo {
  return {
    async watching() {
      const { data, error } = await db().rpc('watching_friends');
      if (error) rethrow(error);
      return ((data ?? []) as WatchRow[]).map(toTarget);
    },

    async watch(taskId) {
      const { data, error } = await db().rpc('watch_task', { task: taskId });
      if (error) rethrow(error);
      const row = ((data ?? []) as WatchDetailRow[])[0];
      if (!row) throw cheerErrorFromMessage('not_watchable') ?? new Error('not_watchable');
      const detail: WatchDetail = { ...toTarget(row), watchers: Number(row.watchers) };
      return detail;
    },

    async send(taskId, kind) {
      const { data, error } = await db().rpc('send_cheer', { task: taskId, cheer: kind });
      if (error) rethrow(error);
      return Number(data ?? 0);
    },

    async audience(taskId) {
      const { data, error } = await db().rpc('task_audience', { task: taskId });
      if (error) rethrow(error);
      return ((data ?? []) as AudienceRow[]).map((r): AudienceEntry => ({
        type: r.kind,
        person: {
          id: r.user_id,
          displayName: r.display_name,
          avatar: normalizeAvatar(r.avatar),
        },
        cheer: r.cheer,
        at: r.at,
      }));
    },

    subscribe(onCheer) {
      // Realtime（RLS 照常套用：只收得到送給我的、或我送出的）；只聽送給我的
      let stopped = false;
      let cleanup: (() => void) | null = null;
      void userId()
        .then((me) => {
          if (stopped) return;
          const channel = db()
            .channel(`cheers-${me}-${Date.now()}`)
            .on(
              'postgres_changes',
              {
                event: 'INSERT',
                schema: 'public',
                table: 'task_cheers',
                filter: `to_user=eq.${me}`,
              },
              () => onCheer(),
            )
            .subscribe();
          cleanup = () => {
            void db().removeChannel(channel);
          };
        })
        .catch(() => undefined);
      return () => {
        stopped = true;
        cleanup?.();
      };
    },
  };
}
