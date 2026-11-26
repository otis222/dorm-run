import AsyncStorage from '@react-native-async-storage/async-storage';

import type { BodyProfile, GameState, Profile, Session, WeightLog } from '@/domain/types';

/** Demo 模式的本機資料（記憶體＋AsyncStorage）。 */
export type DemoState = {
  session: Session | null;
  me: Profile | null;
  body: BodyProfile | null;
  weights: WeightLog[];
  game: GameState | null;
};

const STORAGE_KEY = 'dorm-run/demo/v1';

export const emptyDemoState = (): DemoState => ({
  session: null,
  me: null,
  body: null,
  weights: [],
  game: null,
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
