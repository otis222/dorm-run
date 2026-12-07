import type { ReactElement, ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
  type ViewStyle,
} from 'react-native';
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
  /** 下拉重新整理（只有 scroll 時有用） */
  refreshControl?: ReactElement<RefreshControlProps>;
  /** 固定在底部、不跟著捲動的主操作（例：S09「看小精靈怎麼說」；放大字級時內容捲動、按鈕一直看得到） */
  footer?: ReactNode;
};

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
  backdrop = true,
  calm = false,
  refreshControl,
  footer,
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
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: layout.pagePadding, paddingVertical: space.lg, gap: space.lg },
  fill: { flex: 1 },
  footer: { paddingHorizontal: layout.pagePadding, paddingVertical: space.sm, gap: space.sm },
});
