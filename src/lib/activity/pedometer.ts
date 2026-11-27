import { Pedometer } from 'expo-sensors';
import { Platform } from 'react-native';

import type { ActivityProvider } from './types';

/**
 * Expo Go 內建計步器（CoreMotion／Android 步數感測器）。
 * iOS 可以查區間；Android 只能在 App 開著時即時計步（S12「開始走路」）。
 */
export const pedometerProvider: ActivityProvider = {
  id: 'pedometer',
  capabilities: {
    rangeQuery: Platform.OS === 'ios',
    liveSteps: true,
    distance: false,
    activeEnergy: false,
  },
  async isAvailable() {
    try {
      return await Pedometer.isAvailableAsync();
    } catch {
      return false;
    }
  },
  async requestPermission() {
    try {
      const r = await Pedometer.requestPermissionsAsync();
      return r.granted ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  },
  async getSteps(start, end) {
    if (Platform.OS !== 'ios') return null;
    try {
      const r = await Pedometer.getStepCountAsync(start, end);
      return r.steps;
    } catch {
      return null;
    }
  },
  watchSteps(onSteps) {
    try {
      const sub = Pedometer.watchStepCount((r) => onSteps(r.steps));
      return () => sub.remove();
    } catch {
      return () => undefined;
    }
  },
};
