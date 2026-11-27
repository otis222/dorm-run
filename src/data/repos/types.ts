/**
 * Repo 介面：畫面只透過 features/*\/hooks.ts 使用，不直接呼叫 supabase。
 * Supabase 與 Demo 兩套實作必須符合同一介面（docs/02 §6）。
 *
 * M0：auth／profile／body／game；M2：game（任務）＋activity；
 * meals、social、events、presence 在各自的里程碑（M3–M5）加入。
 */
import type {
  ActivityDay,
  ActivitySource,
  BodyInput,
  BodyProfile,
  DeadlineHours,
  GameState,
  Profile,
  ProfileInput,
  Session,
  Task,
  TaskKind,
  TaskProgress,
  TaskResult,
  WeightLog,
} from '@/domain/types';

export type Credentials = { email: string; password: string };

export interface AuthRepo {
  getSession(): Promise<Session | null>;
  /** 訂閱登入狀態變化；回傳取消訂閱函式 */
  onChange(listener: (session: Session | null) => void): () => void;
  signUp(credentials: Credentials): Promise<Session>;
  signIn(credentials: Credentials): Promise<Session>;
  signOut(): Promise<void>;
}

export interface ProfileRepo {
  getMe(): Promise<Profile | null>;
  /** 建立或更新自己的 profile（只寫 App 允許的欄位） */
  upsertMe(input: ProfileInput): Promise<Profile>;
  isHandleAvailable(handle: string): Promise<boolean>;
}

export interface BodyRepo {
  getBody(): Promise<BodyProfile | null>;
  saveBody(input: BodyInput): Promise<BodyProfile>;
  logWeight(weightKg: number): Promise<WeightLog>;
  latestWeight(): Promise<WeightLog | null>;
}

export type AcceptTasksInput = {
  /** 要接的任務種類（目標由伺服器依目前的債重新計算，不信任 App） */
  kinds: TaskKind[];
  deadlineHours: DeadlineHours;
  mealId?: string;
};

/**
 * 遊戲寫入一律走伺服器（Edge Function `game`）；App 只送「意圖」（docs/02 §10）。
 */
export interface GameRepo {
  getState(): Promise<GameState | null>;
  /** 進行中的任務（accepted 且還沒到期） */
  listActiveTasks(): Promise<Task[]>;
  getTask(id: string): Promise<Task | null>;
  acceptTasks(input: AcceptTasksInput): Promise<Task[]>;
  /** 只能延後一次：+12 小時 */
  postponeTask(taskId: string): Promise<Task>;
  /** 進度只會變多（伺服器拒絕倒退） */
  reportProgress(taskId: string, progress: TaskProgress): Promise<Task>;
  /** partial＝「先還這些」：依目前進度換算點數（無條件捨去）並結束任務 */
  completeTask(taskId: string, opts?: { partial?: boolean }): Promise<TaskResult>;
  /** 單日 ≥ 6,000 步 +15 EXP（每日一次；回傳這次拿到的 EXP，已領過就是 0） */
  claimDailySteps(day: string): Promise<{ exp: number }>;
}

export interface ActivityRepo {
  upsertDaily(input: { day: string; steps: number; source: ActivitySource }): Promise<void>;
  getRange(fromDay: string, toDay: string): Promise<ActivityDay[]>;
}

/** 只有 Demo 模式有：重置假資料、製造債、補跑排程 */
export interface DevRepo {
  reset(): Promise<void>;
  /** 「製造 4 點債」：跑驗收流程用（Demo 沒有拍照 AI 前的替代） */
  addDebt(points: number): Promise<GameState>;
  /** 補做 App 關著期間的 04:00 減半與任務到期（正式版由 Supabase Cron 做） */
  runSchedules(): Promise<void>;
}

export interface Repos {
  mode: 'demo' | 'supabase';
  auth: AuthRepo;
  profile: ProfileRepo;
  body: BodyRepo;
  game: GameRepo;
  activity: ActivityRepo;
  dev?: DevRepo;
}
