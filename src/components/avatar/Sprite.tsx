import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
import { colors, radius, space, stroke } from '@/theme/tokens';

import { spriteAssets } from './assetMap';

export type SpriteMood =
  'idle' | 'proud' | 'ok' | 'full' | 'oily' | 'sugary' | 'late' | 'energy' | 'cheer' | 'sleepy';

type SpriteProps = {
  mood?: SpriteMood;
  size: number;
  /** 對話泡泡文字 */
  line?: string;
  /** 泡泡在小精靈的哪一側 */
  bubbleSide?: 'top' | 'right' | 'left';
  /** 點小精靈（例：換一句台詞） */
  onPress?: () => void;
  /** 改變這個值就彈跳一次（例：輪播到新台詞） */
  bounceKey?: string | number;
};

/** 還債小精靈（戴條紋頭帶的紫色貓咪，2026-12-04 F08 換圖）：idle 上下浮動 2 秒一循環；換表情／台詞時彈跳一次（docs/04 §5） */
export function Sprite({
  mood = 'idle',
  size,
  line,
  bubbleSide = 'top',
  onPress,
  bounceKey,
}: SpriteProps) {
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
  }, [mood, bounceKey, reduceMotion, bounce]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: float.get() }, { scale: bounce.get() }],
  }));

  const label = line ? `${t.sprite.label}：${line}` : t.sprite.label;
  const image = (
    <Animated.View style={animated}>
      <Image
        source={spriteAssets[`sprite_${mood}`]}
        style={{ width: size, height: size }}
        contentFit="contain"
        accessibilityLabel={onPress ? undefined : label}
      />
    </Animated.View>
  );

  return (
    <View
      style={[
        styles.wrap,
        bubbleSide === 'right' && styles.row,
        bubbleSide === 'left' && styles.rowReverse,
      ]}
    >
      {line && bubbleSide === 'top' ? <Bubble line={line} tail="down" /> : null}
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          hitSlop={8}
        >
          {image}
        </Pressable>
      ) : (
        image
      )}
      {line && bubbleSide !== 'top' ? (
        <Bubble line={line} tail={bubbleSide === 'right' ? 'left' : 'right'} />
      ) : null}
    </View>
  );
}

function Bubble({ line, tail }: { line: string; tail: 'down' | 'left' | 'right' }) {
  return (
    <View style={styles.bubble} importantForAccessibility="no-hide-descendants">
      <Text variant="callout">{line}</Text>
      <View
        style={[
          styles.tail,
          tail === 'down' && styles.tailDown,
          tail === 'left' && styles.tailLeft,
          tail === 'right' && styles.tailRight,
        ]}
      />
    </View>
  );
}

const TAIL = 14;

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md },
  row: { flexDirection: 'row' },
  rowReverse: { flexDirection: 'row-reverse' },
  bubble: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderColor: colors.ink,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    maxWidth: 260,
    flexShrink: 1,
  },
  tail: {
    position: 'absolute',
    width: TAIL,
    height: TAIL,
    backgroundColor: colors.surface,
    borderColor: colors.ink,
    transform: [{ rotate: '45deg' }],
  },
  tailDown: {
    bottom: -TAIL / 2 - 1,
    alignSelf: 'center',
    left: '50%',
    marginLeft: -TAIL / 2,
    borderRightWidth: stroke,
    borderBottomWidth: stroke,
  },
  tailLeft: {
    left: -TAIL / 2 - 1,
    top: '50%',
    marginTop: -TAIL / 2,
    borderLeftWidth: stroke,
    borderBottomWidth: stroke,
  },
  tailRight: {
    right: -TAIL / 2 - 1,
    top: '50%',
    marginTop: -TAIL / 2,
    borderRightWidth: stroke,
    borderTopWidth: stroke,
  },
});
