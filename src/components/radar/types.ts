import type { LatLng } from '@/domain/presence';
import type { AvatarConfig, FriendPresence } from '@/domain/types';

/** RadarMap（有地圖）與 RadarScope（自己畫的雷達）共用的 props */
export type RadarMapProps = {
  /** 中心：我的位置（精確，只在本機用）；沒有定位時是大同大學 */
  center: LatLng;
  /** 有沒有拿到我的位置（沒有就不畫我） */
  hasMe: boolean;
  myAvatar: AvatarConfig | null;
  friends: FriendPresence[];
  onSelect: (friend: FriendPresence) => void;
};
