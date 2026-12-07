/**
 * F04：S09 要把「為什麼還沒有結果」講清楚，而且每一種都能手動登記、不會卡住。
 * 純邏輯（不 import React Native），畫面用 mealIssueOf 決定要顯示哪一張狀態卡。
 */
import { MealError } from '@/data/repos/errors';
import type { Meal } from '@/domain/types';
import type { QueuedMeal } from '@/stores/mealQueue';

export type MealIssue =
  /** 照片正在上傳（第一次，還沒失敗過） */
  | 'uploading'
  /** 照片上傳失敗（離線、Storage 錯誤）：照片留在手機，會自動再傳 */
  | 'upload'
  /** 照片已上傳（或手動登記），但連不上伺服器：連上會自動再試 */
  | 'connection'
  /** 今天分析太多張 */
  | 'daily_limit'
  /** 辨識服務出錯（供應商沒回應、伺服器錯誤） */
  | 'ai_failed'
  /** 辨識完成，但看不出是食物 */
  | 'no_result';

/** 這次呼叫失敗的原因（只記在記憶體：重開 App 後 failed 一律當作「沒有辨識結果」） */
export type RecordedIssue = 'connection' | 'daily_limit' | 'ai_failed' | 'no_result';

export function issueFromError(e: unknown): RecordedIssue {
  if (e instanceof MealError) return e.code === 'daily_limit' ? 'daily_limit' : 'ai_failed';
  return 'connection';
}

/**
 * 佇列裡的狀態優先（還沒送到伺服器的才是最新的）；不在佇列就看伺服器上的 status，
 * 再用這次記下的原因分辨「辨識服務出錯」和「沒有辨識結果」。
 * null＝正常進行中（分析中）或沒有問題。
 */
export function mealIssueOf(
  meal: Pick<Meal, 'status'> | null | undefined,
  queued: Pick<QueuedMeal, 'stage' | 'photoUri' | 'lastError'> | undefined,
  recorded?: RecordedIssue | null,
): MealIssue | null {
  if (queued) {
    const uploadingPhoto = queued.stage === 'create' && !!queued.photoUri;
    if (queued.lastError === 'daily_limit') return 'daily_limit';
    if (queued.lastError === null) return uploadingPhoto ? 'uploading' : null;
    return uploadingPhoto ? 'upload' : 'connection';
  }
  if (!meal) return null;
  if (meal.status === 'failed') return recorded === 'ai_failed' ? 'ai_failed' : 'no_result';
  if (meal.status === 'analyzing') return recorded ?? null;
  return null;
}

/** 這個狀態可以按哪一種重試：排隊的再送一次、或請伺服器再分析一次 */
export function retryKindOf(
  issue: MealIssue | null,
  { queued, hasCloudPhoto }: { queued: boolean; hasCloudPhoto: boolean },
): 'queue' | 'analyze' | null {
  if (issue === null || issue === 'uploading' || issue === 'daily_limit') return null;
  if (queued) return issue === 'upload' || issue === 'connection' ? 'queue' : null;
  return hasCloudPhoto ? 'analyze' : null;
}
