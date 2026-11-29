import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import { avatarAssets, type AvatarAssetName } from './assetMap';

/** 角色畫布 1024×1536，腳底中心 (512,1480)（docs/04 §7.1） */
export const CANVAS_W = 1024;
export const CANVAS_H = 1536;

function asset(name: string): number | null {
  return name in avatarAssets ? avatarAssets[name as AvatarAssetName] : null;
}

/**
 * 一張全尺寸的圖層（v3 起只剩台座 platform_*；角色本身是整隻圖，見 characterMap.ts）。
 * 缺素材時不畫，不閃退。
 */
export function AvatarLayer({ name }: { name: string }) {
  const source = asset(name);
  if (source === null) return null;
  return (
    <Image
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      accessible={false}
    />
  );
}
