import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { Pedometer } from 'expo-sensors';

export type PermissionKey = 'camera' | 'notifications' | 'motion';
export type PermissionResult = Record<PermissionKey, boolean>;

async function safe(request: () => Promise<{ granted: boolean }>): Promise<boolean> {
  try {
    return (await request()).granted;
  } catch {
    // 平台不支援（例如 web）或被系統擋下：當作沒給，App 照常可用
    return false;
  }
}

/**
 * S06：依序請求相機、通知、動作（計步）。全部拒絕也能用（手動輸入、手動打卡）。
 * 照片在補拍時才問；位置在第一次打開雷達時才問。
 */
export async function requestOnboardingPermissions(): Promise<PermissionResult> {
  const camera = await safe(() => ImagePicker.requestCameraPermissionsAsync());
  const notifications = await safe(() => Notifications.requestPermissionsAsync());
  const motion = await safe(() => Pedometer.requestPermissionsAsync());
  return { camera, notifications, motion };
}
