import { StyleSheet, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { Icon, Text } from '@/components/ui';
import type { BoardEntry } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { SchemeProvider } from '@/theme/scheme';
import { colors, radius, shadow, space, toneColors } from '@/theme/tokens';

/** 台座：No.1 最高（butter）、No.2（sky）、No.3（rose） */
const STEP = [
  { height: 92, tone: toneColors.butter },
  { height: 70, tone: toneColors.sky },
  { height: 54, tone: toneColors.rose },
] as const;

type PodiumProps = {
  /** 前三名（依名次） */
  top: readonly BoardEntry[];
  myId: string | undefined;
  scoreLabel: (score: number) => string;
};

/** S17 頒獎台：No.1 中間最高、No.2 右、No.3 左（照稿）；大頭一律一般體型 */
export function Podium({ top, myId, scoreLabel }: PodiumProps) {
  // 畫面由左到右：第 3、第 1、第 2
  const slots = [top[2], top[0], top[1]];
  return (
    <View style={styles.row}>
      {slots.map((e, i) => {
        const place = i === 1 ? 0 : i === 2 ? 1 : 2;
        const step = STEP[place];
        if (!e || !step) return <View key={`empty-${i}`} style={styles.slot} />;
        const mine = e.userId === myId;
        return (
          <View
            key={e.userId}
            style={styles.slot}
            accessible
            accessibilityLabel={t.board.a11y(e.rank, e.displayName, scoreLabel(e.score))}
          >
            {place === 0 ? <Icon name="crown" size={26} color={colors.butterLip} /> : null}
            {e.avatar ? <AvatarHead config={e.avatar} size={place === 0 ? 64 : 52} /> : null}
            <Text variant="subhead" numberOfLines={1} align="center">
              {mine ? t.board.me : e.displayName}
            </Text>
            <Text variant="caption" color="textMuted" numberOfLines={1} align="center">
              {scoreLabel(e.score)}
            </Text>
            <View style={[styles.step, { height: step.height, backgroundColor: step.tone.bg }]}>
              {/* 粉彩台座上一律墨色字（夜間也是） */}
              <SchemeProvider scheme="day">
                <Text variant="title1" num="black">
                  {e.rank}
                </Text>
              </SchemeProvider>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  slot: { flex: 1, alignItems: 'center', gap: space.xs },
  step: {
    alignSelf: 'stretch',
    marginTop: space.xs,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    ...shadow.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
