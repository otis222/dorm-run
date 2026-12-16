import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import { MAP_AVAILABLE } from '@/lib/maps';
import { colors, radius, stroke } from '@/theme/tokens';

import { CurrentDot } from './CurrentDot';
import { RouteSketch } from './RouteSketch';
import type { LiveRouteMapProps } from './types';

/** 約 400 公尺見方：看得到附近的路口 */
const DELTA = 0.004;
/** 使用者自己拖過地圖後，這麼久不把畫面拉回目前位置 */
const HOLD_MS = 8000;

/**
 * 走路中的即時地圖：走過的路線＋目前位置（路線最後一點），畫面跟著人走。
 * 有免費地圖（iPhone、Expo Go）就用地圖，否則畫路線縮圖。路線只在記憶體裡（useWalkTrack）。
 */
export function LiveRouteMap(props: LiveRouteMapProps) {
  return MAP_AVAILABLE ? <NativeLiveMap {...props} /> : <RouteSketch {...props} live />;
}

function NativeLiveMap({ points, accessibilityLabel }: LiveRouteMapProps) {
  const map = useRef<MapView>(null);
  const touchedAt = useRef(0);
  const coords = points.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const start = coords[0];
  const now = coords[coords.length - 1];

  // 新的定位點進來就把畫面移過去（不改縮放）；剛拖過地圖就先不動
  const lat = now?.latitude;
  const lng = now?.longitude;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    if (Date.now() - touchedAt.current < HOLD_MS) return;
    map.current?.animateCamera({ center: { latitude: lat, longitude: lng } }, { duration: 500 });
  }, [lat, lng]);

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {start ? (
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          initialRegion={{
            latitude: start.latitude,
            longitude: start.longitude,
            latitudeDelta: DELTA,
            longitudeDelta: DELTA,
          }}
          onPanDrag={() => {
            touchedAt.current = Date.now();
          }}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
        >
          {coords.length > 1 ? (
            <Polyline coordinates={coords} strokeColor={colors.skyLip} strokeWidth={6} />
          ) : null}
          <Marker coordinate={start} pinColor={colors.mintLip} tracksViewChanges={false} />
          {now ? <NowMarker coordinate={now} /> : null}
        </MapView>
      ) : null}
    </View>
  );
}

/**
 * 目前位置。自訂外觀的 marker 剛掛上時要 tracksViewChanges，Android 才畫得出來；
 * 畫好就關掉省電（同雷達的 FriendMarker）。位置改變不需要重畫外觀。
 */
function NowMarker({ coordinate }: { coordinate: { latitude: number; longitude: number } }) {
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setTracks(false), 1500);
    return () => clearTimeout(id);
  }, []);
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks}>
      <CurrentDot />
    </Marker>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.skySoft,
    overflow: 'hidden',
  },
});
