import {
  dayPhase,
  formatCountdown,
  formatNumber,
  startOfTaipeiDay,
  startOfTaipeiWeek,
  taipeiDayString,
  taipeiHour,
  taipeiParts,
  timeAgo,
} from './time';

describe('time helpers', () => {
  it('startOfTaipeiDay', () => {
    expect(startOfTaipeiDay(new Date('2026-11-27T01:30:00+08:00')).toISOString()).toBe(
      '2026-11-26T16:00:00.000Z',
    );
  });

  it('formatCountdown', () => {
    expect(formatCountdown(5 * 3_600_000 + 32 * 60_000 + 10_000)).toBe('05:32:10');
    expect(formatCountdown(-5)).toBe('00:00:00');
    expect(formatCountdown(200 * 3_600_000)).toBe('99:59:59');
  });

  it('formatNumber', () => {
    expect(formatNumber(5000)).toBe('5,000');
  });
});

describe('timeAgo (Taipei)', () => {
  const now = Date.parse('2026-11-29T12:00:00+08:00');
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

  it('counts minutes and hours', () => {
    expect(timeAgo(ago(0.5), now)).toEqual({ unit: 'now' });
    expect(timeAgo(ago(5), now)).toEqual({ unit: 'minutes', n: 5 });
    expect(timeAgo(ago(125), now)).toEqual({ unit: 'hours', n: 2 });
  });

  it('uses the Taipei calendar for yesterday and older dates', () => {
    expect(timeAgo('2026-11-28T09:00:00+08:00', now)).toEqual({ unit: 'yesterday' });
    expect(timeAgo('2026-11-27T23:30:00+08:00', now)).toEqual({
      unit: 'date',
      month: 11,
      day: 27,
    });
  });
});

describe('startOfTaipeiWeek', () => {
  it('starts on Monday 00:00 Taipei', () => {
    // 2026-11-29 是週日 → 本週一 11/23 00:00（台北）
    expect(startOfTaipeiWeek(new Date('2026-11-29T12:00:00+08:00')).toISOString()).toBe(
      '2026-11-22T16:00:00.000Z',
    );
    // 週一凌晨 00:30 就是新的一週
    expect(startOfTaipeiWeek(new Date('2026-11-30T00:30:00+08:00')).toISOString()).toBe(
      '2026-11-29T16:00:00.000Z',
    );
    expect(taipeiDayString(new Date('2026-11-22T16:00:00.000Z'))).toBe('2026-11-23');
  });
});

describe('taipeiParts', () => {
  it('reads Taipei wall-clock parts', () => {
    expect(taipeiParts('2026-12-01T11:30:00Z')).toEqual({
      month: 12,
      day: 1,
      weekday: 2,
      hours: 19,
      minutes: 30,
    });
    expect(taipeiParts('2026-12-31T16:05:00Z')).toMatchObject({ month: 1, day: 1, hours: 0 });
  });
});

describe('dayPhase (Taipei 21:00–05:00 is night)', () => {
  it('switches at 21:00 and 05:00 Taipei time', () => {
    expect(dayPhase(new Date('2026-12-04T20:59:59+08:00'))).toBe('day');
    expect(dayPhase(new Date('2026-12-04T21:00:00+08:00'))).toBe('night');
    expect(dayPhase(new Date('2026-12-05T00:30:00+08:00'))).toBe('night');
    expect(dayPhase(new Date('2026-12-05T04:59:59+08:00'))).toBe('night');
    expect(dayPhase(new Date('2026-12-05T05:00:00+08:00'))).toBe('day');
  });

  it('uses Taipei time regardless of the device time zone', () => {
    // 13:00Z = 21:00 台北
    expect(dayPhase(new Date('2026-12-04T13:00:00Z'))).toBe('night');
    expect(taipeiHour(new Date('2026-12-04T13:00:00Z'))).toBe(21);
  });
});
