import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Sprite } from '@/components/avatar';
import { localPhotoSource } from '@/components/meal';
import { ProofFrame, ProofVideo } from '@/components/proof';
import {
  Button,
  Chip,
  Icon,
  IconButton,
  Screen,
  Segmented,
  Text,
  TextField,
} from '@/components/ui';
import { SocialError } from '@/data/repos/errors';
import {
  PROOF_ASPECT,
  PROOF_CAPTION_MAX,
  PROOF_MAX_BYTES,
  PROOF_VIDEO_BITRATE,
  PROOF_VIDEO_SECONDS,
  STICKER_STEP,
  defaultStickers,
  makeOverlay,
  proofPostKind,
  resizeSticker,
  type ProofMode,
} from '@/domain/proof';
import {
  DEFAULT_AVATAR,
  type AvatarConfig,
  type ProofSticker,
  type Visibility,
} from '@/domain/types';
import { useMyProfile, useTask } from '@/features/game/hooks';
import { socialErrorMessage, useFriends, useShareProof } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { env } from '@/lib/env';
import { goBack } from '@/lib/nav';
import { compressPhoto } from '@/lib/photo';
import { useShareSettings } from '@/stores/share';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

type Media = { uri: string; type: 'image' | 'video' };

const MODES: readonly ProofMode[] = ['video', 'photo', 'duo'];
const SHUTTER = 76;
/** 取景框最寬（平板、網頁不要大到看不清楚整體） */
const MAX_BOX = 420;

/**
 * S13 證明拍攝（選填）：5 秒影片｜照片｜雙人合照 → 預覽（拖曳角色頭貼蓋住臉、放大縮小）
 * → 說明、可見範圍 → 上傳成 repay_proof／duo_photo 動態（徽章依任務狀態）。
 * 畫面一律 3:4；影片不錄聲音、最長 5 秒、≤ 5 MB；頭貼不燒進檔案，播放時才疊上。
 */
export default function ProofScreen() {
  // iOS 原生 fullScreenModal 量不到根 Provider 的安全區（F01：相機、餐後反應頁在 iPhone 上
  // 安全區變 0），在 modal 裡自己包一層 Provider
  return (
    <SafeAreaProvider>
      <Proof />
    </SafeAreaProvider>
  );
}

function Proof() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const task = useTask(id).data;
  const me = useMyProfile().data;
  const friends = useFriends().data;
  const partner = task?.partnerId ? (friends?.find((f) => f.id === task.partnerId) ?? null) : null;
  const myAvatar = me?.avatar ?? DEFAULT_AVATAR;
  const partnerAvatar = partner?.avatar ?? null;
  const [mode, setMode] = useState<ProofMode>('video');
  const [media, setMedia] = useState<Media | null>(null);
  const [stickers, setStickers] = useState<ProofSticker[]>([]);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Screen scroll={false} edges={['top', 'bottom']} contentStyle={styles.center}>
        <Sprite size={140} mood="cheer" line={t.proof.done} />
        <Button icon="arrow-left" label={t.proof.backToTask} onPress={() => goBack()} />
      </Screen>
    );
  }

  if (media && task) {
    return (
      <Review
        media={media}
        mode={mode}
        taskId={task.id}
        stickers={stickers}
        onStickers={setStickers}
        onRetake={() => setMedia(null)}
        onDone={() => setDone(true)}
      />
    );
  }

  return (
    <Capture
      mode={mode}
      onMode={setMode}
      myAvatar={myAvatar}
      partnerAvatar={partnerAvatar}
      onCaptured={(m) => {
        setMedia(m);
        setStickers(defaultStickers(mode, myAvatar, partnerAvatar));
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// 拍：3:4 取景、拍照亭框、5 秒錄影
// ---------------------------------------------------------------------------
function Capture({
  mode,
  onMode,
  myAvatar,
  partnerAvatar,
  onCaptured,
}: {
  mode: ProofMode;
  onMode: (m: ProofMode) => void;
  myAvatar: AvatarConfig;
  partnerAvatar: AvatarConfig | null;
  onCaptured: (m: Media) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [wrap, setWrap] = useState({ width: 0, height: 0 });
  // 3:4 的取景框塞進剩下的空間（矮螢幕也不會蓋到快門）
  const boxWidth = Math.max(0, Math.min(wrap.width, wrap.height * PROOF_ASPECT, MAX_BOX));
  const guides = defaultStickers(mode, myAvatar, partnerAvatar);
  const canDuo = partnerAvatar !== null;

  useEffect(() => {
    if (!recording) return undefined;
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.min(PROOF_VIDEO_SECONDS, Math.floor((Date.now() - started) / 1000)));
    }, 250);
    return () => clearInterval(timer);
  }, [recording]);

  async function shoot() {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      if (photo?.uri) onCaptured({ uri: await compressPhoto(photo.uri), type: 'image' });
    } finally {
      setBusy(false);
    }
  }

  async function record() {
    if (!camera.current || !ready) return;
    if (recording) {
      camera.current.stopRecording();
      return;
    }
    setElapsed(0);
    setRecording(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const video = await camera.current.recordAsync({
        maxDuration: PROOF_VIDEO_SECONDS,
        maxFileSize: PROOF_MAX_BYTES,
        // iOS 要指定編碼才吃得到 videoBitrate；H.264 兩邊都播得了
        ...(Platform.OS === 'ios' ? { codec: 'avc1' as const } : {}),
      });
      if (video?.uri) onCaptured({ uri: video.uri, type: 'video' });
    } finally {
      setRecording(false);
    }
  }

  return (
    <View style={styles.dark}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="close" accessibilityLabel={t.proof.close} onPress={() => goBack()} />
          <Text
            variant="headline"
            color="onCamera"
            align="center"
            accessibilityRole="header"
            style={styles.flex}
          >
            {t.proof.title}
          </Text>
          <IconButton
            icon="camera-flip-outline"
            accessibilityLabel={t.proof.flip}
            onPress={() => !recording && setFacing((f) => (f === 'front' ? 'back' : 'front'))}
          />
        </View>

        <View style={styles.modes} accessibilityLabel={t.proof.modesLabel}>
          {MODES.map((m) => (
            <Chip
              key={m}
              label={t.proof.modes[m]}
              selected={mode === m}
              disabled={recording || (m === 'duo' && !canDuo)}
              onPress={() => onMode(m)}
            />
          ))}
        </View>
        {!canDuo ? (
          <Text variant="caption" color="onCamera" align="center">
            {t.proof.duoNeedsPartner}
          </Text>
        ) : null}

        <View
          style={styles.cameraWrap}
          onLayout={(e) =>
            setWrap({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
          }
        >
          <View style={{ width: boxWidth }}>
            <ProofFrame stickers={[]}>
              {permission?.granted ? (
                <CameraView
                  ref={camera}
                  style={StyleSheet.absoluteFill}
                  facing={facing}
                  mode={mode === 'video' ? 'video' : 'picture'}
                  mute
                  videoQuality="720p"
                  videoBitrate={PROOF_VIDEO_BITRATE}
                  onCameraReady={() => setReady(true)}
                />
              ) : (
                <View style={styles.permission}>
                  <Sprite size={84} mood="ok" />
                  <Text variant="headline" align="center">
                    {t.proof.permissionTitle}
                  </Text>
                  <Text variant="footnote" color="textMuted" align="center">
                    {t.proof.permissionBody}
                  </Text>
                  {permission && !permission.canAskAgain ? (
                    <Button
                      icon="cog-outline"
                      label={t.camera.permissionSettings}
                      onPress={() => void Linking.openSettings()}
                    />
                  ) : (
                    <Button
                      icon="camera"
                      label={t.camera.permissionAllow}
                      onPress={() => void requestPermission()}
                    />
                  )}
                </View>
              )}
              {permission?.granted
                ? guides.map((g, i) => (
                    <View
                      key={i}
                      pointerEvents="none"
                      style={[
                        styles.guide,
                        {
                          left: `${(g.x - g.size / 2) * 100}%`,
                          top: `${(g.y - (g.size / 2) * PROOF_ASPECT) * 100}%`,
                          width: `${g.size * 100}%`,
                        },
                      ]}
                    />
                  ))
                : null}
              {recording ? (
                <View style={styles.recBadge} accessibilityLiveRegion="polite">
                  <View style={styles.recDot} />
                  <Text variant="subhead" color="onCamera">
                    {t.proof.recording(PROOF_VIDEO_SECONDS - elapsed)}
                  </Text>
                </View>
              ) : null}
            </ProofFrame>
          </View>
        </View>

        <Text variant="footnote" color="onCamera" align="center">
          {mode === 'video' ? `${t.proof.guide}・${t.proof.noAudio}` : t.proof.guide}
        </Text>

        <View style={styles.shutterRow}>
          <View style={styles.side}>
            {env.demoMode && !recording ? (
              <Button
                kind="secondary"
                icon="image-outline"
                label={t.proof.sample}
                onPress={() => onCaptured({ uri: 'sample:salad', type: 'image' })}
              />
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              mode === 'video' ? (recording ? t.proof.stop : t.proof.record) : t.proof.shoot
            }
            accessibilityState={{ disabled: !ready || busy }}
            disabled={!ready || busy}
            onPress={() => void (mode === 'video' ? record() : shoot())}
            style={({ pressed }) => [
              styles.shutter,
              !ready && styles.shutterOff,
              pressed && styles.shutterPressed,
            ]}
          >
            {mode === 'video' && recording ? (
              <View style={styles.stopSquare} />
            ) : (
              <View style={styles.shutterInner}>
                {mode === 'video' ? <Icon name="video" size={26} /> : null}
              </View>
            )}
          </Pressable>
          <View style={styles.side} />
        </View>
      </SafeAreaView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// 預覽：拖頭貼、放大縮小、說明、可見範圍、上傳
// ---------------------------------------------------------------------------
function Review({
  media,
  mode,
  taskId,
  stickers,
  onStickers,
  onRetake,
  onDone,
}: {
  media: Media;
  mode: ProofMode;
  taskId: string;
  stickers: ProofSticker[];
  onStickers: (s: ProofSticker[]) => void;
  onRetake: () => void;
  onDone: () => void;
}) {
  const share = useShareProof();
  const lastChoice = useShareSettings((s) => s.lastChoice);
  const [visibility, setVisibility] = useState<Visibility>(
    lastChoice === 'friends' ? 'friends' : 'close_friends',
  );
  const [caption, setCaption] = useState('');
  const [selected, setSelected] = useState<number | null>(stickers.length > 0 ? 0 : null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const photo = media.type === 'image' ? localPhotoSource(media.uri) : null;
  // 3:4 的框塞進剩下的空間（整頁不捲動，拖頭貼時不會跟著捲）
  const frameWidth = Math.max(0, Math.min(box.width, box.height * PROOF_ASPECT));

  function resize(delta: number) {
    if (selected === null) return;
    onStickers(stickers.map((s, i) => (i === selected ? resizeSticker(s, delta) : s)));
  }

  function upload() {
    share.mutate(
      {
        taskId,
        kind: proofPostKind(mode),
        media,
        overlay: makeOverlay(stickers),
        visibility,
        caption: caption.trim() || null,
      },
      { onSuccess: onDone },
    );
  }

  const error = share.error
    ? share.error instanceof SocialError
      ? socialErrorMessage(share.error)
      : t.proof.failed
    : null;

  return (
    <Screen scroll={false} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="arrow-left" accessibilityLabel={t.proof.retake} onPress={onRetake} />
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t.proof.reviewTitle}
        </Text>
      </View>

      <View
        style={styles.reviewBox}
        onLayout={(e) =>
          setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
        }
      >
        {frameWidth > 0 ? (
          <View style={{ width: frameWidth }}>
            <ProofFrame
              stickers={stickers}
              editable
              selected={selected}
              onSelect={setSelected}
              onChange={(i, next) => onStickers(stickers.map((s, j) => (j === i ? next : s)))}
              accessibilityLabel={t.proof.a11yFrame}
            >
              {media.type === 'video' ? (
                <ProofVideo uri={media.uri} autoPlay />
              ) : photo ? (
                <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : null}
            </ProofFrame>
          </View>
        ) : null}
      </View>

      <View style={styles.row}>
        <Text variant="footnote" color="textMuted" style={styles.flex}>
          {t.proof.stickerHint}
        </Text>
        <IconButton
          icon="magnify-minus-outline"
          accessibilityLabel={t.proof.smaller}
          onPress={() => resize(-STICKER_STEP)}
        />
        <IconButton
          icon="magnify-plus-outline"
          accessibilityLabel={t.proof.bigger}
          onPress={() => resize(STICKER_STEP)}
        />
      </View>

      <TextField
        label={t.proof.captionLabel}
        value={caption}
        onChangeText={setCaption}
        maxLength={PROOF_CAPTION_MAX}
        returnKeyType="done"
      />
      <Segmented
        options={(['close_friends', 'friends'] as const).map((v) => ({
          value: v,
          label: t.feed.visibility[v],
        }))}
        value={visibility === 'friends' ? 'friends' : 'close_friends'}
        onChange={setVisibility}
        accessibilityLabel={t.proof.visibilityLabel}
      />
      <View style={styles.note}>
        <Icon name="shield-lock-outline" size={20} />
        <Text variant="footnote" style={styles.flex}>
          {t.proof.privacy}
        </Text>
      </View>
      {error ? (
        <Text variant="footnote" color="textMuted" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            icon="camera-retake-outline"
            label={t.proof.retake}
            disabled={share.isPending}
            onPress={onRetake}
          />
        </View>
        <View style={styles.flex}>
          <Button
            icon="cloud-upload-outline"
            label={share.isPending ? t.proof.uploading : t.proof.upload}
            disabled={share.isPending}
            onPress={upload}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl },
  dark: { flex: 1, backgroundColor: colors.cameraBg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  modes: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingVertical: space.sm,
  },
  cameraWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: space.lg,
    marginVertical: space.sm,
  },
  permission: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.lg,
    backgroundColor: colors.bg,
  },
  guide: {
    position: 'absolute',
    aspectRatio: 1,
    borderRadius: radius.pill,
    borderWidth: stroke + 1,
    borderStyle: 'dashed',
    borderColor: colors.onCamera,
  },
  recBadge: {
    position: 'absolute',
    top: space.md,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.cameraScrim,
  },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
  },
  side: { flex: 1, alignItems: 'center' },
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
  shutterOff: { opacity: 0.5 },
  shutterPressed: { transform: [{ scale: 0.94 }] },
  shutterInner: {
    width: SHUTTER - 18,
    height: SHUTTER - 18,
    borderRadius: (SHUTTER - 18) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  stopSquare: {
    width: SHUTTER / 2.6,
    height: SHUTTER / 2.6,
    borderRadius: radius.sm / 2,
    backgroundColor: colors.primary,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  reviewBox: { flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
});
