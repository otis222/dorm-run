import {
  EVENT_JOIN_GRACE_MS,
  EVENT_PHOTO_WINDOW_MS,
  canCancel,
  canJoin,
  canLeave,
  canUploadPhoto,
  cleanEvent,
  defaultStart,
  eventPhase,
  sortEvents,
  startTimeAt,
  validateEvent,
} from './events';
import { DEFAULT_AVATAR, type GroupEvent, type NewEvent, type PublicProfile } from './types';

const now = Date.parse('2026-12-01T04:00:00Z'); // 台北 12:00
const HOUR = 3_600_000;
const host: PublicProfile = {
  id: 'h',
  handle: 'host_h',
  displayName: '主辦',
  avatar: DEFAULT_AVATAR,
  level: 3,
  roastLevel: 1,
};

const input = (over: Partial<NewEvent> = {}): NewEvent => ({
  sport: 'badminton',
  title: null,
  startsAt: new Date(now + 2 * HOUR).toISOString(),
  placeName: '大同大學體育館',
  capacity: 6,
  visibility: 'friends',
  note: null,
  ...over,
});

const ev = (over: Partial<GroupEvent> = {}): GroupEvent => ({
  id: 'e1',
  host,
  sport: 'jogging',
  title: null,
  startsAt: new Date(now + 2 * HOUR).toISOString(),
  placeName: '操場',
  capacity: 4,
  visibility: 'public',
  note: null,
  status: 'open',
  memberCount: 2,
  members: [host],
  joined: false,
  isHost: false,
  hasPhoto: false,
  ...over,
});

describe('validateEvent（建立活動）', () => {
  it('accepts a normal event', () => {
    expect(validateEvent(input(), now)).toBeNull();
  });

  it('needs a place name and a known sport', () => {
    expect(validateEvent(input({ placeName: '   ' }), now)).toBe('no_place');
    expect(validateEvent(input({ placeName: 'x'.repeat(61) }), now)).toBe('place_too_long');
    expect(validateEvent(input({ sport: 'parkour' as never }), now)).toBe('bad_sport');
  });

  it('keeps capacity within 2–30 like the database', () => {
    expect(validateEvent(input({ capacity: 1 }), now)).toBe('bad_capacity');
    expect(validateEvent(input({ capacity: 31 }), now)).toBe('bad_capacity');
    expect(validateEvent(input({ capacity: 2.5 }), now)).toBe('bad_capacity');
    expect(validateEvent(input({ capacity: 30 }), now)).toBeNull();
  });

  it('starts at least 15 minutes and at most 14 days ahead', () => {
    expect(validateEvent(input({ startsAt: new Date(now + 5 * 60_000).toISOString() }), now)).toBe(
      'too_soon',
    );
    expect(
      validateEvent(input({ startsAt: new Date(now + 15 * 24 * HOUR).toISOString() }), now),
    ).toBe('too_far');
  });

  it('limits title and note length', () => {
    expect(validateEvent(input({ title: 'x'.repeat(41) }), now)).toBe('title_too_long');
    expect(validateEvent(input({ note: 'x'.repeat(201) }), now)).toBe('note_too_long');
  });

  it('cleans whitespace and empty strings', () => {
    expect(cleanEvent(input({ title: '  ', note: ' 帶水 ', placeName: ' 操場 ' }))).toMatchObject({
      title: null,
      note: '帶水',
      placeName: '操場',
    });
  });
});

describe('活動狀態', () => {
  it('moves from upcoming to started to past', () => {
    const e = ev();
    expect(eventPhase(e, now)).toBe('upcoming');
    expect(eventPhase(e, now + 3 * HOUR)).toBe('started');
    expect(eventPhase(e, now + 2 * HOUR + EVENT_PHOTO_WINDOW_MS + 1)).toBe('past');
  });

  it('allows joining until an hour after the start, if not full or cancelled', () => {
    expect(canJoin(ev(), now)).toBe(true);
    expect(canJoin(ev({ memberCount: 4 }), now)).toBe(false);
    expect(canJoin(ev({ status: 'cancelled' }), now)).toBe(false);
    expect(canJoin(ev({ joined: true }), now)).toBe(false);
    expect(canJoin(ev(), now + 2 * HOUR + EVENT_JOIN_GRACE_MS - 1)).toBe(true);
    expect(canJoin(ev(), now + 2 * HOUR + EVENT_JOIN_GRACE_MS)).toBe(false);
  });

  it('the host cancels instead of leaving', () => {
    expect(canLeave(ev({ joined: true }), now)).toBe(true);
    expect(canLeave(ev({ joined: true, isHost: true }), now)).toBe(false);
    expect(canCancel(ev({ joined: true, isHost: true }), now)).toBe(true);
    expect(canCancel(ev({ joined: true, isHost: true }), now + 3 * HOUR)).toBe(false);
  });

  it('members upload one group photo within 24 hours after the start', () => {
    const joined = ev({ joined: true });
    expect(canUploadPhoto(joined, now)).toBe(false);
    expect(canUploadPhoto(joined, now + 3 * HOUR)).toBe(true);
    expect(canUploadPhoto({ ...joined, hasPhoto: true }, now + 3 * HOUR)).toBe(false);
    expect(canUploadPhoto(ev(), now + 3 * HOUR)).toBe(false);
    expect(canUploadPhoto({ ...joined, status: 'cancelled' }, now + 3 * HOUR)).toBe(false);
  });

  it('lists upcoming events first by time', () => {
    const later = ev({ id: 'later', startsAt: new Date(now + 5 * HOUR).toISOString() });
    const soon = ev({ id: 'soon', startsAt: new Date(now + 1 * HOUR).toISOString() });
    const started = ev({ id: 'started', startsAt: new Date(now - 1 * HOUR).toISOString() });
    expect(sortEvents([started, later, soon], now).map((e) => e.id)).toEqual([
      'soon',
      'later',
      'started',
    ]);
  });
});

describe('開始時間（台北）', () => {
  it('builds Taipei wall-clock times', () => {
    expect(startTimeAt(now, 0, 19 * 60)).toBe('2026-12-01T11:00:00.000Z');
    expect(startTimeAt(now, 1, 6 * 60 + 30)).toBe('2026-12-01T22:30:00.000Z');
  });

  it('defaults to at least an hour later on the half hour', () => {
    expect(defaultStart(now)).toEqual({ dayOffset: 0, minutes: 13 * 60 });
    const late = Date.parse('2026-12-01T15:10:00Z'); // 台北 23:10
    expect(defaultStart(late)).toEqual({ dayOffset: 1, minutes: 30 });
    const almost = Date.parse('2026-12-01T14:45:00Z'); // 台北 22:45
    expect(defaultStart(almost)).toEqual({ dayOffset: 1, minutes: 0 });
  });
});
