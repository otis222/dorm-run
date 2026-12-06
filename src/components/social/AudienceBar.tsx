import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';

import { AvatarHead } from '@/components/avatar';
import { Glass, Pill, Text } from '@/components/ui';
import { WATCHABLE_KINDS, summarizeAudience } from '@/domain/social';
import { DEFAULT_AVATAR, type AudienceEntry, type TaskKind } from '@/domain/types';
import { useAudience } from '@/features/cheers/hooks';
import { t } from '@/i18n/zh-TW';
import { SchemeProvider, usePalette } from '@/theme/scheme';
import { colors, radius, shadow, space } from '@/theme/tokens';

const HEAD = 28;
const MAX_HEADS = 3;
const TOAST_MS = 3500;

type AudienceBarProps = { taskId: string; kind: TaskKind };

/**
 * F3 任務主人這邊（S12）：「N 位好友在圍觀」（10 分鐘內在看的人）＋疊在一起的頭像、收到幾個加油；
 * 有新的加油時上方跳出一顆奶油色膠囊（輕觸覺、螢幕閱讀器會念），3.5 秒後收起。
 * 飲食替代不能圍觀；沒有人在看也沒有加油時整條不出現。不閃爍、不催促。
 */
export function AudienceBar({ taskId, kind }: AudienceBarProps) {
  const watchable = WATCHABLE_KINDS.includes(kind);
  const audience = useAudience(taskId, watchable);
  const { watchers, cheers } = useMemo(
    () => summarizeAudience(audience.data ?? []),
    [audience.data],
  );
  const [toast, setToast] = useState<AudienceEntry | null>(null);
  const seen = useRef<number | null>(null);

  // 加油變多了（第一次載入不算）→ 跳出最新的一個
  useEffect(() => {
    if (!audience.data) return;
    const n = cheers.length;
    const latest = cheers[n - 1];
    if (seen.current !== null && n > seen.current && latest?.cheer) {
      setToast(latest);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      AccessibilityInfo.announceForAccessibility(
        t.watch.toast(
          latest.person.displayName,
          t.watch.cheer[latest.cheer],
          t.watch.emoji[latest.cheer],
        ),
      );
    }
    seen.current = n;
  }, [audience.data, cheers]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  if (!watchable || (watchers.length === 0 && cheers.length === 0 && !toast)) return null;

  return (
    <View style={styles.wrap}>
      {toast?.cheer ? (
        <Animated.View
          key={`${toast.person.id}-${toast.at}`}
          entering={FadeInDown.springify()}
          exiting={FadeOut.duration(200)}
          style={styles.toastWrap}
        >
          <SchemeProvider scheme="day">
            <View
              style={styles.toast}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <AvatarHead config={toast.person.avatar ?? DEFAULT_AVATAR} size={HEAD} />
              <Text variant="subhead" style={styles.toastText} numberOfLines={1} tight>
                {t.watch.toast(
                  toast.person.displayName,
                  t.watch.cheer[toast.cheer],
                  t.watch.emoji[toast.cheer],
                )}
              </Text>
            </View>
          </SchemeProvider>
        </Animated.View>
      ) : null}
      {watchers.length > 0 || cheers.length > 0 ? (
        <Animated.View layout={LinearTransition}>
          <Watchers watchers={watchers} cheers={cheers.length} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function Watchers({ watchers, cheers }: { watchers: AudienceEntry['person'][]; cheers: number }) {
  const palette = usePalette();
  const heads = watchers.slice(0, MAX_HEADS);
  return (
    <Glass
      rounded={radius.pill}
      style={styles.bar}
      accessible
      accessibilityLabel={[
        watchers.length > 0
          ? t.watch.audienceA11y(watchers.map((w) => w.displayName).join('、'))
          : t.watch.audienceNone,
        cheers > 0 ? t.watch.received(cheers) : null,
      ]
        .filter(Boolean)
        .join('，')}
    >
      {heads.length > 0 ? (
        <View style={[styles.heads, { width: HEAD + (heads.length - 1) * (HEAD - 10) }]}>
          {heads.map((w, i) => (
            <View
              key={w.id}
              style={[
                styles.head,
                { left: i * (HEAD - 10), zIndex: MAX_HEADS - i, borderColor: palette.surface },
              ]}
            >
              <AvatarHead config={w.avatar ?? DEFAULT_AVATAR} size={HEAD} />
            </View>
          ))}
        </View>
      ) : null}
      <Text
        variant="footnote"
        color={watchers.length > 0 ? 'text' : 'textMuted'}
        style={styles.flex}
        numberOfLines={1}
        tight
      >
        {watchers.length > 0 ? t.watch.audience(watchers.length) : t.watch.audienceNone}
      </Text>
      {cheers > 0 ? <Pill tone="butter" icon="fire" label={t.watch.received(cheers)} /> : null}
    </Glass>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: space.sm },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  heads: { height: HEAD + 4 },
  head: {
    position: 'absolute',
    top: 0,
    borderRadius: radius.pill,
    borderWidth: 2,
    overflow: 'hidden',
  },
  toastWrap: { alignSelf: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.xs,
    paddingRight: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.butter,
    ...shadow.card,
  },
  toastText: { color: colors.ink, fontWeight: '600', flexShrink: 1 },
});
