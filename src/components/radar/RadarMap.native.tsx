import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import type { FriendPresence } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { MAP_AVAILABLE } from '@/lib/maps';

import { FriendPin } from './FriendPin';
import { RadarScope } from './RadarScope';
import { RadarSweep } from './RadarSweep';
import type { RadarMapProps } from './types';

/** 約 3 公里見方 */
const DELTA = 0.03;
const PIN = 36;

export function RadarMap(props: RadarMapProps) {
  return MAP_AVAILABLE ? <NativeRadarMap {...props} /> : <RadarScope {...props} />;
}

function NativeRadarMap({ center, hasMe, friends, onSelect }: RadarMapProps) {
  const map = useRef<MapView>(null);
  const centered = useRef(false);
  const [size, setSize] = useState(0);

  // 第一次拿到我的位置時移過去（之後不跟著跑，使用者可以自己拖地圖）
  useEffect(() => {
    if (!hasMe || centered.current) return;
    centered.current = true;
    map.current?.animateToRegion(
      { latitude: center.lat, longitude: center.lng, latitudeDelta: DELTA, longitudeDelta: DELTA },
      400,
    );
  }, [hasMe, center.lat, center.lng]);

  return (
    <View
      style={styles.wrap}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize(Math.floor(Math.min(width, height)));
      }}
    >
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: center.lat,
          longitude: center.lng,
          latitudeDelta: DELTA,
          longitudeDelta: DELTA,
        }}
        showsUserLocation={hasMe}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
      >
        {friends.map((f) => (
          <FriendMarker
            key={`${f.person.id}:${f.lat}:${f.lng}:${f.status}`}
            friend={f}
            onSelect={onSelect}
          />
        ))}
      </MapView>
      {size > 0 ? <RadarSweep size={size} /> : null}
    </View>
  );
}

/** 自訂 marker：圖片載入前要 tracksViewChanges，之後關掉省電（docs/02 §14） */
function FriendMarker({
  friend,
  onSelect,
}: {
  friend: FriendPresence;
  onSelect: (f: FriendPresence) => void;
}) {
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setTracks(false), 1500);
    return () => clearTimeout(id);
  }, []);
  return (
    <Marker
      coordinate={{ latitude: friend.lat, longitude: friend.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracks}
      onPress={() => onSelect(friend)}
      accessibilityLabel={t.radar.a11yFriend(
        friend.person.displayName,
        t.radar.status[friend.status],
      )}
    >
      <FriendPin person={friend.person} status={friend.status} size={PIN} />
    </Marker>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
});
