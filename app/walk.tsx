import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Sprite } from '@/components/avatar';
import { CountdownRing } from '@/components/CountdownRing';
import { Button, Card, Icon, IconButton, IconTile, Screen, Text } from '@/components/ui';
import { LiveRouteMap } from '@/components/walk/LiveRouteMap';
import { RouteMap } from '@/components/walk/RouteMap';
import { progressAmount, targetAmount } from '@/domain/rules';
import { crossedKm, formatDuration, formatKm } from '@/domain/walk';
import { addTodaySteps } from '@/features/activity/hooks';
import { useReportProgress, useTask } from '@/features/game/hooks';
import { useWalkTrack } from '@/features/walk/useWalkTrack';
import { fetchWeather, type Weather } from '@/features/walk/weather';
import { t } from '@/i18n/zh-TW';
import { getActivityProvider } from '@/lib/activity';
import { goBack } from '@/lib/nav';
import { hush, say } from '@/lib/speech';
import { formatNumber } from '@/lib/time';
import { usePalette } from '@/theme/scheme';
import { space } from '@/theme/tokens';

const COUNTDOWN_S = 3;

type Phase = 'countdown' | 'walking' | 'summary';

/** 走路任務的「開始走路」：3-2-1 → 計時＋公里＋步數（開始時播天氣）＋即時地圖 → 結束看路線 */
export default function WalkScreen() {
  // iOS 原生 fullScreenModal 量不到根 Provider 的安全區（F01），在 modal 裡自己包一層
  return (
    <SafeAreaProvider>
      <Walk />
    </SafeAreaProvider>
  );
}

function Walk() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const task = useTask(taskId);
  const report = useReportProgress();
  const provider = getActivityProvider();

  const [phase, setPhase] = useState<Phase>('countdown');
  const [count, setCount] = useState(COUNTDOWN_S);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [steps, setSteps] = useState(0);
  const [weather, setWeather] = useState<Weather | null>(null);

  const palette = usePalette();
  const walking = phase === 'walking' && !paused;
  const { track, status, first } = useWalkTrack(walking);

  // ---- 3、2、1、出發 ----
  useEffect(() => {
    if (phase !== 'countdown') return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    say(String(count));
    const id = setTimeout(() => {
      if (count > 1) {
        setCount(count - 1);
        return;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      say(t.walk.go);
      setPhase('walking');
    }, 1000);
    return () => clearTimeout(id);
  }, [phase, count]);

  // ---- 計時（暫停時停；依實際經過的時間，計時器被節流也不會走慢）----
  useEffect(() => {
    if (!walking) return;
    let at = Date.now();
    let acc = 0;
    const id = setInterval(() => {
      const now = Date.now();
      acc += (now - at) / 1000;
      at = now;
      if (acc >= 1) {
        const whole = Math.floor(acc);
        acc -= whole;
        setElapsed((s) => s + whole);
      }
    }, 250);
    return () => clearInterval(id);
  }, [walking]);

  // ---- 步數：這次走的步數；Android（不能查區間）順便回報任務進度、加進今天步數 ----
  const base = useRef<number | null>(null);
  const before = useRef(0);
  const reported = useRef(0);
  const goal = task.data ? targetAmount(task.data.target) : 0;
  const reportSteps = (total: number, force = false) => {
    if (!taskId || base.current === null || provider.capabilities.rangeQuery) return;
    const progress = base.current + total;
    if (progress <= reported.current) return;
    if (
      force ||
      progress >= reported.current + 50 ||
      (progress >= goal && reported.current < goal)
    ) {
      reported.current = progress;
      report.mutate({ taskId, progress: { steps: progress } });
    }
  };
  useEffect(() => {
    if (base.current === null && task.data) {
      base.current = progressAmount('steps', task.data.progress);
      reported.current = base.current;
    }
  }, [task.data]);
  useEffect(() => {
    if (!walking) return;
    let segment = 0;
    const stop = provider.watchSteps((since) => {
      segment = since;
      setSteps(before.current + since);
      reportSteps(before.current + since);
    });
    return () => {
      stop();
      before.current += segment;
      reportSteps(before.current, true);
      if (!provider.capabilities.rangeQuery) void addTodaySteps(segment);
    };
    // reportSteps 用的都是 ref 與穩定的 mutation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walking, provider]);

  // ---- 開始時播天氣（拿到第一個定位點才查；只送約 10 公里的粗略位置）----
  const asked = useRef(false);
  useEffect(() => {
    if (!first || asked.current) return;
    asked.current = true;
    void fetchWeather(first.lat, first.lng).then((w) => {
      if (!w) return;
      setWeather(w);
      say(t.walk.weatherSpeech(w.tempC, w.kind));
    });
  }, [first]);

  // ---- 每走滿 1 公里播報一次 ----
  const lastMeters = useRef(0);
  useEffect(() => {
    const km = crossedKm(lastMeters.current, track.meters);
    lastMeters.current = track.meters;
    if (km) say(t.walk.kmSpeech(km, Math.max(1, Math.round(elapsed / 60))));
    // 只看距離有沒有跨過整數公里
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.meters]);

  // 離開畫面就停止播報
  useEffect(() => () => hush(), []);

  const km = formatKm(track.meters);

  // ---- 倒數 ----
  if (phase === 'countdown') {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={styles.centerContent}>
        <View style={styles.headerAbs}>
          <IconButton icon="close" accessibilityLabel={t.walk.quit} onPress={() => goBack()} />
        </View>
        <Text variant="title2" align="center">
          {t.walk.getReady}
        </Text>
        <CountdownRing
          size={200}
          remaining={count / COUNTDOWN_S}
          label={`${Math.max(1, count)}`}
          caption={t.walk.countdownCaption}
          accessibilityLabel={t.walk.countdownA11y(Math.max(1, count))}
        />
      </Screen>
    );
  }

  // ---- 走完：路線地圖＋這次的紀錄 ----
  if (phase === 'summary') {
    return (
      <Screen scroll edges={['top', 'bottom']}>
        <Text variant="title1" align="center" accessibilityRole="header">
          {t.walk.summaryTitle}
        </Text>
        {track.points.length > 1 ? (
          <RouteMap points={track.points} height={280} accessibilityLabel={t.walk.routeA11y(km)} />
        ) : (
          <Card tone="alt">
            <Text color="textMuted" align="center">
              {t.walk.noRoute}
            </Text>
          </Card>
        )}
        <Stats elapsed={elapsed} km={km} steps={steps} />
        <Text variant="footnote" color="textMuted" align="center">
          {t.walk.routePrivacy}
        </Text>
        <Sprite size={110} mood="cheer" line={t.walk.summaryLine} />
        <Button label={t.common.done} size="lg" icon="check-bold" onPress={() => goBack()} />
      </Screen>
    );
  }

  // ---- 走路中 ----
  const gpsNote =
    status === 'denied'
      ? t.walk.gpsDenied
      : status === 'unavailable'
        ? t.walk.gpsUnavailable
        : track.points.length === 0
          ? t.walk.gpsWaiting
          : null;

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.grow}>
      <View style={styles.header}>
        <IconButton icon="close" accessibilityLabel={t.walk.quit} onPress={() => goBack()} />
        <Text variant="title3" style={styles.flex} align="center" accessibilityRole="header">
          {paused ? t.walk.pausedTitle : t.walk.title}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View
        style={styles.timeBlock}
        accessible
        accessibilityRole="timer"
        accessibilityLabel={`${t.walk.time} ${formatDuration(elapsed)}`}
      >
        <Text variant="footnote" color="textMuted" align="center">
          {t.walk.time}
        </Text>
        <Text variant="display" num="black" align="center">
          {formatDuration(elapsed)}
        </Text>
      </View>

      <Stats km={km} steps={steps} />

      {weather ? (
        <Card style={styles.row}>
          <IconTile name={WEATHER_ICON[weather.kind]} tone="butter" size={44} />
          <View style={styles.flex}>
            <Text variant="headline">{t.walk.weatherLine(weather.tempC, weather.kind)}</Text>
            <Text variant="footnote" color="textMuted">
              {t.walk.weatherTip(weather.tempC, weather.kind)}
            </Text>
          </View>
        </Card>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            size="lg"
            icon={paused ? 'play' : 'pause'}
            label={paused ? t.walk.resume : t.walk.pause}
            onPress={() => setPaused((p) => !p)}
          />
        </View>
        <View style={styles.flex}>
          <Button
            size="lg"
            icon="flag-checkered"
            label={t.walk.finish}
            onPress={() => {
              hush();
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              setPhase('summary');
            }}
          />
        </View>
      </View>

      {/* 即時地圖：填滿按鈕下面的空間；還沒有定位點時說明原因 */}
      <View style={styles.mapArea}>
        {gpsNote === null ? (
          <LiveRouteMap points={track.points} accessibilityLabel={t.walk.liveMapA11y(km)} />
        ) : (
          <Card tone="alt" style={styles.mapEmpty}>
            <Icon
              name={status === 'waiting' ? 'crosshairs-gps' : 'map-marker-off-outline'}
              size={32}
              color={palette.textMuted}
            />
            <Text color="textMuted" align="center">
              {gpsNote}
            </Text>
          </Card>
        )}
      </View>
    </Screen>
  );
}

const WEATHER_ICON = {
  clear: 'weather-sunny',
  cloudy: 'weather-partly-cloudy',
  fog: 'weather-fog',
  drizzle: 'weather-rainy',
  rain: 'weather-pouring',
  snow: 'weather-snowy',
  storm: 'weather-lightning-rainy',
} as const;

function Stats({ elapsed, km, steps }: { elapsed?: number; km: string; steps: number }) {
  return (
    <View style={styles.row}>
      {elapsed !== undefined ? (
        <Card style={styles.stat}>
          <IconTile name="timer-outline" tone="lilac" size={40} />
          <Text variant="footnote" color="textMuted">
            {t.walk.time}
          </Text>
          <Text variant="title3" num="black">
            {formatDuration(elapsed)}
          </Text>
        </Card>
      ) : null}
      <Card style={styles.stat}>
        <IconTile name="map-marker-path" tone="sky" size={40} />
        <Text variant="footnote" color="textMuted">
          {t.walk.distance}
        </Text>
        <Text variant="title3" num="black">
          {t.walk.kmValue(km)}
        </Text>
      </Card>
      <Card style={styles.stat}>
        <IconTile name="shoe-sneaker" tone="mint" size={40} />
        <Text variant="footnote" color="textMuted">
          {t.walk.steps}
        </Text>
        <Text variant="title3" num="black">
          {formatNumber(steps)}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center' },
  headerAbs: { position: 'absolute', top: 0, left: 0 },
  headerSpacer: { width: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stat: { flex: 1, alignItems: 'center', gap: space.xs },
  timeBlock: { paddingVertical: space.lg, gap: space.xs },
  grow: { flexGrow: 1 },
  // 至少這麼高：字放大、畫面要捲動時地圖還看得清楚
  mapArea: { flexGrow: 1, minHeight: 200 },
  mapEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
