import {
  AVATAR_OPTIONS,
  BLINK_EYES,
  EXPRESSIONS,
  buildLayer,
  expressionLayers,
  extraLayer,
  extraSlot,
  hairIndex,
  isAvatarConfig,
  normalizeAvatar,
  randomAvatar,
  withPart,
} from './avatar';
import catalog from './avatarCatalog.json';
import { DEFAULT_AVATAR } from './types';

describe('avatar catalog (v2 3D 公仔)', () => {
  it('DEFAULT_AVATAR matches the catalog default and is valid', () => {
    expect(DEFAULT_AVATAR).toMatchObject(catalog.default);
    expect(isAvatarConfig(DEFAULT_AVATAR)).toBe(true);
    expect(DEFAULT_AVATAR.hood).toBeNull();
    expect(DEFAULT_AVATAR.extra).toBeNull();
  });

  it('expressions point at eyes/mouth layers that exist in the catalog', () => {
    for (const e of Object.values(EXPRESSIONS)) {
      expect(catalog.eyes).toContain(e.eyes);
      expect(catalog.mouths).toContain(e.mouth);
    }
    expect(catalog.eyes).toContain(BLINK_EYES);
    // 閉著眼睛的表情不眨眼
    expect(expressionLayers('expr_laugh').blink).toBe(false);
    expect(expressionLayers('expr_smile').blink).toBe(true);
    expect(expressionLayers('nope')).toEqual(expressionLayers(DEFAULT_AVATAR.expression));
  });

  it('every extra has a known slot; body extras are per body type', () => {
    for (const id of Object.keys(catalog.extras)) expect(extraSlot(id)).not.toBeNull();
    expect(extraSlot('extra_glasses')).toBe('face');
    expect(extraSlot('extra_cap')).toBe('head');
    expect(extraLayer('extra_towel', 'round')).toBe('extra_towel_round');
    expect(extraLayer('extra_headphones', 'round')).toBe('extra_headphones');
    expect(extraSlot('acc_crown')).toBeNull();
  });

  it('layer names', () => {
    expect(buildLayer('top_raglan', 'chubby')).toBe('top_raglan_chubby');
    expect(hairIndex('hair_14')).toBe('14');
  });

  it('option lists: hood and extra can be off, others cannot', () => {
    expect(AVATAR_OPTIONS.hood[0]).toBeNull();
    expect(AVATAR_OPTIONS.extra[0]).toBeNull();
    expect(AVATAR_OPTIONS.hood).toHaveLength(13);
    expect(AVATAR_OPTIONS.hair).toHaveLength(19);
    expect(AVATAR_OPTIONS.top).not.toContain(null);
  });
});

describe('editing', () => {
  it('withPart updates one part immutably; hood/extra can be cleared', () => {
    const next = withPart(DEFAULT_AVATAR, 'top', 'top_hoodie');
    expect(next.top).toBe('top_hoodie');
    expect(DEFAULT_AVATAR.top).toBe('top_raglan');
    const hooded = withPart(DEFAULT_AVATAR, 'hood', 'hood_strawberry');
    expect(hooded.hood).toBe('hood_strawberry');
    expect(withPart(hooded, 'hood', null).hood).toBeNull();
    // 必填的部位不能清空
    expect(withPart(DEFAULT_AVATAR, 'shoes', null)).toEqual(DEFAULT_AVATAR);
  });

  it('randomAvatar picks only catalog options and keeps hood/extra/platform', () => {
    let seed = 0.123;
    const rand = () => {
      seed = (seed * 9301 + 0.49297) % 1;
      return seed;
    };
    const base = {
      ...DEFAULT_AVATAR,
      hood: 'hood_kiwi',
      extra: 'extra_glasses',
      platform: 'platform_gold',
    };
    for (let i = 0; i < 50; i++) {
      const a = randomAvatar(base, rand);
      expect(isAvatarConfig(a)).toBe(true);
      expect(a.hood).toBe('hood_kiwi');
      expect(a.extra).toBe('extra_glasses');
      expect(a.platform).toBe('platform_gold');
    }
    expect(AVATAR_OPTIONS.face).toContain(randomAvatar(DEFAULT_AVATAR, () => 1).face);
  });
});

describe('normalizeAvatar（讀 profiles.avatar／本機草稿）', () => {
  const v1 = {
    v: 1,
    face: 'face_2',
    eyes: 'eyes_3',
    brows: 'brows_1',
    mouth: 'mouth_1',
    hair: 'hair_4',
    hairColor: '#3A2E2B',
    outfit: 'outfit_5',
    acc: 'acc_duo_band',
    platform: 'platform_star',
  };

  it('converts v1 (whole outfits, brows, achievement acc) to v2', () => {
    expect(normalizeAvatar(v1)).toEqual({
      v: 2,
      face: 'face_2',
      expression: 'expr_content',
      hair: 'hair_4',
      hairColor: '#3A2E2B',
      top: 'top_vest',
      bottom: 'bottom_skirt_cream',
      shoes: 'shoes_white',
      hood: null,
      extra: 'extra_headband',
      platform: 'platform_star',
    });
  });

  it('v1 without outfit (M1 data) gets the default sports set', () => {
    const { outfit: _drop, ...old } = v1;
    const a = normalizeAvatar({ ...old, acc: null });
    expect(a?.top).toBe('top_raglan');
    expect(a?.bottom).toBe('bottom_trim_shorts');
    expect(a?.extra).toBeNull();
  });

  it('unknown values fall back to defaults so no layer is missing', () => {
    const a = normalizeAvatar({
      ...DEFAULT_AVATAR,
      top: 'top_99',
      hood: 'hood_durian',
      hairColor: 'red',
    });
    expect(a?.top).toBe(DEFAULT_AVATAR.top);
    expect(a?.hood).toBeNull();
    expect(a?.hairColor).toBe(DEFAULT_AVATAR.hairColor);
  });

  it('empty / malformed → null (還沒捏臉)', () => {
    expect(normalizeAvatar({})).toBeNull();
    expect(normalizeAvatar(null)).toBeNull();
    expect(normalizeAvatar('x')).toBeNull();
    expect(isAvatarConfig(v1)).toBe(false);
    expect(isAvatarConfig({ ...DEFAULT_AVATAR, top: 'top_99' })).toBe(false);
  });
});
