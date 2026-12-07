/**
 * Demo 版揪團：跟 Supabase 一樣的可見範圍（自己的、好友的「好友」活動、所有公開活動；封鎖的看不到）、
 * 跟 join_event 一樣的檢查（名額、狀態、開始後 1 小時）；團體照一樣只發一次 +25 EXP 給我。
 */
import {
  EVENT_JOIN_GRACE_MS,
  EVENT_LIST_PAST_MS,
  EVENT_PHOTO_WINDOW_MS,
  cleanEvent,
  sortEvents,
  validateEvent,
} from '@/domain/events';
import { EXP, levelFromExp } from '@/domain/rules';
import type { GroupEvent, Profile, PublicProfile } from '@/domain/types';

import { EventError, GameRuleError } from '../errors';
import type { EventsRepo } from '../types';
import { demoPerson, settleDemoSocial, toPublic } from './social';
import { loadDemoState, mutateDemo, type DemoEvent, type DemoPost, type DemoState } from './store';

const tick = () => new Promise<void>((r) => setTimeout(r, 120));

function meOf(s: DemoState): string {
  if (!s.session) throw new Error('尚未登入');
  return s.session.userId;
}

/** 我封鎖的人（Demo 只有我這一端；跟 is_blocked_between 一樣當作雙向） */
function blockedIds(s: DemoState): Set<string> {
  return new Set(settleDemoSocial(s.social).blocked.map((b) => b.userId));
}

/** 跟 0015 的 events_read 一樣：主辦人跟我有封鎖 → 看不到（就算我已經加入；成員資格保留，解除封鎖就恢復） */
function visible(s: DemoState, e: DemoEvent, me: string): boolean {
  if (e.hostId === me) return true;
  if (blockedIds(s).has(e.hostId)) return false;
  if (e.memberIds.includes(me) || e.visibility === 'public') return true;
  return settleDemoSocial(s.social).friends.some((f) => f.userId === e.hostId);
}

function toEvent(s: DemoState, e: DemoEvent, me: string): GroupEvent | null {
  const person = (id: string): Profile | null => (id === me ? s.me : demoPerson(id));
  const host = person(e.hostId);
  if (!host) return null;
  // 跟 0015 的 event_members_read 一樣：成員名單不列出跟我有封鎖的人（人數也跟著少，跟 Supabase 一致）
  const blocked = blockedIds(s);
  const memberIds = e.memberIds.filter((id) => !blocked.has(id));
  const members = [e.hostId, ...memberIds.filter((id) => id !== e.hostId)]
    .map(person)
    .filter((p): p is Profile => p !== null)
    .map((p): PublicProfile => toPublic(p));
  return {
    id: e.id,
    host: toPublic(host),
    sport: e.sport,
    title: e.title,
    startsAt: e.startsAt,
    placeName: e.placeName,
    capacity: e.capacity,
    visibility: e.visibility,
    note: e.note,
    status: e.status,
    memberCount: memberIds.length + e.extraMembers,
    members,
    joined: e.memberIds.includes(me),
    isHost: e.hostId === me,
    hasPhoto: e.status === 'done',
  };
}

/** 改一個活動（看不到就當作不存在） */
function update(id: string, fn: (e: DemoEvent, s: DemoState, me: string) => DemoEvent) {
  return mutateDemo((s) => {
    const me = meOf(s);
    const e = s.events.find((x) => x.id === id);
    if (!e || !visible(s, e, me)) throw new EventError('not_found');
    const next = fn(e, s, me);
    return {
      state: { ...s, events: s.events.map((x) => (x.id === id ? next : x)) },
      value: undefined,
    };
  });
}

export function createDemoEvents(): EventsRepo {
  return {
    async list() {
      await tick();
      const s = await loadDemoState();
      if (!s.session) return [];
      const me = s.session.userId;
      const now = Date.now();
      const events = s.events
        .filter(
          (e) =>
            e.status !== 'cancelled' &&
            Date.parse(e.startsAt) >= now - EVENT_LIST_PAST_MS &&
            visible(s, e, me),
        )
        .flatMap((e) => toEvent(s, e, me) ?? []);
      return sortEvents(events, now);
    },

    async get(id) {
      await tick();
      const s = await loadDemoState();
      if (!s.session) return null;
      const me = s.session.userId;
      const e = s.events.find((x) => x.id === id);
      return e && visible(s, e, me) ? toEvent(s, e, me) : null;
    },

    async create(input) {
      await tick();
      const now = Date.now();
      const problem = validateEvent(input, now);
      if (problem) throw new Error(problem);
      const clean = cleanEvent(input);
      return mutateDemo((s) => {
        const me = meOf(s);
        const e: DemoEvent = {
          id: `demo-event-${now.toString(36)}`,
          hostId: me,
          ...clean,
          status: 'open',
          memberIds: [me],
          extraMembers: 0,
        };
        const created = toEvent({ ...s, events: [...s.events, e] }, e, me);
        if (!created) throw new Error('event: create failed');
        return { state: { ...s, events: [...s.events, e] }, value: created };
      });
    },

    async join(id) {
      await tick();
      await update(id, (e, _s, me) => {
        if (e.memberIds.includes(me)) return e;
        if (e.status !== 'open' || Date.now() > Date.parse(e.startsAt) + EVENT_JOIN_GRACE_MS) {
          throw new EventError('closed');
        }
        if (e.memberIds.length + e.extraMembers >= e.capacity) throw new EventError('full');
        return { ...e, memberIds: [...e.memberIds, me] };
      });
    },

    async leave(id) {
      await tick();
      // 跟 leave_event 一樣：主辦人不會被移掉
      await update(id, (e, _s, me) =>
        e.hostId === me ? e : { ...e, memberIds: e.memberIds.filter((m) => m !== me) },
      );
    },

    async cancel(id) {
      await tick();
      await update(id, (e, _s, me) => (e.hostId === me ? { ...e, status: 'cancelled' } : e));
    },

    async report() {
      // Demo 不存檢舉（正式版寫進 reports）
      await tick();
    },

    async groupPhoto(id, photoUri) {
      await tick();
      return mutateDemo((s) => {
        const me = meOf(s);
        const e = s.events.find((x) => x.id === id);
        if (!e || !visible(s, e, me)) throw new GameRuleError('event_not_found');
        if (e.status === 'cancelled') throw new GameRuleError('event_closed');
        if (e.status === 'done') throw new GameRuleError('photo_done');
        const now = Date.now();
        const start = Date.parse(e.startsAt);
        if (now < start || now - start > EVENT_PHOTO_WINDOW_MS) {
          throw new GameRuleError('event_not_started');
        }
        if (!e.memberIds.includes(me)) throw new GameRuleError('not_member');
        if (!s.me) throw new Error('尚未建立個人檔案');
        const post: DemoPost = {
          id: `demo-post-${now}`,
          authorId: me,
          kind: 'event_photo',
          visibility: 'friends',
          caption: null,
          media: { bucket: 'post-media', path: photoUri, type: 'image' },
          mealId: null,
          badge: null,
          createdAt: new Date(now).toISOString(),
        };
        const exp = s.me.exp + EXP.eventJoined;
        const level = levelFromExp(exp);
        return {
          state: {
            ...s,
            me: { ...s.me, exp, level },
            posts: [post, ...s.posts],
            events: s.events.map((x) => (x.id === id ? { ...x, status: 'done' as const } : x)),
          },
          value: { exp: EXP.eventJoined, leveledUp: level > s.me.level },
        };
      });
    },
  };
}
