import {
  MIN_WORKED_MOVES,
  READY_S,
  WORKOUT_SET,
  WORKOUT_START,
  workoutNext,
  workoutReducer,
  workoutCounts,
  workoutTick,
} from './workout';

describe('workout player', () => {
  it('starts with a 3 second ready countdown on the first move', () => {
    expect(WORKOUT_START).toEqual({ index: 0, phase: 'ready', left: READY_S, worked: 0 });
    expect(READY_S).toBe(3);
  });

  it('counts down 3, 2, 1 then the move has no timer', () => {
    let s = WORKOUT_START;
    s = workoutTick(s);
    expect(s).toEqual({ index: 0, phase: 'ready', left: 2, worked: 0 });
    s = workoutTick(workoutTick(s));
    expect(s).toEqual({ index: 0, phase: 'work', left: 0, worked: 1 });
    // 做動作時時間不會再動，要自己按下一個
    expect(workoutTick(s)).toBe(s);
  });

  it('next goes to the following move ready countdown', () => {
    const working = { index: 0, phase: 'work' as const, left: 0, worked: 1 };
    expect(workoutNext(working)).toEqual({ index: 1, phase: 'ready', left: READY_S, worked: 1 });
  });

  it('next during ready skips that move', () => {
    expect(workoutNext({ index: 2, phase: 'ready', left: 2, worked: 2 })).toEqual({
      index: 3,
      phase: 'ready',
      left: READY_S,
      worked: 2,
    });
  });

  it('finishing the last move completes the set and stays done', () => {
    const last = { index: WORKOUT_SET.length - 1, phase: 'work' as const, left: 0, worked: 5 };
    const done = workoutNext(last);
    expect(done.phase).toBe('done');
    expect(workoutNext(done)).toBe(done);
    expect(workoutTick(done)).toBe(done);
  });

  it('a whole set needs one next per move', () => {
    let s = WORKOUT_START;
    let presses = 0;
    while (s.phase !== 'done') {
      s = workoutReducer(s, 'tick');
      if (s.phase === 'work') {
        s = workoutReducer(s, 'next');
        presses += 1;
      }
    }
    expect(presses).toBe(WORKOUT_SET.length);
    expect(s.worked).toBe(WORKOUT_SET.length);
    expect(workoutCounts(s)).toBe(true);
  });

  it('skipping every move during the countdown does not count as a set', () => {
    let s = WORKOUT_START;
    while (s.phase !== 'done') s = workoutReducer(s, 'next');
    expect(s.worked).toBe(0);
    expect(workoutCounts(s)).toBe(false);
  });

  it(`needs at least ${MIN_WORKED_MOVES} moves actually done`, () => {
    const done = (worked: number) => ({ index: 4, phase: 'done' as const, left: 0, worked });
    expect(workoutCounts(done(MIN_WORKED_MOVES - 1))).toBe(false);
    expect(workoutCounts(done(MIN_WORKED_MOVES))).toBe(true);
  });
});
