import { useMutation, useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { repos } from '@/data/repos';
import { MealError } from '@/data/repos/errors';
import type { Meal, MealItem, MealResult, MealSlot } from '@/domain/types';
import { compressPhoto, persistPhoto, removePhoto } from '@/lib/photo';
import { qk, queryClient } from '@/lib/queryClient';
import { useMealQueue, type QueuedMeal } from '@/stores/mealQueue';

import { issueFromError, type RecordedIssue } from './issue';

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
  void refreshMealLists();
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
/** 跑的時候又有人要求（例：剛手動選了品項）→ 這一輪跑完再跑一輪 */
let rerun = false;

/** 依序處理佇列（同時只會有一輪在跑） */
export function processMealQueue(): Promise<void> {
  if (running) {
    rerun = true;
    return running;
  }
  running = (async () => {
    do {
      rerun = false;
      for (const item of [...useMealQueue.getState().items]) {
        if (!(await processOne(item.id))) {
          rerun = false; // 網路或伺服器暫時不行：這一輪先停，等下次（30 秒、回前景、按重試）
          break;
        }
      }
    } while (rerun);
  })().finally(() => {
    running = null;
  });
  return running;
}

const queuedItem = (id: string) => useMealQueue.getState().items.find((i) => i.id === id);

/** 離開佇列：照片已經在雲端 → 刪掉本機副本（Demo 沒有雲端，照片要留著顯示） */
async function leaveQueue(item: QueuedMeal) {
  useMealQueue.getState().remove(item.id);
  if (repos.mode === 'supabase' && item.photoUri && item.stage === 'analyze') {
    await removePhoto(item.photoUri);
  }
}

/** 回傳 false＝暫時失敗（離線、伺服器忙），留在佇列等下次 */
async function processOne(id: string): Promise<boolean> {
  // 每一步都重新讀佇列：使用者可能剛手動選了品項、或決定不附照片
  const first = queuedItem(id);
  if (!first) return true;
  let item: QueuedMeal = first;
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
      useMealQueue.getState().update(item.id, { stage: 'analyze', lastError: null });
      // F02：建好就讓紀錄頁重抓。以前要等 AI 分析成功才重抓，分析失敗或還在排隊時，
      // 紀錄頁會停在舊的清單（同一天只看到第一餐）。
      void refreshMealLists();
      const created = queuedItem(id);
      if (!created) return true;
      item = created;
    }
    // F04：手動選了品項 → 不分析，直接請伺服器用這些品項算
    if (item.manualItems?.length) return await finishManual(item, item.manualItems);
    if (!item.photoUri) {
      await leaveQueue(item);
      return true;
    }
    const result = await repos.meals.analyze(item.id);
    applyResult(result);
    recordIssue(item.id, result.meal.status === 'failed' ? 'no_result' : null);
    // 分析的時候使用者已經手動選了 → 以使用者選的為準
    const after = queuedItem(id);
    if (after?.manualItems?.length) return await finishManual(after, after.manualItems);
    await leaveQueue(after ?? item);
    return true;
  } catch (e) {
    const current = queuedItem(id) ?? item;
    if (e instanceof MealError) {
      if (e.code === 'daily_limit') {
        useMealQueue.getState().update(id, { lastError: e.code });
        return false;
      }
      // not_found／bad_request／provider：餐已經是 failed 或不存在 → 不再自動重試，畫面提供手動輸入
      recordIssue(id, 'ai_failed');
      await leaveQueue(current);
      void queryClient.invalidateQueries({ queryKey: qk.meal(id) });
      void refreshMealLists();
      return true;
    }
    useMealQueue.getState().update(id, {
      attempts: current.attempts + 1,
      lastError: e instanceof Error ? e.message || 'error' : String(e),
    });
    return false;
  }
}

async function finishManual(item: QueuedMeal, items: MealItem[]): Promise<boolean> {
  const result = await repos.meals.recompute(item.id, items);
  applyResult(result);
  recordIssue(item.id, null);
  await leaveQueue(queuedItem(item.id) ?? item);
  return true;
}

// ---------------------------------------------------------------------------
// F04：這一餐上次為什麼沒有結果（只放記憶體；伺服器的 failed 分不出是供應商錯誤還是看不出食物）
// ---------------------------------------------------------------------------
const useMealIssues = create<{ byId: Record<string, RecordedIssue> }>(() => ({ byId: {} }));

function recordIssue(mealId: string, issue: RecordedIssue | null) {
  useMealIssues.setState((s) => {
    const byId = { ...s.byId };
    if (issue) byId[mealId] = issue;
    else delete byId[mealId];
    return { byId };
  });
}

export function useRecordedIssue(mealId: string | undefined): RecordedIssue | null {
  return useMealIssues((s) => (mealId ? (s.byId[mealId] ?? null) : null));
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

/** AI 失敗後「再分析一次」（F04：失敗的原因記下來，畫面才分得出是連不上、服務出錯還是看不出來） */
export function useRetryAnalyze() {
  return useMutation({
    mutationFn: (mealId: string) => repos.meals.analyze(mealId),
    onSuccess: (r) => {
      applyResult(r);
      recordIssue(r.meal.id, r.meal.status === 'failed' ? 'no_result' : null);
    },
    onError: (e, mealId) => recordIssue(mealId, issueFromError(e)),
    onSettled: (_r, _e, mealId) => queryClient.invalidateQueries({ queryKey: qk.meal(mealId) }),
  });
}

// ---------------------------------------------------------------------------
// F04：手動登記（辨識失敗、沒結果、離線都能用）
// ---------------------------------------------------------------------------
export type SaveManualInput = {
  mealId: string;
  /** 伺服器上已經有的那一餐（離線時用它的餐別、時間排進佇列）；還在佇列裡的可以是 null */
  meal: Meal | null;
  /** 整份清單（不是只有新加的那一項）；空的＝取消手動、回到等辨識 */
  items: MealItem[];
};

/**
 * 還在佇列裡（照片沒傳上去、或等分析）→ 品項記在佇列，連上就用它們算，不再分析。
 * 已經在伺服器 → 直接請伺服器重算；連不上就排進佇列，畫面顯示「已記下，連上會同步」。
 * 回傳 'saved'＝伺服器算好了；'queued'＝先記在手機裡。
 */
export function useSaveManualItems() {
  return useMutation({
    mutationFn: async ({ mealId, meal, items }: SaveManualInput): Promise<'saved' | 'queued'> => {
      const queue = useMealQueue.getState();
      const queued = queue.items.find((i) => i.id === mealId);
      if (queued) {
        queue.update(mealId, { manualItems: items.length ? items : null });
        void processMealQueue();
        return 'queued';
      }
      if (items.length === 0) return 'saved';
      try {
        const result = await repos.meals.recompute(mealId, items);
        applyResult(result);
        recordIssue(mealId, null);
        return 'saved';
      } catch (e) {
        if (e instanceof MealError || !meal) throw e;
        // 連不上：伺服器已經有這一餐（stage 'analyze'），連上後直接用這些品項算
        queue.add({
          id: meal.id,
          slot: meal.slot,
          eatenAt: meal.eatenAt,
          photoUri: null,
          note: meal.note,
          stage: 'analyze',
          manualItems: items,
        });
        return 'queued';
      }
    },
  });
}

/** 照片一直傳不上去：不附照片，改成手動登記（本機照片刪掉） */
export async function dropQueuedPhoto(mealId: string): Promise<void> {
  const item = queuedItem(mealId);
  if (!item || item.stage !== 'create' || !item.photoUri) return;
  useMealQueue.getState().update(mealId, { photoUri: null, lastError: null, attempts: 0 });
  if (!item.photoUri.startsWith('sample:')) await removePhoto(item.photoUri);
  void processMealQueue();
}
