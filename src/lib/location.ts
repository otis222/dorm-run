/**
 * expo-location 的薄包裝（S20 雷達）：只用前景定位、Balanced 精度，不做背景定位（docs/02 §14）。
 * 精確位置只留在手機上（置中地圖、算距離）；上傳前一律先模糊（src/domain/presence.ts）。
 */
import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { UPLOAD_MOVE_M, type LatLng } from '@/domain/presence';

/** [權限狀態, 請求權限]；第一次打開雷達、按「開啟定位」才會跳系統詢問 */
export const useLocationPermission = Location.useForegroundPermissions;

const toLatLng = (p: Location.LocationObject): LatLng => ({
  lat: p.coords.latitude,
  lng: p.coords.longitude,
});

/** 目前位置（先用 5 分鐘內的上一次定位，比較快）；拿不到就是 null */
export async function currentPosition(): Promise<LatLng | null> {
  try {
    if (Platform.OS !== 'web') {
      const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
      if (last) return toLatLng(last);
    }
    return toLatLng(
      await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    );
  } catch {
    return null;
  }
}

/** 雷達開著時追蹤位置（移動超過 200 m 才通知）；回傳的物件記得 remove() */
export async function watchPosition(onChange: (p: LatLng) => void): Promise<{ remove(): void }> {
  return Location.watchPositionAsync(
    { accuracy: Location.Accuracy.Balanced, distanceInterval: UPLOAD_MOVE_M },
    (p) => onChange(toLatLng(p)),
  );
}
