import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Stop } from 'react-native-svg';

import { useScheme } from '@/theme/scheme';
import { platformGlass } from '@/theme/tokens';

/**
 * 預設台座（v3）：程式畫的玻璃盤，取代平面的 platform_basic.png（3D 公仔站在扁平線稿上不搭）。
 * 座標跟原圖一樣（1024×320），角色的腳一樣踩在盤面中央。純裝飾。
 */
export function GlassPlatform() {
  const c = platformGlass[useScheme()];
  // 漸層 id 不能重複：網頁版整頁共用，會抓到藏在後面那一頁的同名漸層、變成透明
  const uid = useId().replace(/\W/g, '');
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 1024 320" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id={`pg-glow-${uid}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={c.glow} stopOpacity={1} />
          <Stop offset="1" stopColor={c.glow} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={`pg-side-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.side[0]} />
          <Stop offset="1" stopColor={c.side[1]} />
        </LinearGradient>
        <LinearGradient id={`pg-top-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.top[0]} />
          <Stop offset="1" stopColor={c.top[1]} />
        </LinearGradient>
      </Defs>
      {/* 盤子下方的柔光／影子 */}
      <Ellipse cx={512} cy={236} rx={500} ry={80} fill={`url(#pg-glow-${uid})`} />
      {/* 盤子側面（厚度） */}
      <Ellipse cx={512} cy={192} rx={468} ry={96} fill={`url(#pg-side-${uid})`} />
      {/* 盤面 */}
      <Ellipse
        cx={512}
        cy={168}
        rx={468}
        ry={96}
        fill={`url(#pg-top-${uid})`}
        stroke={c.rim}
        strokeWidth={4}
      />
      {/* 盤面內圈的亮線 */}
      <Ellipse cx={512} cy={170} rx={380} ry={70} fill="none" stroke={c.inner} strokeWidth={3} />
    </Svg>
  );
}
