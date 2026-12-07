import { Card, Segmented, Text, TextField, type SegmentOption } from '@/components/ui';
import { useFriends } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import type { ShareChoice } from '@/stores/share';

const CHOICES: readonly SegmentOption<ShareChoice>[] = [
  { value: 'none', label: t.share.choices.none },
  { value: 'private', label: t.share.choices.private },
  { value: 'close_friends', label: t.share.choices.close_friends },
  { value: 'friends', label: t.share.choices.friends },
];

type ShareCardProps = {
  choice: ShareChoice;
  onChoice: (choice: ShareChoice) => void;
  caption: string;
  onCaption: (caption: string) => void;
};

/** S09 分享：不分享／私人／摯友／好友＋選填說明（只分享照片和說明，不分享熱量與債） */
export function ShareCard({ choice, onChoice, caption, onCaption }: ShareCardProps) {
  const friends = useFriends();
  // F03：選「摯友」卻還沒有任何 ☆ 摯友 → 這則其實只有自己看得到，先講清楚（不改預設、不放寬範圍）
  const noCloseFriends =
    choice === 'close_friends' &&
    friends.isSuccess &&
    friends.data.length > 0 &&
    !friends.data.some((f) => f.isClose);
  return (
    <Card>
      <Text variant="headline">{t.share.title}</Text>
      <Segmented
        options={CHOICES}
        value={choice}
        onChange={onChoice}
        accessibilityLabel={t.share.label}
      />
      <Text variant="footnote" color="textMuted">
        {t.share.explain[choice]}
      </Text>
      {noCloseFriends ? (
        <Text variant="footnote" accessibilityLiveRegion="polite">
          {t.share.noCloseFriends}
        </Text>
      ) : null}
      {choice !== 'none' ? (
        <TextField
          label={t.share.captionLabel}
          hint={t.share.captionHint}
          value={caption}
          onChangeText={onCaption}
          maxLength={140}
          multiline
        />
      ) : null}
    </Card>
  );
}
