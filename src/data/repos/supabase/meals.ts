import type { SupabaseClient } from '@supabase/supabase-js';

import {
  sanitizeMealItem,
  type MealItem,
  type MealSlot,
  type SpriteReaction,
} from '@/domain/rules';
import type { Meal, MealResult, MealStatus, MealTagOrSlot } from '@/domain/types';

import { mealErrorFromStatus } from '../errors';
import type { MealRepo } from '../types';
import { toGame, type GameRow } from './game';

// ---- DB row（snake_case，對應 0001_init.sql＋0003_meals_brand.sql） ----
export type MealRow = {
  id: string;
  slot: MealSlot;
  eaten_at: string;
  photo_path: string | null;
  note: string | null;
  status: MealStatus;
  brand: string | null;
  items: unknown;
  kcal: number | null;
  protein_g: number | string | null;
  fat_g: number | string | null;
  carbs_g: number | string | null;
  tags: string[] | null;
  suggestion: string | null;
  impact: string | null;
  sprite_reaction: SpriteReaction | null;
  debt_points: number;
  user_edited: boolean;
  created_at: string;
};

export const MEAL_COLUMNS =
  'id, slot, eaten_at, photo_path, note, status, brand, items, kcal, protein_g, fat_g, carbs_g, tags, suggestion, impact, sprite_reaction, debt_points, user_edited, created_at';

const BUCKET = 'meal-photos';
/** 簽名網址有效 1 小時（docs/02 §11） */
const SIGNED_URL_SECONDS = 3600;

const numOrNull = (v: number | string | null) => (v == null ? null : Number(v));

export const toMeal = (r: MealRow): Meal => ({
  id: r.id,
  slot: r.slot,
  eatenAt: r.eaten_at,
  photoPath: r.photo_path,
  note: r.note,
  status: r.status,
  brand: r.brand,
  // 防呆：DB 的 JSON 一樣過一次驗證（舊資料、手改資料都不會讓畫面壞掉）
  items: (Array.isArray(r.items) ? r.items : [])
    .map((i: unknown) => sanitizeMealItem(i))
    .filter((i): i is MealItem => i !== null),
  kcal: r.kcal,
  proteinG: numOrNull(r.protein_g),
  fatG: numOrNull(r.fat_g),
  carbsG: numOrNull(r.carbs_g),
  tags: (r.tags ?? []) as MealTagOrSlot[],
  suggestion: r.suggestion,
  impact: r.impact,
  spriteReaction: r.sprite_reaction,
  debtPoints: r.debt_points,
  userEdited: r.user_edited,
  createdAt: r.created_at,
});

type AnalyzeResponse = {
  meal: MealRow;
  debtDelta: number;
  gameState: GameRow;
  expGained: number;
  level: number;
  leveledUp: boolean;
};

/**
 * 餐點：建立與照片上傳由 App 直接做（欄位權限只開 slot／時間／照片／備註）；
 * 品項、熱量、債一律呼叫 Edge Function `analyze-meal`（docs/02 §9）。
 */
export function createSupabaseMeals(
  db: () => SupabaseClient,
  userId: () => Promise<string>,
): MealRepo {
  async function callAnalyze(body: Record<string, unknown>): Promise<MealResult> {
    const { data, error } = await db().functions.invoke<AnalyzeResponse>('analyze-meal', { body });
    if (error) {
      // FunctionsHttpError.context 是 Response：用 HTTP 狀態換成 MealError（429 每日上限、502 供應商…）
      const status = (error as { context?: Response }).context?.status;
      const mapped = status ? mealErrorFromStatus(status) : null;
      throw mapped ?? error;
    }
    if (!data) throw new Error('analyze-meal: empty response');
    return {
      meal: toMeal(data.meal),
      debtDelta: data.debtDelta,
      gameState: toGame(data.gameState),
      expGained: data.expGained,
      level: data.level,
      leveledUp: data.leveledUp,
    };
  }

  async function get(mealId: string): Promise<Meal | null> {
    const { data, error } = await db()
      .from('meals')
      .select(MEAL_COLUMNS)
      .eq('id', mealId)
      .maybeSingle<MealRow>();
    if (error) throw error;
    return data ? toMeal(data) : null;
  }

  return {
    async create({ id, slot, eatenAt, photoUri, note }) {
      const uid = await userId();
      let photoPath: string | null = null;
      if (photoUri) {
        photoPath = `${uid}/${id}.jpg`;
        // 動態載入：網頁預覽（Demo）用不到原生檔案系統
        const { File } = await import('expo-file-system');
        const bytes = await new File(photoUri).arrayBuffer();
        const { error } = await db()
          .storage.from(BUCKET)
          .upload(photoPath, bytes, { contentType: 'image/jpeg', upsert: true });
        if (error) throw error;
      }
      const { data, error } = await db()
        .from('meals')
        .insert({
          id,
          user_id: uid,
          slot,
          eaten_at: eatenAt,
          photo_path: photoPath,
          note: note ?? null,
        })
        .select(MEAL_COLUMNS)
        .single<MealRow>();
      if (error) {
        // 23505＝同一個 id 已經建立過（離線重送）→ 直接用已存在的那筆
        if (error.code === '23505') {
          const existing = await get(id);
          if (existing) return existing;
        }
        throw error;
      }
      return toMeal(data);
    },

    analyze: (mealId) => callAnalyze({ mealId, mode: 'analyze' }),

    recompute: (mealId, items) => callAnalyze({ mealId, mode: 'recompute', items }),

    async updateMeta(mealId, meta) {
      const patch: Record<string, unknown> = {};
      if (meta.slot) patch.slot = meta.slot;
      if (meta.eatenAt) patch.eaten_at = meta.eatenAt;
      if (meta.note !== undefined) patch.note = meta.note;
      const { data, error } = await db()
        .from('meals')
        .update(patch)
        .eq('id', mealId)
        .select(MEAL_COLUMNS)
        .single<MealRow>();
      if (error) throw error;
      return toMeal(data);
    },

    get,

    async listRange(fromIso, toIso) {
      const { data, error } = await db()
        .from('meals')
        .select(MEAL_COLUMNS)
        .gte('eaten_at', fromIso)
        .lt('eaten_at', toIso)
        .order('eaten_at', { ascending: true })
        .returns<MealRow[]>();
      if (error) throw error;
      return (data ?? []).map(toMeal);
    },

    async photo(meal) {
      if (!meal.photoPath) return null;
      const { data, error } = await db()
        .storage.from(BUCKET)
        .createSignedUrl(meal.photoPath, SIGNED_URL_SECONDS);
      if (error || !data) return null;
      return { uri: data.signedUrl };
    },
  };
}
