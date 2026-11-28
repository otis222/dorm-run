import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { normalizeAvatar } from '@/domain/avatar';
import { HEIGHT_RANGE, WEIGHT_RANGE } from '@/domain/rules';
import type { ActivityLevel, AvatarConfig, Sex } from '@/domain/types';

/** S03 的輸入草稿（S04 按下一步才寫入伺服器） */
export type BodyDraft = {
  heightCm: number;
  weightKg: number;
  sex: Sex;
  birthYear: number | null;
  activityLevel: ActivityLevel;
};

export const DEFAULT_BODY_DRAFT: BodyDraft = {
  heightCm: HEIGHT_RANGE.default,
  weightKg: WEIGHT_RANGE.default,
  sex: 'unspecified',
  birthYear: null,
  activityLevel: 'light',
};

type OnboardingState = {
  /** S01 註冊時填的暱稱；profile 沒建成功時給補建頁預填 */
  pendingNickname: string | null;
  /** 註冊後正在建立 profile（補建頁先顯示載入中） */
  creatingProfile: boolean;
  body: BodyDraft;
  /** S05 草稿；S06 完成才寫入 profiles.avatar（中途關 App 可接著捏） */
  avatarDraft: AvatarConfig | null;
  setPendingNickname: (name: string | null) => void;
  setCreatingProfile: (v: boolean) => void;
  setBody: (patch: Partial<BodyDraft>) => void;
  setAvatarDraft: (config: AvatarConfig | null) => void;
  reset: () => void;
};

/** 開場流程的本機草稿（AsyncStorage 持久化；登出、完成開場時清掉） */
export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      pendingNickname: null,
      creatingProfile: false,
      body: DEFAULT_BODY_DRAFT,
      avatarDraft: null,
      setPendingNickname: (pendingNickname) => set({ pendingNickname }),
      setCreatingProfile: (creatingProfile) => set({ creatingProfile }),
      setBody: (patch) => set((s) => ({ body: { ...s.body, ...patch } })),
      setAvatarDraft: (avatarDraft) => set({ avatarDraft }),
      reset: () =>
        set({
          pendingNickname: null,
          creatingProfile: false,
          body: DEFAULT_BODY_DRAFT,
          avatarDraft: null,
        }),
    }),
    {
      name: 'dorm-run/onboarding/v1',
      storage: createJSONStorage(() => AsyncStorage),
      // v2：角色改成 3D 公仔換裝，舊的捏臉草稿（整套衣服）轉成新格式
      version: 2,
      migrate: (persisted) => {
        const s = (persisted ?? {}) as Partial<OnboardingState>;
        return { ...s, avatarDraft: normalizeAvatar(s.avatarDraft) } as OnboardingState;
      },
      // creatingProfile 只在這次執行有意義，不存
      partialize: ({ pendingNickname, body, avatarDraft }) => ({
        pendingNickname,
        body,
        avatarDraft,
      }),
    },
  ),
);
