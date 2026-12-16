import {
  EMPTY_TRACK,
  addTrackPoint,
  coarseCoord,
  crossedKm,
  formatDuration,
  formatKm,
  haversineM,
  routeToBox,
  weatherKind,
} from './walk';

// 0.001° 緯度 ≈ 111 m
const at = (lat: number, lng: number, sec: number, accuracy = 10) => ({
  lat,
  lng,
  at: sec * 1000,
  accuracy,
});

describe('haversineM', () => {
  it('measures about 111 m for 0.001 degree of latitude', () => {
    expect(haversineM({ lat: 25, lng: 121 }, { lat: 25.001, lng: 121 })).toBeCloseTo(111.2, 0);
  });
});

describe('addTrackPoint', () => {
  it('adds walking segments to the distance', () => {
    let tr = addTrackPoint(EMPTY_TRACK, at(25, 121, 0));
    tr = addTrackPoint(tr, at(25.0005, 121, 40)); // ≈ 56 m in 40 s
    tr = addTrackPoint(tr, at(25.001, 121, 80));
    expect(tr.points).toHaveLength(3);
    expect(tr.meters).toBeCloseTo(111.2, 0);
  });

  it('ignores inaccurate fixes, GPS jumps and jitter', () => {
    let tr = addTrackPoint(EMPTY_TRACK, at(25, 121, 0));
    const before = tr;
    tr = addTrackPoint(tr, at(25.0005, 121, 40, 80)); // 不準
    expect(tr).toBe(before);
    tr = addTrackPoint(tr, at(25.01, 121, 41)); // 1 秒跳 1 公里
    expect(tr).toBe(before);
    tr = addTrackPoint(tr, at(25.00001, 121, 45)); // 1 m 抖動
    expect(tr).toBe(before);
  });

  it('ignores a first fix that is too inaccurate', () => {
    expect(addTrackPoint(EMPTY_TRACK, at(25, 121, 0, 200))).toBe(EMPTY_TRACK);
  });
});

describe('formatting', () => {
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3723)).toBe('1:02:03');
  });

  it('formats kilometres with two decimals', () => {
    expect(formatKm(0)).toBe('0.00');
    expect(formatKm(1234)).toBe('1.23');
  });

  it('reports each whole kilometre once', () => {
    expect(crossedKm(900, 999)).toBeNull();
    expect(crossedKm(990, 1010)).toBe(1);
    expect(crossedKm(1010, 1500)).toBeNull();
    expect(crossedKm(1990, 2001)).toBe(2);
  });
});

describe('weather', () => {
  it('groups WMO codes', () => {
    expect(weatherKind(0)).toBe('clear');
    expect(weatherKind(2)).toBe('cloudy');
    expect(weatherKind(45)).toBe('fog');
    expect(weatherKind(53)).toBe('drizzle');
    expect(weatherKind(63)).toBe('rain');
    expect(weatherKind(81)).toBe('rain');
    expect(weatherKind(73)).toBe('snow');
    expect(weatherKind(95)).toBe('storm');
  });

  it('only sends a coarse location (about 10 km)', () => {
    expect(coarseCoord(25.06789)).toBe(25.1);
    expect(coarseCoord(121.52123)).toBe(121.5);
  });
});

describe('routeToBox', () => {
  it('fits the route inside the box with north up', () => {
    const pts = routeToBox(
      [
        { lat: 25, lng: 121 },
        { lat: 25.001, lng: 121 },
      ],
      200,
      100,
      10,
    );
    expect(pts).toHaveLength(2);
    // 往北走 → 第二點在上面
    expect(pts[1]!.y).toBeLessThan(pts[0]!.y);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(10);
      expect(p.x).toBeLessThanOrEqual(190);
      expect(p.y).toBeGreaterThanOrEqual(10);
      expect(p.y).toBeLessThanOrEqual(90);
    }
  });

  it('puts a single point in the middle', () => {
    expect(routeToBox([{ lat: 25, lng: 121 }], 200, 100)).toEqual([{ x: 100, y: 50 }]);
  });

  it('keeps a minimum area so a short walk does not fill the whole box', () => {
    // 往北走約 22 公尺；框至少 200 公尺 → 只佔高度的一小段，而且置中
    const pts = routeToBox(
      [
        { lat: 25, lng: 121 },
        { lat: 25.0002, lng: 121 },
      ],
      200,
      200,
      0,
      200,
    );
    const dy = pts[0]!.y - pts[1]!.y;
    expect(dy).toBeGreaterThan(18);
    expect(dy).toBeLessThan(26);
    expect(pts[0]!.x).toBeCloseTo(100);
    expect((pts[0]!.y + pts[1]!.y) / 2).toBeCloseTo(100);
  });

  it('a lone point with a minimum area sits in the middle', () => {
    expect(routeToBox([{ lat: 25, lng: 121 }], 200, 100, 0, 150)).toEqual([{ x: 100, y: 50 }]);
  });
});
