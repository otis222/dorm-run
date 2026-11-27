/**
 * App 與 repos 共用的領域型別（camelCase）。DB 欄位對應見 supabase/migrations/0001_init.sql。
 * 純型別，不可 import React Native。
 */
import type {
  ActivityLevel,
  GoalMode,
  Settlement,
  Sex,
  TaskKind,
  TaskProgress,
  TaskTarget,
} from './rules';

export type { ActivityLevel, GoalMode, Sex } from './rules';

export type UserId = string;

export type Session = {
  userId: UserId;
  email: string | null;
};

/** profiles.avatar：只存外觀選擇，不存體型與狀態（docs/04 §7.2） */
export type AvatarConfig = {
  v: 1;
  face: string;
  eyes: string;
  brows: string;
  mouth: string;
  hair: string;
  hairColor: string;
  /** 衣服（outfit_1…；每套有 normal／chubby／round 三種體型的圖） */
  outfit: string;
  acc: string | null;
  platform: string;
};

export type RoastLevel = 0 | 1 | 2;

export type Profile = {
  id: UserId;
  handle: string;
  displayName: string;
  /** null＝還沒捏臉（S05 未完成；DB 預設 '{}'） */
  avatar: AvatarConfig | null;
  /** 伺服器寫入 */
  level: number;
  /** 伺服器寫入 */
  exp: number;
  roastLevel: RoastLevel;
  sharePuff: boolean;
  joinPuffBoard: boolean;
  createdAt: string;
};

/** App 可以寫的 profile 欄位（level／exp 只能由伺服器寫） */
export type ProfileInput = Pick<Profile, 'handle' | 'displayName'> &
  Partial<Pick<Profile, 'avatar' | 'roastLevel' | 'sharePuff' | 'joinPuffBoard'>>;

/** 身體資料：只有本人讀得到（RLS） */
export type BodyProfile = {
  userId: UserId;
  heightCm: number;
  sex: Sex;
  birthYear: number | null;
  activityLevel: ActivityLevel;
  goalMode: GoalMode;
  targetWeightKg: number | null;
  updatedAt: string;
};

export type BodyInput = Omit<BodyProfile, 'userId' | 'updatedAt'>;

export type WeightLog = {
  id: string;
  weightKg: number;
  loggedAt: string;
};

/** 伺服器寫入；App 只讀 */
export type GameState = {
  debtPoints: number;
  puffLevel: 0 | 1 | 2 | 3;
  healthScore: number;
  streakDays: number;
  updatedAt: string;
};

export const DEFAULT_AVATAR: AvatarConfig = {
  v: 1,
  face: 'face_1',
  eyes: 'eyes_1',
  brows: 'brows_1',
  mouth: 'mouth_1',
  hair: 'hair_1',
  hairColor: '#6B4A3A',
  outfit: 'outfit_1',
  acc: null,
  platform: 'platform_basic',
};

// ---------------------------------------------------------------------------
// M2：還債任務、每日步數
// ---------------------------------------------------------------------------
export type {
  DeadlineHours,
  Settlement,
  TaskKind,
  TaskOption,
  TaskProgress,
  TaskTarget,
} from './rules';

export type TaskStatus = 'offered' | 'accepted' | 'completed' | 'expired' | 'declined';

/** tasks 表（伺服器寫入；App 只送意圖） */
export type Task = {
  id: string;
  kind: TaskKind;
  title: string;
  target: TaskTarget;
  progress: TaskProgress;
  repayPoints: number;
  status: TaskStatus;
  sourceMealId: string | null;
  partnerId: string | null;
  acceptedAt: string | null;
  deadlineAt: string | null;
  postponed: boolean;
  completedAt: string | null;
};

/** 完成任務的結果（給完成動畫：消風＋EXP 跳字＋升級） */
export type TaskResult = {
  task: Task;
  settlement: Settlement;
  gameState: GameState;
  level: number;
  exp: number;
  leveledUp: boolean;
};

export type ActivitySource = 'healthkit' | 'healthconnect' | 'pedometer' | 'manual' | 'demo';

export type ActivityDay = {
  /** 台北日曆日 YYYY-MM-DD */
  day: string;
  steps: number;
  source: ActivitySource;
};
