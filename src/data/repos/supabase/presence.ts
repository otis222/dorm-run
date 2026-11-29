import type { SupabaseClient } from '@supabase/supabase-js';

import {
  cleanSteps,
  fuzz,
  isPresenceActive,
  isValidLatLng,
  sessionExpiresAt,
} from '@/domain/presence';
import type { FriendPresence, Presence, PresenceStatus } from '@/domain/types';

import type { PresenceRepo } from '../types';
import { publicProfilesByIds } from './social';

// ---- DB row（0001_init.sql presence；0008 加 today_steps） ----
type PresenceRow = {
  user_id: string;
  lat: number | string;
  lng: number | string;
  status: PresenceStatus;
  today_steps: number | null;
  updated_at: string;
  expires_at: string;
};

/** 不讀 today_active_kcal：大卡＝步數 × 體重，會讓好友反推體重（0008 起 App 也不能寫） */
const COLUMNS = 'user_id, lat, lng, status, today_steps, updated_at, expires_at';

const toPresence = (r: PresenceRow): Presence => ({
  lat: Number(r.lat),
  lng: Number(r.lng),
  status: r.status,
  todaySteps: r.today_steps,
  updatedAt: r.updated_at,
  expiresAt: r.expires_at,
});

export function createSupabasePresence(
  db: () => SupabaseClient,
  userId: () => Promise<string>,
): PresenceRepo {
  return {
    async getMine() {
      const me = await userId();
      const { data, error } = await db()
        .from('presence')
        .select(COLUMNS)
        .eq('user_id', me)
        .maybeSingle<PresenceRow>();
      if (error) throw error;
      return data && isPresenceActive(data.expires_at, Date.now()) ? toPresence(data) : null;
    },

    async share({ lat, lng, status, todaySteps, expiresAt }) {
      if (!isValidLatLng({ lat, lng })) throw new Error('bad_location');
      const me = await userId();
      // 精確位置不離開手機：先模糊再上傳（DB trigger 會再做一次、並把期限壓到 60 分鐘）
      const p = fuzz({ lat, lng });
      const { data, error } = await db()
        .from('presence')
        .upsert(
          {
            user_id: me,
            lat: p.lat,
            lng: p.lng,
            status,
            today_steps: cleanSteps(todaySteps),
            expires_at: sessionExpiresAt(expiresAt, Date.now()),
          },
          { onConflict: 'user_id' },
        )
        .select(COLUMNS)
        .single<PresenceRow>();
      if (error) throw error;
      return toPresence(data);
    },

    async stop() {
      const me = await userId();
      const { error } = await db().from('presence').delete().eq('user_id', me);
      if (error) throw error;
    },

    async listFriends() {
      const me = await userId();
      // RLS 只放行「好友、沒封鎖、還沒過期」的列（陌生人永遠讀不到）
      const { data, error } = await db()
        .from('presence')
        .select(COLUMNS)
        .neq('user_id', me)
        .gt('expires_at', new Date().toISOString())
        .returns<PresenceRow[]>();
      if (error) throw error;
      const rows = data ?? [];
      const people = await publicProfilesByIds(
        db,
        rows.map((r) => r.user_id),
      );
      return rows.flatMap((r): FriendPresence[] => {
        const person = people.get(r.user_id);
        return person ? [{ ...toPresence(r), person }] : [];
      });
    },
  };
}
