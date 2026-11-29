import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Visibility } from '@/domain/types';

/** S09 分享的選擇：不分享，或三種可見範圍之一 */
export type ShareChoice = 'none' | Visibility;

/** 記住上次的分享選擇（PRD S09：第一次預設「摯友」）；S21 也從這裡改「動態預設可見範圍」 */
type ShareSettings = {
  lastChoice: ShareChoice;
  setLastChoice: (v: ShareChoice) => void;
};

export const useShareSettings = create<ShareSettings>()(
  persist(
    (set) => ({
      lastChoice: 'close_friends',
      setLastChoice: (lastChoice) => set({ lastChoice }),
    }),
    { name: 'dorm-run/share/v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
