import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Sprite } from '@/components/avatar';
import { Button, Card, Chip, IconButton, Screen, Text } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { DEMO_SAMPLE_IDS } from '@/data/repos/demo/mealSamples';
import { exifDateToIso, slotTimeOn } from '@/domain/calendar';
import { addDays, slotAt, taipeiDate, type MealSlot } from '@/domain/rules';
import { useLogMeal } from '@/features/meals/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';
import { goBack } from '@/lib/nav';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

const SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner', 'late_night'];

type Shot = { uri: string; fromAlbum: boolean; takenAt: string | null };

/**
 * 「補拍」一進來就開相簿：iOS 這頁是 fullScreenModal，還在滑上來時就叫出相簿，系統會拒絕顯示
 * （相簿沒出現、看起來像補拍失敗）。等轉場結束再開；Android 沒有這個問題。
 */
const ALBUM_DELAY_MS = Platform.OS === 'ios' ? 450 : 0;

/** 從相簿選一張（不需要權限；docs：圖片庫不用先要權限）；取消 → null */
async function pickPhoto(): Promise<Shot | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    exif: true,
  });
  const asset = res.canceled ? undefined : res.assets[0];
  if (!asset) return null;
  const exif = asset.exif as Record<string, unknown> | null | undefined;
  return {
    uri: asset.uri,
    fromAlbum: true,
    takenAt: exifDateToIso(exif?.DateTimeOriginal ?? exif?.DateTime),
  };
}

/**
 * S08 拍照：全螢幕相機（✕、閃光燈、取景框、快門、相簿、手動輸入）→ 確認（餐別、補拍的日子）
 * → 壓縮＋存本機＋進佇列 → S09。沒有相機權限也能用相簿或手動輸入（S06 驗收：全部拒絕也能用）。
 *
 * 外面再包一層 SafeAreaProvider（F01）：這頁是 iOS 原生 fullScreenModal，不在根 Provider 的原生
 * 視圖底下，iPhone 實測安全區變 0（✕、閃光燈貼到動態島、快門列壓到 Home 橫條）。
 * 在 modal 裡自己量，安全區才會是這個全螢幕畫面真正的上下邊距。
 */
export default function CameraScreen() {
  return (
    <SafeAreaProvider>
      <CameraContent />
    </SafeAreaProvider>
  );
}

function CameraContent() {
  // day=yesterday：從紀錄頁「昨天」補拍進來，沒有拍攝時間的照片預設記在昨天（F02）
  const { mode, day: dayParam } = useLocalSearchParams<{ mode?: string; day?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const [slot, setSlot] = useState<MealSlot>(() => slotAt(Date.now()));
  const [day, setDay] = useState<'today' | 'yesterday'>(
    dayParam === 'yesterday' ? 'yesterday' : 'today',
  );
  const log = useLogMeal();
  const albumOpened = useRef(false);
  const [albumFailed, setAlbumFailed] = useState(false);

  function applyPicked(s: Shot) {
    setAlbumFailed(false);
    setShot(s);
    if (s.takenAt) setSlot(slotAt(s.takenAt));
  }

  // 主頁的「補拍」：一進來就開相簿；取消就回去；打不開就留在這頁，可以再按「從相簿選」
  useEffect(() => {
    if (mode !== 'album' || albumOpened.current) return;
    const timer = setTimeout(() => {
      // 在計時器裡才標記（開發模式的 StrictMode 會先清掉第一次的計時器）
      albumOpened.current = true;
      pickPhoto()
        .then((s) => (s ? applyPicked(s) : goBack()))
        .catch(() => setAlbumFailed(true));
    }, ALBUM_DELAY_MS);
    return () => clearTimeout(timer);
  }, [mode]);

  async function openAlbum() {
    try {
      const s = await pickPhoto();
      if (s) applyPicked(s);
    } catch {
      setAlbumFailed(true);
    }
  }

  async function takePhoto() {
    if (!camera.current || !ready) return;
    const photo = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
    if (photo?.uri) setShot({ uri: photo.uri, fromAlbum: false, takenAt: null });
  }

  async function save(photoUri: string | null) {
    const now = Date.now();
    const pickedDay = day === 'today' ? taipeiDate(now) : addDays(taipeiDate(now), -1);
    const eatenAt =
      shot?.takenAt ??
      (shot?.fromAlbum ? slotTimeOn(pickedDay, slot, now) : new Date(now).toISOString());
    try {
      const id = await log.mutateAsync({ photoUri, slot, eatenAt });
      router.replace(`/meal/${id}` as Href);
    } catch {
      // 照片處理失敗：畫面顯示錯誤，照片還在，可以再按一次
    }
  }

  const cycleSlot = () => setSlot((s) => SLOTS[(SLOTS.indexOf(s) + 1) % SLOTS.length] ?? s);
  const demo = env.demoMode ? (
    <DemoSamples disabled={log.isPending} onPick={(id) => void save(`sample:${id}`)} />
  ) : null;

  // --- 確認這張照片 ---
  if (shot) {
    return (
      <View style={styles.dark}>
        <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} contentFit="contain" />
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
          <View style={styles.topBar}>
            <IconButton icon="close" accessibilityLabel={t.camera.close} onPress={() => goBack()} />
          </View>
          <View style={styles.flex} />
          <View style={styles.panel}>
            <Text variant="headline">{t.camera.slotLabel}</Text>
            <SlotChips value={slot} onChange={setSlot} />
            {shot.fromAlbum && !shot.takenAt ? (
              <>
                <Text variant="headline">{t.camera.dayLabel}</Text>
                <View style={styles.row}>
                  <Chip
                    label={t.camera.today}
                    selected={day === 'today'}
                    onPress={() => setDay('today')}
                  />
                  <Chip
                    label={t.camera.yesterday}
                    selected={day === 'yesterday'}
                    onPress={() => setDay('yesterday')}
                  />
                </View>
              </>
            ) : null}
            {log.isError ? <Text color="primaryText">{t.common.genericError}</Text> : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  kind="secondary"
                  icon="camera-retake-outline"
                  label={t.camera.retake}
                  disabled={log.isPending}
                  onPress={() => setShot(null)}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  icon="check"
                  label={log.isPending ? t.camera.saving : t.camera.use}
                  disabled={log.isPending}
                  onPress={() => void save(shot.uri)}
                />
              </View>
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // --- 權限還在讀 ---
  if (!permission) {
    return (
      <View style={[styles.dark, styles.center]}>
        <Text color="onCamera">{t.camera.notReady}</Text>
      </View>
    );
  }

  // --- 沒有相機權限：相簿、手動輸入、Demo 樣本都還能用 ---
  if (!permission.granted) {
    return (
      <Screen scroll edges={['top', 'bottom']} contentStyle={styles.permission}>
        <View style={styles.center}>
          <Sprite size={110} mood="ok" line={t.camera.permissionBody} />
          <Text variant="title2" align="center" accessibilityRole="header">
            {t.camera.permissionTitle}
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
          icon="image-multiple-outline"
          label={t.camera.album}
          onPress={() => void openAlbum()}
        />
        {albumFailed ? <Text color="primaryText">{t.camera.albumFailed}</Text> : null}
        {log.isError ? <Text color="primaryText">{t.common.genericError}</Text> : null}
        <Button
          kind="secondary"
          icon="pencil-outline"
          label={t.camera.manual}
          disabled={log.isPending}
          onPress={() => void save(null)}
        />
        {demo ? (
          <Card tone="butter">
            <Text variant="headline">{t.camera.demoTitle}</Text>
            <Text variant="footnote" color="textMuted">
              {t.camera.demoHint}
            </Text>
            {demo}
          </Card>
        ) : null}
        <Button kind="ghost" label={t.camera.back} onPress={() => goBack()} />
      </Screen>
    );
  }

  // --- 取景 ---
  return (
    <View style={styles.dark}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        flash={flash ? 'on' : 'off'}
        onCameraReady={() => setReady(true)}
      />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="close" accessibilityLabel={t.camera.close} onPress={() => goBack()} />
          <Chip
            label={t.slots[slot]}
            selected
            tone="butter"
            icon="silverware-fork-knife"
            onPress={cycleSlot}
          />
          <IconButton
            icon={flash ? 'flash' : 'flash-off'}
            accessibilityLabel={t.camera.flash(flash)}
            onPress={() => setFlash((f) => !f)}
          />
        </View>
        <View style={styles.frameWrap}>
          <View style={styles.frame} />
          <Text color="onCamera" variant="subhead" align="center">
            {albumFailed
              ? t.camera.albumFailed
              : log.isError
                ? t.common.genericError
                : ready
                  ? t.camera.frameHint
                  : t.camera.notReady}
          </Text>
        </View>
        {demo ? <View style={styles.demoBar}>{demo}</View> : null}
        <View style={styles.bottomBar}>
          <RoundAction
            icon="image-multiple-outline"
            label={t.camera.album}
            onPress={() => void openAlbum()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.camera.shutter}
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            onPress={() => void takePhoto()}
            style={({ pressed }) => [styles.shutter, pressed && styles.shutterPressed]}
          >
            <View style={styles.shutterInner} />
          </Pressable>
          <RoundAction
            icon="pencil-outline"
            label={t.camera.manual}
            onPress={() => void save(null)}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

function RoundAction({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.action}>
      <IconButton icon={icon} accessibilityLabel={label} onPress={onPress} />
      <Text color="onCamera" variant="caption" align="center">
        {label}
      </Text>
    </View>
  );
}

function SlotChips({ value, onChange }: { value: MealSlot; onChange: (s: MealSlot) => void }) {
  return (
    <View style={styles.wrap}>
      {SLOTS.map((s) => (
        <Chip key={s} label={t.slots[s]} selected={s === value} onPress={() => onChange(s)} />
      ))}
    </View>
  );
}

/** Demo：點一個樣本當作剛拍好的照片（假 AI 會回傳對應的結果） */
function DemoSamples({ onPick, disabled }: { onPick: (id: string) => void; disabled: boolean }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {DEMO_SAMPLE_IDS.map((id) => (
        <Chip
          key={id}
          label={t.mealSamples[id] ?? id}
          tone="butter"
          disabled={disabled}
          onPress={() => onPick(id)}
        />
      ))}
    </ScrollView>
  );
}

const SHUTTER = 76;

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: colors.cameraBg },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.lg },
  overlay: { flex: 1, justifyContent: 'space-between' },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  frameWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  frame: {
    width: '78%',
    aspectRatio: 1,
    borderRadius: radius.xl,
    borderWidth: stroke + 1,
    borderColor: colors.onCamera,
    borderStyle: 'dashed',
  },
  demoBar: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: space.lg,
    backgroundColor: colors.cameraScrim,
  },
  action: { width: 88, alignItems: 'center', gap: space.xs },
  shutter: {
    width: SHUTTER,
    height: SHUTTER,
    borderRadius: SHUTTER / 2,
    borderWidth: 5,
    borderColor: colors.onCamera,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: minTouch,
  },
  shutterPressed: { transform: [{ scale: 0.94 }] },
  shutterInner: {
    width: SHUTTER - 18,
    height: SHUTTER - 18,
    borderRadius: (SHUTTER - 18) / 2,
    backgroundColor: colors.primary,
  },
  panel: {
    margin: space.lg,
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  permission: { flexGrow: 1, justifyContent: 'center', gap: space.lg },
});
