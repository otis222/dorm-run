import {
  CHEER_LIMIT,
  applyReaction,
  canReact,
  cheersLeft,
  puffFromScore,
  rankEntries,
  summarizeAudience,
  stepPercent,
  taskPercent,
  withCloseFlag,
} from './social';
import { DEFAULT_AVATAR, type Post } from './types';

const post = (over: Partial<Post> = {}, roastLevel: 0 | 1 | 2 = 1): Post => ({
  id: 'p1',
  author: {
    id: 'author',
    handle: 'author_h',
    displayName: '作者',
    avatar: DEFAULT_AVATAR,
    level: 2,
    roastLevel,
  },
  kind: 'meal',
  visibility: 'friends',
  caption: null,
  media: null,
  mealId: null,
  overlay: null,
  badge: null,
  reactions: {},
  myReactions: [],
  commentCount: 0,
  createdAt: '2026-11-29T00:00:00.000Z',
  ...over,
});

describe('canReact', () => {
  it('anyone who sees the post can like, laugh, cheer and watch', () => {
    for (const k of ['like', 'lol', 'fire', 'watching'] as const) {
      expect(canReact(post({}, 0), k, 'me')).toBe(true);
    }
  });

  it('sus needs roast level >= 1 and is never allowed on my own post', () => {
    expect(canReact(post({}, 0), 'sus', 'me')).toBe(false);
    expect(canReact(post({}, 1), 'sus', 'me')).toBe(true);
    expect(canReact(post({}, 2), 'sus', 'author')).toBe(false);
  });
});

describe('applyReaction', () => {
  it('adds and removes my reaction with the count', () => {
    const on = applyReaction(post({ reactions: { fire: 2 } }), 'fire', true);
    expect(on.reactions.fire).toBe(3);
    expect(on.myReactions).toEqual(['fire']);
    const off = applyReaction(on, 'fire', false);
    expect(off.reactions.fire).toBe(2);
    expect(off.myReactions).toEqual([]);
  });

  it('is a no-op when the state already matches and never goes negative', () => {
    const p = post({ reactions: { like: 1 }, myReactions: ['like'] });
    expect(applyReaction(p, 'like', true)).toBe(p);
    expect(applyReaction(post(), 'lol', false).reactions.lol ?? 0).toBe(0);
  });
});

describe('rankEntries', () => {
  const e = (displayName: string, score: number) => ({
    userId: displayName,
    displayName,
    avatar: null,
    level: 1,
    score,
  });

  it('ranks like SQL rank(): ties share a place and the next place skips', () => {
    const ranked = rankEntries([e('乙', 5), e('甲', 9), e('丙', 9), e('丁', 1)]);
    expect(ranked.map((r) => [r.displayName, r.rank])).toEqual([
      ['丙', 1],
      ['甲', 1],
      ['乙', 3],
      ['丁', 4],
    ]);
  });

  it('shows the puff board as a level only', () => {
    expect(puffFromScore(207)).toBe(2);
    expect(puffFromScore(3)).toBe(0);
  });
});

describe('F3 cheers', () => {
  it('taskPercent floors to 10% steps, caps at 100 and survives a zero goal', () => {
    expect(taskPercent('steps', { steps: 2480 }, { steps: 4000 })).toBe(60);
    expect(taskPercent('steps', { steps: 3999 }, { steps: 4000 })).toBe(90);
    expect(taskPercent('home_workout', { sets: 1 }, { sets: 2 })).toBe(50);
    expect(taskPercent('home_workout', { sets: 2 }, { sets: 3 })).toBe(60);
    expect(taskPercent('stairs', { floors: 9 }, { floors: 5 })).toBe(100);
    expect(taskPercent('steps', {}, { steps: 4000 })).toBe(0);
    expect(taskPercent('steps', { steps: 10 }, { steps: 0 })).toBe(0);
  });

  it('stepPercent only ever shows multiples of 10 within 0–100', () => {
    expect(stepPercent(-5)).toBe(0);
    expect(stepPercent(9.9)).toBe(0);
    expect(stepPercent(38)).toBe(30);
    expect(stepPercent(99.9)).toBe(90);
    expect(stepPercent(100)).toBe(100);
    expect(stepPercent(140)).toBe(100);
  });

  it('cheersLeft never goes below zero', () => {
    expect(CHEER_LIMIT).toBe(3);
    expect(cheersLeft(0)).toBe(3);
    expect(cheersLeft(3)).toBe(0);
    expect(cheersLeft(5)).toBe(0);
  });

  it('summarizeAudience: only current watchers count as watching, cheers stay in order', () => {
    const a = { id: 'a', displayName: 'A', avatar: DEFAULT_AVATAR };
    const b = { id: 'b', displayName: 'B', avatar: DEFAULT_AVATAR };
    const out = summarizeAudience([
      { type: 'watch', person: a, cheer: null, at: '2026-12-05T10:00:00Z' },
      { type: 'cheer', person: b, cheer: 'fire', at: '2026-12-05T10:01:00Z' },
      { type: 'cheer', person: a, cheer: 'clap', at: '2026-12-05T10:02:00Z' },
      { type: 'watch', person: a, cheer: null, at: '2026-12-05T10:03:00Z' },
    ]);
    // b 只送過加油、現在沒在看 → 不算在「N 位好友在圍觀」
    expect(out.watchers.map((p) => p.id)).toEqual(['a']);
    expect(out.cheers.map((c) => c.cheer)).toEqual(['fire', 'clap']);
  });
});

describe('withCloseFlag (☆ optimistic update)', () => {
  const friend = (id: string, isClose: boolean) => ({
    id,
    handle: id,
    displayName: id,
    avatar: DEFAULT_AVATAR,
    level: 1,
    roastLevel: 1 as const,
    isClose,
    since: '2026-12-01T00:00:00.000Z',
  });

  it('flips only the chosen friend', () => {
    const list = [friend('a', false), friend('b', true)];
    expect(withCloseFlag(list, 'a', true)?.map((f) => f.isClose)).toEqual([true, true]);
    expect(withCloseFlag(list, 'b', false)?.map((f) => f.isClose)).toEqual([false, false]);
    expect(list.map((f) => f.isClose)).toEqual([false, true]);
  });

  it('leaves the list alone when the friend is missing or nothing is cached', () => {
    const list = [friend('a', false)];
    expect(withCloseFlag(list, 'zzz', true)).toBe(list);
    expect(withCloseFlag(undefined, 'a', true)).toBeUndefined();
  });
});
