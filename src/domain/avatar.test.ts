import {
  CHARACTERS,
  characterImage,
  displayBuild,
  isAvatarConfig,
  normalizeAvatar,
  randomAvatar,
} from './avatar';
import { DEFAULT_AVATAR } from './types';

describe('characters (v3 整隻斜側面公仔)', () => {
  it('has 12 characters and a valid default', () => {
    expect(CHARACTERS).toHaveLength(12);
    expect(CHARACTERS).toContain(DEFAULT_AVATAR.character);
    expect(isAvatarConfig(DEFAULT_AVATAR)).toBe(true);
  });

  it('names images <id>_<build>', () => {
    expect(characterImage('11_kiwi', 'round')).toBe('11_kiwi_round');
  });

  it('randomAvatar always switches to another character and keeps the platform', () => {
    const base = { ...DEFAULT_AVATAR, platform: 'platform_gold' };
    for (const r of [0, 0.3, 0.99, 1]) {
      const next = randomAvatar(base, () => r);
      expect(next.character).not.toBe(base.character);
      expect(CHARACTERS).toContain(next.character);
      expect(next.platform).toBe('platform_gold');
    }
  });
});

describe('displayBuild（膨脹＝換胖一號的圖）', () => {
  it('puff 0–1 keeps the body type; 2 → one rounder; 3 → two rounder (max round)', () => {
    expect(displayBuild('normal', 0)).toBe('normal');
    expect(displayBuild('normal', 1)).toBe('normal');
    expect(displayBuild('normal', 2)).toBe('chubby');
    expect(displayBuild('normal', 3)).toBe('round');
    expect(displayBuild('chubby', 2)).toBe('round');
    expect(displayBuild('round', 3)).toBe('round');
  });
});

describe('normalizeAvatar（讀 profiles.avatar／本機草稿）', () => {
  it('keeps valid v3 and repairs unknown values', () => {
    expect(normalizeAvatar({ v: 3, character: '06_grape', platform: 'platform_star' })).toEqual({
      v: 3,
      character: '06_grape',
      platform: 'platform_star',
    });
    expect(normalizeAvatar({ v: 3, character: '99_durian', platform: 'x' })).toEqual(
      DEFAULT_AVATAR,
    );
  });

  it('turns a v2 dress-up avatar into the character of its fruit hood', () => {
    const v2 = {
      v: 2,
      face: 'face_1',
      expression: 'expr_smile',
      hair: 'hair_1',
      hairColor: '#6B4A3A',
      top: 'top_raglan',
      bottom: 'bottom_trim_shorts',
      shoes: 'shoes_classic',
      hood: 'hood_kiwi',
      extra: null,
      platform: 'platform_rainbow',
    };
    expect(normalizeAvatar(v2)).toEqual({
      v: 3,
      character: '11_kiwi',
      platform: 'platform_rainbow',
    });
    expect(normalizeAvatar({ ...v2, hood: null })?.character).toBe(DEFAULT_AVATAR.character);
    expect(isAvatarConfig(v2)).toBe(false);
  });

  it('v1 becomes the default character; empty or broken values mean no avatar yet', () => {
    expect(normalizeAvatar({ v: 1, face: 'face_1', platform: 'platform_basic' })).toEqual(
      DEFAULT_AVATAR,
    );
    expect(normalizeAvatar({})).toBeNull();
    expect(normalizeAvatar(null)).toBeNull();
    expect(normalizeAvatar('x')).toBeNull();
  });
});
