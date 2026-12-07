import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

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
import {
  cancelWeighReminder,
  reminderPermission,
  requestReminderPermission,
  scheduleWeighReminder,
  type ReminderStatus,
} from '@/lib/notifications';
import { qk } from '@/lib/queryClient';
import { useReminderSettings } from '@/stores/reminders';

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

/**
 * S21 編輯身體資料（身高／模式／目標；不新增體重紀錄）。
 * 改身高可能讓人進入能量模式 → 伺服器（0014）會清債，所以遊戲狀態也一起重抓。
 */
export function useUpdateBody() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: BodyInput) => repos.body.saveBody(body),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: qk.me }),
        client.invalidateQueries({ queryKey: qk.gameState }),
      ]),
  });
}

/** 等 AsyncStorage 讀完再動通知，免得用預設值先排、再被使用者的「關」取消 */
function useRemindersHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useReminderSettings.persist.hasHydrated());
  useEffect(() => useReminderSettings.persist.onFinishHydration(() => setHydrated(true)), []);
  return hydrated;
}

/**
 * 每週量體重提醒的排程（放在 tab layout，開 App 就會同步）：開著就排每週日 09:00、關掉就取消。
 * 回到前景時再同步一次（使用者可能剛去系統設定打開通知權限）。不在這裡跳權限要求。
 */
export function useWeighReminderSync() {
  const enabled = useReminderSettings((s) => s.weighWeekly);
  const hydrated = useRemindersHydrated();
  useEffect(() => {
    if (!hydrated) return;
    const sync = () => void (enabled ? scheduleWeighReminder() : cancelWeighReminder());
    sync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => sub.remove();
  }, [enabled, hydrated]);
}

/**
 * S21 開關用：目前設定＋通知權限狀態。只有使用者自己把開關打開時才可能跳一次權限要求
 * （系統不准再問就不問），被拒時畫面顯示「通知權限沒開」。
 */
export function useWeighReminder(): {
  enabled: boolean;
  status: ReminderStatus | null;
  setEnabled: (v: boolean) => void;
} {
  const { weighWeekly, setWeighWeekly } = useReminderSettings();
  const [status, setStatus] = useState<ReminderStatus | null>(null);

  const refresh = useCallback(() => {
    void reminderPermission().then((p) => setStatus(p.status));
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const setEnabled = useCallback(
    (v: boolean) => {
      setWeighWeekly(v);
      if (!v) return;
      void requestReminderPermission().then(async (s) => {
        // 剛拿到權限：sync 在權限視窗前就跑過了，這裡直接補排一次
        setStatus(s === 'granted' ? await scheduleWeighReminder() : s);
      });
    },
    [setWeighWeekly],
  );

  return { enabled: weighWeekly, status, setEnabled };
}
