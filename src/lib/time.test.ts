import { formatCountdown, formatNumber, startOfTaipeiDay } from './time';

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
