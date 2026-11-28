/**
 * 角色外觀選項目錄（v2：3D 公仔換裝，docs/04 §7）與純函式。不可 import React Native。
 * 名稱與圖層規則只有一個來源：avatarCatalog.json（占位圖產生器、AI 重畫工作包也讀它）。
 *
 * 圖層檔名：上衣、下裝、身上配件＝`<id>_<體型>`（top_raglan_round）；鞋子、頭套、臉、表情＝`<id>`；
 * 頭髮＝`hair_front_<n>_fill`／`_line`、`hair_back_<n>_fill`／`_line`。
 */
import catalog from './avatarCatalog.json';
import type { BodyBase } from './rules';
import { DEFAULT_AVATAR, type AvatarConfig } from './types';

export type { Complexion } from './rules';

export type AvatarPart =
  'face' | 'expression' | 'hair' | 'hairColor' | 'top' | 'bottom' | 'shoes' | 'hood' | 'extra';

/** 配件戴在哪：臉上（眼鏡）、頭上（戴頭套時不顯示）、身上（每種體型一張圖） */
export type ExtraSlot = 'face' | 'head' | 'body';

/** 表情＝眼睛＋嘴巴；blink＝眼睛張開的表情才會眨眼 */
export type Expression = { eyes: string; mouth: string; blink: boolean };

export const EXPRESSIONS: Readonly<Record<string, Expression>> = catalog.expressions;

/** 眨眼時淡入的閉眼圖層 */
export const BLINK_EYES = 'eyes_closed';

const EXTRA_SLOTS: Readonly<Record<string, string>> = catalog.extras;

export const AVATAR_OPTIONS = {
  face: catalog.faces,
  expression: Object.keys(catalog.expressions),
  hair: catalog.hair,
  /** App 提供 6 種髮色（頭髮 _fill 圖層用 tintColor 上色） */
  hairColor: catalog.hairColors,
  top: catalog.tops,
  bottom: catalog.bottoms,
  shoes: catalog.shoes,
  /** 水果頭套：null＝不戴 */
  hood: [null, ...catalog.hoods],
  /** 其他配件：null＝不戴 */
  extra: [null, ...Object.keys(catalog.extras)],
} satisfies Record<AvatarPart, readonly (string | null)[]>;

/** 換裝縮圖的裁切範圍（畫布 px）：每個部件畫在哪一塊 */
export const AVATAR_REGIONS = catalog.regions;

export const PLATFORMS = [
  'platform_basic',
  'platform_rainbow',
  'platform_gold',
  'platform_star',
] as const;

/** 依部位套用一個選項（不改原物件）；頭套、配件可以設成 null（不戴） */
export function withPart(
  config: AvatarConfig,
  part: AvatarPart,
  value: string | null,
): AvatarConfig {
  if (part === 'hood') return { ...config, hood: value };
  if (part === 'extra') return { ...config, extra: value };
  if (value === null) return config;
  return { ...config, [part]: value };
}

function pick<T>(list: readonly T[], rand: () => number): T {
  const i = Math.min(list.length - 1, Math.floor(rand() * list.length));
  return list[i] as T;
}

/** 🎲 隨機外觀（頭套、配件、台座維持原本的） */
export function randomAvatar(base: AvatarConfig, rand: () => number = Math.random): AvatarConfig {
  return {
    ...base,
    face: pick(AVATAR_OPTIONS.face, rand),
    expression: pick(AVATAR_OPTIONS.expression, rand),
    hair: pick(AVATAR_OPTIONS.hair, rand),
    hairColor: pick(AVATAR_OPTIONS.hairColor, rand),
    top: pick(AVATAR_OPTIONS.top, rand),
    bottom: pick(AVATAR_OPTIONS.bottom, rand),
    shoes: pick(AVATAR_OPTIONS.shoes, rand),
  };
}

/** `hair_3` → `3`（找 hair_back_3_fill 等圖層用） */
export function hairIndex(hair: string): string {
  return hair.replace(/^hair_/, '');
}

/** 每種體型一張圖的部件：`top_raglan` + `round` → `top_raglan_round` */
export function buildLayer(item: string, base: BodyBase): string {
  return `${item}_${base}`;
}

export function extraSlot(extra: string): ExtraSlot | null {
  const slot = EXTRA_SLOTS[extra];
  return slot === 'face' || slot === 'head' || slot === 'body' ? slot : null;
}

/** 配件的圖層名稱（身上的配件每種體型一張） */
export function extraLayer(extra: string, base: BodyBase): string {
  return extraSlot(extra) === 'body' ? buildLayer(extra, base) : extra;
}

/** 表情 → 眼睛、嘴巴圖層（不認得的表情用預設） */
export function expressionLayers(expression: string): Expression {
  return EXPRESSIONS[expression] ?? (EXPRESSIONS[DEFAULT_AVATAR.expression] as Expression);
}

// ---------------------------------------------------------------------------
// 讀進來的資料 → v2（舊資料轉換、不認得的值換回預設）
// ---------------------------------------------------------------------------

/** v1 的整套衣服 → v2 最接近的上衣＋下裝＋鞋子 */
const OUTFIT_V1 = {
  outfit_1: { top: 'top_raglan', bottom: 'bottom_trim_shorts', shoes: 'shoes_classic' },
  outfit_2: { top: 'top_hoodie', bottom: 'bottom_joggers', shoes: 'shoes_white' },
  outfit_3: { top: 'top_sweat', bottom: 'bottom_cream_joggers', shoes: 'shoes_slipon' },
  outfit_4: { top: 'top_tee_cream', bottom: 'bottom_cargo_shorts', shoes: 'shoes_classic' },
  outfit_5: { top: 'top_vest', bottom: 'bottom_skirt_cream', shoes: 'shoes_white' },
} as const;

const V1_KEYS = ['face', 'eyes', 'brows', 'mouth', 'hair', 'hairColor', 'platform'];

function fromV1(v: Record<string, unknown>): Record<string, unknown> {
  const outfit =
    typeof v.outfit === 'string' && v.outfit in OUTFIT_V1
      ? OUTFIT_V1[v.outfit as keyof typeof OUTFIT_V1]
      : OUTFIT_V1.outfit_1;
  return {
    face: v.face,
    // 舊的笑瞇瞇眼睛 → 瞇眼笑；其他 → 微笑
    expression: v.eyes === 'eyes_3' ? 'expr_content' : DEFAULT_AVATAR.expression,
    hair: v.hair,
    hairColor: v.hairColor,
    ...outfit,
    hood: null,
    // 舊的成就頭飾只有運動頭帶有對應的新配件
    extra: v.acc === 'acc_duo_band' ? 'extra_headband' : null,
    platform: v.platform,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

function oneOf(value: unknown, list: readonly (string | null)[], fallback: string): string {
  return typeof value === 'string' && list.includes(value) ? value : fallback;
}

function optional(value: unknown, list: readonly (string | null)[]): string | null {
  return typeof value === 'string' && list.includes(value) ? value : null;
}

function sanitize(v: Record<string, unknown>): AvatarConfig {
  const d = DEFAULT_AVATAR;
  const o = AVATAR_OPTIONS;
  return {
    v: 2,
    face: oneOf(v.face, o.face, d.face),
    expression: oneOf(v.expression, o.expression, d.expression),
    hair: oneOf(v.hair, o.hair, d.hair),
    hairColor: typeof v.hairColor === 'string' && HEX.test(v.hairColor) ? v.hairColor : d.hairColor,
    top: oneOf(v.top, o.top, d.top),
    bottom: oneOf(v.bottom, o.bottom, d.bottom),
    shoes: oneOf(v.shoes, o.shoes, d.shoes),
    hood: optional(v.hood, o.hood),
    extra: optional(v.extra, o.extra),
    platform: oneOf(v.platform, PLATFORMS, d.platform),
  };
}

/**
 * 讀進來的 profiles.avatar → 完整的 v2 AvatarConfig。
 * v1（整套衣服、眉毛、成就頭飾）自動轉成最接近的 v2；不認得的值換回預設，圖層才不會缺。
 * DB 預設 '{}' 或格式不對 → null（代表還沒捏臉）。
 */
export function normalizeAvatar(value: unknown): AvatarConfig | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.v === 2 && typeof v.face === 'string' && typeof v.hair === 'string') return sanitize(v);
  if (v.v === 1 && V1_KEYS.every((k) => typeof v[k] === 'string')) return sanitize(fromV1(v));
  return null;
}

/** 是否為完整、有效的 v2 AvatarConfig */
export function isAvatarConfig(value: unknown): value is AvatarConfig {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const normalized = normalizeAvatar(value);
  return (
    v.v === 2 &&
    normalized !== null &&
    (Object.keys(normalized) as (keyof AvatarConfig)[]).every((k) => normalized[k] === v[k])
  );
}
