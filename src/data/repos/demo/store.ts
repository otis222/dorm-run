import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  ActivityDay,
  BodyProfile,
  GameState,
  Profile,
  Session,
  Task,
  WeightLog,
} from '@/domain/types';

/** Demo 模式的本機資料（記憶體＋AsyncStorage）。 */
export type DemoState = {
  session: Session | null;
  me: Profile | null;
  body: BodyProfile | null;
  weights: WeightLog[];
  game: GameState | null;
  /** M2：還債任務（含已結束的，最多留 50 筆） */
  tasks: Task[];
  /** M2：每日步數（台北日曆日） */
  activity: ActivityDay[];
  /** M2：已領過「單日 ≥ 6,000 步」EXP 的日子 */
  stepClaims: string[];
  /** M2：上次補跑排程（04:00 減半、任務到期）的時間 */
  lastScheduleAt: number | null;
};

const STORAGE_KEY = 'dorm-run/demo/v1';

export const emptyDemoState = (): DemoState => ({
  session: null,
  me: null,
  body: null,
  weights: [],
  game: null,
  tasks: [],
  activity: [],
  stepClaims: [],
  lastScheduleAt: null,
});

let state: DemoState | null = null;

export async function loadDemoState(): Promise<DemoState> {
  if (state) return state;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    state = raw
      ? { ...emptyDemoState(), ...(JSON.parse(raw) as Partial<DemoState>) }
      : emptyDemoState();
  } catch {
    state = emptyDemoState();
  }
  return state;
}

export async function updateDemoState(mutate: (draft: DemoState) => DemoState): Promise<DemoState> {
  const next = mutate(await loadDemoState());
  state = next;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export async function resetDemoState(): Promise<void> {
  state = emptyDemoState();
  await AsyncStorage.removeItem(STORAGE_KEY);
}
