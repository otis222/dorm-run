import { RadarScope } from './RadarScope';
import type { RadarMapProps } from './types';

/**
 * 網頁預覽（與其他沒有原生地圖的平台）：react-native-maps 不支援 web，用自己畫的雷達。
 * iOS／Android 會改用 RadarMap.native.tsx（Metro 依平台挑檔案）。
 */
export function RadarMap(props: RadarMapProps) {
  return <RadarScope {...props} />;
}
