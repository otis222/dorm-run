import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import { usePalette } from '@/theme/scheme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

type IconProps = {
  name: IconName;
  size?: number;
  color?: string;
};

/**
 * 介面圖示（Material Design Icons，Expo Go 內建、iOS／Android 長一樣）。
 * 純裝飾：外層元件負責 accessibilityLabel。
 */
export function Icon({ name, size = 22, color }: IconProps) {
  const palette = usePalette();
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={color ?? palette.text}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
