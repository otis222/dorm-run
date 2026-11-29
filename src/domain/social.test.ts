import { applyReaction, canReact } from './social';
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
