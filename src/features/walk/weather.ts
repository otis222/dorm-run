/**
 * 開始走路時的天氣播報：Open-Meteo（免費、不用金鑰、不用帳號）。
 * 只送小數一位的經緯度（約 10 公里，跟城市差不多），不送精確位置、不帶任何帳號資料。
 * Demo 模式不連網，直接給固定的假天氣。
 */
import { coarseCoord, weatherKind, type WeatherKind } from '@/domain/walk';
import { env } from '@/lib/env';

export type Weather = { tempC: number; kind: WeatherKind };

const TIMEOUT_MS = 5000;

export async function fetchWeather(lat: number, lng: number): Promise<Weather | null> {
  if (env.demoMode) return { tempC: 24, kind: 'cloudy' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const url =
      'https://api.open-meteo.com/v1/forecast' +
      `?latitude=${coarseCoord(lat)}&longitude=${coarseCoord(lng)}` +
      '&current=temperature_2m,weather_code&timezone=auto';
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      current?: { temperature_2m?: unknown; weather_code?: unknown };
    };
    const temp = json.current?.temperature_2m;
    const code = json.current?.weather_code;
    if (typeof temp !== 'number' || typeof code !== 'number') return null;
    return { tempC: Math.round(temp), kind: weatherKind(code) };
  } catch {
    return null; // 沒網路、逾時：不播天氣，走路照常
  } finally {
    clearTimeout(timer);
  }
}
