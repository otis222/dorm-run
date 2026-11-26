import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { t } from '@/i18n/zh-TW';
import { colors, radius, shadow, space } from '@/theme/tokens';

import { spriteAssets } from './assetMap';

export type SpriteMood =
  'idle' | 'proud' | 'ok' | 'full' | 'oily' | 'sugary' | 'late' | 'energy' | 'cheer' | 'sleepy';

type SpriteProps = {
  mood?: SpriteMood;
  size: number;
  /** 對話泡泡文字 */
  line?: string;
  /** 泡泡在小精靈的哪一側 */
  bubbleSide?: 'top' | 'right';
};

/** 還債小精靈（戴運動頭帶的貓）：idle 上下浮動 2 秒一循環；換表情時彈跳一次（docs/04 §5） */
export function Sprite({ mood = 'idle', size, line, bubbleSide = 'top' }: SpriteProps) {
  const reduceMotion = useReducedMotion();
  const float = useSharedValue(0);
  const bounce = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      float.set(0);
      return;
    }
    float.set(
      withRepeat(
        withSequence(withTiming(-6, { duration: 1000 }), withTiming(0, { duration: 1000 })),
        -1,
      ),
    );
  }, [reduceMotion, float]);

  useEffect(() => {
    if (reduceMotion) return;
    bounce.set(withSequence(withTiming(1.12, { duration: 120 }), withSpring(1, { damping: 6 })));
  }, [mood, reduceMotion, bounce]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: float.get() }, { scale: bounce.get() }],
  }));

  return (
    <View style={[styles.wrap, bubbleSide === 'right' && styles.row]}>
      {line && bubbleSide === 'top' ? <Bubble line={line} /> : null}
      <Animated.View style={animated}>
        <Image
          source={spriteAssets[`sprite_${mood}`]}
          style={{ width: size, height: size }}
          contentFit="contain"
          accessibilityLabel={line ? `${t.sprite.label}：${line}` : t.sprite.label}
        />
      </Animated.View>
      {line && bubbleSide === 'right' ? <Bubble line={line} /> : null}
    </View>
  );
}

function Bubble({ line }: { line: string }) {
  return (
    <View style={styles.bubble} importantForAccessibility="no-hide-descendants">
      <Text variant="callout">{line}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row' },
  bubble: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    maxWidth: 260,
    flexShrink: 1,
    ...shadow.card,
  },
});
