/**
 * Repo 介面：畫面只透過 features/*\/hooks.ts 使用，不直接呼叫 supabase。
 * Supabase 與 Demo 兩套實作必須符合同一介面（docs/02 §6）。
 *
 * M0 先定義開場與進入判斷需要的 auth／profile／body／game；
 * meals、social、events、presence、activity 在各自的里程碑（M2–M5）加入。
 */
import type {
  BodyInput,
  BodyProfile,
  GameState,
  Profile,
  ProfileInput,
  Session,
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

export interface GameRepo {
  /** 遊戲狀態由伺服器寫入；App 只讀 */
  getState(): Promise<GameState | null>;
}

/** 只有 Demo 模式有：重置假資料 */
export interface DevRepo {
  reset(): Promise<void>;
}

export interface Repos {
  mode: 'demo' | 'supabase';
  auth: AuthRepo;
  profile: ProfileRepo;
  body: BodyRepo;
  game: GameRepo;
  dev?: DevRepo;
}
