import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { MealSlot } from '@/domain/rules';

/**
 * 待上傳／待分析的餐（離線也不會遺失照片；docs/02 §16）。
 * stage：create＝還沒建立（上傳照片＋建 meal）｜analyze＝已建立、等 AI 分析。
 * 照片放在 App 文件資料夾（src/lib/photo.ts），分析完才刪。
 */
export type QueuedMeal = {
  id: string;
  slot: MealSlot;
  eatenAt: string;
  photoUri: string | null;
  note: string | null;
  stage: 'create' | 'analyze';
  attempts: number;
  lastError: string | null;
  queuedAt: string;
};

export type NewQueuedMeal = Pick<QueuedMeal, 'id' | 'slot' | 'eatenAt' | 'photoUri' | 'note'>;

type MealQueueState = {
  items: QueuedMeal[];
  add: (item: NewQueuedMeal) => void;
  update: (id: string, patch: Partial<QueuedMeal>) => void;
  remove: (id: string) => void;
};

export const useMealQueue = create<MealQueueState>()(
  persist(
    (set) => ({
      items: [],
      add: (item) =>
        set((s) => ({
          items: [
            ...s.items.filter((i) => i.id !== item.id),
            {
              ...item,
              stage: 'create',
              attempts: 0,
              lastError: null,
              queuedAt: new Date().toISOString(),
            },
          ],
        })),
      update: (id, patch) =>
        set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
    }),
    { name: 'dorm-run/meal-queue/v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
