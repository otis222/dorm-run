import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui';
import { colors, motion } from '@/theme/tokens';

const ICONS: readonly IconName[] = ['star-four-points', 'circle', 'heart', 'leaf'];
const TINTS = [
  colors.butterLip,
  colors.mintLip,
  colors.roseLip,
  colors.skyLip,
  colors.lilacLip,
  colors.warmLip,
] as const;

type Particle = {
  icon: IconName;
  color: string;
  size: number;
  /** 噴出去的位置（佔半徑的比例） */
  x: number;
  y: number;
  spin: number;
};

/** 固定的排法（黃金角），不用亂數：每次看起來都平均、測試也穩定 */
function particlesOf(count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = i * 2.39996;
    const reach = 0.55 + 0.45 * ((i * 7) % 10) * 0.1;
    return {
      icon: ICONS[i % ICONS.length] ?? 'circle',
      color: TINTS[i % TINTS.length] ?? colors.butterLip,
      size: 10 + ((i * 5) % 4) * 4,
      x: Math.cos(angle) * reach,
      y: Math.sin(angle) * reach,
      spin: (i % 2 === 0 ? 1 : -1) * (90 + (i % 3) * 60),
    };
  });
}

const FULL = particlesOf(26);
const SMALL = particlesOf(12);

type CelebrateProps = {
  /** 往外噴多遠（pt） */
  radius: number;
  /** 少一點亮片（例：先還一部分） */
  small?: boolean;
  delay?: number;
};

/**
 * 獎勵特效：亮片從中心噴一次，1.5 秒內飄落消失，不循環、不閃爍。
 * 放在要慶祝的東西旁邊（父層要有大小），純裝飾、不擋觸控；減少動態時不出現。
 */
export function Celebrate({ radius, small = false, delay = 0 }: CelebrateProps) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.set(0);
    progress.set(
      withDelay(
        delay,
        withTiming(1, { duration: motion.celebrate, easing: Easing.out(Easing.cubic) }),
      ),
    );
  }, [reduceMotion, delay, progress]);

  if (reduceMotion) return null;
  return (
    <View
      style={styles.layer}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {(small ? SMALL : FULL).map((p, i) => (
        <Bit key={i} particle={p} progress={progress} radius={radius} />
      ))}
    </View>
  );
}

function Bit({
  particle: p,
  progress,
  radius,
}: {
  particle: Particle;
  progress: SharedValue<number>;
  radius: number;
}) {
  const style = useAnimatedStyle(() => {
    const v = progress.get();
    return {
      // 一開始藏起來；最後三分之一淡出
      opacity: v <= 0 ? 0 : v < 0.66 ? 1 : (1 - v) / 0.34,
      transform: [
        { translateX: p.x * radius * v },
        // 先噴上去、後段往下飄
        { translateY: p.y * radius * v + radius * 0.35 * v * v },
        { rotate: `${p.spin * v}deg` },
        { scale: 0.4 + 0.6 * Math.min(1, v * 3) },
      ],
    };
  });
  return (
    <Animated.View style={[styles.bit, style]}>
      <Icon name={p.icon} size={p.size} color={p.color} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  bit: { position: 'absolute' },
});
