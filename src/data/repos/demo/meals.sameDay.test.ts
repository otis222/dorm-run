/**
 * F02：同一天記多餐（早餐拍照、午餐從相簿補拍、晚餐拍照）三筆都要留下，修改一筆不影響其他。
 * 也重現 Demo 本機資料「同一個時間點兩個寫入互蓋」：餐點剛建立就被別的寫入（例：讀遊戲狀態時
 * 順便結算雙人任務）用舊資料蓋掉 → 分析時找不到這一餐 → 佇列把它丟掉。
 */
import { dayRange, slotTimeOn } from '@/domain/calendar';
import { taipeiDate } from '@/domain/rules';
import { DEFAULT_AVATAR, type BodyInput } from '@/domain/types';

import { createDemoRepos } from './index';
import { loadDemoState, updateDemoState } from './store';

const YEAR = new Date().getFullYear();
const BODY: BodyInput = {
  heightCm: 170,
  sex: 'male',
  birthYear: YEAR - 20,
  activityLevel: 'light',
  goalMode: 'maintain',
  targetWeightKg: null,
};

/** 固定在「昨天」（台北），三餐都已經過去，不受現在幾點影響 */
const NOW = Date.now();
const DAY = taipeiDate(NOW - 86_400_000);
const at = (hhmm: string) => new Date(`${DAY}T${hhmm}:00+08:00`).toISOString();

describe('demo meals: several meals on the same day (F02)', () => {
  const repos = createDemoRepos();

  beforeEach(async () => {
    await repos.dev?.reset();
    await repos.auth.signIn({ email: 'a@b.c', password: 'x' });
    await repos.profile.upsertMe({ handle: 'tester', displayName: '測試', avatar: DEFAULT_AVATAR });
    await repos.body.saveBody(BODY);
    await repos.body.logWeight(65);
  });

  it('breakfast, album lunch and dinner on one day are three separate meals', async () => {
    const breakfast = await repos.meals.create({
      id: 'f02-breakfast',
      slot: 'breakfast',
      eatenAt: at('08:10'),
      photoUri: 'sample:salad',
    });
    await repos.meals.analyze(breakfast.id);

    // 午餐從相簿補拍、照片沒有拍攝時間 → 用那一天的午餐代表時間
    const lunch = await repos.meals.create({
      id: 'f02-lunch',
      slot: 'lunch',
      eatenAt: slotTimeOn(DAY, 'lunch', NOW),
      photoUri: 'sample:bento',
    });
    await repos.meals.analyze(lunch.id);

    const dinner = await repos.meals.create({
      id: 'f02-dinner',
      slot: 'dinner',
      eatenAt: at('18:45'),
      photoUri: 'sample:chicken',
    });
    await repos.meals.analyze(dinner.id);

    const { from, to } = dayRange(DAY);
    const list = await repos.meals.listRange(from, to);
    expect(list.map((m) => m.slot)).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(new Set(list.map((m) => m.id)).size).toBe(3);
    expect(list.every((m) => m.status === 'ready')).toBe(true);

    // 每一筆都能單獨打開
    for (const m of list) expect((await repos.meals.get(m.id))?.id).toBe(m.id);

    // 改午餐的品項，早餐和晚餐不變
    const before = await repos.meals.listRange(from, to);
    await repos.meals.recompute(lunch.id, [
      {
        name: '白飯',
        portion: '1 碗',
        kcal: 280,
        protein_g: 5,
        fat_g: 1,
        carbs_g: 62,
        flags: [],
        confidence: 1,
        scale: 1,
      },
    ]);
    const after = await repos.meals.listRange(from, to);
    expect(after).toHaveLength(3);
    expect(after.find((m) => m.id === lunch.id)?.kcal).toBe(280);
    for (const id of [breakfast.id, dinner.id]) {
      expect(after.find((m) => m.id === id)).toEqual(before.find((m) => m.id === id));
    }
  });

  it('creating the same meal twice (offline resend) does not duplicate it', async () => {
    const input = {
      id: 'f02-resend',
      slot: 'lunch' as const,
      eatenAt: at('12:30'),
      photoUri: 'sample:bento',
    };
    await repos.meals.create(input);
    await repos.meals.create(input);
    const { from, to } = dayRange(DAY);
    expect((await repos.meals.listRange(from, to)).filter((m) => m.id === input.id)).toHaveLength(
      1,
    );
  });

  it('a meal created in the same tick as another local write is not lost', async () => {
    await loadDemoState();
    // 同一個時間點：建立午餐＋讀遊戲狀態（Demo 讀的時候會順便結算雙人任務並存回本機）
    const created = repos.meals.create({
      id: 'f02-race',
      slot: 'lunch',
      eatenAt: at('12:30'),
      photoUri: 'sample:bento',
    });
    const other = updateDemoState((s) => ({ ...s, lastScheduleAt: NOW }));
    await Promise.all([created, other]);

    expect(await repos.meals.get('f02-race')).not.toBeNull();
    expect((await loadDemoState()).lastScheduleAt).toBe(NOW);
    await expect(repos.meals.analyze('f02-race')).resolves.toMatchObject({
      meal: { id: 'f02-race', status: 'ready' },
    });
  });

  it('writes that start before the saved data is loaded (cold start) all survive', async () => {
    // 剛開 App：記憶體還沒載入本機存檔，兩個寫入同時開始
    let fresh!: typeof import('./store');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fresh = require('./store') as typeof import('./store');
    });
    await Promise.all([
      fresh.updateDemoState((s) => ({ ...s, stepClaims: [...s.stepClaims, DAY] })),
      fresh.updateDemoState((s) => ({ ...s, lastScheduleAt: NOW })),
    ]);
    const s = await fresh.loadDemoState();
    expect(s.stepClaims).toContain(DAY);
    expect(s.lastScheduleAt).toBe(NOW);
  });
});
