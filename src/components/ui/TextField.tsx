import type { Ref } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { colors, maxFontScale, minTouch, radius, space, typography } from '@/theme/tokens';

import { Text } from './Text';

type TextFieldProps = Omit<TextInputProps, 'style' | 'ref'> & {
  ref?: Ref<TextInputInstance>;
  label: string;
  /** 欄位下方的提示（灰字） */
  hint?: string;
  /** 錯誤訊息（用 warm 圖示＋文字，不用紅色） */
  error?: string | null;
};

export function TextField({ label, hint, error, ref, ...rest }: TextFieldProps) {
  return (
    <View style={styles.wrap}>
      <Text variant="subhead" color="textMuted" tight>
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors.textMuted}
        maxFontSizeMultiplier={maxFontScale}
        style={[styles.input, error ? styles.inputError : null]}
        {...rest}
      />
      {error ? (
        <Text variant="footnote" accessibilityLiveRegion="polite">
          {`⚠︎ ${error}`}
        </Text>
      ) : hint ? (
        <Text variant="footnote" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  input: {
    ...typography.body,
    minHeight: minTouch + 4,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
  },
  inputError: { borderColor: colors.warm, borderWidth: 2 },
});
