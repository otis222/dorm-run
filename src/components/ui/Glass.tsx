import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { usePalette, useScheme } from '@/theme/scheme';
import { radius, shadow } from '@/theme/tokens';

/** 系統「降低透明度」（iOS 設定 → 輔助使用）；開著就把玻璃改成實色 */
export function useReduceTransparency(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((v) => alive && setOn(v));
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
}

/** iOS 26 以上才有系統液態玻璃；只查一次 */
const liquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();

type GlassProps = ViewProps & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** 比較不透明的玻璃（字多、放在照片上） */
  strong?: boolean;
  /**
   * 浮在上層的元件（sheet、HUD、浮動按鈕）：iOS 26 用系統液態玻璃、舊 iOS 用模糊。
   * 卡片與列表項目不要開（長列表裡的即時模糊會卡）。
   */
  floating?: boolean;
  /** iOS 26：按下時玻璃有回饋（只給可以按的東西） */
  interactive?: boolean;
  /** 圓角（玻璃一定是圓的；預設 radius.lg） */
  rounded?: number;
};

/**
 * 玻璃表面（v3）。
 * - 預設：半透明白（夜間半透明靛）＋上緣 1px 亮邊＋淡色柔影。iOS／Android 長一樣、沒有即時模糊。
 * - floating：iOS 26 系統液態玻璃；舊 iOS 模糊＋淡色；Android 同預設。
 * - 系統開「降低透明度」：一律實色。
 * 不要對玻璃做 opacity < 1 的動畫（iOS 26 的玻璃會整個消失）。
 */
export function Glass({
  children,
  style,
  strong = false,
  floating = false,
  interactive = false,
  rounded = radius.lg,
  ...rest
}: GlassProps) {
  const palette = usePalette();
  const scheme = useScheme();
  const reduceTransparency = useReduceTransparency();
  const frame = { borderRadius: rounded };

  if (reduceTransparency) {
    return (
      <View
        style={[
          frame,
          styles.edge,
          { backgroundColor: palette.surface, borderColor: palette.line },
          style,
        ]}
        {...rest}
      >
        {children}
      </View>
    );
  }

  if (floating && liquidGlass) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme={scheme === 'night' ? 'dark' : 'light'}
        isInteractive={interactive}
        style={[frame, style]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  if (floating && Platform.OS === 'ios') {
    // 舊 iOS：模糊＋一層淡淡的玻璃色（BlurView 不吃圓角，外層裁切）
    return (
      <View
        style={[frame, styles.clip, styles.edge, { borderColor: palette.glassEdge }, style]}
        {...rest}
      >
        <BlurView
          intensity={40}
          tint={scheme === 'night' ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.glass }]} />
        {children}
      </View>
    );
  }

  return (
    <View
      style={[
        frame,
        styles.edge,
        {
          backgroundColor: strong ? palette.glassStrong : palette.glass,
          borderColor: palette.glassEdge,
          boxShadow: shadow.glass[scheme],
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { borderWidth: StyleSheet.hairlineWidth * 2 },
  clip: { overflow: 'hidden' },
});
