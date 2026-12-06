import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Demo 模式的開發工具設定（只有 EXPO_PUBLIC_DEMO_MODE=1 時畫面上才看得到） */
type DevSettings = {
  /** 倒數加速倍率：1＝真實時間；60＝1 分鐘當 1 小時 */
  timeScale: 1 | 60;
  /** Demo 模式也用手機真的計步器（實機測步數用） */
  realPedometer: boolean;
  /** Demo 假 AI：實際拍照時要回傳哪一種樣本（mcd、boba、chicken、buffet、salad、bento、not_food） */
  mealSample: string;
  /** 背景日夜：auto＝依台北時間；day／night＝強制（白天也能測宵夜夜色） */
  themeOverride: 'auto' | 'day' | 'night';
  setTimeScale: (v: 1 | 60) => void;
  setRealPedometer: (v: boolean) => void;
  setMealSample: (v: string) => void;
  setThemeOverride: (v: 'auto' | 'day' | 'night') => void;
};

export const useDevSettings = create<DevSettings>()(
  persist(
    (set) => ({
      timeScale: 1,
      realPedometer: false,
      mealSample: 'bento',
      themeOverride: 'auto',
      setTimeScale: (timeScale) => set({ timeScale }),
      setRealPedometer: (realPedometer) => set({ realPedometer }),
      setMealSample: (mealSample) => set({ mealSample }),
      setThemeOverride: (themeOverride) => set({ themeOverride }),
    }),
    { name: 'dorm-run/dev/v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
