import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Button, Chip, IconButton, Sheet, Text, TextField } from '@/components/ui';
import type { Post, PostComment } from '@/domain/types';
import { useAddComment, useComments, useDeleteComment } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { timeAgo } from '@/lib/time';
import { usePalette } from '@/theme/scheme';
import { space } from '@/theme/tokens';

type CommentsSheetProps = {
  post: Post | null;
  myId: string | undefined;
  now: number;
  onClose: () => void;
};

/** S16 留言：列表（舊到新）＋文字留言；可刪自己的留言，或自己貼文下的留言 */
export function CommentsSheet({ post, myId, now, onClose }: CommentsSheetProps) {
  const comments = useComments(post?.id ?? null);
  const add = useAddComment();
  const remove = useDeleteComment();
  const [draft, setDraft] = useState('');
  const canSend = draft.trim().length > 0 && !add.isPending;
  const palette = usePalette();

  function send() {
    if (!post || !canSend) return;
    add.mutate({ postId: post.id, body: draft }, { onSuccess: () => setDraft('') });
  }

  function close() {
    setDraft('');
    add.reset();
    onClose();
  }

  const canDelete = (c: PostComment) => c.author.id === myId || post?.author.id === myId;

  return (
    <Sheet visible={post !== null} title={t.comments.title} onClose={close}>
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {comments.isPending ? (
          <ActivityIndicator color={palette.text} />
        ) : (comments.data?.length ?? 0) === 0 ? (
          <Text color="textMuted">{t.comments.empty}</Text>
        ) : (
          comments.data?.map((c) => (
            <View key={c.id} style={styles.item}>
              {c.author.avatar ? <AvatarHead config={c.author.avatar} size={32} /> : null}
              <View style={styles.flex}>
                <Text variant="footnote" color="textMuted">
                  {`${c.author.displayName}・${t.time.ago(timeAgo(c.createdAt, now))}`}
                </Text>
                <Text>{c.body ?? ''}</Text>
              </View>
              {canDelete(c) ? (
                <IconButton
                  icon="trash-can-outline"
                  size={18}
                  accessibilityLabel={t.comments.delete(c.author.displayName)}
                  onPress={() => post && remove.mutate({ commentId: c.id, postId: post.id })}
                />
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quick}
        accessibilityLabel={t.comments.quickLabel}
        keyboardShouldPersistTaps="handled"
      >
        {t.comments.quick.map((phrase) => (
          <Chip
            key={phrase}
            label={phrase}
            tone="butter"
            selected={draft === phrase}
            onPress={() => setDraft(phrase)}
          />
        ))}
      </ScrollView>
      <TextField
        label={t.comments.label}
        hint={t.comments.hint}
        value={draft}
        onChangeText={setDraft}
        maxLength={200}
        multiline
        error={add.isError ? t.comments.failed : null}
      />
      <Button icon="send" label={t.comments.send} disabled={!canSend} onPress={send} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { maxHeight: 320 },
  listContent: { gap: space.md, paddingVertical: space.xs },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  quick: { gap: space.sm, paddingVertical: space.xs },
});
