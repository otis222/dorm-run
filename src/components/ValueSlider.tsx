import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/Text';
import { colors, minTouch, motion, radius, space, stroke } from '@/theme/tokens';

const THUMB = 34;

export type ValueSliderProps = {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  /** 放手時（例：S02 拉過 90% 自動補滿） */
  onRelease?: (value: number) => void;
  orientation?: 'horizontal' | 'vertical';
  /** 每跨過這個間隔震一下（預設＝step） */
  hapticEvery?: number;
  /** 連續的 0–1 進度（UI thread），給需要跟手的動畫用 */
  progress?: SharedValue<number>;
  /** 拇指旁的數值氣泡 */
  bubbleText?: string;
  accessibilityLabel: string;
  /** 給螢幕閱讀器念的值 */
  accessibilityValueText: string;
  /** 軌道顏色（已填滿的部分） */
  fillColor?: string;
};

function snap(v: number, min: number, max: number, step: number): number {
  'worklet';
  const s = Math.round((v - min) / step) * step + min;
  // 避免 0.1 + 0.2 之類的浮點尾數
  return Math.min(max, Math.max(min, Math.round(s * 1000) / 1000));
}

function tick() {
  void Haptics.selectionAsync();
}

/** 自製滑桿：水平或直向、每格觸覺、數值氣泡、可被螢幕閱讀器調整（docs/04 §5） */
export function ValueSlider({
  min,
  max,
  step,
  value,
  onChange,
  onRelease,
  orientation = 'horizontal',
  hapticEvery,
  progress,
  bubbleText,
  accessibilityLabel,
  accessibilityValueText,
  fillColor = colors.primary,
}: ValueSliderProps) {
  const vertical = orientation === 'vertical';
  const [length, setLength] = useState(0);
  const len = useSharedValue(0);
  const frac = useSharedValue((value - min) / (max - min));
  const dragging = useSharedValue(false);
  const last = useSharedValue(value);
  const lastBucket = useSharedValue(Math.floor(value / (hapticEvery ?? step)));
  const every = hapticEvery ?? step;

  // 外部改值（直接輸入數字、自動補滿）時同步拇指位置
  useEffect(() => {
    if (dragging.get()) return;
    const f = (value - min) / (max - min);
    frac.set(withTiming(f, { duration: motion.transition }));
    last.set(value);
    lastBucket.set(Math.floor(value / every));
    progress?.set(withTiming(f, { duration: motion.transition }));
  }, [value, min, max, every, dragging, frac, last, lastBucket, progress]);

  function onLayout(e: LayoutChangeEvent) {
    const l = vertical ? e.nativeEvent.layout.height : e.nativeEvent.layout.width;
    setLength(l);
    len.set(l);
  }

  const update = (pos: number) => {
    'worklet';
    const l = len.get();
    if (l <= 0) return;
    const f = Math.min(1, Math.max(0, vertical ? 1 - pos / l : pos / l));
    frac.set(f);
    progress?.set(f);
    const v = snap(min + f * (max - min), min, max, step);
    if (v !== last.get()) {
      last.set(v);
      scheduleOnRN(onChange, v);
      const bucket = Math.floor(v / every);
      if (bucket !== lastBucket.get()) {
        lastBucket.set(bucket);
        scheduleOnRN(tick);
      }
    }
  };

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      dragging.set(true);
      update(vertical ? e.y : e.x);
    },
    onUpdate: (e) => {
      update(vertical ? e.y : e.x);
    },
    onFinalize: () => {
      dragging.set(false);
      if (onRelease) scheduleOnRN(onRelease, last.get());
    },
  });

  const thumbStyle = useAnimatedStyle(() => {
    const f = frac.get();
    const l = len.get();
    // 直向：上面是最大值
    return vertical
      ? { transform: [{ translateY: (1 - f) * l - THUMB / 2 }] }
      : { transform: [{ translateX: f * l - THUMB / 2 }] };
  });
  const fillStyle = useAnimatedStyle(() =>
    vertical ? { height: frac.get() * len.get() } : { width: frac.get() * len.get() },
  );

  const adjust = (dir: 1 | -1) => onChange(snap(value + dir * step, min, max, step));

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.hit, vertical ? styles.hitV : styles.hitH]}
        onLayout={onLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ min, max, now: value, text: accessibilityValueText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => adjust(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        <View style={[styles.track, vertical ? styles.trackV : styles.trackH]} />
        <Animated.View
          style={[
            styles.fill,
            vertical ? styles.fillV : styles.fillH,
            { backgroundColor: fillColor },
            fillStyle,
          ]}
        />
        <Animated.View
          style={[styles.thumb, vertical ? styles.thumbV : styles.thumbH, thumbStyle]}
          pointerEvents="none"
        >
          {bubbleText && length > 0 ? (
            <View
              style={[styles.bubble, vertical ? styles.bubbleV : styles.bubbleH]}
              importantForAccessibility="no-hide-descendants"
            >
              <Text variant="footnote" tight style={styles.bubbleText}>
                {bubbleText}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const TRACK = 14;

const styles = StyleSheet.create({
  hit: { justifyContent: 'center', alignItems: 'center' },
  hitH: { height: minTouch + space.xxl, width: '100%' },
  hitV: { width: minTouch + space.xxl, height: '100%' },
  track: {
    position: 'absolute',
    backgroundColor: colors.track,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderColor: colors.line,
  },
  trackH: { left: 0, right: 0, height: TRACK },
  trackV: { top: 0, bottom: 0, width: TRACK },
  fill: { position: 'absolute', borderRadius: radius.pill },
  fillH: { left: 0, height: TRACK },
  fillV: { bottom: 0, width: TRACK },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.surface,
    borderWidth: 3,
    borderBottomWidth: 6,
    borderColor: colors.ink,
  },
  thumbH: { left: 0 },
  thumbV: { top: 0 },
  bubble: {
    position: 'absolute',
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    minWidth: 68,
    alignItems: 'center',
  },
  bubbleH: { bottom: THUMB + 4, left: THUMB / 2 - 34 },
  bubbleV: { left: THUMB + 6, top: THUMB / 2 - 13 },
  bubbleText: { color: colors.surface },
});
