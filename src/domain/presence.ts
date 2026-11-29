/**
 * S20 雷達的位置規則（純函式，不可 import React Native）。
 * 隱私（docs/02 §14）：上傳前就先在手機上模糊到 0.003°（約 300 m），DB trigger 也會再做一次；
 * 分享 60 分鐘後自動失效；只有好友看得到；關掉分享＝刪除。
 */
import type { PresenceStatus } from './types';

export type LatLng = { lat: number; lng: number };

/** 模糊的格子大小（度）：0.003° ≈ 緯度 333 m、經度（台北）約 300 m */
export const FUZZ_DEG = 0.003;
/** 分享一次維持 60 分鐘 */
export const PRESENCE_TTL_MS = 60 * 60_000;
/** 分享中：每 5 分鐘或移動超過 200 m 才重新上傳 */
export const UPLOAD_EVERY_MS = 5 * 60_000;
export const UPLOAD_MOVE_M = 200;
/** 雷達的外圈（公尺）：更遠的好友貼在外圈上 */
export const RADAR_RANGE_M = 3000;
/** 沒有定位時的預設中心：大同大學（台北市中山區，公共場所） */
export const CAMPUS_CENTER: LatLng = { lat: 25.067, lng: 121.521 };

/** 分享時可以選的狀態（idle 只給「開著但沒說要動」的人，畫面上不讓選） */
export const SHARE_STATUSES: readonly PresenceStatus[] = ['want_move', 'moving'];

/** 跟 DB 的 round(x / 0.003) * 0.003 一樣，最後收成 3 位小數避免浮點尾巴 */
export function fuzzCoord(value: number): number {
  return Math.round(Math.round(value / FUZZ_DEG) * FUZZ_DEG * 1000) / 1000;
}

export function fuzz(p: LatLng): LatLng {
  return { lat: fuzzCoord(p.lat), lng: fuzzCoord(p.lng) };
}

export function isValidLatLng(p: LatLng): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180
  );
}

export function presenceExpiresAt(nowMs: number): string {
  return new Date(nowMs + PRESENCE_TTL_MS).toISOString();
}

export function isPresenceActive(expiresAt: string, nowMs: number): boolean {
  return Date.parse(expiresAt) > nowMs;
}

/**
 * 這次分享的到期時間：打開開關時起算 60 分鐘，期間更新位置或狀態都不延長；
 * 沒有、已過期或超過 60 分鐘（不合理）的就重新起算。
 */
export function sessionExpiresAt(current: string | null | undefined, nowMs: number): string {
  if (current) {
    const at = Date.parse(current);
    if (at > nowMs && at <= nowMs + PRESENCE_TTL_MS) return new Date(at).toISOString();
  }
  return presenceExpiresAt(nowMs);
}

/** 分享還剩幾分鐘（無條件進位；過期是 0） */
export function minutesLeft(expiresAt: string, nowMs: number): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - nowMs) / 60_000));
}

/** 步數存進 presence 前先整理成 0–200,000 的整數（跟 DB 的 check 一致） */
export function cleanSteps(steps: number | null | undefined): number | null {
  if (steps == null || !Number.isFinite(steps)) return null;
  return Math.min(200_000, Math.max(0, Math.round(steps)));
}

/** 小卡上的「今天約 N 千步」：四捨五入到千；不到 500 步是 0（畫面寫「不到 1 千步」） */
export function stepsInThousands(steps: number | null): number | null {
  return steps == null ? null : Math.round(steps / 1000);
}

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** 兩點距離（公尺，haversine） */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 從 a 看 b 的方位角（0＝北、90＝東） */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * 自己畫的雷達（沒有地圖時）：以我為中心，回傳 -1～1 的座標（x 向右＝東、y 向下＝南）。
 * 距離用平方根縮放（近的人不會全擠在中間），超過 rangeM 的貼在外圈。
 */
export function radarPoint(
  me: LatLng,
  other: LatLng,
  rangeM: number = RADAR_RANGE_M,
): { x: number; y: number; distanceM: number } {
  const d = distanceM(me, other);
  const r = Math.sqrt(Math.min(d, rangeM) / rangeM);
  const b = rad(bearingDeg(me, other));
  return { x: r * Math.sin(b), y: -r * Math.cos(b), distanceM: d };
}

/** 分享中要不要重新上傳：第一次、超過 5 分鐘、或移動超過 200 m */
export function shouldUpload(
  last: { atMs: number; pos: LatLng } | null,
  pos: LatLng,
  nowMs: number,
): boolean {
  if (!last) return true;
  return nowMs - last.atMs >= UPLOAD_EVERY_MS || distanceM(last.pos, pos) > UPLOAD_MOVE_M;
}
