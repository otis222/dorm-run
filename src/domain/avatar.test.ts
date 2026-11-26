import { AVATAR_OPTIONS, hairIndex, isAvatarConfig, randomAvatar, withPart } from './avatar';
import { DEFAULT_AVATAR } from './types';

describe('avatar catalog', () => {
  it('randomAvatar picks only catalog options and keeps acc/platform', () => {
    let seed = 0.123;
    const rand = () => {
      seed = (seed * 9301 + 0.49297) % 1;
      return seed;
    };
    for (let i = 0; i < 50; i++) {
      const a = randomAvatar({ ...DEFAULT_AVATAR, platform: 'platform_gold' }, rand);
      expect(AVATAR_OPTIONS.face).toContain(a.face);
      expect(AVATAR_OPTIONS.eyes).toContain(a.eyes);
      expect(AVATAR_OPTIONS.hair).toContain(a.hair);
      expect(AVATAR_OPTIONS.hairColor).toContain(a.hairColor);
      expect(a.platform).toBe('platform_gold');
      expect(a.acc).toBeNull();
    }
  });

  it('randomAvatar handles rand() = 1 edge', () => {
    expect(AVATAR_OPTIONS.face).toContain(randomAvatar(DEFAULT_AVATAR, () => 1).face);
  });

  it('withPart updates one part immutably', () => {
    const next = withPart(DEFAULT_AVATAR, 'eyes', 'eyes_3');
    expect(next.eyes).toBe('eyes_3');
    expect(DEFAULT_AVATAR.eyes).toBe('eyes_1');
    expect(withPart(DEFAULT_AVATAR, 'acc', null).acc).toBeNull();
  });

  it('hairIndex and isAvatarConfig', () => {
    expect(hairIndex('hair_4')).toBe('4');
    expect(isAvatarConfig(DEFAULT_AVATAR)).toBe(true);
    expect(isAvatarConfig({})).toBe(false);
    expect(isAvatarConfig(null)).toBe(false);
  });
});
