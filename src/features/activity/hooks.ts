import { useQuery, useQueryClient } from '@tanstack/react-query';

import { repos } from '@/data/repos';
import { taipeiDate } from '@/domain/rules';
import type { ActivitySource } from '@/domain/types';
import { getActivityProvider } from '@/lib/activity';
import { qk } from '@/lib/queryClient';
import { startOfTaipeiDay } from '@/lib/time';

const sourceOf = (id: string): ActivitySource => (id === 'demo' ? 'demo' : 'pedometer');

/** 領「單日 ≥ 6,000 步」EXP（伺服器保證每日一次） */
async function claimIfReached(day: string, steps: number) {
  if (steps < 6000) return 0;
  const r = await repos.game.claimDailySteps(day);
  return r.exp;
}

/**
 * 今天（台北日曆日）的步數：
 * - 可以查區間（iOS、Demo）→ 直接問計步器，並寫進 activity_daily
 * - Android Expo Go → 只能用「開始走路」時累計的數字（存在 activity_daily）
 */
export function useTodaySteps() {
  const client = useQueryClient();
  const day = taipeiDate(new Date());
  return useQuery({
    queryKey: qk.todaySteps(day),
    queryFn: async () => {
      const provider = getActivityProvider();
      const stored = (await repos.activity.getRange(day, day))[0]?.steps ?? 0;
      let live: number | null = null;
      if (provider.capabilities.rangeQuery) {
        live = await provider.getSteps(startOfTaipeiDay(), new Date());
        if (live !== null && live > stored) {
          await repos.activity.upsertDaily({ day, steps: live, source: sourceOf(provider.id) });
        }
      }
      const steps = Math.max(stored, live ?? 0);
      if ((await claimIfReached(day, steps)) > 0) {
        void client.invalidateQueries({ queryKey: qk.profile });
      }
      return { day, steps, rangeQuery: provider.capabilities.rangeQuery };
    },
    refetchInterval: 30_000,
  });
}

/** Android 前景計步：把這次走的步數加到今天（同一天只會變多） */
export async function addTodaySteps(delta: number): Promise<void> {
  if (delta <= 0) return;
  const day = taipeiDate(new Date());
  const stored = (await repos.activity.getRange(day, day))[0]?.steps ?? 0;
  await repos.activity.upsertDaily({
    day,
    steps: stored + Math.round(delta),
    source: sourceOf(getActivityProvider().id),
  });
}

/** 一段日子的步數（S15 週摘要）；台北日曆日 YYYY-MM-DD，含頭尾 */
export function useStepsRange(fromDay: string, toDay: string) {
  return useQuery({
    queryKey: qk.stepsRange(fromDay, toDay),
    queryFn: () => repos.activity.getRange(fromDay, toDay),
  });
}
