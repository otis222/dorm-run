import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Card, Icon, Pill, Text, type IconName } from '@/components/ui';
import type { Post, PostBadge } from '@/domain/types';
import { usePostPhoto } from '@/features/social/hooks';
import { ProofMedia } from '@/components/proof';
import { t } from '@/i18n/zh-TW';
import { timeAgo } from '@/lib/time';
import { usePalette } from '@/theme/scheme';
import { radius, space } from '@/theme/tokens';

/** 徽章一律「圖示＋文字」（docs/04：狀態不能只靠顏色） */
const BADGE: Record<PostBadge, { icon: IconName; tone: 'sky' | 'mint' | 'butter' }> = {
  repaying: { icon: 'run', tone: 'sky' },
  repaid: { icon: 'check-circle-outline', tone: 'mint' },
  level_up: { icon: 'star-four-points', tone: 'butter' },
};

type PostCardProps = {
  post: Post;
  /** 自己的貼文：顯示可見範圍 */
  mine: boolean;
  now: number;
  /** 下方的反應列（T4.3） */
  children?: ReactNode;
};

/** S16 貼文卡：大頭（一律一般體型）、暱稱、時間、照片、說明、徽章；不顯示熱量與債的數字 */
export function PostCard({ post, mine, now, children }: PostCardProps) {
  const when = t.time.ago(timeAgo(post.createdAt, now));
  const badge = post.badge ? BADGE[post.badge] : null;
  const palette = usePalette();
  return (
    <Card>
      <View
        style={styles.header}
        accessible
        accessibilityLabel={t.feed.a11yPost(post.author.displayName, when)}
      >
        {post.author.avatar ? (
          <AvatarHead config={post.author.avatar} size={44} />
        ) : (
          <View style={[styles.noAvatar, { backgroundColor: palette.surfaceAlt }]}>
            <Icon name="account" size={24} color={palette.textMuted} />
          </View>
        )}
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>
            {post.author.displayName}
          </Text>
          <Text variant="footnote" color="textMuted" numberOfLines={1}>
            {mine ? `${when}・${t.feed.visibility[post.visibility]}` : when}
          </Text>
        </View>
        {badge && post.badge ? (
          <Pill label={t.feed.badge[post.badge]} tone={badge.tone} icon={badge.icon} />
        ) : null}
      </View>
      {post.media && (post.kind === 'repay_proof' || post.kind === 'duo_photo') ? (
        <ProofMedia post={post} />
      ) : post.media ? (
        <PostPhoto post={post} />
      ) : null}
      {post.caption ? <Text>{post.caption}</Text> : null}
      {children}
    </Card>
  );
}

function PostPhoto({ post }: { post: Post }) {
  const photo = usePostPhoto(post);
  const palette = usePalette();
  if (!photo.data) {
    return (
      <View style={[styles.photo, styles.photoEmpty, { backgroundColor: palette.surfaceAlt }]}>
        <Icon name="image-outline" size={32} color={palette.textMuted} />
      </View>
    );
  }
  return (
    <Image
      source={photo.data}
      style={[styles.photo, { backgroundColor: palette.surfaceAlt }]}
      contentFit="cover"
      transition={150}
      accessibilityLabel={t.feed.photo(post.author.displayName)}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  noAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.lg,
  },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
});
