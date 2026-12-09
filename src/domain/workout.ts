/**
 * 居家跟練播放器的狀態（純邏輯，App 的 app/workout.tsx 用）。
 * 2026-12-09 人類決定：每個動作只倒數 3 秒預備，之後不計時，做完自己按「下一個」。
 * 低衝擊版本：原地踏步取代開合跳（docs/03 §9-11）。
 */
export const WORKOUT_SET = ['march', 'jack_low', 'squat', 'lunge', 'stretch'] as const;
export type WorkoutMove = (typeof WORKOUT_SET)[number];

export const READY_S = 3;

export type WorkoutPhase = 'ready' | 'work' | 'done';
/** worked：真的做了（倒數完進入動作）的動作數；預備中就跳過的不算 */
export type WorkoutState = { index: number; phase: WorkoutPhase; left: number; worked: number };

/** 一組至少要真的做幾個動作才算進任務（全部跳過不算） */
export const MIN_WORKED_MOVES = 3;

export const WORKOUT_START: WorkoutState = { index: 0, phase: 'ready', left: READY_S, worked: 0 };

/** 倒數一秒：只有「預備」在倒數，歸零就開始做動作（做動作時不計時） */
export function workoutTick(s: WorkoutState): WorkoutState {
  if (s.phase !== 'ready') return s;
  if (s.left > 1) return { ...s, left: s.left - 1 };
  return { ...s, phase: 'work', left: 0, worked: s.worked + 1 };
}

/** 按「下一個」：換下一個動作的預備；最後一個做完就完成這組（預備中按＝跳過這個動作） */
export function workoutNext(s: WorkoutState): WorkoutState {
  if (s.phase === 'done') return s;
  if (s.index >= WORKOUT_SET.length - 1) return { ...s, phase: 'done', left: 0 };
  return { ...s, index: s.index + 1, phase: 'ready', left: READY_S };
}

/** 這組算不算進任務 */
export function workoutCounts(s: WorkoutState): boolean {
  return s.phase === 'done' && s.worked >= MIN_WORKED_MOVES;
}

export function workoutReducer(s: WorkoutState, action: 'tick' | 'next'): WorkoutState {
  return action === 'tick' ? workoutTick(s) : workoutNext(s);
}
