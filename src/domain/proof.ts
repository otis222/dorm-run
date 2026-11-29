/**
 * S13 證明拍攝的規則（純函式，不可 import React Native）。
 * - 畫面一律 3:4（拍、預覽、動態牆都用同一個 cover 裁切），貼紙座標才會對得上
 * - 影片最長 5 秒、≤ 5 MB、不錄聲音；貼紙不燒進影片，存座標、播放時疊上
 */
import { normalizeAvatar } from './avatar';
import { DEFAULT_AVATAR, type AvatarConfig, type ProofOverlay, type ProofSticker } from './types';

/** 證明畫面的寬高比（寬 ÷ 高） */
export const PROOF_ASPECT = 3 / 4;
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const PROOF_VIDEO_SECONDS = 5;
/** 5 秒 × 4 Mbps ≈ 2.5 MB，留給不同手機的誤差 */
export const PROOF_VIDEO_BITRATE = 4_000_000;
export const PROOF_CAPTION_MAX = 140;

/** 貼紙大小（占畫面寬度的比例） */
export const STICKER_MIN = 0.18;
export const STICKER_MAX = 0.6;
export const STICKER_DEFAULT = 0.34;
export const STICKER_STEP = 0.06;
const MAX_STICKERS = 2;

export type ProofMode = 'video' | 'photo' | 'duo';

export function proofPostKind(mode: ProofMode): 'repay_proof' | 'duo_photo' {
  return mode === 'duo' ? 'duo_photo' : 'repay_proof';
}

export function isProofSizeOk(bytes: number): boolean {
  return Number.isFinite(bytes) && bytes > 0 && bytes <= PROOF_MAX_BYTES;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 貼紙不跑出畫面：中心離邊至少半個貼紙（直的方向要換算成高度的比例） */
export function clampSticker(s: ProofSticker): ProofSticker {
  const size = clamp(s.size, STICKER_MIN, STICKER_MAX);
  const halfW = size / 2;
  const halfH = (size / 2) * PROOF_ASPECT;
  return {
    avatar: s.avatar,
    size,
    x: clamp(s.x, halfW, 1 - halfW),
    y: clamp(s.y, halfH, 1 - halfH),
  };
}

/** 預設位置（拍照亭框）：單人在上方中央；雙人左右各一 */
export function defaultStickers(
  mode: ProofMode,
  me: AvatarConfig,
  partner: AvatarConfig | null,
): ProofSticker[] {
  if (mode === 'duo' && partner) {
    return [
      clampSticker({ avatar: me, x: 0.3, y: 0.3, size: 0.3 }),
      clampSticker({ avatar: partner, x: 0.7, y: 0.3, size: 0.3 }),
    ];
  }
  return [clampSticker({ avatar: me, x: 0.5, y: 0.3, size: STICKER_DEFAULT })];
}

/** 拖曳：dx、dy 是畫面寬、高的比例 */
export function moveSticker(s: ProofSticker, dx: number, dy: number): ProofSticker {
  return clampSticker({ ...s, x: s.x + dx, y: s.y + dy });
}

/** 放大縮小（按鈕一次 ± STICKER_STEP） */
export function resizeSticker(s: ProofSticker, delta: number): ProofSticker {
  return clampSticker({ ...s, size: s.size + delta });
}

export function makeOverlay(stickers: readonly ProofSticker[]): ProofOverlay {
  return { v: 1, stickers: stickers.slice(0, MAX_STICKERS).map(clampSticker) };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 從資料庫讀回來的 overlay（jsonb）：格式不對就丟掉，數字超出範圍就收回來 */
export function parseOverlay(raw: unknown): ProofOverlay | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { v?: unknown; stickers?: unknown };
  if (r.v !== 1 || !Array.isArray(r.stickers)) return null;
  const stickers = r.stickers.flatMap((item): ProofSticker[] => {
    if (!item || typeof item !== 'object') return [];
    const s = item as { avatar?: unknown; x?: unknown; y?: unknown; size?: unknown };
    if (!isNum(s.x) || !isNum(s.y) || !isNum(s.size)) return [];
    // 頭貼資料壞掉也要蓋住臉：用預設角色
    const avatar = normalizeAvatar(s.avatar) ?? DEFAULT_AVATAR;
    return [clampSticker({ avatar, x: s.x, y: s.y, size: s.size })];
  });
  return stickers.length > 0 ? { v: 1, stickers: stickers.slice(0, MAX_STICKERS) } : null;
}
