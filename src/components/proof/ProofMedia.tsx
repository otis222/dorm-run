import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui';
import type { Post } from '@/domain/types';
import { usePostPhoto } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { colors } from '@/theme/tokens';

import { ProofFrame } from './ProofFrame';
import { ProofVideo } from './ProofVideo';

/** 動態牆上的證明（repay_proof／duo_photo）：3:4 照片或 5 秒影片＋遮臉頭貼 */
export function ProofMedia({ post }: { post: Post }) {
  const source = usePostPhoto(post);
  const stickers = post.overlay?.stickers ?? [];
  const isVideo = post.media?.type === 'video';
  const uri =
    source.data && typeof source.data === 'object' && 'uri' in source.data ? source.data.uri : null;

  return (
    <View style={styles.wrap}>
      <ProofFrame
        stickers={stickers}
        accessibilityLabel={
          isVideo
            ? t.feed.proofVideo(post.author.displayName)
            : t.feed.photo(post.author.displayName)
        }
      >
        {!source.data ? (
          <View style={styles.empty}>
            <Icon
              name={isVideo ? 'video-outline' : 'image-outline'}
              size={32}
              color={colors.textMuted}
            />
          </View>
        ) : isVideo && uri ? (
          <ProofVideo uri={uri} />
        ) : (
          <Image
            source={source.data}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
          />
        )}
      </ProofFrame>
    </View>
  );
}

const styles = StyleSheet.create({
  // 3:4 直的：平板、網頁上不要大到一則就佔滿整頁
  wrap: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  empty: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
});
