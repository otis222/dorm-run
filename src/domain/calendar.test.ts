import {
  dayRange,
  exifDateToIso,
  mealsOnDay,
  slotTimeOn,
  taipeiClock,
  weekOf,
  weekSummary,
  weekday,
  yearMonth,
} from './calendar';

describe('calendar（台北日曆日）', () => {
  it('week runs Sunday → Saturday, across months', () => {
    expect(weekday('2026-11-29')).toBe(0); // 週日
    expect(weekOf('2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
    expect(yearMonth('2026-12-02')).toEqual({ year: 2026, month: 12 });
  });

  it('a Taipei day is 16:00Z → 16:00Z', () => {
    expect(dayRange('2026-11-27')).toEqual({
      from: '2026-11-26T16:00:00.000Z',
      to: '2026-11-27T16:00:00.000Z',
    });
  });

  it('meals around midnight land on the right day', () => {
    const meals = [
      { id: 'a', eatenAt: '2026-11-27T15:59:00Z' }, // 台北 23:59 → 27 日
      { id: 'b', eatenAt: '2026-11-27T16:01:00Z' }, // 台北 00:01 → 28 日
      { id: 'c', eatenAt: '2026-11-27T04:00:00Z' }, // 台北 12:00 → 27 日
    ];
    expect(mealsOnDay(meals, '2026-11-27').map((m) => m.id)).toEqual(['c', 'a']);
    expect(mealsOnDay(meals, '2026-11-28').map((m) => m.id)).toEqual(['b']);
  });

  it('week summary: logged days, debt, average steps (no future days, no weight)', () => {
    const days = weekOf('2026-11-27');
    const s = weekSummary(
      days,
      [
        { eatenAt: '2026-11-24T04:00:00Z', debtPoints: 3, status: 'ready' },
        { eatenAt: '2026-11-24T11:00:00Z', debtPoints: 1, status: 'manual' },
        { eatenAt: '2026-11-26T04:00:00Z', debtPoints: 0, status: 'ready' },
        { eatenAt: '2026-11-26T05:00:00Z', debtPoints: 5, status: 'failed' },
        { eatenAt: '2026-11-10T04:00:00Z', debtPoints: 9, status: 'ready' },
      ],
      [
        { day: '2026-11-24', steps: 4000 },
        { day: '2026-11-25', steps: 8000 },
        { day: '2026-11-28', steps: 9999 }, // 未來（今天是 27）不算
      ],
      '2026-11-27',
    );
    expect(s).toEqual({ loggedDays: 2, debtPoints: 4, avgSteps: 6000 });
    expect(weekSummary(days, [], [], '2026-11-27').avgSteps).toBeNull();
  });
});

describe('補拍時間', () => {
  it('EXIF capture time is read as Taipei time', () => {
    expect(exifDateToIso('2026:11:27 12:40:03')).toBe('2026-11-27T04:40:03.000Z');
    expect(exifDateToIso('2026:11:27 00:10')).toBe('2026-11-26T16:10:00.000Z');
    expect(exifDateToIso('yesterday')).toBeNull();
    expect(exifDateToIso(undefined)).toBeNull();
  });

  it('slot time on a day, never in the future; clock in Taipei', () => {
    const now = Date.parse('2026-11-27T05:00:00Z'); // 台北 13:00
    expect(slotTimeOn('2026-11-26', 'dinner', now)).toBe('2026-11-26T10:30:00.000Z');
    expect(slotTimeOn('2026-11-27', 'dinner', now)).toBe(new Date(now).toISOString());
    expect(taipeiClock('2026-11-27T04:40:00Z')).toBe('12:40');
  });
});
