import { useQuery } from '@tanstack/react-query';

import { repos } from '@/data/repos';
import { qk } from '@/lib/queryClient';

export function useGameState() {
  return useQuery({ queryKey: qk.gameState, queryFn: () => repos.game.getState() });
}

export function useMyProfile() {
  return useQuery({ queryKey: qk.profile, queryFn: () => repos.profile.getMe() });
}
