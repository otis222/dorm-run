import {
  CAMPUS_CENTER,
  FUZZ_DEG,
  PRESENCE_TTL_MS,
  UPLOAD_EVERY_MS,
  bearingDeg,
  cleanSteps,
  distanceM,
  fuzz,
  fuzzCoord,
  isPresenceActive,
  isValidLatLng,
  minutesLeft,
  presenceExpiresAt,
  sessionExpiresAt,
  radarPoint,
  shouldUpload,
  stepsInThousands,
} from './presence';

describe('fuzz（跟 DB trigger 一樣模糊到 0.003°）', () => {
  it('matches the RLS test example', () => {
    expect(fuzz({ lat: 25.067123, lng: 121.520987 })).toEqual({ lat: 25.068, lng: 121.521 });
  });

  it('always lands on a multiple of 0.003 with at most 3 decimals', () => {
    for (const v of [25.0001, 25.0014, 25.0016, 121.5249, -33.8688, 0.0004]) {
      const f = fuzzCoord(v);
      expect(Math.abs(f / FUZZ_DEG - Math.round(f / FUZZ_DEG))).toBeLessThan(1e-9);
      expect(f.toString().split('.')[1]?.length ?? 0).toBeLessThanOrEqual(3);
      expect(Math.abs(f - v)).toBeLessThanOrEqual(FUZZ_DEG / 2 + 1e-9);
    }
  });

  it('hides small moves inside the same ~300 m cell', () => {
    const a = fuzz({ lat: 25.067, lng: 121.5196 });
    const b = fuzz({ lat: 25.0676, lng: 121.5204 });
    expect(a).toEqual(b);
  });
});

describe('60 分鐘自動失效', () => {
  const now = Date.parse('2026-12-01T10:00:00Z');

  it('expires 60 minutes later', () => {
    const exp = presenceExpiresAt(now);
    expect(Date.parse(exp) - now).toBe(PRESENCE_TTL_MS);
    expect(isPresenceActive(exp, now + PRESENCE_TTL_MS - 1)).toBe(true);
    expect(isPresenceActive(exp, now + PRESENCE_TTL_MS)).toBe(false);
  });

  it('keeps the session expiry when updating, restarts when missing or expired', () => {
    const first = presenceExpiresAt(now);
    expect(sessionExpiresAt(first, now + 20 * 60_000)).toBe(first);
    expect(sessionExpiresAt(null, now)).toBe(first);
    expect(sessionExpiresAt(first, now + PRESENCE_TTL_MS + 1)).toBe(
      presenceExpiresAt(now + PRESENCE_TTL_MS + 1),
    );
    const tooFar = new Date(now + 3 * PRESENCE_TTL_MS).toISOString();
    expect(sessionExpiresAt(tooFar, now)).toBe(first);
  });

  it('counts minutes left rounding up, never negative', () => {
    const exp = presenceExpiresAt(now);
    expect(minutesLeft(exp, now)).toBe(60);
    expect(minutesLeft(exp, now + 59.5 * 60_000)).toBe(1);
    expect(minutesLeft(exp, now + 2 * PRESENCE_TTL_MS)).toBe(0);
  });
});

describe('距離與方位', () => {
  it('measures about 333 m per 0.003° of latitude', () => {
    const d = distanceM(CAMPUS_CENTER, { lat: CAMPUS_CENTER.lat + 0.003, lng: CAMPUS_CENTER.lng });
    expect(d).toBeGreaterThan(320);
    expect(d).toBeLessThan(345);
  });

  it('gives compass bearings', () => {
    const c = CAMPUS_CENTER;
    expect(bearingDeg(c, { lat: c.lat + 0.01, lng: c.lng })).toBeCloseTo(0, 0);
    expect(bearingDeg(c, { lat: c.lat, lng: c.lng + 0.01 })).toBeCloseTo(90, 0);
    expect(bearingDeg(c, { lat: c.lat - 0.01, lng: c.lng })).toBeCloseTo(180, 0);
    expect(bearingDeg(c, { lat: c.lat, lng: c.lng - 0.01 })).toBeCloseTo(270, 0);
  });
});

describe('radarPoint（自己畫的雷達）', () => {
  const me = CAMPUS_CENTER;

  it('puts north up and east right, inside the unit circle', () => {
    const north = radarPoint(me, { lat: me.lat + 0.005, lng: me.lng });
    expect(north.x).toBeCloseTo(0, 3);
    expect(north.y).toBeLessThan(0);
    const east = radarPoint(me, { lat: me.lat, lng: me.lng + 0.005 });
    expect(east.x).toBeGreaterThan(0);
    expect(Math.abs(east.y)).toBeLessThan(0.01);
  });

  it('clamps far friends to the outer ring', () => {
    const far = radarPoint(me, { lat: me.lat + 0.5, lng: me.lng });
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1, 6);
    expect(far.distanceM).toBeGreaterThan(50_000);
  });

  it('keeps me at the centre', () => {
    expect(radarPoint(me, me)).toEqual({ x: 0, y: -0, distanceM: 0 });
  });
});

describe('上傳頻率（每 5 分鐘或移動 > 200 m）', () => {
  const pos = CAMPUS_CENTER;
  const t0 = 1_000_000;

  it('uploads the first time, then waits', () => {
    expect(shouldUpload(null, pos, t0)).toBe(true);
    expect(shouldUpload({ atMs: t0, pos }, pos, t0 + 60_000)).toBe(false);
    expect(shouldUpload({ atMs: t0, pos }, pos, t0 + UPLOAD_EVERY_MS)).toBe(true);
  });

  it('uploads early after moving more than 200 m', () => {
    const moved = { lat: pos.lat + 0.0025, lng: pos.lng };
    expect(shouldUpload({ atMs: t0, pos }, moved, t0 + 60_000)).toBe(true);
    const near = { lat: pos.lat + 0.001, lng: pos.lng };
    expect(shouldUpload({ atMs: t0, pos }, near, t0 + 60_000)).toBe(false);
  });
});

describe('步數與座標檢查', () => {
  it('cleans steps to an integer in 0–200,000', () => {
    expect(cleanSteps(6432.6)).toBe(6433);
    expect(cleanSteps(-5)).toBe(0);
    expect(cleanSteps(999_999)).toBe(200_000);
    expect(cleanSteps(null)).toBeNull();
    expect(cleanSteps(Number.NaN)).toBeNull();
  });

  it('rounds steps to thousands for the card', () => {
    expect(stepsInThousands(6400)).toBe(6);
    expect(stepsInThousands(6500)).toBe(7);
    expect(stepsInThousands(300)).toBe(0);
    expect(stepsInThousands(null)).toBeNull();
  });

  it('rejects impossible coordinates', () => {
    expect(isValidLatLng(CAMPUS_CENTER)).toBe(true);
    expect(isValidLatLng({ lat: 91, lng: 0 })).toBe(false);
    expect(isValidLatLng({ lat: 0, lng: Number.NaN })).toBe(false);
  });
});
