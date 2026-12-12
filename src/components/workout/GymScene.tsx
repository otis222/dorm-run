import { memo, useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { gymArt, radius } from '@/theme/tokens';

/** 場景畫布；高度對齊示範圖（768 畫布、腳底 y=699 → 0.91），軟墊中心畫在同一個高度 */
const W = 375;
const H = 300;
const MAT_Y = 274;

const DUMBBELL_ROWS = [0, 30, 60] as const;

/** 啞鈴架：三層、粉彩色啞鈴 */
function Rack() {
  return (
    <G transform="translate(276 142)">
      {DUMBBELL_ROWS.map((y, row) => (
        <G key={y} transform={`translate(0 ${y})`}>
          <Rect x={-2} y={18} width={70} height={5} rx={2.5} fill={gymArt.rackShelf} />
          {[6, 38].map((x, i) => {
            const color = gymArt.weights[(row + i) % gymArt.weights.length];
            return (
              <G key={x} transform={`translate(${x} 4)`}>
                <Rect x={4} y={5} width={14} height={4} rx={2} fill={gymArt.rack} />
                <Rect x={0} y={0} width={7} height={14} rx={3} fill={color} />
                <Rect x={15} y={0} width={7} height={14} rx={3} fill={color} />
              </G>
            );
          })}
        </G>
      ))}
      <Rect x={-4} y={-6} width={5} height={98} rx={2.5} fill={gymArt.rack} />
      <Rect x={65} y={-6} width={5} height={98} rx={2.5} fill={gymArt.rack} />
    </G>
  );
}

/** 窗戶：外面是操場的草地 */
function GymWindow({ uid }: { uid: string }) {
  return (
    <G transform="translate(46 30)">
      <Rect width={88} height={88} rx={13} fill={gymArt.frame} />
      <Rect x={6} y={6} width={76} height={76} rx={8} fill={`url(#gym-sky-${uid})`} />
      <Path
        d="M6 64 q18 -16 38 -5 q20 -13 38 2 v13 q0 8 -8 8 h-60 q-8 0 -8 -8 z"
        fill={gymArt.grass}
      />
      <Rect x={41.5} y={6} width={5} height={76} fill={gymArt.frame} />
    </G>
  );
}

const Room = memo(function Room() {
  // 漸層 id 不能重複：網頁版整頁共用（見 GlassPlatform）
  const uid = useId().replace(/\W/g, '');
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox={`0 0 ${W} ${H}`}
      // 卡片比較窄時裁左右、不縮放，軟墊才會一直在腳底
      preserveAspectRatio="xMidYMid slice"
    >
      <Defs>
        <LinearGradient id={`gym-wall-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={gymArt.wall[0]} />
          <Stop offset="1" stopColor={gymArt.wall[1]} />
        </LinearGradient>
        <LinearGradient id={`gym-floor-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={gymArt.floor[0]} />
          <Stop offset="1" stopColor={gymArt.floor[1]} />
        </LinearGradient>
        <LinearGradient id={`gym-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={gymArt.sky[0]} />
          <Stop offset="1" stopColor={gymArt.sky[1]} />
        </LinearGradient>
        <LinearGradient id={`gym-mat-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={gymArt.mat[0]} />
          <Stop offset="1" stopColor={gymArt.mat[1]} />
        </LinearGradient>
        <RadialGradient id={`gym-ball-${uid}`} cx="35%" cy="30%" r="75%">
          <Stop offset="0" stopColor={gymArt.ball[0]} />
          <Stop offset="1" stopColor={gymArt.ball[1]} />
        </RadialGradient>
      </Defs>
      <Rect width={W} height={H} fill={`url(#gym-wall-${uid})`} />
      <Rect y={222} width={W} height={H - 222} fill={`url(#gym-floor-${uid})`} />
      <Rect y={218} width={W} height={5} fill={gymArt.frame} opacity={0.85} />
      <GymWindow uid={uid} />
      <Rack />
      <Ellipse cx={70} cy={238} rx={22} ry={4} fill={gymArt.shadow} />
      <Circle cx={70} cy={214} r={24} fill={`url(#gym-ball-${uid})`} />
      <Ellipse cx={W / 2} cy={MAT_Y + 4} rx={128} ry={21} fill={gymArt.matEdge} />
      <Ellipse cx={W / 2} cy={MAT_Y} rx={128} ry={21} fill={`url(#gym-mat-${uid})`} />
    </Svg>
  );
});

/**
 * 跟練的健身房背景（2026-12-12 回饋）：程式畫的房間，示範圖站在中間的軟墊上。
 * 純裝飾，螢幕閱讀器只會念示範圖。之後有 3D 風格的背景圖，換掉 Room 就好。
 */
export function GymScene({ height, children }: { height: number; children: ReactNode }) {
  return (
    <View style={[styles.scene, { height, maxWidth: (height * W) / H }]}>
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Room />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    alignSelf: 'center',
    width: '100%',
    alignItems: 'center',
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
});
