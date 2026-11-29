import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  IconButton,
  Placeholder,
  Screen,
  Segmented,
  Text,
  type SegmentOption,
} from '@/components/ui';
import { useFriendRequests } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { space } from '@/theme/tokens';

type SocialSegment = 'feed' | 'ranking' | 'buddies';

const SEGMENTS: readonly SegmentOption<SocialSegment>[] = [
  { value: 'feed', label: t.social.segments.feed },
  { value: 'ranking', label: t.social.segments.ranking },
  { value: 'buddies', label: t.social.segments.buddies },
];

/** 好友 tab：S16 動態（T4.2）｜S17 排行（T4.5）｜S18 動友（M5）；右上加好友（S22） */
export default function SocialScreen() {
  const [segment, setSegment] = useState<SocialSegment>('feed');
  const requests = useFriendRequests();

  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="largeTitle" accessibilityRole="header" style={styles.flex}>
          {t.tabs.social}
        </Text>
        <IconButton
          icon="account-plus-outline"
          accessibilityLabel={t.social.addFriend}
          dot={(requests.data?.length ?? 0) > 0}
          onPress={() => router.push('/friends' as Href)}
        />
      </View>
      <Segmented
        options={SEGMENTS}
        value={segment}
        onChange={setSegment}
        accessibilityLabel={t.social.segmentsLabel}
      />
      <Placeholder title={t.tabs.social} description={t.social.placeholder} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
