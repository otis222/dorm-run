import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** S21「每週提醒我量體重」（G3）：只存在這支手機；預設開 */
type ReminderSettings = {
  weighWeekly: boolean;
  setWeighWeekly: (v: boolean) => void;
};

export const useReminderSettings = create<ReminderSettings>()(
  persist(
    (set) => ({
      weighWeekly: true,
      setWeighWeekly: (weighWeekly) => set({ weighWeekly }),
    }),
    { name: 'dorm-run/reminders/v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
