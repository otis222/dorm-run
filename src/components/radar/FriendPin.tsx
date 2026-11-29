import { StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Icon } from '@/components/ui';
import type { PresenceStatus, PublicProfile } from '@/domain/types';
import { colors, stroke, toneColors, type Tone } from '@/theme/tokens';

/** 狀態的顏色：運動中＝薄荷、想動＝奶油、只是開著＝天空藍 */
export const STATUS_TONE: Record<PresenceStatus, Extract<Tone, 'mint' | 'butter' | 'sky'>> = {
  moving: 'mint',
  want_move: 'butter',
  idle: 'sky',
};

type FriendPinProps = {
  person: PublicProfile;
  status: PresenceStatus;
  size: number;
};

/** 雷達上的好友：圓形大頭（一律一般體型）＋狀態色的外框 */
export function FriendPin({ person, status, size }: FriendPinProps) {
  const tone = toneColors[STATUS_TONE[status]];
  const outer = size + stroke * 4;
  return (
    <View
      style={[
        styles.ring,
        {
          width: outer,
          height: outer,
          borderRadius: outer / 2,
          backgroundColor: tone.bg,
          borderColor: tone.lip,
        },
      ]}
    >
      {person.avatar ? (
        <AvatarHead config={person.avatar} size={size} />
      ) : (
        <View style={[styles.none, { width: size, height: size, borderRadius: size / 2 }]}>
          <Icon name="account" size={Math.round(size * 0.55)} color={colors.textMuted} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center', borderWidth: stroke },
  none: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
});
