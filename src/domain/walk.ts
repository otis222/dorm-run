/**
 * 走路紀錄（S12 走路任務的「開始走路」畫面）：GPS 距離、時間格式、天氣分類、路線縮圖。
 * 純邏輯，不 import React Native。路線只留在手機上，不上傳（2026-12-09）。
 */

export type GeoPoint = { lat: number; lng: number; at: number; accuracy?: number | null };

const EARTH_M = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** 兩點直線距離（公尺） */
export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 精度比這差的定位點不用（室內、剛開 GPS 時常常飄 50～100 m） */
export const MAX_ACCURACY_M = 35;
/** 比快跑還快（> 7 m/s ≈ 25 km/h）的一段當成 GPS 跳點，不算距離 */
export const MAX_SPEED_MPS = 7;
/** 比這短的移動當成原地抖動 */
export const MIN_MOVE_M = 3;

export type Track = { points: GeoPoint[]; meters: number };
export const EMPTY_TRACK: Track = { points: [], meters: 0 };

/** 加一個定位點：過濾不準、跳點、抖動；回傳新的路線（不改原本的） */
export function addTrackPoint(track: Track, p: GeoPoint): Track {
  if (p.accuracy != null && p.accuracy > MAX_ACCURACY_M) return track;
  const last = track.points[track.points.length - 1];
  if (!last) return { points: [p], meters: 0 };
  const d = haversineM(last, p);
  if (d < MIN_MOVE_M) return track;
  const seconds = Math.max(1, (p.at - last.at) / 1000);
  if (d / seconds > MAX_SPEED_MPS) return track;
  return { points: [...track.points, p], meters: track.meters + d };
}

/** 經過時間：12:05、1:02:03 */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** 公里數，一位小數不夠細（走路前 100 m 看不出在動）→ 兩位小數 */
export function formatKm(meters: number): string {
  return (Math.max(0, meters) / 1000).toFixed(2);
}

/** 剛跨過第幾公里（每公里播報一次）；沒有跨過就是 null */
export function crossedKm(beforeM: number, afterM: number): number | null {
  const a = Math.floor(beforeM / 1000);
  const b = Math.floor(afterM / 1000);
  return b > a && b > 0 ? b : null;
}

export type WeatherKind = 'clear' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

/** WMO 天氣代碼（Open-Meteo 用的）→ 七類 */
export function weatherKind(code: number): WeatherKind {
  if (code <= 1) return 'clear';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

/** 送給天氣服務的位置只到小數一位（約 10 公里），不送精確位置 */
export function coarseCoord(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * 路線縮圖：把經緯度投影到 width×height 的框裡（保持比例、置中、留邊）。
 * 給沒有地圖時畫 SVG 路線用（自己打包的 Android 沒有 Google 地圖金鑰、網頁預覽）。
 * minMeters：框至少涵蓋這麼多公尺（走路中用：路線還短時不會被放大到貼滿，看得出目前位置在前進）。
 */
export function routeToBox(
  points: readonly { lat: number; lng: number }[],
  width: number,
  height: number,
  pad = 16,
  minMeters = 0,
): { x: number; y: number }[] {
  if (points.length === 0) return [];
  const cos = Math.cos(rad(points[0]!.lat));
  const xs = points.map((p) => p.lng * cos);
  const ys = points.map((p) => p.lat);
  // 緯度 1 度約 111 公里；投影後的 x 也是同一個單位
  const minSpan = minMeters / 111_320;
  const grow = (lo: number, hi: number) => {
    const extra = Math.max(0, minSpan - (hi - lo)) / 2;
    return [lo - extra, hi + extra] as const;
  };
  const [minX, maxX] = grow(Math.min(...xs), Math.max(...xs));
  const [minY, maxY] = grow(Math.min(...ys), Math.max(...ys));
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);
  // 只往一個方向走時另一邊跨度是 0：只看有跨度的那一邊
  const fits = [spanX > 0 ? innerW / spanX : Infinity, spanY > 0 ? innerH / spanY : Infinity];
  const scale = Math.min(...fits);
  if (!Number.isFinite(scale)) return points.map(() => ({ x: width / 2, y: height / 2 }));
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  // 北在上：緯度越大 y 越小
  return points.map((_, i) => ({
    x: offX + (xs[i]! - minX) * scale,
    y: offY + (maxY - ys[i]!) * scale,
  }));
}
