import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import type { Complexion } from '@/domain/avatar';
import { characterImage } from '@/domain/avatar';
import type { AvatarConfig } from '@/domain/types';
import { colors } from '@/theme/tokens';

import { characterAssets, characterLayout, type CharacterAssetName } from './characterMap';
import { CANVAS_H, CANVAS_W } from './layers';

/** 找不到頭部框時的預設（舊比例） */
const FALLBACK_HEAD = { x: 292, y: 68, size: 440 };

type AvatarHeadProps = {
  config: AvatarConfig;
  size: number;
  /** v3 整隻圖：頭像一律用一般體型的圖，不顯示膨脹與氣色（保留參數相容） */
  puff?: number;
  complexion?: Complexion;
  accessibilityLabel?: string;
};

/**
 * 圓形頭像（動態、排行、收件匣、地圖 marker）：裁一般體型那張圖的頭部框
 * （收圖時自動算好，見 scripts/art/characters.mjs）。一律 normal，不洩漏真實體型。
 */
export function AvatarHead({ config, size, accessibilityLabel }: AvatarHeadProps) {
  const name = characterImage(config.character, 'normal') as CharacterAssetName;
  const source = characterAssets[name] ?? null;
  const box = characterLayout[name]?.headBox ?? FALLBACK_HEAD;
  const k = size / box.size;
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {source !== null ? (
        <Image
          source={source}
          style={{
            position: 'absolute',
            left: -box.x * k,
            top: -box.y * k,
            width: CANVAS_W * k,
            height: CANVAS_H * k,
          }}
          contentFit="contain"
          accessible={false}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { overflow: 'hidden', backgroundColor: colors.surfaceAlt },
});
