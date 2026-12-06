import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { env } from '@/lib/env';
import { dayPhase } from '@/lib/time';
import { useDevSettings } from '@/stores/dev';

import { colors, nightColors, type Palette } from './tokens';

/** 晨光（白天）或宵夜夜色 */
export type Scheme = 'day' | 'night';

const SchemeContext = createContext<Scheme>('day');

/**
 * 這個範圍裡的元件用哪一組色票。
 * 預設全 App 都是 day；V4 換新且確認過對比的頁面才包 <SchemeProvider scheme={useAutoScheme()}>。
 * 實色粉彩卡片裡面會再包一層 day（粉彩底上一律墨色字）。
 */
export function SchemeProvider({ scheme, children }: { scheme: Scheme; children: ReactNode }) {
  return <SchemeContext.Provider value={scheme}>{children}</SchemeContext.Provider>;
}

export function useScheme(): Scheme {
  return useContext(SchemeContext);
}

/** 目前範圍的色票（key 跟 colors 一樣） */
export function usePalette(): Palette {
  return useScheme() === 'night' ? nightColors : colors;
}

/**
 * 依台北時間決定日夜（21:00–05:00 夜色）；每分鐘與回到前景時重算。
 * Demo 模式可在「我的 → Demo 工具」強制白天或夜間。
 */
export function useAutoScheme(): Scheme {
  const override = useDevSettings((s) => s.themeOverride);
  const [phase, setPhase] = useState<Scheme>(() => dayPhase());

  useEffect(() => {
    const update = () => setPhase(dayPhase());
    const timer = setInterval(update, 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  if (env.demoMode && override !== 'auto') return override;
  return phase;
}
