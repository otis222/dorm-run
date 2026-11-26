import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { repos } from '@/data/repos';
import {
  entryRoute,
  onboardingStart,
  suggestHandle,
  type EntryRoute,
  type OnboardingStart,
} from '@/domain/onboarding';
import type { AvatarConfig } from '@/domain/types';
import { qk } from '@/lib/queryClient';
import { useOnboardingStore } from '@/stores/onboarding';

/** 目前登入狀態；訂閱 repos.auth 的變化並同步到 Query 快取 */
export function useSession() {
  const client = useQueryClient();

  useEffect(() => {
    return repos.auth.onChange((session) => {
      client.setQueryData(qk.session, session);
      void client.invalidateQueries({ queryKey: qk.me });
      void client.invalidateQueries({ queryKey: qk.gameState });
    });
  }, [client]);

  return useQuery({ queryKey: qk.session, queryFn: () => repos.auth.getSession() });
}

export function useMyProfileQuery(enabled = true) {
  return useQuery({ queryKey: qk.profile, queryFn: () => repos.profile.getMe(), enabled });
}

/** 進入判斷：auth／onboarding／tabs（PRD §6），以及開場要從哪一頁繼續 */
export function useEntryRoute(): {
  route: EntryRoute | null;
  start: OnboardingStart;
  isLoading: boolean;
  error: Error | null;
} {
  const session = useSession();
  const signedIn = !!session.data;
  const profile = useMyProfileQuery(signedIn);
  const body = useQuery({
    queryKey: qk.body,
    queryFn: () => repos.body.getBody(),
    enabled: signedIn,
  });

  const isLoading = session.isPending || (signedIn && (profile.isPending || body.isPending));
  const error = session.error ?? profile.error ?? body.error ?? null;
  const state = {
    signedIn,
    hasProfile: !!profile.data,
    hasBody: !!body.data,
    hasAvatar: !!profile.data?.avatar,
  };

  if (isLoading || error) return { route: null, start: 'profile', isLoading, error };
  return { route: entryRoute(state), start: onboardingStart(state), isLoading: false, error: null };
}

export type SignInInput = { email: string; password: string };
export type SignUpInput = SignInInput & { nickname: string };

export function useSignIn() {
  return useMutation({
    mutationFn: ({ email, password }: SignInInput) =>
      repos.auth.signIn({ email: email.trim(), password }),
  });
}

/** 找一個沒人用的預設 ID（最多試 5 次） */
async function pickFreeHandle(email: string): Promise<string | null> {
  for (let i = 0; i < 5; i++) {
    const handle = suggestHandle(email);
    if (await repos.profile.isHandleAvailable(handle)) return handle;
  }
  return null;
}

/**
 * 註冊 → 立刻建立 profile（暱稱＋預設 ID）。
 * profile 沒建成功也不擋：進入判斷會帶使用者到補建頁（暱稱已預填）。
 */
export function useSignUp() {
  const client = useQueryClient();
  const { setPendingNickname, setCreatingProfile } = useOnboardingStore.getState();

  return useMutation({
    mutationFn: async ({ nickname, email, password }: SignUpInput) => {
      setPendingNickname(nickname.trim());
      setCreatingProfile(true);
      try {
        await repos.auth.signUp({ email: email.trim(), password });
        const handle = await pickFreeHandle(email.trim());
        if (handle) {
          await repos.profile.upsertMe({ handle, displayName: nickname.trim() }).catch(() => null);
        }
      } finally {
        setCreatingProfile(false);
        await client.invalidateQueries({ queryKey: qk.me });
      }
    },
  });
}

/** 補建 profile（S01 註冊時沒建成功、或舊帳號） */
export function useCreateProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ nickname, handle }: { nickname: string; handle: string }) => {
      if (!(await repos.profile.isHandleAvailable(handle))) return { ok: false as const };
      await repos.profile.upsertMe({ handle, displayName: nickname.trim() });
      return { ok: true as const };
    },
    onSuccess: (r) => {
      if (r.ok) void client.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useSignOut() {
  return useMutation({
    mutationFn: async () => {
      await repos.auth.signOut();
      useOnboardingStore.getState().reset();
    },
  });
}

/** Demo 專用：用示範帳號登入 */
export function useDemoSignIn() {
  return useMutation({
    mutationFn: () => repos.auth.signIn({ email: '', password: '' }),
  });
}

/** Demo 專用：清空本機假資料並回到登入 */
export function useDemoReset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      useOnboardingStore.getState().reset();
      await repos.dev?.reset();
    },
    onSuccess: () => client.resetQueries(),
  });
}

/** S06 完成：把捏好的頭像寫進 profiles.avatar → 進入判斷切到主頁 */
export function useCommitAvatar() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (avatar: AvatarConfig) => {
      const me = await repos.profile.getMe();
      if (!me) throw new Error('profile missing');
      await repos.profile.upsertMe({ handle: me.handle, displayName: me.displayName, avatar });
    },
    onSuccess: async () => {
      useOnboardingStore.getState().reset();
      await client.invalidateQueries({ queryKey: qk.me });
    },
  });
}
