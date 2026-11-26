import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { repos } from '@/data/repos';
import { entryRoute, type EntryRoute } from '@/domain/onboarding';
import { DEFAULT_AVATAR } from '@/domain/types';
import { qk } from '@/lib/queryClient';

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

/** 進入判斷：auth／onboarding／tabs（PRD §6） */
export function useEntryRoute(): {
  route: EntryRoute | null;
  isLoading: boolean;
  error: Error | null;
} {
  const session = useSession();
  const signedIn = !!session.data;

  const profile = useQuery({
    queryKey: qk.profile,
    queryFn: () => repos.profile.getMe(),
    enabled: signedIn,
  });
  const body = useQuery({
    queryKey: qk.body,
    queryFn: () => repos.body.getBody(),
    enabled: signedIn,
  });

  const isLoading = session.isPending || (signedIn && (profile.isPending || body.isPending));
  const error = session.error ?? profile.error ?? body.error ?? null;

  if (isLoading || error) return { route: null, isLoading, error };
  return {
    route: entryRoute({ signedIn, hasProfile: !!profile.data, hasBody: !!body.data }),
    isLoading: false,
    error: null,
  };
}

export function useSignOut() {
  return useMutation({ mutationFn: () => repos.auth.signOut() });
}

/** Demo 專用：用假帳號登入 */
export function useDemoSignIn() {
  return useMutation({
    mutationFn: () => repos.auth.signIn({ email: '', password: '' }),
  });
}

/**
 * M0 暫時用：Demo 模式略過開場，直接建立預設角色與身體資料。
 * M1（S01–S06）完成後移除。
 */
export function useDemoSkipOnboarding() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await repos.profile.upsertMe({
        handle: 'demo_me',
        displayName: '我',
        avatar: DEFAULT_AVATAR,
      });
      await repos.body.saveBody({
        heightCm: 160,
        sex: 'unspecified',
        birthYear: null,
        activityLevel: 'light',
        goalMode: 'maintain',
        targetWeightKg: null,
      });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.me }),
  });
}

/** Demo 專用：清空本機假資料並回到登入 */
export function useDemoReset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await repos.dev?.reset();
    },
    onSuccess: () => client.resetQueries(),
  });
}
