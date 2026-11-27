import { StyleSheet, View } from 'react-native';

import type { Complexion } from '@/domain/avatar';
import type { AvatarConfig } from '@/domain/types';
import { colors } from '@/theme/tokens';

import { avatarLayout } from './assetMap';
import { Avatar, CANVAS_W } from './Avatar';

/** 頭部區域（4 頭身約 (320,72)–(704,456)，docs/04 §7.1；跟著頭身比例，由占位圖產生器寫在 assetMap.ts） */
const { x: HEAD_X, y: HEAD_Y, size: HEAD_SIZE } = avatarLayout.headBox;

type AvatarHeadProps = {
  config: AvatarConfig;
  size: number;
  puff?: number;
  complexion?: Complexion;
  accessibilityLabel?: string;
};

/** 圓形頭像（動態、排行、地圖 marker）。一律用 normal 體型，不洩漏真實體型。 */
export function AvatarHead({
  config,
  size,
  puff,
  complexion,
  accessibilityLabel,
}: AvatarHeadProps) {
  const k = size / HEAD_SIZE;
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Avatar
        config={config}
        bodyBase="normal"
        viewer="friend"
        puff={puff}
        complexion={complexion}
        width={CANVAS_W * k}
        style={{ position: 'absolute', left: -HEAD_X * k, top: -HEAD_Y * k }}
        alive={false}
        accessibilityLabel=""
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { overflow: 'hidden', backgroundColor: colors.surfaceAlt },
});
