/**
 * App 與 repos 共用的領域型別（camelCase）。DB 欄位對應見 supabase/migrations/0001_init.sql。
 * 純型別，不可 import React Native。
 */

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
  acc: string | null;
  platform: string;
};

export type RoastLevel = 0 | 1 | 2;

export type Profile = {
  id: UserId;
  handle: string;
  displayName: string;
  avatar: AvatarConfig;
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
export type ProfileInput = Pick<Profile, 'handle' | 'displayName' | 'avatar'> &
  Partial<Pick<Profile, 'roastLevel' | 'sharePuff' | 'joinPuffBoard'>>;

export type Sex = 'male' | 'female' | 'unspecified';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';
export type GoalMode = 'lose' | 'maintain' | 'energy';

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
  acc: null,
  platform: 'platform_basic',
};
