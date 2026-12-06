import { Text as RNText, StyleSheet, type TextProps as RNTextProps } from 'react-native';

import { usePalette } from '@/theme/scheme';
import {
  fonts,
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
  /**
   * 數字字體（Nunito、等寬數字）：步數、倒數、EXP、還債點。
   * 只給「主要是數字」的字串用；裡面的中文會退回系統字。black＝最粗（大數字）
   */
  num?: boolean | 'black';
};

export function Text({
  variant = 'body',
  color = 'text',
  align,
  tight = false,
  num = false,
  style,
  ...rest
}: TextProps) {
  const palette = usePalette();
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={tight ? maxFontScale : undefined}
      style={[
        styles[variant],
        num ? (num === 'black' ? styles.numBlack : styles.num) : null,
        { color: palette[color] },
        align ? { textAlign: align } : null,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  ...typography,
  // 自訂字體的字重由 family 決定，fontWeight 要清掉（Android 才不會退回系統字）
  num: { fontFamily: fonts.num, fontWeight: 'normal', fontVariant: ['tabular-nums'] },
  numBlack: { fontFamily: fonts.numBlack, fontWeight: 'normal', fontVariant: ['tabular-nums'] },
});
