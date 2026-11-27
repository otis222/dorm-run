import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n/zh-TW';
import { colors, minTouch, radius, stroke } from '@/theme/tokens';

import { IconButton } from './IconButton';

type StepHeaderProps = {
  /** 1 起算 */
  step: number;
  total?: number;
  /** 不給就用 router.back()；showBack=false 時不顯示 */
  showBack?: boolean;
  right?: ReactNode;
};

/** 開場流程頂列：返回鈕＋進度點（目前這一步是長膠囊）＋右側選用按鈕（例：略過） */
export function StepHeader({ step, total = 5, showBack = true, right }: StepHeaderProps) {
  return (
    <View style={styles.row}>
      <View style={styles.side}>
        {showBack && router.canGoBack() ? (
          <IconButton
            icon="arrow-left"
            accessibilityLabel={t.common.back}
            onPress={() => router.back()}
          />
        ) : null}
      </View>
      <View
        style={styles.dots}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t.common.stepOf(step, total)}
      >
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1;
          return (
            <View
              key={n}
              style={[styles.dot, n < step && styles.done, n === step && styles.current]}
            />
          );
        })}
      </View>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: minTouch + 4 },
  side: { width: 72, justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  dots: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: stroke,
    borderColor: colors.border,
  },
  done: { backgroundColor: colors.textMuted, borderColor: colors.textMuted },
  current: { width: 28, backgroundColor: colors.primary, borderColor: colors.ink },
});
