import { env } from '@/lib/env';
import { useDevSettings } from '@/stores/dev';

import { demoProvider } from './demo';
import { pedometerProvider } from './pedometer';
import type { ActivityProvider } from './types';

export type { ActivityProvider, ActivityProviderId } from './types';
export { addDemoSteps } from './demo';

/**
 * 目前使用的計步來源：Demo 模式預設用假步數（可在「我的 → Demo 工具」改用真的計步器）；
 * 正式模式用 Expo Go 內建 Pedometer。M7 再加 HealthKit／Health Connect。
 */
export function getActivityProvider(): ActivityProvider {
  if (env.demoMode && !useDevSettings.getState().realPedometer) return demoProvider;
  return pedometerProvider;
}
