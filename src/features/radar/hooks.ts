import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { repos } from '@/data/repos';
import type { LatLng } from '@/domain/presence';
import type { PresenceStatus } from '@/domain/types';
import { currentPosition, watchPosition } from '@/lib/location';
import { qk } from '@/lib/queryClient';

/** 我正在分享的位置（過期就是 null；每分鐘重抓一次，讓倒數到 0 時開關自己關掉） */
export function useMyPresence() {
  return useQuery({
    queryKey: qk.myPresence,
    queryFn: () => repos.presence.getMine(),
    refetchInterval: 60_000,
  });
}

/** 好友的模糊位置（雷達開著時每分鐘更新） */
export function useFriendPresence() {
  return useQuery({
    queryKey: qk.friendPresence,
    queryFn: () => repos.presence.listFriends(),
    refetchInterval: 60_000,
  });
}

export function useSharePresence() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      lat: number;
      lng: number;
      status: PresenceStatus;
      todaySteps: number | null;
      expiresAt?: string;
    }) => repos.presence.share(input),
    onSuccess: (p) => {
      client.setQueryData(qk.myPresence, p);
      void client.invalidateQueries({ queryKey: qk.friendPresence });
    },
  });
}

export function useStopPresence() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => repos.presence.stop(),
    onSuccess: () => {
      client.setQueryData(qk.myPresence, null);
      void client.invalidateQueries({ queryKey: qk.friendPresence });
    },
  });
}

/**
 * 雷達頁開著、而且有定位權限時：先拿一次目前位置，之後移動超過 200 m 才更新。
 * 離開雷達頁就停止（不做背景定位）。回傳精確位置，只在本機使用。
 */
export function useRadarPosition(granted: boolean): LatLng | null {
  const [pos, setPos] = useState<LatLng | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!granted) return undefined;
      let cancelled = false;
      let sub: { remove(): void } | null = null;
      void currentPosition().then((p) => {
        if (!cancelled && p) setPos(p);
      });
      watchPosition((p) => {
        if (!cancelled) setPos(p);
      })
        .then((s) => {
          if (cancelled) s.remove();
          else sub = s;
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
        sub?.remove();
      };
    }, [granted]),
  );
  return pos;
}
