/**
 * 角色（v3：整隻斜側面公仔，2026-11-29 人類定案；docs/04 §7）與純函式。不可 import React Native。
 *
 * 不再拆件換裝：12 套造型，每套畫成一整隻 × normal／chubby／round 三種體型
 * （圖檔 assets/characters/<id>_<體型>.png，由 scripts/art/characters.mjs 產生）。
 * 表情固定微笑、不眨眼；欠債膨脹改成換胖一號的圖（頭不會變形）；氣色改成角色周圍的特效。
 */
import catalog from './avatarCatalog.json';
import type { BodyBase } from './rules';
import { DEFAULT_AVATAR, type AvatarConfig } from './types';

export type { Complexion } from './rules';

/** 12 隻（照人類給的參考圖順序；scripts/art/characters.mjs 也用同一份） */
export const CHARACTERS = [
  '01_apple',
  '02_strawberry',
  '03_pineapple',
  '04_peach',
  '05_orange',
  '06_grape',
  '07_watermelon',
  '08_lemon',
  '09_dragonfruit',
  '10_blueberry',
  '11_kiwi',
  '12_cherry',
] as const;

export type CharacterId = (typeof CHARACTERS)[number];

export const PLATFORMS = [
  'platform_basic',
  'platform_rainbow',
  'platform_gold',
  'platform_star',
] as const;

const BUILD_ORDER: readonly BodyBase[] = ['normal', 'chubby', 'round'];

/**
 * 要畫哪一張體型圖：從體型起算（本人＝真實體型；好友一律 normal），
 * 欠債膨脹 2 級胖一號、3 級再胖一號（最多 round）。整隻換圖，頭不會被撐寬。
 */
export function displayBuild(base: BodyBase, puff: number): BodyBase {
  const steps = puff >= 3 ? 2 : puff >= 2 ? 1 : 0;
  const i = Math.min(BUILD_ORDER.length - 1, Math.max(0, BUILD_ORDER.indexOf(base)) + steps);
  return BUILD_ORDER[i] ?? 'normal';
}

/** 圖檔名：`01_apple` ＋ `round` → `01_apple_round` */
export function characterImage(character: string, build: BodyBase): string {
  return `${character}_${build}`;
}

/** 🎲 隨機換一隻（不會跟現在這隻一樣；台座不變） */
export function randomAvatar(base: AvatarConfig, rand: () => number = Math.random): AvatarConfig {
  const others = CHARACTERS.filter((c) => c !== base.character);
  const i = Math.min(others.length - 1, Math.floor(rand() * others.length));
  return { ...base, character: others[i] ?? DEFAULT_AVATAR.character };
}

// ---------------------------------------------------------------------------
// 讀進來的資料 → v3（舊的換裝資料轉成最接近的一隻、不認得的值換回預設）
// ---------------------------------------------------------------------------

/** v2 的水果頭套 → 同一種水果的那一隻（hood_kiwi → 11_kiwi） */
function characterOfHood(hood: unknown): CharacterId | null {
  if (typeof hood !== 'string' || !catalog.hoods.includes(hood)) return null;
  const fruit = hood.replace(/^hood_/, '');
  return CHARACTERS.find((c) => c.slice(3) === fruit) ?? null;
}

const isCharacter = (v: unknown): v is CharacterId =>
  typeof v === 'string' && (CHARACTERS as readonly string[]).includes(v);

const platformOf = (v: unknown): string =>
  typeof v === 'string' && (PLATFORMS as readonly string[]).includes(v)
    ? v
    : DEFAULT_AVATAR.platform;

/**
 * 讀進來的 profiles.avatar／本機草稿 → 完整的 v3 AvatarConfig。
 * v2（拆件換裝）：有戴水果頭套就換成同一種水果的那一隻，沒戴就用預設；v1 一律預設。
 * DB 預設 '{}' 或格式不對 → null（代表還沒選角色）。
 */
export function normalizeAvatar(value: unknown): AvatarConfig | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.v === 3 && typeof v.character === 'string') {
    return {
      v: 3,
      character: isCharacter(v.character) ? v.character : DEFAULT_AVATAR.character,
      platform: platformOf(v.platform),
    };
  }
  if (v.v === 2 && typeof v.face === 'string') {
    return {
      v: 3,
      character: characterOfHood(v.hood) ?? DEFAULT_AVATAR.character,
      platform: platformOf(v.platform),
    };
  }
  if (v.v === 1 && typeof v.face === 'string') {
    return { v: 3, character: DEFAULT_AVATAR.character, platform: platformOf(v.platform) };
  }
  return null;
}

/** 是否為完整、有效的 v3 AvatarConfig */
export function isAvatarConfig(value: unknown): value is AvatarConfig {
  const n = normalizeAvatar(value);
  const v = value as Record<string, unknown> | null;
  return n !== null && v?.v === 3 && n.character === v.character && n.platform === v.platform;
}
