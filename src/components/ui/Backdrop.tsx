import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useScheme, type Scheme } from '@/theme/scheme';
import { backdrop, gradients } from '@/theme/tokens';

const GRAIN = require('../../../assets/ui/grain.png') as number;

/** 夜空的星星（固定位置，不閃爍） */
const STARS = [
  [8, 6, 1.4],
  [22, 12, 1],
  [36, 4, 1.2],
  [58, 9, 1],
  [71, 15, 1.5],
  [90, 7, 1],
  [14, 22, 1],
  [46, 19, 1.3],
  [80, 27, 1],
  [64, 32, 0.9],
  [28, 34, 0.9],
] as const;

type BackdropProps = {
  /** 不給就用目前 SchemeProvider 的日夜 */
  scheme?: Scheme;
  /** 夜間用安靜版（整片深靛紫、沒有下方晚霞）：捲動清單頁用，字落在哪裡都看得清楚 */
  calm?: boolean;
};

/**
 * 全螢幕背景（v3）：晨光漸層／宵夜夜色＋柔和光暈＋4% 顆粒紋。
 * 放在畫面最底層（absolute fill），也順便決定狀態列的字色。純裝飾，螢幕閱讀器略過。
 */
export const Backdrop = memo(function Backdrop({ scheme, calm = false }: BackdropProps) {
  const current = useScheme();
  const s = scheme ?? current;
  const quiet = calm && s === 'night';
  const g = quiet ? gradients.nightCalm : gradients[s];
  const glows = quiet ? backdrop.glows.nightCalm : backdrop.glows[s];
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <StatusBar style={s === 'night' ? 'light' : 'dark'} />
      <LinearGradient
        colors={g.colors}
        locations={g.locations}
        start={{ x: 0.4, y: 0 }}
        end={{ x: 0.6, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          {glows.map((glow, i) => (
            <RadialGradient key={i} id={`glow${i}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={glow.color} stopOpacity={glow.opacity} />
              <Stop offset="1" stopColor={glow.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {glows.map((glow, i) => (
          <Circle
            key={i}
            cx={`${glow.cx}%`}
            cy={`${glow.cy}%`}
            r={`${glow.r}%`}
            fill={`url(#glow${i})`}
          />
        ))}
        {s === 'night'
          ? STARS.map(([x, y, r], i) => (
              <Circle
                key={i}
                cx={`${x}%`}
                cy={`${y}%`}
                r={r}
                fill={backdrop.star}
                opacity={backdrop.starOpacity}
              />
            ))
          : null}
      </Svg>
      <Image source={GRAIN} resizeMode="repeat" style={[StyleSheet.absoluteFill, styles.grain]} />
    </View>
  );
});

const styles = StyleSheet.create({
  grain: { width: '100%', height: '100%', opacity: backdrop.grainOpacity },
});
