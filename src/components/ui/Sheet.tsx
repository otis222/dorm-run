import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/zh-TW';
import { usePalette } from '@/theme/scheme';
import { layout, radius, shadow, space } from '@/theme/tokens';

import { Text } from './Text';

type SheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** 底部 Sheet（iOS 風格）：點背景或「完成」關閉；裡面有輸入框時，iOS 跟著鍵盤往上推 */
export function Sheet({ visible, title, onClose, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t.common.close}
        />
        <View
          style={[
            styles.panel,
            { paddingBottom: insets.bottom + space.lg, backgroundColor: palette.bg },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: palette.border }]} />
          <View style={styles.header}>
            <Text variant="headline" accessibilityRole="header">
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t.common.done}
              hitSlop={12}
            >
              <Text variant="headline" color="primaryText">
                {t.common.done}
              </Text>
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill },
  // 蓋在暗化遮罩上，玻璃會變灰、字也不好讀 → 實色底
  panel: {
    borderTopLeftRadius: radius.xl + space.sm,
    borderTopRightRadius: radius.xl + space.sm,
    boxShadow: shadow.float,
    paddingHorizontal: layout.pagePadding,
    paddingTop: space.sm,
    gap: space.md,
    // 內容很長（例：食物清單）時由裡面的 ScrollView 捲動
    maxHeight: '88%',
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
