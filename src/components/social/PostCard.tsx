import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Card, Chip, Icon, Pill, Text, type IconName } from '@/components/ui';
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
  /**
   * 「還債中」的貼文：徽章下方的「邀請」（PRD S16「揪他一起動」）。
   * 好友的 → 揪他一起；自己的 → 找朋友加進我正在做的任務。要不要出現、按了去哪由動態牆決定。
   */
  invite?: { onPress: () => void; accessibilityLabel: string };
};

/** S16 貼文卡：大頭（一律一般體型）、暱稱、時間、照片、說明、徽章；不顯示熱量與債的數字 */
export function PostCard({ post, mine, now, children, invite }: PostCardProps) {
  const when = t.time.ago(timeAgo(post.createdAt, now));
  const badge = post.badge ? BADGE[post.badge] : null;
  const palette = usePalette();
  return (
    <Card>
      <View style={styles.header}>
        {/* 大頭＋暱稱＋時間讀成一句；徽章和「邀請」分開，讀屏才點得到按鈕 */}
        <View
          style={styles.who}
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
        </View>
        {badge && post.badge ? (
          <View style={styles.side}>
            <Pill label={t.feed.badge[post.badge]} tone={badge.tone} icon={badge.icon} />
            {invite ? (
              <Chip
                label={t.feed.invite}
                icon="account-multiple-plus-outline"
                tone="primary"
                accessibilityLabel={invite.accessibilityLabel}
                onPress={invite.onPress}
              />
            ) : null}
          </View>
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
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  /** 徽章與「邀請」靠右上下疊；字級放大時跟著變高，不擠暱稱 */
  side: { alignItems: 'flex-end', gap: space.sm },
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
