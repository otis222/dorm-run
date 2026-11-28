import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { avatarAssets, type AvatarAssetName } from './assetMap';

/** 畫布 1024×1536，腳底中心 (512,1480)（docs/04 §7.1） */
export const CANVAS_W = 1024;
export const CANVAS_H = 1536;

/** 畫布上的一塊（px） */
export type CanvasBox = { x: number; y: number; w: number; h: number };

export type LayerSpec = { name: string; tint?: string };

function asset(name: string): number | null {
  return name in avatarAssets ? avatarAssets[name as AvatarAssetName] : null;
}

/** 一張全畫布的角色圖層；缺素材時不畫，不閃退 */
export function AvatarLayer({ name, tint }: LayerSpec) {
  const source = asset(name);
  if (source === null) return null;
  return (
    <Image
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      tintColor={tint}
      accessible={false}
    />
  );
}

/**
 * 把畫布上的一塊（box）放大成 size×size 的正方形縮圖（換裝選項格用）。
 * 長邊貼齊、短邊置中；只畫給定的圖層。
 */
export function LayerCrop({
  layers,
  box,
  size,
}: {
  layers: LayerSpec[];
  box: CanvasBox;
  size: number;
}) {
  const side = Math.max(box.w, box.h);
  const k = size / side;
  const left = -(box.x - (side - box.w) / 2) * k;
  const top = -(box.y - (side - box.h) / 2) * k;
  return (
    <View style={[styles.crop, { width: size, height: size }]} pointerEvents="none">
      <View style={[styles.canvas, { left, top, width: CANVAS_W * k, height: CANVAS_H * k }]}>
        {layers.map((l, i) => (
          <AvatarLayer key={`${i}-${l.name}`} name={l.name} tint={l.tint} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  crop: { overflow: 'hidden' },
  canvas: { position: 'absolute' },
});
