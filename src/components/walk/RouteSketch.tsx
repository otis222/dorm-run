import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { routeToBox } from '@/domain/walk';
import { colors, radius, stroke } from '@/theme/tokens';

import type { RouteMapProps } from './types';

const GRID = 6;

/** 沒有地圖時的路線圖：只畫走過的線（起點薄荷綠、終點橘），北在上 */
export function RouteSketch({ points, height, accessibilityLabel }: RouteMapProps) {
  const [width, setWidth] = useState(0);
  const box = width > 0 ? routeToBox(points, width, height, 24) : [];
  const start = box[0];
  const end = box[box.length - 1];
  return (
    <View
      style={[styles.wrap, { height }]}
      onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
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
          {end && box.length > 1 ? (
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
});
