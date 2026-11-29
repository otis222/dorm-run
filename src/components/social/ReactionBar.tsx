import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { REACTION_KINDS, canReact } from '@/domain/social';
import type { Post, ReactionKind } from '@/domain/types';
import { useSetReaction } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { colors, radius, space, stroke } from '@/theme/tokens';

type ReactionBarProps = {
  post: Post;
  myId: string | undefined;
  onComments: () => void;
};

/**
 * 👍 讚、😂 笑、🔥 加油、👀 圍觀、🤨 質疑（發文者吐槽強度 0 或自己的貼文不顯示）＋ 💬 留言。
 * 再點一次收回；按下輕觸覺（docs/04：反應 light impact）。
 */
export function ReactionBar({ post, myId, onComments }: ReactionBarProps) {
  const setReaction = useSetReaction();

  function toggle(kind: ReactionKind) {
    const on = !post.myReactions.includes(kind);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setReaction.mutate({ postId: post.id, kind, on });
  }

  return (
    <View style={styles.row}>
      {REACTION_KINDS.filter((k) => canReact(post, k, myId)).map((kind) => {
        const n = post.reactions[kind] ?? 0;
        const mine = post.myReactions.includes(kind);
        return (
          <Pressable
            key={kind}
            onPress={() => toggle(kind)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityState={{ selected: mine }}
            accessibilityLabel={t.reactions.a11y(t.reactions.label[kind], n, mine)}
            style={({ pressed }) => [
              styles.chip,
              mine && styles.chipMine,
              pressed && styles.pressed,
            ]}
          >
            <Text variant="callout" tight>
              {t.reactions.emoji[kind]}
            </Text>
            {n > 0 ? (
              <Text variant="footnote" tight>
                {n}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
      <Pressable
        onPress={onComments}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={t.reactions.comments(post.commentCount)}
        style={({ pressed }) => [styles.chip, styles.comment, pressed && styles.pressed]}
      >
        <Text variant="callout" tight>
          💬
        </Text>
        {post.commentCount > 0 ? (
          <Text variant="footnote" tight>
            {post.commentCount}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    minHeight: 40,
    minWidth: 44,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  chipMine: { backgroundColor: colors.butterSoft, borderColor: colors.butterLip },
  comment: { marginLeft: 'auto' },
  pressed: { transform: [{ scale: 0.95 }] },
});
