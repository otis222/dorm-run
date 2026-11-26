import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, AvatarHead, Sprite } from '@/components/avatar';
import { PrimaryButton, Sheet, Text } from '@/components/ui';
import { AVATAR_OPTIONS, randomAvatar, withPart, type AvatarPart } from '@/domain/avatar';
import { DEFAULT_AVATAR, type AvatarConfig } from '@/domain/types';
import { useMyBodyBase } from '@/features/body/hooks';
import { useMyProfileQuery } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, layout, minTouch, radius, shadow, space } from '@/theme/tokens';

const PARTS: AvatarPart[] = ['face', 'eyes', 'brows', 'mouth', 'hair', 'hairColor', 'acc'];
const PART_ICON: Record<AvatarPart, string> = {
  face: '🙂',
  eyes: '👀',
  brows: '〰️',
  mouth: '👄',
  hair: '💇',
  hairColor: '🎨',
  acc: '🎀',
};

/**
 * S05 角色誕生（稿④）：右側直排圓鈕 → 底部 sheet 選項、即時預覽、🎲 隨機、Finish。
 * 初始體型由 BMI 自動決定（不顯示對照文字）。草稿存在本機，S06 完成才寫入 profiles.avatar。
 */
export default function AvatarScreen() {
  const { width, height } = useWindowDimensions();
  const profile = useMyProfileQuery();
  const base = useMyBodyBase();
  const draft = useOnboardingStore((s) => s.avatarDraft);
  const setDraft = useOnboardingStore((s) => s.setAvatarDraft);
  const [open, setOpen] = useState<AvatarPart | null>(null);

  const config: AvatarConfig = draft ?? profile.data?.avatar ?? DEFAULT_AVATAR;
  const avatarWidth = Math.min(width - 140, height * 0.32);

  function update(next: AvatarConfig) {
    void Haptics.selectionAsync();
    setDraft(next);
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <Text variant="largeTitle" accessibilityRole="header" style={styles.title}>
        {t.avatar.title}
      </Text>
      <Sprite size={64} line={t.avatar.spriteHello} bubbleSide="right" />

      <View style={styles.stageRow}>
        <View style={styles.stage}>
          <Avatar config={config} bodyBase={base} width={avatarWidth} showPlatform />
        </View>
        <View style={styles.partColumn}>
          {PARTS.map((part) => (
            <Pressable
              key={part}
              accessibilityRole="button"
              accessibilityLabel={t.avatar.parts[part]}
              onPress={() => setOpen(part)}
              style={styles.partBtn}
            >
              <Text variant="callout" tight>
                {PART_ICON[part]}
              </Text>
              <Text variant="caption" tight>
                {t.avatar.parts[part]}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.bottom}>
        <PrimaryButton
          kind="secondary"
          label={`🎲 ${t.avatar.random}`}
          accessibilityHint={t.avatar.randomLabel}
          onPress={() => update(randomAvatar(config))}
        />
        <PrimaryButton
          label={t.avatar.finish}
          onPress={() => {
            setDraft(config);
            router.push('/permissions');
          }}
        />
      </View>

      <Sheet
        visible={open !== null}
        title={open ? t.avatar.parts[open] : ''}
        onClose={() => setOpen(null)}
      >
        {open ? <PartOptions part={open} config={config} onPick={update} /> : null}
      </Sheet>
    </SafeAreaView>
  );
}

function PartOptions({
  part,
  config,
  onPick,
}: {
  part: AvatarPart;
  config: AvatarConfig;
  onPick: (next: AvatarConfig) => void;
}) {
  if (part === 'hairColor') {
    return (
      <View style={styles.grid}>
        {AVATAR_OPTIONS.hairColor.map((c, i) => {
          const selected = config.hairColor === c;
          return (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={t.avatar.optionLabel(t.avatar.parts.hairColor, i + 1)}
              accessibilityState={{ selected }}
              onPress={() => onPick({ ...config, hairColor: c })}
              style={[styles.swatch, { backgroundColor: c }, selected && styles.selected]}
            />
          );
        })}
      </View>
    );
  }

  if (part === 'acc') {
    return (
      <View style={styles.accBlock}>
        <OptionCell
          label={t.avatar.none}
          selected={config.acc === null}
          onPress={() => onPick({ ...config, acc: null })}
        >
          <AvatarHead config={{ ...config, acc: null }} size={64} />
        </OptionCell>
        <Text variant="footnote" color="textMuted">
          {`🔒 ${t.avatar.accLocked}`}
        </Text>
      </View>
    );
  }

  const options = AVATAR_OPTIONS[part];
  return (
    <ScrollView horizontal={false} style={styles.optionScroll}>
      <View style={styles.grid}>
        {options.map((value, i) => {
          const next = withPart(config, part, value);
          return (
            <OptionCell
              key={value}
              label={t.avatar.optionLabel(t.avatar.parts[part], i + 1)}
              selected={config[part] === value}
              onPress={() => onPick(next)}
            >
              <AvatarHead config={next} size={64} />
            </OptionCell>
          );
        })}
      </View>
    </ScrollView>
  );
}

function OptionCell({
  label,
  selected,
  onPress,
  children,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.cell, selected && styles.selected]}
    >
      {children}
    </Pressable>
  );
}

const PART_BTN = 56;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: layout.pagePadding,
    gap: space.sm,
  },
  title: { paddingTop: space.lg },
  stageRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  partColumn: { gap: space.sm, alignItems: 'center' },
  partBtn: {
    width: PART_BTN,
    height: PART_BTN,
    minHeight: minTouch,
    borderRadius: PART_BTN / 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  bottom: { gap: space.md, paddingBottom: space.lg },
  optionScroll: { maxHeight: 320 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingBottom: space.sm },
  cell: {
    padding: space.xs,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.text },
  swatch: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  accBlock: { gap: space.md, alignItems: 'flex-start' },
});
