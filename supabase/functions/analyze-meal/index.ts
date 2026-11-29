// Edge Function `analyze-meal`（docs/02 §9）
// 照片 → 視覺模型（金鑰只在 Supabase secrets）→ rules 驗證＋禁用詞過濾 → 伺服器重算熱量、債、EXP。
// App 只送 { mealId, mode: 'analyze' | 'recompute', items? }；能量模式由伺服器依 BMI＋年齡重新判斷。
// 所有規則數字來自 ../_shared/rules.ts（由 src/domain/rules.ts 同步：npm run sync:rules，勿手改）。
//
// secrets（npx supabase secrets set …）：
//   VISION_PROVIDER = gemini | openai（預設 gemini）
//   GEMINI_API_KEY 或 OPENAI_API_KEY
//   VISION_MODEL（選填；預設 gemini-2.5-flash／gpt-4.1-mini）
//   ANALYZE_DAILY_LIMIT（選填；預設 rules.ANALYZE_DAILY_LIMIT）
// 部署：npx supabase functions deploy analyze-meal
// 注意：supabase-js 沒有多表交易；依序寫入，失敗回 500 讓 App 重試（analyze 對已完成的餐是冪等的）。
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import * as R from '../_shared/rules.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MEAL_COLUMNS =
  'id, slot, eaten_at, photo_path, note, status, brand, items, kcal, protein_g, fat_g, carbs_g, tags, suggestion, impact, sprite_reaction, debt_points, user_edited, created_at';

type MealRow = {
  id: string;
  slot: R.MealSlot;
  eaten_at: string;
  photo_path: string | null;
  status: 'analyzing' | 'ready' | 'failed' | 'manual';
  debt_points: number;
  [key: string]: unknown;
};

type GameRow = {
  debt_points: number;
  puff_level: number;
  health_score: number;
  streak_days: number;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// 視覺模型（供應商可切換；回傳原始 JSON，一律交給 R.sanitizeMealAnalysis 驗證）
// ---------------------------------------------------------------------------
const SYSTEM_PROMPT = `你是台灣大學生飲食記錄 App 的營養估算助手。看照片辨識食物與份量，估計熱量與三大營養素。
規則：
1. 只輸出符合 schema 的 JSON，不要其他文字。
2. 用台灣常見份量估計（便當、手搖飲 700ml、雞排一片、超商飯糰…）；看得出品牌就填 brand。
3. 不確定時降低 confidence，但仍給最合理的估計；不是食物時 is_food=false、items 為空陣列。
4. flags 只能用：fried, sugary_drink, dessert, veggie, no_sugar, high_protein, processed。
5. suggestion：一句具體、做得到的「替換或加法」（30 字內），語氣可愛、不說教。
   禁止建議不吃、不要吃、少吃一餐、餓一下、斷食、節食、催吐、吃瀉藥或任何極端方法；禁止稱讚吃很少。
   禁止做「吃了 X 要跑／走 Y 公里消耗／抵銷」之類的熱量與運動量換算。
6. impact：常吃這類食物的一般健康影響（60 字內），衛教口吻、不恐嚇、不診斷疾病。
7. 不評論外貌、身材、體重；禁止使用「醜、肥豬、胖子、罪、懲罰、警告、失敗」等責備字眼。`;

const SLOT_LABEL: Record<R.MealSlot, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  snack: '點心',
  dinner: '晚餐',
  late_night: '宵夜',
};

type VisionContext = { slot: R.MealSlot; localTime: string };
interface VisionProvider {
  analyzeMeal(image: Uint8Array, mime: string, ctx: VisionContext): Promise<unknown>;
}

const userText = (ctx: VisionContext) => `餐別：${SLOT_LABEL[ctx.slot]}；當地時間 ${ctx.localTime}`;

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

/** Gemini responseSchema（OpenAPI 子集，型別大寫） */
const GEMINI_SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_food: { type: 'BOOLEAN' },
    brand: { type: 'STRING', nullable: true },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          portion: { type: 'STRING' },
          kcal: { type: 'NUMBER' },
          protein_g: { type: 'NUMBER' },
          fat_g: { type: 'NUMBER' },
          carbs_g: { type: 'NUMBER' },
          flags: { type: 'ARRAY', items: { type: 'STRING', enum: [...R.MEAL_FLAGS] } },
          confidence: { type: 'NUMBER' },
        },
        required: ['name', 'portion', 'kcal', 'protein_g', 'fat_g', 'carbs_g', 'flags', 'confidence'],
      },
    },
    suggestion: { type: 'STRING' },
    impact: { type: 'STRING' },
  },
  required: ['is_food', 'items', 'suggestion', 'impact'],
};

/** OpenAI structured output（strict：每個欄位都要列在 required） */
const OPENAI_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    is_food: { type: 'boolean' },
    brand: { type: ['string', 'null'] },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          portion: { type: 'string' },
          kcal: { type: 'number' },
          protein_g: { type: 'number' },
          fat_g: { type: 'number' },
          carbs_g: { type: 'number' },
          flags: { type: 'array', items: { type: 'string', enum: [...R.MEAL_FLAGS] } },
          confidence: { type: 'number' },
        },
        required: ['name', 'portion', 'kcal', 'protein_g', 'fat_g', 'carbs_g', 'flags', 'confidence'],
      },
    },
    suggestion: { type: 'string' },
    impact: { type: 'string' },
  },
  required: ['is_food', 'brand', 'items', 'suggestion', 'impact'],
};

function geminiProvider(key: string, model: string): VisionProvider {
  return {
    async analyzeMeal(image, mime, ctx) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { mimeType: mime, data: toBase64(image) } },
                  { text: userText(ctx) },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: GEMINI_SCHEMA,
              temperature: 0.2,
            },
          }),
          signal: AbortSignal.timeout(25_000),
        },
      );
      if (!res.ok) throw new Error(`gemini ${res.status}`);
      const data = await res.json();
      const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? [];
      const text = parts.find((p) => typeof p.text === 'string')?.text;
      if (!text) throw new Error('gemini: no text');
      return JSON.parse(text);
    },
  };
}

function openaiProvider(key: string, model: string): VisionProvider {
  return {
    async analyzeMeal(image, mime, ctx) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: userText(ctx) },
                { type: 'image_url', image_url: { url: `data:${mime};base64,${toBase64(image)}` } },
              ],
            },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'meal_analysis', strict: true, schema: OPENAI_SCHEMA },
          },
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) throw new Error(`openai ${res.status}`);
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (typeof text !== 'string') throw new Error('openai: no content');
      return JSON.parse(text);
    },
  };
}

function visionProvider(): VisionProvider {
  const which = Deno.env.get('VISION_PROVIDER') ?? 'gemini';
  const model = Deno.env.get('VISION_MODEL');
  if (which === 'openai') {
    const key = Deno.env.get('OPENAI_API_KEY');
    if (!key) throw new Error('OPENAI_API_KEY missing');
    return openaiProvider(key, model ?? 'gpt-4.1-mini');
  }
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY missing');
  return geminiProvider(key, model ?? 'gemini-2.5-flash');
}

// ---------------------------------------------------------------------------
// 資料
// ---------------------------------------------------------------------------
/** 台北 HH:MM */
const taipeiTime = (iso: string) => new Date(Date.parse(iso) + 8 * HOUR).toISOString().slice(11, 16);
/** 遊戲日 day 的開始（台北 04:00）→ UTC ISO */
const gameDayStart = (day: string) => new Date(`${day}T04:00:00+08:00`).toISOString();

async function getMeal(db: SupabaseClient, uid: string, mealId: unknown): Promise<MealRow> {
  if (typeof mealId !== 'string' || mealId.length > 64) throw new HttpError(400, 'bad_request');
  const { data, error } = await db
    .from('meals')
    .select(MEAL_COLUMNS)
    .eq('id', mealId)
    .eq('user_id', uid)
    .maybeSingle<MealRow>();
  if (error) throw error;
  // 不是本人的餐＝查不到（不洩漏存在與否）
  if (!data) throw new HttpError(404, 'not_found');
  return data;
}

async function getGame(db: SupabaseClient, uid: string): Promise<GameRow> {
  const { data, error } = await db
    .from('game_state')
    .select('debt_points, puff_level, health_score, streak_days, updated_at')
    .eq('user_id', uid)
    .single<GameRow>();
  if (error) throw error;
  return data;
}

async function getProfile(db: SupabaseClient, uid: string) {
  const { data, error } = await db
    .from('profiles')
    .select('exp, level, created_at')
    .eq('id', uid)
    .single<{ exp: number; level: number; created_at: string }>();
  if (error) throw error;
  return data;
}

/** 這個人的模式與每日預算：伺服器重新判斷（不信任 App） */
async function budgetOf(db: SupabaseClient, uid: string, now: Date) {
  const [{ data: body }, { data: weight }] = await Promise.all([
    db
      .from('body_profiles')
      .select('height_cm, sex, birth_year, activity_level, goal_mode')
      .eq('user_id', uid)
      .maybeSingle<{
        height_cm: number | string;
        sex: R.Sex;
        birth_year: number | null;
        activity_level: R.ActivityLevel;
        goal_mode: R.GoalMode;
      }>(),
    db
      .from('weight_logs')
      .select('weight_kg')
      .eq('user_id', uid)
      .order('logged_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ weight_kg: number | string }>(),
  ]);
  if (!body || !weight) return { goalMode: 'energy' as R.GoalMode, budget: 2000 };
  const heightCm = Number(body.height_cm);
  const weightKg = Number(weight.weight_kg);
  const ageYears = R.age(body.birth_year, R.taipeiYear(now));
  const goalMode = R.effectiveGoalMode(body.goal_mode, R.bmi(heightCm, weightKg), ageYears);
  const budget = R.dailyBudget({
    sex: body.sex,
    ageYears,
    heightCm,
    weightKg,
    activityLevel: body.activity_level,
    goalMode,
  });
  return { goalMode, budget };
}

async function addExp(
  db: SupabaseClient,
  uid: string,
  entries: { amount: number; reason: string; ref?: string }[],
) {
  const profile = await getProfile(db, uid);
  const rows = entries
    .filter((e) => e.amount > 0)
    .map((e) => ({ user_id: uid, amount: e.amount, reason: e.reason, ref_id: e.ref ?? null }));
  if (rows.length === 0) return { exp: profile.exp, level: profile.level, leveledUp: false };
  const { error: ledgerError } = await db.from('exp_ledger').insert(rows);
  if (ledgerError) throw ledgerError;
  const exp = profile.exp + rows.reduce((sum, r) => sum + r.amount, 0);
  const level = R.levelFromExp(exp);
  const { error } = await db.from('profiles').update({ exp, level }).eq('id', uid);
  if (error) throw error;
  return { exp, level, leveledUp: level > profile.level };
}

/** 沒有變動的回應（重複呼叫、不是食物） */
async function unchanged(db: SupabaseClient, uid: string, meal: MealRow) {
  const [game, profile] = await Promise.all([getGame(db, uid), getProfile(db, uid)]);
  return { meal, debtDelta: 0, gameState: game, expGained: 0, level: profile.level, leveledUp: false };
}

/** 依品項結算：熱量 → 債（單餐 6／單日 10／總額 15）→ 小精靈 → EXP → 健康值、連續天數 */
async function settle(
  db: SupabaseClient,
  uid: string,
  meal: MealRow,
  items: R.MealItem[],
  patch: Record<string, unknown>,
  reason: 'meal' | 'meal_edit',
) {
  const now = new Date();
  const mealDay = R.gameDay(meal.eaten_at);
  const today = R.gameDay(now);
  const since = new Date(now.getTime() - 60 * DAY).toISOString();

  const [{ goalMode, budget }, game, othersRes, mealDayRes, rewardsRes] = await Promise.all([
    budgetOf(db, uid, now),
    getGame(db, uid),
    db
      .from('meals')
      .select('id, eaten_at, debt_points')
      .eq('user_id', uid)
      .in('status', ['ready', 'manual'])
      .neq('id', meal.id)
      .gte('eaten_at', since)
      .returns<{ id: string; eaten_at: string; debt_points: number }[]>(),
    // 單日 10 點上限：直接查該遊戲日 [04:00, 隔日 04:00)，不受 60 天窗限制
    db
      .from('meals')
      .select('debt_points')
      .eq('user_id', uid)
      .in('status', ['ready', 'manual'])
      .neq('id', meal.id)
      .gte('eaten_at', gameDayStart(mealDay))
      .lt('eaten_at', gameDayStart(R.addDays(mealDay, 1)))
      .returns<{ debt_points: number }[]>(),
    db
      .from('exp_ledger')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', uid)
      .eq('reason', 'meal_logged')
      .gte('created_at', gameDayStart(today)),
  ]);
  if (othersRes.error) throw othersRes.error;
  if (mealDayRes.error) throw mealDayRes.error;
  const others = othersRes.data ?? [];
  const addedDayOther = (mealDayRes.data ?? []).reduce((sum, m) => sum + m.debt_points, 0);

  const o = R.mealOutcome({
    items,
    slot: meal.slot,
    goalMode,
    dailyBudget: budget,
    debt: game.debt_points,
    addedDayOther,
    previousApplied: meal.debt_points,
    loggedTodayOther: rewardsRes.count ?? 0,
    // 第一次記錄成功（ready／manual）時就決定過 EXP 了
    rewarded: meal.status === 'ready' || meal.status === 'manual',
    loggedDays: [...new Set(others.map((m) => R.gameDay(m.eaten_at)))],
    mealDay,
    today,
  });

  const { data: updated, error: mealError } = await db
    .from('meals')
    .update({
      ...patch,
      items,
      kcal: o.kcal,
      protein_g: o.protein_g,
      fat_g: o.fat_g,
      carbs_g: o.carbs_g,
      tags: o.tags,
      sprite_reaction: o.reaction,
      debt_points: o.points,
    })
    .eq('id', meal.id)
    .select(MEAL_COLUMNS)
    .single<MealRow>();
  if (mealError) throw mealError;

  if (o.debtDelta !== 0) {
    const { error } = await db
      .from('debt_ledger')
      .insert({ user_id: uid, delta: o.debtDelta, reason, ref_id: meal.id });
    if (error) throw error;
  }

  // 健康值：近 3 個遊戲日的記錄數＋近 3 天平均步數＋目前的債
  const recentDays = [today, R.addDays(today, -1), R.addDays(today, -2)];
  const recentMeals =
    others.filter((m) => recentDays.includes(R.gameDay(m.eaten_at))).length +
    (recentDays.includes(mealDay) ? 1 : 0);
  const stepDays = [0, 1, 2].map((d) => R.taipeiDate(now.getTime() - d * DAY));
  const { data: steps } = await db
    .from('activity_daily')
    .select('steps')
    .eq('user_id', uid)
    .in('day', stepDays)
    .returns<{ steps: number }[]>();
  const avgSteps = steps?.length ? steps.reduce((sum, s) => sum + s.steps, 0) / steps.length : 0;
  const profile = await getProfile(db, uid);
  const daysSinceJoin = Math.floor((now.getTime() - Date.parse(profile.created_at)) / DAY) + 1;

  const gamePatch: Record<string, unknown> = {
    debt_points: o.debtAfter,
    puff_level: o.puffLevel,
    health_score: R.healthScore({
      days: R.clamp(daysSinceJoin, 1, 3),
      meals: recentMeals,
      avgSteps,
      debt: o.debtAfter,
    }),
    updated_at: now.toISOString(),
  };
  if (o.streak > 0) gamePatch.streak_days = o.streak;
  const { data: gameState, error: gameError } = await db
    .from('game_state')
    .update(gamePatch)
    .eq('user_id', uid)
    .select('debt_points, puff_level, health_score, streak_days, updated_at')
    .single<GameRow>();
  if (gameError) throw gameError;

  const levels = await addExp(db, uid, [
    { amount: o.exp, reason: 'meal_logged', ref: meal.id },
    { amount: o.streakExp, reason: 'streak', ref: meal.id },
  ]);
  return {
    meal: updated,
    debtDelta: o.debtDelta,
    gameState,
    expGained: o.exp + o.streakExp,
    level: levels.level,
    leveledUp: levels.leveledUp,
  };
}

// ---------------------------------------------------------------------------
// 模式
// ---------------------------------------------------------------------------
async function analyze(db: SupabaseClient, uid: string, meal: MealRow) {
  // 已經分析過（離線重送、重複點）→ 不重複加債與 EXP；failed 可以再試一次
  if (meal.status === 'ready' || meal.status === 'manual') return unchanged(db, uid, meal);
  if (!meal.photo_path) throw new HttpError(400, 'bad_request');

  const limit = Number(Deno.env.get('ANALYZE_DAILY_LIMIT') ?? R.ANALYZE_DAILY_LIMIT);
  const { count, error: countError } = await db
    .from('meals')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', uid)
    .in('status', ['ready', 'failed'])
    .gte('created_at', gameDayStart(R.gameDay(new Date())));
  if (countError) throw countError;
  if ((count ?? 0) >= limit) throw new HttpError(429, 'daily_limit');

  const { data: photo, error: photoError } = await db.storage
    .from('meal-photos')
    .download(meal.photo_path);
  if (photoError || !photo) throw new HttpError(400, 'bad_request');

  const markFailed = async () => {
    const { data } = await db
      .from('meals')
      .update({ status: 'failed' })
      .eq('id', meal.id)
      .select(MEAL_COLUMNS)
      .single<MealRow>();
    return data ?? { ...meal, status: 'failed' as const };
  };

  let raw: unknown;
  try {
    raw = await visionProvider().analyzeMeal(
      new Uint8Array(await photo.arrayBuffer()),
      photo.type || 'image/jpeg',
      { slot: meal.slot, localTime: taipeiTime(meal.eaten_at) },
    );
  } catch (e) {
    console.error('vision provider error', e instanceof Error ? e.message : e);
    await markFailed();
    throw new HttpError(502, 'provider');
  }

  const analysis = R.sanitizeMealAnalysis(raw);
  if (!analysis || !analysis.isFood) return unchanged(db, uid, await markFailed());

  return settle(
    db,
    uid,
    meal,
    analysis.items,
    {
      status: 'ready',
      brand: analysis.brand,
      suggestion: analysis.suggestion,
      impact: analysis.impact,
    },
    'meal',
  );
}

async function recompute(db: SupabaseClient, uid: string, meal: MealRow, rawItems: unknown) {
  if (!Array.isArray(rawItems)) throw new HttpError(400, 'bad_request');
  const items = rawItems
    .map((i: unknown) => R.sanitizeMealItem(i))
    .filter((i): i is R.MealItem => i !== null)
    .slice(0, R.MAX_MEAL_ITEMS);
  if (items.length === 0) throw new HttpError(400, 'bad_request');

  const manual = meal.status !== 'ready';
  const tags = R.mealTags(items, meal.slot);
  return settle(
    db,
    uid,
    meal,
    items,
    manual
      ? // 手動輸入沒有 AI：建議用規則給一句，不顯示影響卡
        { status: 'manual', user_edited: true, suggestion: R.ruleSuggestion(tags), impact: null }
      : { user_edited: true },
    meal.status === 'ready' || meal.status === 'manual' ? 'meal_edit' : 'meal',
  );
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const auth = req.headers.get('Authorization');
  if (!auth) return json({ error: 'unauthorized' }, 401);
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();
  if (authError || !user) return json({ error: 'unauthorized' }, 401);

  const db = createClient(url, service, { auth: { persistSession: false } });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'bad_request' }, 400);
  }

  try {
    const meal = await getMeal(db, user.id, body.mealId);
    if (body.mode === 'analyze') return json(await analyze(db, user.id, meal));
    if (body.mode === 'recompute') return json(await recompute(db, user.id, meal, body.items));
    return json({ error: 'bad_request' }, 400);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code }, e.status);
    console.error('analyze-meal error', e);
    return json({ error: 'server' }, 500);
  }
});
