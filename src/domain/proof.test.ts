import {
  PROOF_ASPECT,
  PROOF_MAX_BYTES,
  STICKER_MAX,
  STICKER_MIN,
  STICKER_STEP,
  clampSticker,
  defaultStickers,
  isProofSizeOk,
  makeOverlay,
  moveSticker,
  parseOverlay,
  proofPostKind,
  resizeSticker,
} from './proof';
import { DEFAULT_AVATAR, type AvatarConfig } from './types';

const me: AvatarConfig = { v: 3, character: '05_orange', platform: 'platform_basic' };
const buddy: AvatarConfig = { v: 3, character: '07_watermelon', platform: 'platform_star' };

describe('預設貼紙（拍照亭框）', () => {
  it('puts one sticker top-centre for video and photo', () => {
    for (const mode of ['video', 'photo'] as const) {
      const [s, extra] = defaultStickers(mode, me, buddy);
      expect(extra).toBeUndefined();
      expect(s).toMatchObject({ avatar: me, x: 0.5 });
      expect(s?.y).toBeLessThan(0.5);
    }
  });

  it('puts me left and my partner right for a duo photo', () => {
    const [a, b] = defaultStickers('duo', me, buddy);
    expect(a?.avatar).toEqual(me);
    expect(b?.avatar).toEqual(buddy);
    expect(a?.x).toBeLessThan(0.5);
    expect(b?.x).toBeGreaterThan(0.5);
  });

  it('falls back to one sticker when there is no partner', () => {
    expect(defaultStickers('duo', me, null)).toHaveLength(1);
  });
});

describe('拖曳與縮放都不會跑出畫面', () => {
  const s = defaultStickers('photo', me, null)[0]!;

  it('clamps size', () => {
    expect(resizeSticker(s, 10).size).toBe(STICKER_MAX);
    expect(resizeSticker(s, -10).size).toBe(STICKER_MIN);
    expect(resizeSticker(s, STICKER_STEP).size).toBeCloseTo(s.size + STICKER_STEP, 6);
  });

  it('keeps the whole sticker inside the 3:4 frame', () => {
    const far = moveSticker(s, 5, 5);
    expect(far.x).toBeCloseTo(1 - far.size / 2, 6);
    expect(far.y).toBeCloseTo(1 - (far.size / 2) * PROOF_ASPECT, 6);
    const near = moveSticker(s, -5, -5);
    expect(near.x).toBeCloseTo(near.size / 2, 6);
    expect(near.y).toBeCloseTo((near.size / 2) * PROOF_ASPECT, 6);
  });

  it('moves by fractions of the frame', () => {
    const moved = moveSticker(s, 0.1, 0.05);
    expect(moved.x).toBeCloseTo(s.x + 0.1, 6);
    expect(moved.y).toBeCloseTo(s.y + 0.05, 6);
  });
});

describe('overlay 存取', () => {
  it('round-trips through JSON', () => {
    const overlay = makeOverlay(defaultStickers('duo', me, buddy));
    expect(parseOverlay(JSON.parse(JSON.stringify(overlay)))).toEqual(overlay);
  });

  it('keeps at most two stickers', () => {
    const three = [
      ...defaultStickers('duo', me, buddy),
      clampSticker({ avatar: me, x: 0.5, y: 0.8, size: 0.3 }),
    ];
    expect(makeOverlay(three).stickers).toHaveLength(2);
  });

  it('rejects junk and clamps out-of-range numbers', () => {
    expect(parseOverlay(null)).toBeNull();
    expect(parseOverlay({ sticker: 'avatar_head', x: 0.5 })).toBeNull();
    expect(parseOverlay({ v: 1, stickers: [{ x: 'a' }] })).toBeNull();
    const parsed = parseOverlay({ v: 1, stickers: [{ avatar: me, x: 9, y: -3, size: 4 }] });
    expect(parsed?.stickers[0]).toMatchObject({ size: STICKER_MAX });
    expect(parsed?.stickers[0]?.x).toBeLessThanOrEqual(1);
    expect(parsed?.stickers[0]?.y).toBeGreaterThanOrEqual(0);
  });

  it('still covers the face when the avatar data is broken', () => {
    const parsed = parseOverlay({
      v: 1,
      stickers: [{ avatar: 'oops', x: 0.5, y: 0.3, size: 0.3 }],
    });
    expect(parsed?.stickers[0]?.avatar).toEqual(DEFAULT_AVATAR);
  });
});

describe('種類與大小', () => {
  it('maps modes to post kinds', () => {
    expect(proofPostKind('video')).toBe('repay_proof');
    expect(proofPostKind('photo')).toBe('repay_proof');
    expect(proofPostKind('duo')).toBe('duo_photo');
  });

  it('allows files up to 5 MB', () => {
    expect(isProofSizeOk(PROOF_MAX_BYTES)).toBe(true);
    expect(isProofSizeOk(PROOF_MAX_BYTES + 1)).toBe(false);
    expect(isProofSizeOk(0)).toBe(false);
  });
});
