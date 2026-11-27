import {
  AVATAR_OPTIONS,
  hairIndex,
  isAvatarConfig,
  normalizeAvatar,
  outfitLayer,
  randomAvatar,
  withPart,
} from './avatar';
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
      expect(AVATAR_OPTIONS.outfit).toContain(a.outfit);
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

describe('outfits (M3：可以換衣服)', () => {
  it('outfit layers are per body type', () => {
    expect(outfitLayer('outfit_2', 'round')).toBe('outfit_2_round');
    expect(AVATAR_OPTIONS.outfit).toHaveLength(5);
    expect(AVATAR_OPTIONS.face).toHaveLength(3);
  });

  it('old saved avatars without outfit get the default one', () => {
    const { outfit: _drop, ...old } = DEFAULT_AVATAR;
    expect(normalizeAvatar(old)).toEqual(DEFAULT_AVATAR);
    expect(normalizeAvatar({ ...DEFAULT_AVATAR, outfit: 'outfit_4' })?.outfit).toBe('outfit_4');
    expect(normalizeAvatar({ ...DEFAULT_AVATAR, outfit: 'outfit_99' })?.outfit).toBe('outfit_1');
    expect(normalizeAvatar({})).toBeNull();
  });

  it('withPart sets the outfit', () => {
    expect(withPart(DEFAULT_AVATAR, 'outfit', 'outfit_3').outfit).toBe('outfit_3');
  });
});
