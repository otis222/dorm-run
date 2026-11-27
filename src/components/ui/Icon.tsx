import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import { colors } from '@/theme/tokens';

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
export function Icon({ name, size = 22, color = colors.text }: IconProps) {
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={color}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
