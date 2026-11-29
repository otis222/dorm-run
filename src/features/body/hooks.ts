import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { repos } from '@/data/repos';
import {
  age,
  bodyBase,
  bmi,
  dailyBudgetDisplay,
  effectiveGoalMode,
  taipeiYear,
  type BodyBase,
  type GoalMode,
} from '@/domain/rules';
import type { BodyInput } from '@/domain/types';
import { qk } from '@/lib/queryClient';

export function useMyBody() {
  return useQuery({ queryKey: qk.body, queryFn: () => repos.body.getBody() });
}

export function useLatestWeight() {
  return useQuery({ queryKey: qk.latestWeight, queryFn: () => repos.body.latestWeight() });
}

/** 本人的真實體型（只給本人看）；資料還沒齊時用 normal */
export function useMyBodyBase(): BodyBase {
  const body = useMyBody();
  const weight = useLatestWeight();
  if (!body.data || !weight.data) return 'normal';
  return bodyBase(bmi(body.data.heightCm, weight.data.weightKg));
}

/**
 * 每日建議熱量（顯示用，四捨五入到 10）與這個人目前的模式：一律用 rules 計算；
 * 能量模式（BMI < 18.5 或未滿 18）由 rules 判斷，不看畫面上的設定。資料還沒齊 → null。
 */
export function useDailyBudget(): { budget: number; goalMode: GoalMode } | null {
  const body = useMyBody().data;
  const weight = useLatestWeight().data;
  const [year] = useState(() => taipeiYear(Date.now()));
  if (!body || !weight) return null;
  const ageYears = age(body.birthYear, year);
  const goalMode = effectiveGoalMode(body.goalMode, bmi(body.heightCm, weight.weightKg), ageYears);
  return {
    goalMode,
    budget: dailyBudgetDisplay({
      sex: body.sex,
      ageYears,
      heightCm: body.heightCm,
      weightKg: weight.weightKg,
      activityLevel: body.activityLevel,
      goalMode,
    }),
  };
}

/** S21：更新體重（只有本人讀得到）；體型、建議熱量跟著重算 */
export function useLogWeight() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (weightKg: number) => repos.body.logWeight(weightKg),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: qk.me }),
        client.invalidateQueries({ queryKey: qk.gameState }),
      ]),
  });
}

/** S04：寫入身體資料＋第一筆體重（只有本人讀得到） */
export function useSaveBody() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, weightKg }: { body: BodyInput; weightKg: number }) => {
      await repos.body.logWeight(weightKg);
      return repos.body.saveBody(body);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.me }),
  });
}
