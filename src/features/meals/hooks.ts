import { useMutation, useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { repos } from '@/data/repos';
import { MealError } from '@/data/repos/errors';
import type { Meal, MealItem, MealResult, MealSlot } from '@/domain/types';
import { compressPhoto, persistPhoto, removePhoto } from '@/lib/photo';
import { qk, queryClient } from '@/lib/queryClient';
import { useMealQueue, type QueuedMeal } from '@/stores/mealQueue';

// ---------------------------------------------------------------------------
// 結果快取：S10 要知道這一餐是不是「剛剛」分析的（才播貼紙＋膨脹動畫）、這次一共拿了多少 EXP
// （分析後又改品項：EXP 累加，債用 meal.debtPoints；重開 App 後就不播動畫了）
// ---------------------------------------------------------------------------
const lastResults = new Map<string, MealResult>();

export function lastMealResult(mealId: string): MealResult | undefined {
  return lastResults.get(mealId);
}

function applyResult(r: MealResult) {
  const prev = lastResults.get(r.meal.id);
  lastResults.set(r.meal.id, { ...r, expGained: (prev?.expGained ?? 0) + r.expGained });
  queryClient.setQueryData(qk.meal(r.meal.id), r.meal);
  queryClient.setQueryData(qk.gameState, r.gameState);
  void queryClient.invalidateQueries({ queryKey: qk.profile });
  refreshMealLists();
}

/** 紀錄頁、S10 今日攝取等「一段時間內的餐」都重抓 */
export function refreshMealLists(): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: MEALS_RANGE });
}

const MEALS_RANGE = ['meals', 'range'] as const;

// ---------------------------------------------------------------------------
// 離線佇列：建立（上傳照片＋建 meal）→ AI 分析。一次只跑一個；失敗就留著，下次再試。
// ---------------------------------------------------------------------------
let running: Promise<void> | null = null;

/** 依序處理佇列（同時只會有一輪在跑） */
export function processMealQueue(): Promise<void> {
  if (!running) {
    running = (async () => {
      for (const item of [...useMealQueue.getState().items]) {
        if (!(await processOne(item))) break; // 網路或伺服器暫時不行：這一輪先停
      }
    })().finally(() => {
      running = null;
    });
  }
  return running;
}

/** 回傳 false＝暫時失敗（離線、伺服器忙），留在佇列等下次 */
async function processOne(item: QueuedMeal): Promise<boolean> {
  const queue = useMealQueue.getState();
  try {
    if (item.stage === 'create') {
      const meal = await repos.meals.create({
        id: item.id,
        slot: item.slot,
        eatenAt: item.eatenAt,
        photoUri: item.photoUri,
        note: item.note,
      });
      queryClient.setQueryData(qk.meal(meal.id), meal);
      queue.update(item.id, { stage: 'analyze', lastError: null });
      // F02：建好就讓紀錄頁重抓。以前要等 AI 分析成功才重抓，分析失敗或還在排隊時，
      // 紀錄頁會停在舊的清單（同一天只看到第一餐）。
      refreshMealLists();
    }
    if (!item.photoUri) {
      queue.remove(item.id);
      return true;
    }
    const result = await repos.meals.analyze(item.id);
    useMealQueue.getState().remove(item.id);
    applyResult(result);
    // 照片已經在雲端：刪掉本機副本（Demo 沒有雲端，照片要留著顯示）
    if (repos.mode === 'supabase') await removePhoto(item.photoUri);
    return true;
  } catch (e) {
    const current = useMealQueue.getState();
    if (e instanceof MealError) {
      if (e.code === 'daily_limit') {
        current.update(item.id, { lastError: e.code });
        return false;
      }
      // not_found／bad_request／provider：餐已經是 failed 或不存在 → 不再自動重試，畫面提供手動輸入
      current.remove(item.id);
      void queryClient.invalidateQueries({ queryKey: qk.meal(item.id) });
      refreshMealLists();
      return true;
    }
    current.update(item.id, {
      attempts: item.attempts + 1,
      lastError: e instanceof Error ? e.message : String(e),
    });
    return false;
  }
}

/** 掛在 tabs layout：開 App、回前景、加了新的、每 30 秒（佇列不空時）都試著補傳 */
export function useMealQueueRunner() {
  const pending = useMealQueue((s) => s.items.length);
  useEffect(() => {
    if (pending === 0) return;
    void processMealQueue();
    const timer = setInterval(() => void processMealQueue(), 30_000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void processMealQueue();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [pending]);
}

export function useQueuedMeal(id: string | undefined): QueuedMeal | undefined {
  return useMealQueue((s) => s.items.find((i) => i.id === id));
}

// ---------------------------------------------------------------------------
// 拍照／相簿 → 壓縮 → 存本機 → 進佇列 → 立刻試著上傳＋分析
// ---------------------------------------------------------------------------
export type LogMealInput = {
  /** 相機／相簿的原始照片；Demo 樣本是 sample:<id>；null＝手動輸入 */
  photoUri: string | null;
  slot: MealSlot;
  eatenAt: string;
  note?: string | null;
};

export function useLogMeal() {
  return useMutation({
    mutationFn: async (input: LogMealInput): Promise<string> => {
      const id = Crypto.randomUUID();
      let photoUri = input.photoUri;
      if (photoUri && !photoUri.startsWith('sample:')) {
        photoUri = await persistPhoto(await compressPhoto(photoUri), id);
      }
      useMealQueue.getState().add({
        id,
        slot: input.slot,
        eatenAt: input.eatenAt,
        photoUri,
        note: input.note ?? null,
      });
      void processMealQueue();
      return id;
    },
  });
}

// ---------------------------------------------------------------------------
// 讀取
// ---------------------------------------------------------------------------
export function useMeal(id: string | undefined) {
  return useQuery({
    queryKey: qk.meal(id ?? ''),
    queryFn: () => repos.meals.get(id ?? ''),
    enabled: !!id,
  });
}

export function useMealPhoto(meal: Meal | null | undefined) {
  return useQuery({
    queryKey: qk.mealPhoto(meal?.id ?? ''),
    queryFn: () => (meal ? repos.meals.photo(meal) : null),
    enabled: !!meal?.photoPath,
    // 簽名網址 1 小時有效
    staleTime: 50 * 60_000,
  });
}

export function useMealsRange(from: string, to: string) {
  return useQuery({
    queryKey: qk.mealsRange(from, to),
    queryFn: () => repos.meals.listRange(from, to),
  });
}

// ---------------------------------------------------------------------------
// 修改（S09）：改品項、手動輸入、改餐別 → 伺服器重算
// ---------------------------------------------------------------------------
export function useRecomputeMeal() {
  return useMutation({
    mutationFn: ({ mealId, items }: { mealId: string; items: MealItem[] }) =>
      repos.meals.recompute(mealId, items),
    onSuccess: applyResult,
  });
}

export function useChangeMealSlot() {
  return useMutation({
    mutationFn: async ({ meal, slot }: { meal: Meal; slot: MealSlot }) => {
      const updated = await repos.meals.updateMeta(meal.id, { slot });
      // 餐別會影響債（宵夜、各餐預算）：有品項就請伺服器重算
      if (updated.items.length > 0) return repos.meals.recompute(meal.id, updated.items);
      queryClient.setQueryData(qk.meal(meal.id), updated);
      return null;
    },
    onSuccess: (r) => {
      if (r) applyResult(r);
    },
  });
}

/** AI 失敗後「再分析一次」 */
export function useRetryAnalyze() {
  return useMutation({
    mutationFn: (mealId: string) => repos.meals.analyze(mealId),
    onSuccess: applyResult,
    onSettled: (_r, _e, mealId) => queryClient.invalidateQueries({ queryKey: qk.meal(mealId) }),
  });
}
