import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { usePalette } from '@/theme/scheme';
import { layout, space } from '@/theme/tokens';

import { Backdrop } from './Backdrop';

type ScreenProps = {
  children: ReactNode;
  /** 內容超出時可捲動（預設 true） */
  scroll?: boolean;
  /** 安全區域邊緣；有原生 header／tab bar 時可只留 top 或不留 */
  edges?: Edge[];
  contentStyle?: ViewStyle;
  /** 漸層背景（預設開）；關掉就是單色底（相機、全螢幕照片頁） */
  backdrop?: boolean;
  /** 夜間背景用安靜版（捲動清單頁；見 Backdrop） */
  calm?: boolean;
};

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
  backdrop = true,
  calm = false,
}: ScreenProps) {
  const palette = usePalette();
  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: backdrop ? 'transparent' : palette.bg }]}
      edges={edges}
    >
      {backdrop ? <Backdrop calm={calm} /> : null}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: layout.pagePadding, paddingVertical: space.lg, gap: space.lg },
  fill: { flex: 1 },
});
