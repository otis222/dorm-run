import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Linking, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Sprite } from '@/components/avatar';
import { Button, IconButton, Screen, Text } from '@/components/ui';
import { parseFriendQr } from '@/domain/qr';
import { t } from '@/i18n/zh-TW';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

type QrScannerProps = {
  visible: boolean;
  onClose: () => void;
  onScanned: (handle: string) => void;
};

/**
 * S22 掃描好友 QR Code：全螢幕 Modal（不改導覽結構）；
 * 掃到一次即鎖定防重複觸發；無相機權限時提供「改用 ID 搜尋」不卡住。
 */
export function QrScanner({ visible, onClose, onScanned }: QrScannerProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      {visible ? <ScannerBody onClose={onClose} onScanned={onScanned} /> : null}
    </Modal>
  );
}

function ScannerBody({
  onClose,
  onScanned,
}: {
  onClose: () => void;
  onScanned: (handle: string) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [invalid, setInvalid] = useState(false);
  const locked = useRef(false);

  function handleBarcode(result: BarcodeScanningResult) {
    if (locked.current) return;
    locked.current = true;
    const handle = parseFriendQr(result.data);
    if (!handle) {
      setInvalid(true);
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onScanned(handle);
  }

  function resetScan() {
    setInvalid(false);
    locked.current = false;
  }

  if (!permission) {
    return (
      <SafeAreaView style={styles.dark} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="close" accessibilityLabel={t.friends.scanClose} onPress={onClose} />
          <View style={styles.spacer} />
        </View>
        <View style={[styles.flex, styles.center]}>
          <Text color="onCamera">{t.camera.notReady}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <Screen scroll edges={['top', 'bottom']} contentStyle={styles.permission}>
        <View style={styles.permissionHeader}>
          <IconButton icon="close" accessibilityLabel={t.friends.scanClose} onPress={onClose} />
        </View>
        <View style={styles.permissionBody}>
          <View style={styles.center}>
            <Sprite size={110} mood="ok" line={t.friends.scanPermissionBody} />
            <Text variant="title2" align="center" accessibilityRole="header">
              {t.friends.scanPermissionTitle}
            </Text>
          </View>
          <Button
            icon="camera"
            label={permission.canAskAgain ? t.camera.permissionAllow : t.camera.permissionSettings}
            onPress={() =>
              permission.canAskAgain ? void requestPermission() : void Linking.openSettings()
            }
          />
          <Button
            kind="secondary"
            icon="magnify"
            label={t.friends.useIdInstead}
            onPress={onClose}
          />
        </View>
      </Screen>
    );
  }

  return (
    <View style={styles.dark}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={invalid ? undefined : handleBarcode}
      />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="close" accessibilityLabel={t.friends.scanClose} onPress={onClose} />
          <Text
            variant="headline"
            color="onCamera"
            align="center"
            accessibilityRole="header"
            style={styles.flex}
          >
            {t.friends.scanTitle}
          </Text>
          <View style={styles.spacer} />
        </View>

        <View style={styles.frameWrap}>
          <View style={styles.frame} />
          <View style={styles.hintPill}>
            <Text color="onCamera" variant="subhead" align="center">
              {t.friends.scanHint}
            </Text>
          </View>
        </View>

        {invalid ? (
          <View style={styles.panel}>
            <Text variant="headline" align="center" accessibilityLiveRegion="polite">
              {t.friends.scanInvalid}
            </Text>
            <Button icon="refresh" label={t.friends.scanAgain} onPress={resetScan} />
            <Button
              kind="secondary"
              icon="magnify"
              label={t.friends.useIdInstead}
              onPress={onClose}
            />
          </View>
        ) : (
          <View style={styles.bottomBar}>
            <Button
              kind="secondary"
              icon="magnify"
              label={t.friends.useIdInstead}
              onPress={onClose}
            />
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: colors.cameraBg },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.lg },
  overlay: { flex: 1, justifyContent: 'space-between' },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    backgroundColor: colors.cameraScrim,
  },
  spacer: { width: minTouch },
  frameWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  frame: {
    width: '72%',
    aspectRatio: 1,
    borderRadius: radius.xl,
    borderWidth: stroke + 1,
    borderColor: colors.onCamera,
    borderStyle: 'dashed',
  },
  hintPill: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.cameraScrim,
  },
  bottomBar: {
    padding: space.lg,
    backgroundColor: colors.cameraScrim,
  },
  panel: {
    margin: space.lg,
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  permission: { flexGrow: 1, gap: space.lg },
  permissionHeader: { alignItems: 'flex-end' },
  permissionBody: { flex: 1, justifyContent: 'center', gap: space.lg },
});
