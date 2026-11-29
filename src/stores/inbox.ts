import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** 收件匣上次打開的時間：之後的新互動才亮主頁鈴鐺的小圓點（邀請沒回覆前一直亮） */
type InboxSeen = {
  seenAt: string | null;
  markSeen: () => void;
};

export const useInboxSeen = create<InboxSeen>()(
  persist(
    (set) => ({
      seenAt: null,
      markSeen: () => set({ seenAt: new Date().toISOString() }),
    }),
    { name: 'dorm-run/inbox/v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
