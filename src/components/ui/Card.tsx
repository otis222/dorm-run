import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { colors, layout, shadow, space, type ColorName } from '@/theme/tokens';

type CardProps = ViewProps & {
  children: ReactNode;
  /** 底色（粉彩底上的文字一律用 text 色） */
  tone?: Extract<ColorName, 'surface' | 'surfaceAlt' | 'rose' | 'butter' | 'sky' | 'mint' | 'warm'>;
};

export function Card({ children, tone = 'surface', style, ...rest }: CardProps) {
  return (
    <View style={[styles.card, { backgroundColor: colors[tone] }, style]} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: layout.cardRadius,
    padding: space.lg,
    gap: space.sm,
    ...shadow.card,
  },
});
