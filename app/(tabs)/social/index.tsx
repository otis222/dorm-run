import { useState } from 'react';

import { Placeholder, Screen, Segmented, type SegmentOption } from '@/components/ui';
import { t } from '@/i18n/zh-TW';

type SocialSegment = 'feed' | 'ranking' | 'buddies';

const SEGMENTS: readonly SegmentOption<SocialSegment>[] = [
  { value: 'feed', label: t.social.segments.feed },
  { value: 'ranking', label: t.social.segments.ranking },
  { value: 'buddies', label: t.social.segments.buddies },
];

/** S16 動態牆（M4 T4.2 製作） */
export default function SocialScreen() {
  const [segment, setSegment] = useState<SocialSegment>('feed');

  return (
    <Screen>
      <Placeholder title={t.tabs.social} description={t.social.placeholder}>
        <Segmented
          options={SEGMENTS}
          value={segment}
          onChange={setSegment}
          accessibilityLabel={t.social.segmentsLabel}
        />
      </Placeholder>
    </Screen>
  );
}
