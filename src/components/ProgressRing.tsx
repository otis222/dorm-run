import { useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { Glass } from '@/components/ui/Glass';
import { usePalette } from '@/theme/scheme';
import { toneColors, type Tone } from '@/theme/tokens';

type RingTone = Exclude<Tone, 'surface' | 'alt' | 'primary'>;

type ProgressRingProps = {
  /** 0–1 */
  value: number;
  /** 弧線顏色：粉彩 → 鮮色漸層 */
  tone: RingTone;
  size?: number;
  /** 弧線粗細 */
  thickness?: number;
  children?: ReactNode;
};

/**
 * v3 進度環：淡色底軌＋粉彩到鮮色的漸層弧＋中間一塊玻璃圓盤。
 * 純圖形（螢幕閱讀器略過）；要報讀的數字由呼叫端放在 children 或外層 accessibilityLabel。
 */
export function ProgressRing({
  value,
  tone,
  size = 240,
  thickness = 20,
  children,
}: ProgressRingProps) {
  const palette = usePalette();
  const c = toneColors[tone];
  const r = (size - thickness) / 2;
  const circ = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, value));
  const inner = size - thickness * 2 - 8;
  // 每個環自己的漸層 id：同名 id 會撞到別頁（還掛著、被隱藏）的環，弧線就畫不出來
  const gid = `ring-${tone}-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.bg} />
            <Stop offset="1" stopColor={c.lip} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={palette.track}
          strokeWidth={thickness}
          fill="none"
        />
        {frac > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={`url(#${gid})`}
            strokeWidth={thickness}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={circ * (1 - frac)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <View style={styles.center} pointerEvents="box-none">
        <Glass strong rounded={inner / 2} style={[styles.disc, { width: inner, height: inner }]}>
          {children}
        </Glass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  disc: { alignItems: 'center', justifyContent: 'center', gap: 2 },
});
