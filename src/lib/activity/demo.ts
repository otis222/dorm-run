import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ActivityProvider } from './types';

/** Demo 步數紀錄：每一筆是某個時間點「多走了幾步」 */
type StepEntry = { at: number; steps: number };

type DemoActivityState = {
  entries: StepEntry[];
  add: (steps: number, at?: number) => void;
  reset: () => void;
};

const THREE_DAYS = 3 * 24 * 3_600_000;

export const useDemoActivityStore = create<DemoActivityState>()(
  persist(
    (set) => ({
      entries: [],
      add: (steps, at = Date.now()) =>
        set((s) => ({
          entries: [...s.entries.filter((e) => e.at > Date.now() - THREE_DAYS), { at, steps }],
        })),
      reset: () => set({ entries: [] }),
    }),
    { name: 'dorm-run/demo-activity/v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Demo：＋1,000 步（「我的」頁與 S12 的 Demo 按鈕） */
export function addDemoSteps(steps: number) {
  useDemoActivityStore.getState().add(steps);
}

/** 「走路中」的模擬速度：每 0.25 秒 +3 步（約每分鐘 720 步，Demo 才看得出進度在動） */
const WALK_TICK_MS = 250;
const WALK_STEPS_PER_TICK = 3;

/**
 * Demo 計步：不連感測器。可以查區間（像 iOS）、也可以即時（監聽時自動模擬走路）。
 */
export const demoProvider: ActivityProvider = {
  id: 'demo',
  capabilities: { rangeQuery: true, liveSteps: true, distance: false, activeEnergy: false },
  async isAvailable() {
    return true;
  },
  async requestPermission() {
    return 'granted';
  },
  async getSteps(start, end) {
    const a = start.getTime();
    const b = end.getTime();
    return useDemoActivityStore
      .getState()
      .entries.filter((e) => e.at >= a && e.at <= b)
      .reduce((sum, e) => sum + e.steps, 0);
  },
  watchSteps(onSteps) {
    const startedAt = Date.now();
    const report = () => {
      const total = useDemoActivityStore
        .getState()
        .entries.filter((e) => e.at >= startedAt)
        .reduce((sum, e) => sum + e.steps, 0);
      onSteps(total);
    };
    const timer = setInterval(() => addDemoSteps(WALK_STEPS_PER_TICK), WALK_TICK_MS);
    const unsub = useDemoActivityStore.subscribe(report);
    return () => {
      clearInterval(timer);
      unsub();
    };
  },
};
