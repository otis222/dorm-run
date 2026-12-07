import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  ActivityDay,
  BodyProfile,
  CheerKind,
  GameState,
  Meal,
  Presence,
  Profile,
  Session,
  Task,
  TaskKind,
  TaskTarget,
  WeightLog,
} from '@/domain/types';

import {
  initialDemoComments,
  initialDemoEvents,
  initialDemoPosts,
  initialDemoReactions,
  initialDemoSocial,
  type DemoComment,
  type DemoEventSeed,
  type DemoPostSeed,
  type DemoReaction,
} from './seed';

/** Demo 的餐點：多記一個假 AI 樣本（拍照時選的，或開發工具設定的） */
export type DemoMeal = Meal & { sample: string | null };

/** 已處理過 meal_logged EXP 的餐（exp＝當時給了幾點；0＝當天已滿 5 次） */
export type DemoMealReward = { mealId: string; day: string; exp: number };

/** Demo 的好友關係（本人視角）。createdAt／since 是 ISO 時間 */
export type DemoSocial = {
  friends: { userId: string; isClose: boolean; since: string }[];
  /** 別人送給我的邀請 */
  requestsIn: { userId: string; createdAt: string }[];
  /** 我送出的邀請（DEMO_AUTO_ACCEPT_MS 之後對方自動接受） */
  requestsOut: { userId: string; createdAt: string }[];
  blocked: { userId: string; createdAt: string }[];
};

/** Demo 模式的本機資料（記憶體＋AsyncStorage）。 */
export type DemoState = {
  session: Session | null;
  me: Profile | null;
  body: BodyProfile | null;
  weights: WeightLog[];
  game: GameState | null;
  /** M2：還債任務（含已結束的，最多留 50 筆） */
  tasks: Task[];
  /** M2：每日步數（台北日曆日） */
  activity: ActivityDay[];
  /** M2：已領過「單日 ≥ 6,000 步」EXP 的日子 */
  stepClaims: string[];
  /** M2：上次補跑排程（04:00 減半、任務到期）的時間 */
  lastScheduleAt: number | null;
  /** M3：餐點（新到舊，最多留 200 筆） */
  meals: DemoMeal[];
  /** M3：meal_logged EXP 紀錄（每遊戲日最多 5 次） */
  mealRewards: DemoMealReward[];
  /** M4：好友、邀請、封鎖 */
  social: DemoSocial;
  /** M4：動態（我的＋示範好友的，新舊不拘） */
  posts: DemoPost[];
  /** M4：反應、留言 */
  reactions: DemoReaction[];
  comments: DemoComment[];
  /** M4：已經模擬過的好友回應（postId:序號；刪掉留言後不會再冒出來） */
  responded: string[];
  /** M4：一起動的邀請（我送出的、別人送來的） */
  invites: DemoInvite[];
  /** M4：雙人任務（我的那一份 ↔ 夥伴）；夥伴那一份 Demo 不存，只記他什麼時候完成 */
  duos: DemoDuo[];
  /** M5：我正在分享的位置（已模糊；過期就當作沒有） */
  presence: Presence | null;
  /** M5：揪團活動（示範活動＋我建立的） */
  events: DemoEvent[];
  /** F3：我送給示範好友的加油 */
  cheersSent: { taskId: string; kind: CheerKind; at: string }[];
};

export type DemoEvent = DemoEventSeed;

export type DemoInvite = {
  id: string;
  fromId: string;
  toId: string;
  /** 我送出的：我的任務 id；別人送來的：null（任務內容在 task） */
  taskId: string | null;
  task: {
    kind: TaskKind;
    title: string;
    target: TaskTarget;
    repayPoints: number;
    deadlineAt: string | null;
  } | null;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  createdAt: string;
};

export type DemoDuo = {
  /** 我的那一份任務 */
  taskId: string;
  partnerId: string;
  /** 夥伴完整完成的時間（模擬：一起之後 DEMO_PARTNER_FINISH_MS） */
  partnerDoneAt: string;
  /** 雙人加成已經算過（我後完成＝結算時算；我先完成＝夥伴完成時補發） */
  settled: boolean;
};

export type DemoPost = DemoPostSeed;

const STORAGE_KEY = 'dorm-run/demo/v1';

export const emptyDemoState = (): DemoState => ({
  session: null,
  me: null,
  body: null,
  weights: [],
  game: null,
  tasks: [],
  activity: [],
  stepClaims: [],
  lastScheduleAt: null,
  meals: [],
  mealRewards: [],
  social: initialDemoSocial(),
  posts: initialDemoPosts(),
  reactions: initialDemoReactions(),
  comments: initialDemoComments(),
  responded: [],
  invites: [],
  duos: [],
  presence: null,
  events: initialDemoEvents(),
  cheersSent: [],
});

let state: DemoState | null = null;
/** 正在從 AsyncStorage 載入：同時好幾個人要讀就共用這一次（F02：各自載入的話，後載完的會蓋掉先寫進去的） */
let loading: Promise<DemoState> | null = null;
/** 存檔排隊：一次存一個，每次都存「當下最新」的資料（順序亂掉也不會存回舊的） */
let saving: Promise<void> = Promise.resolve();

async function readStored(): Promise<DemoState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw
      ? { ...emptyDemoState(), ...(JSON.parse(raw) as Partial<DemoState>) }
      : emptyDemoState();
  } catch {
    return emptyDemoState();
  }
}

export function loadDemoState(): Promise<DemoState> {
  if (state) return Promise.resolve(state);
  loading ??= readStored().then((stored) => {
    loading = null;
    // 載入期間被 reset 或寫過 → 保留記憶體裡比較新的
    const current = state ?? stored;
    state = current;
    return current;
  });
  return loading;
}

function save(write: () => Promise<void>): Promise<void> {
  saving = saving.catch(() => undefined).then(write);
  return saving;
}

/**
 * 改本機資料。F02：一定要拿「改的這一刻」最新的資料來改——以前是拿呼叫當下的那一份，
 * 兩個寫入同時開始（例：剛建立午餐＋讀遊戲狀態時順便結算雙人任務）後寫的會把先寫的蓋掉，
 * 午餐就不見了。載入完之後到寫回之間是同步的，中間不會有別的寫入插進來。
 */
export async function updateDemoState(mutate: (draft: DemoState) => DemoState): Promise<DemoState> {
  const loaded = await loadDemoState();
  const next = mutate(state ?? loaded);
  state = next;
  await save(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state ?? next)));
  return next;
}

export async function resetDemoState(): Promise<void> {
  state = emptyDemoState();
  await save(() => AsyncStorage.removeItem(STORAGE_KEY));
}

/** 改本機資料並帶回一個結果（同一個「交易」裡算完） */
export async function mutateDemo<T>(
  fn: (s: DemoState) => { state: DemoState; value: T },
): Promise<T> {
  let value!: T;
  await updateDemoState((s) => {
    const r = fn(s);
    value = r.value;
    return r.state;
  });
  return value;
}
