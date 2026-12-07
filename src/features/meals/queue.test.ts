/**
 * F02：離線佇列建立餐點之後，紀錄頁（['meals','range']）要馬上重抓，不能等 AI 分析成功。
 * 重現：午餐建立成功、但分析失敗（離線、伺服器錯誤、辨識服務沒回應）→ 紀錄頁還是只有早餐。
 */
import type { Meal, MealResult } from '@/domain/types';

import { MealError } from '@/data/repos/errors';

const mockCreate = jest.fn<Promise<Meal>, [{ id: string }]>();
const mockAnalyze = jest.fn<Promise<MealResult>, [string]>();
const mockRecompute = jest.fn<Promise<MealResult>, [string, unknown]>();

jest.mock('@/data/repos', () => ({
  repos: {
    mode: 'demo',
    meals: {
      create: (input: { id: string }) => mockCreate(input),
      analyze: (id: string) => mockAnalyze(id),
      recompute: (id: string, items: unknown) => mockRecompute(id, items),
    },
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
jest.mock('@/lib/photo', () => ({
  compressPhoto: jest.fn(),
  persistPhoto: jest.fn(),
  removePhoto: jest.fn(),
}));

// eslint-disable-next-line import/first
import { queryClient } from '@/lib/queryClient';
// eslint-disable-next-line import/first
import { useMealQueue } from '@/stores/mealQueue';

// eslint-disable-next-line import/first
import { dropQueuedPhoto, processMealQueue } from './hooks';
// eslint-disable-next-line import/first
import { mealIssueOf } from './issue';

const meal = (id: string, over: Partial<Meal> = {}): Meal => ({
  id,
  slot: 'lunch',
  eatenAt: '2026-12-06T04:30:00.000Z',
  photoPath: `u/${id}.jpg`,
  note: null,
  status: 'analyzing',
  brand: null,
  items: [],
  kcal: null,
  proteinG: null,
  fatG: null,
  carbsG: null,
  tags: [],
  suggestion: null,
  impact: null,
  spriteReaction: null,
  debtPoints: 0,
  userEdited: false,
  createdAt: '2026-12-06T04:30:00.000Z',
  ...over,
});

const queueLunch = (id: string) =>
  useMealQueue.getState().add({
    id,
    slot: 'lunch',
    eatenAt: '2026-12-06T04:30:00.000Z',
    photoUri: 'file:///lunch.jpg',
    note: null,
  });

const rangeInvalidated = (spy: jest.SpyInstance) =>
  spy.mock.calls.some(
    ([filters]) =>
      JSON.stringify((filters as { queryKey?: unknown }).queryKey) === '["meals","range"]',
  );

describe('meal queue keeps the log list in sync (F02)', () => {
  let spy: jest.SpyInstance;

  beforeEach(() => {
    useMealQueue.setState({ items: [] });
    mockCreate.mockReset();
    mockAnalyze.mockReset();
    mockRecompute.mockReset();
    spy = jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
  });

  afterEach(() => spy.mockRestore());

  it('refreshes the list as soon as the meal is created, even when analysis is offline', async () => {
    mockCreate.mockImplementation(async ({ id }) => meal(id));
    mockAnalyze.mockRejectedValue(new TypeError('Network request failed'));
    queueLunch('lunch-offline');

    await processMealQueue();

    expect(rangeInvalidated(spy)).toBe(true);
    // 已建立、等分析：留在佇列，下次只重試分析（不重新上傳）
    expect(useMealQueue.getState().items[0]).toMatchObject({
      id: 'lunch-offline',
      stage: 'analyze',
    });
  });

  it('refreshes the list when the vision service fails (the meal stays in the list)', async () => {
    mockCreate.mockImplementation(async ({ id }) => meal(id));
    mockAnalyze.mockRejectedValue(new MealError('provider'));
    queueLunch('lunch-provider');

    await processMealQueue();

    expect(rangeInvalidated(spy)).toBe(true);
    expect(useMealQueue.getState().items).toHaveLength(0);
  });

  it('upload failure keeps the photo queued for the next try', async () => {
    mockCreate.mockRejectedValue(new Error('storage upload failed'));
    queueLunch('lunch-upload');

    await processMealQueue();

    const item = useMealQueue.getState().items[0];
    expect(item).toMatchObject({ id: 'lunch-upload', stage: 'create', attempts: 1 });
  });
});

const RICE = {
  name: '白飯',
  portion: '1 碗',
  kcal: 280,
  protein_g: 5,
  fat_g: 1,
  carbs_g: 62,
  flags: [],
  confidence: 1,
  scale: 1,
};

const result = (m: Meal): MealResult => ({
  meal: m,
  debtDelta: 0,
  gameState: {
    debtPoints: 0,
    puffLevel: 0,
    healthScore: 70,
    streakDays: 0,
    updatedAt: m.createdAt,
  } as unknown as MealResult['gameState'],
  expGained: 0,
  level: 1,
  leveledUp: false,
});

describe('manual fallback through the queue (F04)', () => {
  let spy: jest.SpyInstance;

  beforeEach(() => {
    useMealQueue.setState({ items: [] });
    mockCreate.mockReset();
    mockAnalyze.mockReset();
    mockRecompute.mockReset();
    spy = jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
  });

  afterEach(() => spy.mockRestore());

  it('upload failure → says so; manual items picked offline are saved once online, no analysis', async () => {
    mockCreate.mockRejectedValueOnce(new TypeError('Network request failed'));
    queueLunch('lunch-manual');
    await processMealQueue();
    expect(mealIssueOf(null, useMealQueue.getState().items[0])).toBe('upload');

    // 離線時手動選了白飯：記在佇列
    useMealQueue.getState().update('lunch-manual', { manualItems: [RICE] });

    // 連上了：建立（照片照樣上傳）→ 用手動品項重算，不呼叫分析
    mockCreate.mockImplementation(async ({ id }) => meal(id));
    mockRecompute.mockImplementation(async (id) =>
      result(meal(id, { status: 'manual', items: [RICE], kcal: 280 })),
    );
    await processMealQueue();

    expect(mockAnalyze).not.toHaveBeenCalled();
    expect(mockRecompute).toHaveBeenCalledWith('lunch-manual', [RICE]);
    expect(useMealQueue.getState().items).toHaveLength(0);
  });

  it('created but analysis offline → connection issue, and the next run only analyzes', async () => {
    mockCreate.mockImplementation(async ({ id }) => meal(id));
    mockAnalyze.mockRejectedValueOnce(new TypeError('Network request failed'));
    queueLunch('lunch-conn');
    await processMealQueue();
    expect(mealIssueOf(meal('lunch-conn'), useMealQueue.getState().items[0])).toBe('connection');

    mockAnalyze.mockImplementation(async (id) => result(meal(id, { status: 'failed' })));
    await processMealQueue();
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(useMealQueue.getState().items).toHaveLength(0);
  });

  it('a photo that never uploads can be dropped and logged by hand', async () => {
    mockCreate.mockRejectedValue(new Error('storage: row-level security'));
    queueLunch('lunch-drop');
    await processMealQueue();

    mockCreate.mockReset();
    mockCreate.mockImplementation(async ({ id }) => meal(id, { photoPath: null }));
    await dropQueuedPhoto('lunch-drop');
    await processMealQueue();

    expect(mockCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'lunch-drop', photoUri: null }),
    );
    expect(mockAnalyze).not.toHaveBeenCalled();
    expect(useMealQueue.getState().items).toHaveLength(0);
  });
});
