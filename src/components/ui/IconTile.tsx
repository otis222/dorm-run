import { StyleSheet, View } from 'react-native';

import { colors, radius, shadow, type Tone } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';

export type IconTileTone = Exclude<Tone, 'surface' | 'alt'>;

type IconTileProps = {
  name: IconName;
  tone: IconTileTone;
  /** 邊長（預設 40；圖示約 55%） */
  size?: number;
};

/**
 * v3 粉彩圓角圖示磚（卡片左上、選項左側）：實色粉彩＋柔影，圖示一律墨色（夜間也是）。
 * 純裝飾，意思由旁邊的文字說。
 */
export function IconTile({ name, tone, size = 40 }: IconTileProps) {
  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          backgroundColor: colors[tone === 'primary' ? 'peachSoft' : tone],
        },
      ]}
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={name} size={Math.round(size * 0.55)} color={colors.ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
});
