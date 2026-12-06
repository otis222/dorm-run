import { useState, type Ref } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { usePalette } from '@/theme/scheme';
import { maxFontScale, minTouch, radius, space, typography } from '@/theme/tokens';

import { Icon } from './Icon';
import { Text } from './Text';

type TextFieldProps = Omit<TextInputProps, 'style' | 'ref'> & {
  ref?: Ref<TextInputInstance>;
  label: string;
  /** 欄位下方的提示（灰字） */
  hint?: string;
  /** 錯誤訊息（用暖橘圖示＋文字，不用紅色） */
  error?: string | null;
};

export function TextField({ label, hint, error, ref, onFocus, onBlur, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const palette = usePalette();
  return (
    <View style={styles.wrap}>
      <Text variant="subhead" tight>
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={palette.textMuted}
        maxFontSizeMultiplier={maxFontScale}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            backgroundColor: palette.glassStrong,
            borderColor: palette.glassEdge,
            color: palette.text,
          },
          focused && [styles.inputFocused, { borderColor: palette.ink }],
          error ? { borderColor: palette.warmLip, backgroundColor: palette.butterSoft } : null,
        ]}
        {...rest}
      />
      {error ? (
        <View style={styles.msgRow} accessibilityLiveRegion="polite">
          <Icon name="alert-circle-outline" size={16} color={palette.primaryText} />
          <Text variant="footnote" style={styles.msgText}>
            {error}
          </Text>
        </View>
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
    minHeight: minTouch + 6,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  inputFocused: { borderWidth: 1.5 },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  msgText: { flex: 1 },
});
