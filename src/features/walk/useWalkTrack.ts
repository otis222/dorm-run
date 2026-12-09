/**
 * 走路中的 GPS 路線：只在這個畫面開著、而且沒暫停時記錄（前景定位，不做背景定位）。
 * 路線只放在記憶體裡，離開畫面就沒了：不存手機、不上傳（2026-12-09）。
 * Demo 模式：不用 GPS，沿著校園一圈模擬走路（網頁預覽、沒定位的電腦也能展示）。
 */
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';

import {
  EMPTY_TRACK,
  MAX_ACCURACY_M,
  addTrackPoint,
  type GeoPoint,
  type Track,
} from '@/domain/walk';
import { env } from '@/lib/env';

export type TrackStatus = 'waiting' | 'tracking' | 'denied' | 'unavailable';

/** Demo 起點：大同大學附近（公共場所） */
const DEMO_START = { lat: 25.0675, lng: 121.5205 };
/** Demo：每秒走約 1.4 m（一般走路速度），繞一個約 120 m × 80 m 的方形 */
const DEMO_TICK_MS = 1000;
const DEMO_STEP_DEG = 0.0000126; // ≈ 1.4 m

function demoPoint(i: number, at: number): GeoPoint {
  const side = [86, 57, 86, 57]; // 每邊走幾秒
  const total = side.reduce((a, b) => a + b, 0);
  let t = i % total;
  let lat = DEMO_START.lat;
  let lng = DEMO_START.lng;
  const dirs = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const;
  for (let k = 0; k < 4; k += 1) {
    const n = Math.min(t, side[k]!);
    lat += dirs[k]![0] * n * DEMO_STEP_DEG;
    lng += dirs[k]![1] * n * DEMO_STEP_DEG * 1.1;
    t -= n;
    if (t <= 0) break;
  }
  return { lat, lng, at, accuracy: 5 };
}

export function useWalkTrack(active: boolean) {
  const [track, setTrack] = useState<Track>(EMPTY_TRACK);
  const [status, setStatus] = useState<TrackStatus>('waiting');
  const [first, setFirst] = useState<{ lat: number; lng: number } | null>(null);
  const demoIndex = useRef(0);
  /** 暫停過：下一個點開新的一段，暫停期間移動的距離不算 */
  const resumed = useRef(false);

  useEffect(() => {
    if (!active) return;
    const add = (p: GeoPoint) => {
      setFirst((f) => f ?? { lat: p.lat, lng: p.lng });
      if (p.accuracy != null && p.accuracy > MAX_ACCURACY_M) return;
      const fresh = resumed.current;
      resumed.current = false;
      setTrack((tr) =>
        fresh && tr.points.length > 0 ? { ...tr, points: [...tr.points, p] } : addTrackPoint(tr, p),
      );
    };

    if (env.demoMode) {
      const id = setInterval(() => {
        add(demoPoint(demoIndex.current, Date.now()));
        demoIndex.current += 1;
      }, DEMO_TICK_MS);
      return () => {
        clearInterval(id);
        resumed.current = true;
      };
    }

    let sub: { remove(): void } | null = null;
    let cancelled = false;
    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (perm.status !== 'granted') {
          setStatus('denied');
          return;
        }
        setStatus('tracking');
        sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            distanceInterval: 5,
            timeInterval: 2000,
          },
          (loc) =>
            add({
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              at: loc.timestamp || Date.now(),
              accuracy: loc.coords.accuracy,
            }),
        );
        if (cancelled) sub.remove();
      } catch {
        if (!cancelled) setStatus('unavailable');
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
      resumed.current = true;
    };
  }, [active]);

  return { track, status: env.demoMode ? ('tracking' as const) : status, first };
}
