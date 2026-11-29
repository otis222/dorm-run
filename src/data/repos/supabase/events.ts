import type { SupabaseClient } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';

import { EVENT_LIST_PAST_MS, cleanEvent, isEventSport } from '@/domain/events';
import type { EventStatus, EventVisibility, GroupEvent, PublicProfile } from '@/domain/types';

import { eventErrorFromMessage } from '../errors';
import type { EventsRepo } from '../types';
import { callGameFunction } from './game';
import { publicProfilesByIds } from './social';

// ---- DB row（0001_init.sql events） ----
type EventRow = {
  id: string;
  host_id: string;
  sport: string;
  title: string | null;
  starts_at: string;
  place_name: string;
  capacity: number;
  visibility: EventVisibility;
  note: string | null;
  status: EventStatus;
};

/** 不讀 place_lat／place_lng：App 不存也不顯示任何座標 */
const COLUMNS =
  'id, host_id, sport, title, starts_at, place_name, capacity, visibility, note, status';

export function createSupabaseEvents(
  db: () => SupabaseClient,
  userId: () => Promise<string>,
): EventsRepo {
  /** 補上成員（event_members 的 RLS＝看得到活動的人才看得到）與公開資料 */
  async function hydrate(rows: EventRow[]): Promise<GroupEvent[]> {
    if (rows.length === 0) return [];
    const me = await userId();
    const { data, error } = await db()
      .from('event_members')
      .select('event_id, user_id, joined_at')
      .in(
        'event_id',
        rows.map((r) => r.id),
      )
      .order('joined_at')
      .returns<{ event_id: string; user_id: string }[]>();
    if (error) throw error;
    const byEvent = new Map<string, string[]>();
    for (const m of data ?? [])
      byEvent.set(m.event_id, [...(byEvent.get(m.event_id) ?? []), m.user_id]);
    const people = await publicProfilesByIds(db, [
      ...rows.map((r) => r.host_id),
      ...(data ?? []).map((m) => m.user_id),
    ]);
    return rows.flatMap((r): GroupEvent[] => {
      const host = people.get(r.host_id);
      if (!host) return [];
      const ids = byEvent.get(r.id) ?? [r.host_id];
      const members = [r.host_id, ...ids.filter((id) => id !== r.host_id)]
        .map((id) => people.get(id))
        .filter((p): p is PublicProfile => p !== undefined);
      return [
        {
          id: r.id,
          host,
          sport: isEventSport(r.sport) ? r.sport : 'other',
          title: r.title,
          startsAt: r.starts_at,
          placeName: r.place_name,
          capacity: r.capacity,
          visibility: r.visibility,
          note: r.note,
          status: r.status,
          memberCount: ids.length,
          members,
          joined: ids.includes(me),
          isHost: r.host_id === me,
          hasPhoto: r.status === 'done',
        },
      ];
    });
  }

  async function rpc(name: 'join_event' | 'leave_event', id: string) {
    const { error } = await db().rpc(name, { e: id });
    if (error) throw eventErrorFromMessage(error.message) ?? error;
  }

  return {
    async list() {
      const { data, error } = await db()
        .from('events')
        .select(COLUMNS)
        .gte('starts_at', new Date(Date.now() - EVENT_LIST_PAST_MS).toISOString())
        .neq('status', 'cancelled')
        .order('starts_at')
        .limit(60)
        .returns<EventRow[]>();
      if (error) throw error;
      return hydrate(data ?? []);
    },

    async get(id) {
      const { data, error } = await db()
        .from('events')
        .select(COLUMNS)
        .eq('id', id)
        .maybeSingle<EventRow>();
      if (error) throw error;
      return data ? ((await hydrate([data]))[0] ?? null) : null;
    },

    async create(input) {
      const me = await userId();
      const e = cleanEvent(input);
      const { data, error } = await db()
        .from('events')
        .insert({
          host_id: me,
          sport: e.sport,
          title: e.title,
          starts_at: e.startsAt,
          place_name: e.placeName,
          capacity: e.capacity,
          visibility: e.visibility,
          note: e.note,
        })
        .select(COLUMNS)
        .single<EventRow>();
      if (error) throw error;
      const [created] = await hydrate([data]);
      if (!created) throw new Error('event: create failed');
      return created;
    },

    join: (id) => rpc('join_event', id),
    leave: (id) => rpc('leave_event', id),

    async cancel(id) {
      const { error } = await db().from('events').update({ status: 'cancelled' }).eq('id', id);
      if (error) throw error;
    },

    async report(id, reason) {
      const me = await userId();
      const { error } = await db()
        .from('reports')
        .insert({ reporter: me, target_event: id, reason: reason.trim().slice(0, 200) });
      if (error) throw error;
    },

    async groupPhoto(id, photoUri) {
      const me = await userId();
      const path = `${me}/${Crypto.randomUUID()}.jpg`;
      const { File } = await import('expo-file-system');
      const upload = await db()
        .storage.from('post-media')
        .upload(path, await new File(photoUri).arrayBuffer(), {
          contentType: 'image/jpeg',
          upsert: false,
        });
      if (upload.error) throw upload.error;
      const { data: post, error } = await db()
        .from('posts')
        .insert({
          user_id: me,
          kind: 'event_photo',
          visibility: 'friends',
          media_bucket: 'post-media',
          media_path: path,
          media_type: 'image',
          event_id: id,
        })
        .select('id')
        .single<{ id: string }>();
      if (error) {
        await db().storage.from('post-media').remove([path]);
        throw error;
      }
      try {
        return await callGameFunction<{ exp: number; leveledUp: boolean }>(db, 'eventPhoto', {
          eventId: id,
          postId: post.id,
        });
      } catch (e) {
        // 伺服器不收（已經有人上傳、不是參加的人…）：貼文跟檔案一起收回
        await db().from('posts').delete().eq('id', post.id);
        await db().storage.from('post-media').remove([path]);
        throw e;
      }
    },
  };
}
