import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** 掃一圈 4 秒（慢慢轉，不閃爍） */
const TURN_MS = 4000;
/** 扇形角度 */
const WEDGE_DEG = 70;

/** 扇形路徑：從正上方往順時針 WEDGE_DEG 度 */
function wedgePath(r: number): string {
  const a = (WEDGE_DEG * Math.PI) / 180;
  const x = r + r * Math.sin(a);
  const y = r - r * Math.cos(a);
  return `M ${r} ${r} L ${r} 0 A ${r} ${r} 0 0 1 ${x} ${y} Z`;
}

/** 雷達掃描動畫（裝飾，不攔觸控）；系統開「減少動態」時不轉 */
export function RadarSweep({ size }: { size: number }) {
  const reduceMotion = useReducedMotion();
  const turn = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(turn);
      turn.set(0);
      return undefined;
    }
    turn.set(withRepeat(withTiming(360, { duration: TURN_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [reduceMotion, turn]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  const r = size / 2;

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.sweep, { width: size, height: size, marginLeft: -r, marginTop: -r }, style]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.mint} stopOpacity="0.45" />
            <Stop offset="1" stopColor={colors.mint} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d={wedgePath(r)} fill="url(#sweep)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sweep: { position: 'absolute', left: '50%', top: '50%' },
});
