import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import { MAP_AVAILABLE } from '@/lib/maps';
import { colors, radius, stroke } from '@/theme/tokens';

import { RouteSketch } from './RouteSketch';
import type { RouteMapProps } from './types';

/** 走完的路線：有免費地圖（iPhone、Expo Go）就畫在地圖上，否則畫路線縮圖 */
export function RouteMap(props: RouteMapProps) {
  return MAP_AVAILABLE && props.points.length > 1 ? (
    <NativeRouteMap {...props} />
  ) : (
    <RouteSketch {...props} />
  );
}

const EDGE = { top: 40, right: 40, bottom: 40, left: 40 };

function NativeRouteMap({ points, height, accessibilityLabel }: RouteMapProps) {
  const map = useRef<MapView>(null);
  const coords = points.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const start = coords[0]!;
  const end = coords[coords.length - 1]!;

  return (
    <View
      style={[styles.wrap, { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: start.latitude,
          longitude: start.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        }}
        onMapReady={() =>
          map.current?.fitToCoordinates(coords, { edgePadding: EDGE, animated: false })
        }
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
      >
        <Polyline coordinates={coords} strokeColor={colors.skyLip} strokeWidth={6} />
        <Marker coordinate={start} pinColor={colors.mintLip} tracksViewChanges={false} />
        <Marker coordinate={end} pinColor={colors.primary} tracksViewChanges={false} />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderColor: colors.line,
    overflow: 'hidden',
  },
});
