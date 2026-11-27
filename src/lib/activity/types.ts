/**
 * 活動資料來源（docs/02 §12）。選擇順序：HealthKit（iOS dev build）→ Health Connect（Android dev build）
 * → Pedometer（Expo Go）→ Demo。M7 之前只有 pedometer 與 demo。
 */
export type ActivityProviderId = 'healthkit' | 'healthconnect' | 'pedometer' | 'demo';

export type ActivityCapabilities = {
  /** 可以查「某段時間走了幾步」（iOS Pedometer 可以；Android Expo Go 不行） */
  rangeQuery: boolean;
  /** 可以在前景即時計步 */
  liveSteps: boolean;
  distance: boolean;
  activeEnergy: boolean;
};

export interface ActivityProvider {
  id: ActivityProviderId;
  capabilities: ActivityCapabilities;
  isAvailable(): Promise<boolean>;
  requestPermission(): Promise<'granted' | 'denied'>;
  /** 不支援區間查詢時回 null */
  getSteps(start: Date, end: Date): Promise<number | null>;
  /** 前景即時計步：callback 收到「從開始監聽到現在」的步數；回傳取消函式 */
  watchSteps(onSteps: (sinceStart: number) => void): () => void;
}
