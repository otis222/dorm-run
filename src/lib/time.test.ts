import { formatCountdown, formatNumber, startOfTaipeiDay, timeAgo } from './time';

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
