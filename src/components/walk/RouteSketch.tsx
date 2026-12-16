import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { routeToBox } from '@/domain/walk';
import { colors, radius, stroke } from '@/theme/tokens';

import type { LiveRouteMapProps, RouteMapProps } from './types';

const GRID = 6;
/** 走路中：縮圖至少涵蓋約 200 公尺，剛開始走時藍點看得出在前進 */
const LIVE_MIN_METERS = 200;

type SketchProps =
  | RouteMapProps
  /** live：走路中，填滿外層、最後一點畫成「目前位置」（藍點），只有一個點時也畫 */
  | (LiveRouteMapProps & { height?: undefined; live: true });

/** 沒有地圖時的路線圖：只畫走過的線（起點薄荷綠、終點橘；走路中終點是藍色的目前位置），北在上 */
export function RouteSketch(props: SketchProps) {
  const { points, accessibilityLabel } = props;
  const live = 'live' in props;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const width = size.width;
  const height = props.height ?? size.height;
  const box =
    width > 0 && height > 0
      ? routeToBox(points, width, height, 32, live ? LIVE_MIN_METERS : 0)
      : [];
  const start = box[0];
  const end = box[box.length - 1];
  return (
    <View
      style={[styles.wrap, props.height === undefined ? styles.fill : { height }]}
      onLayout={(e) =>
        setSize({
          width: Math.floor(e.nativeEvent.layout.width),
          height: Math.floor(e.nativeEvent.layout.height),
        })
      }
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {width > 0 && height > 0 ? (
        // 疊在外框上、不佔版面：填滿外層時量到的高度才不會反過來把外框撐高
        <Svg width={width} height={height} style={styles.abs}>
          {Array.from({ length: GRID - 1 }, (_, i) => (
            <Line
              key={`v${i}`}
              x1={((i + 1) * width) / GRID}
              x2={((i + 1) * width) / GRID}
              y1={0}
              y2={height}
              stroke={colors.skySoftLine}
              strokeWidth={1}
            />
          ))}
          {Array.from({ length: GRID - 1 }, (_, i) => (
            <Line
              key={`h${i}`}
              x1={0}
              x2={width}
              y1={((i + 1) * height) / GRID}
              y2={((i + 1) * height) / GRID}
              stroke={colors.skySoftLine}
              strokeWidth={1}
            />
          ))}
          {box.length > 1 ? (
            <Polyline
              points={box.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={colors.skyLip}
              strokeWidth={6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          {start ? (
            <Circle
              cx={start.x}
              cy={start.y}
              r={8}
              fill={colors.mintLip}
              stroke={colors.surface}
              strokeWidth={3}
            />
          ) : null}
          {end && live ? (
            <>
              <Circle cx={end.x} cy={end.y} r={20} fill={colors.skyHalo} />
              <Circle
                cx={end.x}
                cy={end.y}
                r={9}
                fill={colors.skyLip}
                stroke={colors.surface}
                strokeWidth={3}
              />
            </>
          ) : end && box.length > 1 ? (
            <Circle
              cx={end.x}
              cy={end.y}
              r={8}
              fill={colors.primary}
              stroke={colors.surface}
              strokeWidth={3}
            />
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.skySoft,
    overflow: 'hidden',
  },
  fill: { flex: 1 },
  abs: { position: 'absolute', left: 0, top: 0 },
});
