/**
 * 角色外觀選項目錄（docs/04 §7.1）與純函式。不可 import React Native。
 * 檔名規則：`face_1`、`eyes_2`、`hair_3`（→ hair_back_3_*／hair_front_3_*）、`acc_crown`、`platform_basic`。
 */
import type { AvatarConfig } from './types';

export type AvatarPart = 'face' | 'eyes' | 'brows' | 'mouth' | 'hair' | 'hairColor' | 'acc';

export type Complexion = 'glow' | 'normal' | 'tired';

const range = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${prefix}_${i + 1}`);

export const AVATAR_OPTIONS = {
  face: range('face', 2),
  eyes: range('eyes', 4),
  brows: range('brows', 3),
  mouth: range('mouth', 4),
  hair: range('hair', 6),
  /** App 提供 6 種髮色（頭髮 _fill 圖層用 tintColor 上色） */
  hairColor: ['#3A2E2B', '#6B4A3A', '#A8744F', '#D9A066', '#C97B84', '#7E8CC4'],
  /** 頭飾靠成就解鎖（M5）；開場只能選「無」 */
  acc: [null] as (string | null)[],
} as const;

/** 全部頭飾（含未解鎖），用來顯示「完成成就可解鎖」 */
export const ALL_ACCESSORIES = [
  'acc_chef_hat',
  'acc_star_clip',
  'acc_shoe_clip',
  'acc_broccoli_hat',
  'acc_moon_mask',
  'acc_whistle',
  'acc_duo_band',
  'acc_crown',
] as const;

export const PLATFORMS = [
  'platform_basic',
  'platform_rainbow',
  'platform_gold',
  'platform_star',
] as const;

/** 依部位套用一個選項（不改原物件） */
export function withPart(
  config: AvatarConfig,
  part: AvatarPart,
  value: string | null,
): AvatarConfig {
  if (part === 'acc') return { ...config, acc: value };
  if (value === null) return config;
  return { ...config, [part]: value };
}

function pick<T>(list: readonly T[], rand: () => number): T {
  const i = Math.min(list.length - 1, Math.floor(rand() * list.length));
  return list[i] as T;
}

/** 🎲 隨機外觀（頭飾與台座維持原本的） */
export function randomAvatar(base: AvatarConfig, rand: () => number = Math.random): AvatarConfig {
  return {
    ...base,
    face: pick(AVATAR_OPTIONS.face, rand),
    eyes: pick(AVATAR_OPTIONS.eyes, rand),
    brows: pick(AVATAR_OPTIONS.brows, rand),
    mouth: pick(AVATAR_OPTIONS.mouth, rand),
    hair: pick(AVATAR_OPTIONS.hair, rand),
    hairColor: pick(AVATAR_OPTIONS.hairColor, rand),
  };
}

/** `hair_3` → `3`（找 hair_back_3_fill 等圖層用） */
export function hairIndex(hair: string): string {
  return hair.replace(/^hair_/, '');
}

/** 是否為有效的 AvatarConfig（DB 預設 '{}' 代表還沒捏臉） */
export function isAvatarConfig(value: unknown): value is AvatarConfig {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    v.v === 1 &&
    ['face', 'eyes', 'brows', 'mouth', 'hair', 'hairColor', 'platform'].every(
      (k) => typeof v[k] === 'string',
    )
  );
}
