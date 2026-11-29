import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { AvatarHead } from '@/components/avatar';
import { Text } from '@/components/ui';
import { RADAR_RANGE_M, radarPoint } from '@/domain/presence';
import { t } from '@/i18n/zh-TW';
import { colors, minTouch, space, stroke } from '@/theme/tokens';

import { FriendPin } from './FriendPin';
import { RadarSweep } from './RadarSweep';
import type { RadarMapProps } from './types';

/** 距離圈（公尺）；畫的時候用平方根縮放，跟 radarPoint 一致 */
const RINGS_M = [500, 1500, RADAR_RANGE_M];
const PIN = 40;

/**
 * 自己畫的雷達（沒有地圖時：網頁預覽、沒有 Google 地圖金鑰的 Android 安裝檔）。
 * 以我為中心、上北右東；好友依模糊後的方位與距離擺放，超過 3 公里的貼在外圈。
 */
export function RadarScope({ center, hasMe, myAvatar, friends, onSelect }: RadarMapProps) {
  const [size, setSize] = useState(0);
  const r = size / 2;
  const reach = Math.max(0, r - PIN / 2 - stroke * 2);

  return (
    <View
      style={styles.wrap}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize(Math.floor(Math.min(width, height)));
      }}
    >
      {size > 0 ? (
        <View style={{ width: size, height: size }}>
          <Svg width={size} height={size}>
            <Circle
              cx={r}
              cy={r}
              r={r - stroke}
              fill={colors.skySoft}
              stroke={colors.skySoftLine}
              strokeWidth={stroke}
            />
            {RINGS_M.slice(0, -1).map((m) => (
              <Circle
                key={m}
                cx={r}
                cy={r}
                r={reach * Math.sqrt(m / RADAR_RANGE_M)}
                fill="none"
                stroke={colors.skySoftLine}
                strokeWidth={stroke}
                strokeDasharray="6 6"
              />
            ))}
            <Line x1={r} y1={stroke} x2={r} y2={size - stroke} stroke={colors.skySoftLine} />
            <Line x1={stroke} y1={r} x2={size - stroke} y2={r} stroke={colors.skySoftLine} />
          </Svg>

          {RINGS_M.map((m) => (
            <Text
              key={m}
              variant="caption"
              color="textMuted"
              style={[
                styles.ringLabel,
                { top: r - reach * Math.sqrt(m / RADAR_RANGE_M), left: r + space.xs },
              ]}
            >
              {t.radar.ring(m)}
            </Text>
          ))}

          <RadarSweep size={size} />

          {hasMe && myAvatar ? (
            <View
              style={[styles.me, { left: r - PIN / 2, top: r - PIN / 2 }]}
              accessible
              accessibilityLabel={t.radar.a11yMe}
            >
              <AvatarHead config={myAvatar} size={PIN} />
            </View>
          ) : null}

          {friends.map((f) => {
            const p = radarPoint(center, f);
            const half = (PIN + stroke * 4) / 2;
            return (
              <Pressable
                key={f.person.id}
                onPress={() => onSelect(f)}
                hitSlop={(minTouch - PIN) / 2}
                accessibilityRole="button"
                accessibilityLabel={t.radar.a11yFriend(
                  f.person.displayName,
                  t.radar.status[f.status],
                )}
                style={[styles.pin, { left: r + p.x * reach - half, top: r + p.y * reach - half }]}
              >
                <FriendPin person={f.person} status={f.status} size={PIN} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ringLabel: { position: 'absolute' },
  me: { position: 'absolute', borderRadius: PIN / 2, borderWidth: stroke, borderColor: colors.ink },
  pin: { position: 'absolute' },
});
