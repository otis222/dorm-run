import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/** app.json 有沒有設定 Android 的 Google 地圖金鑰（react-native-maps plugin） */
function androidMapsKeyConfigured(): boolean {
  const plugins = (Constants.expoConfig?.plugins ?? []) as unknown[];
  return plugins.some((p) => {
    if (!Array.isArray(p) || p[0] !== 'react-native-maps') return false;
    const options = p[1] as { androidGoogleMapsApiKey?: unknown } | undefined;
    return (
      typeof options?.androidGoogleMapsApiKey === 'string' && options.androidGoogleMapsApiKey !== ''
    );
  });
}

/**
 * 免費能用地圖的地方才用地圖：iPhone（Apple 地圖）、Expo Go 裡的 Android。
 * 自己打包的 Android 沒有 Google 地圖金鑰（要綁信用卡，2026-11-29 決定先不做）→ 各畫面自己畫替代圖。
 */
export const MAP_AVAILABLE =
  Platform.OS === 'ios' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
  androidMapsKeyConfigured();
