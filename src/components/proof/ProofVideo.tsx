import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui';
import { t } from '@/i18n/zh-TW';
import { colors, minTouch, radius } from '@/theme/tokens';

type ProofVideoProps = {
  uri: string;
  /** S13 預覽自動播；動態牆上要按才播（避免一次播一堆） */
  autoPlay?: boolean;
  accessibilityLabel?: string;
};

/** 5 秒證明影片：靜音、重複播放、cover 鋪滿 3:4 框（貼紙由 ProofFrame 疊上） */
export function ProofVideo({ uri, autoPlay = false, accessibilityLabel }: ProofVideoProps) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    if (autoPlay) p.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={() => (isPlaying ? player.pause() : player.play())}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (isPlaying ? t.proof.pause : t.proof.play)}
    >
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        surfaceType="textureView"
      />
      {!isPlaying ? (
        <View style={styles.playWrap} pointerEvents="none">
          <View style={styles.play}>
            <Icon name="play" size={30} color={colors.onCamera} />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  playWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: minTouch + 12,
    height: minTouch + 12,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cameraScrim,
  },
});
