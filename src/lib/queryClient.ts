import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

/** Query key 慣例（docs/02 §6） */
export const qk = {
  session: ['session'] as const,
  me: ['me'] as const,
  profile: ['me', 'profile'] as const,
  body: ['me', 'body'] as const,
  latestWeight: ['me', 'weight'] as const,
  gameState: ['game', 'state'] as const,
  activeTasks: ['tasks', 'active'] as const,
  todayTasks: ['tasks', 'today'] as const,
  task: (id: string) => ['tasks', 'detail', id] as const,
  todaySteps: (day: string) => ['activity', 'today', day] as const,
  stepsRange: (from: string, to: string) => ['activity', 'range', from, to] as const,
  meals: ['meals'] as const,
  meal: (id: string) => ['meals', 'detail', id] as const,
  mealPhoto: (id: string) => ['meals', 'photo', id] as const,
  mealsRange: (from: string, to: string) => ['meals', 'range', from, to] as const,
  // M4：社交（寫入後整組 ['social'] 重抓）
  social: ['social'] as const,
  friends: ['social', 'friends'] as const,
  friendRequests: ['social', 'requests'] as const,
  sentRequests: ['social', 'sent'] as const,
  blocked: ['social', 'blocked'] as const,
  feed: ['social', 'feed'] as const,
  mealShare: (mealId: string) => ['social', 'mealShare', mealId] as const,
  postPhoto: (postId: string) => ['social', 'photo', postId] as const,
  comments: (postId: string) => ['social', 'comments', postId] as const,
  invites: ['social', 'invites'] as const,
  inbox: ['social', 'inbox'] as const,
  board: (kind: string) => ['social', 'board', kind] as const,
  // M5：雷達
  myPresence: ['presence', 'me'] as const,
  // M5：揪團
  events: ['events'] as const,
  event: (id: string) => ['events', 'detail', id] as const,
  friendPresence: ['presence', 'friends'] as const,
  // F3：圍觀＋加油
  watching: ['cheers', 'watching'] as const,
  watch: (taskId: string) => ['cheers', 'watch', taskId] as const,
  audience: (taskId: string) => ['cheers', 'audience', taskId] as const,
};
