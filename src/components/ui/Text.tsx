import { Text as RNText, StyleSheet, type TextProps as RNTextProps } from 'react-native';

import {
  colors,
  maxFontScale,
  typography,
  type ColorName,
  type TypographyVariant,
} from '@/theme/tokens';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
  /** 版面緊的地方設 true，字級最多放大 maxFontScale 倍 */
  tight?: boolean;
};

export function Text({
  variant = 'body',
  color = 'text',
  align,
  tight = false,
  style,
  ...rest
}: TextProps) {
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={tight ? maxFontScale : undefined}
      style={[
        styles[variant],
        { color: colors[color] },
        align ? { textAlign: align } : null,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create(typography);
