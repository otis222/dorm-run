import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AVATAR_STAGE_ASPECT,
  Avatar,
  LayerCrop,
  Sprite,
  type CanvasBox,
  type LayerSpec,
} from '@/components/avatar';
import { Button, Icon, StepHeader, Text, type IconName } from '@/components/ui';
import {
  AVATAR_OPTIONS,
  AVATAR_REGIONS,
  buildLayer,
  expressionLayers,
  extraLayer,
  extraSlot,
  hairIndex,
  randomAvatar,
  withPart,
  type AvatarPart,
} from '@/domain/avatar';
import type { BodyBase } from '@/domain/rules';
import { DEFAULT_AVATAR, type AvatarConfig } from '@/domain/types';
import { useMyBodyBase } from '@/features/body/hooks';
import { useMyProfileQuery } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, layout, lip, minTouch, radius, space, stroke } from '@/theme/tokens';

/** 分頁順序：照 3D 公仔拆件表（臉 → 頭髮 → 上衣 → 下裝 → 鞋子 → 頭套 → 配件） */
const PARTS: AvatarPart[] = [
  'face',
  'expression',
  'hair',
  'hairColor',
  'top',
  'bottom',
  'shoes',
  'hood',
  'extra',
];
const PART_ICON: Record<AvatarPart, IconName> = {
  face: 'face-man-shimmer-outline',
  expression: 'emoticon-happy-outline',
  hair: 'content-cut',
  hairColor: 'palette-outline',
  top: 'tshirt-crew-outline',
  bottom: 'hanger',
  shoes: 'shoe-sneaker',
  hood: 'food-apple-outline',
  extra: 'glasses',
};
const THUMB = 76;

/**
 * S05 角色誕生（3D 公仔換裝）：上方預覽、中間分頁、下方一排選項縮圖、🎲 隨機、Finish。
 * 初始體型由 BMI 自動決定（不顯示對照文字）；縮圖用自己的體型（只有本人看得到）。
 * 草稿存在本機，S06 完成才寫入 profiles.avatar。
 */
export default function AvatarScreen() {
  const profile = useMyProfileQuery();
  const base = useMyBodyBase();
  const draft = useOnboardingStore((s) => s.avatarDraft);
  const setDraft = useOnboardingStore((s) => s.setAvatarDraft);
  const [part, setPart] = useState<AvatarPart>('face');
  const [stage, setStage] = useState({ w: 0, h: 0 });

  const config: AvatarConfig = draft ?? profile.data?.avatar ?? DEFAULT_AVATAR;
  // 角色（含台座）塞進舞台：寬、高都不能超出
  const avatarWidth = Math.min(stage.w * 0.72, (stage.h * 0.94) / AVATAR_STAGE_ASPECT);

  function update(next: AvatarConfig) {
    void Haptics.selectionAsync();
    setDraft(next);
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StepHeader step={4} backHref="/result" />
      <Text variant="title1" accessibilityRole="header">
        {t.avatar.title}
      </Text>
      <Sprite size={52} line={t.avatar.spriteHello} bubbleSide="right" />

      <View
        style={styles.stage}
        onLayout={(e) =>
          setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
        }
      >
        <View style={styles.backdrop} />
        {avatarWidth > 0 ? (
          <Avatar config={config} bodyBase={base} width={avatarWidth} showPlatform />
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        contentContainerStyle={styles.tabs}
        accessibilityRole="tablist"
      >
        {PARTS.map((p) => {
          const selected = part === p;
          return (
            <Pressable
              key={p}
              accessibilityRole="tab"
              accessibilityLabel={t.avatar.parts[p]}
              accessibilityState={{ selected }}
              onPress={() => setPart(p)}
              style={[styles.tab, selected && styles.selected]}
            >
              <Icon name={PART_ICON[p]} size={20} />
              <Text variant="caption" tight>
                {t.avatar.parts[p]}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.options}>
        <PartOptions part={part} config={config} base={base} onPick={update} />
      </View>

      <View style={styles.bottom}>
        <View style={styles.flex}>
          <Button
            kind="secondary"
            icon="dice-5-outline"
            label={t.avatar.random}
            accessibilityHint={t.avatar.randomLabel}
            onPress={() => update(randomAvatar(config))}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={t.avatar.finish}
            icon="check-bold"
            onPress={() => {
              setDraft(config);
              router.push('/permissions');
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

/** 頭部（後髮、臉、表情、前髮）：臉型、髮型縮圖用 */
function headLayers(c: AvatarConfig): LayerSpec[] {
  const h = hairIndex(c.hair);
  const look = expressionLayers(c.expression);
  return [
    { name: `hair_back_${h}_fill`, tint: c.hairColor },
    { name: `hair_back_${h}_line` },
    { name: c.face },
    { name: look.eyes },
    { name: look.mouth },
    { name: `hair_front_${h}_fill`, tint: c.hairColor },
    { name: `hair_front_${h}_line` },
  ];
}

/** 一個選項的縮圖：要畫哪些圖層、裁畫布的哪一塊（像拆件表一樣只畫那個部件） */
function thumb(
  part: AvatarPart,
  value: string,
  config: AvatarConfig,
  base: BodyBase,
): { layers: LayerSpec[]; box: CanvasBox } {
  const r = AVATAR_REGIONS;
  switch (part) {
    case 'face':
      return { layers: headLayers({ ...config, face: value }), box: r.head };
    case 'expression': {
      const look = expressionLayers(value);
      return {
        layers: [{ name: config.face }, { name: look.eyes }, { name: look.mouth }],
        box: r.face,
      };
    }
    case 'hair':
      return { layers: headLayers({ ...config, hair: value }), box: r.head };
    case 'top':
    case 'bottom':
      return { layers: [{ name: buildLayer(value, base) }], box: r[part] };
    case 'shoes':
      return { layers: [{ name: value }], box: r.shoes };
    case 'hood':
      return { layers: [{ name: value }], box: r.hood };
    case 'extra':
      return {
        layers: [{ name: extraLayer(value, base) }],
        box: extraSlot(value) === 'body' ? r.top : r.head,
      };
    case 'hairColor':
      return { layers: [], box: r.head };
  }
}

function PartOptions({
  part,
  config,
  base,
  onPick,
}: {
  part: AvatarPart;
  config: AvatarConfig;
  base: BodyBase;
  onPick: (next: AvatarConfig) => void;
}) {
  if (part === 'hairColor') {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        contentContainerStyle={styles.row}
      >
        {AVATAR_OPTIONS.hairColor.map((c, i) => {
          const selected = config.hairColor === c;
          return (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={t.avatar.optionLabel(t.avatar.parts.hairColor, i + 1)}
              accessibilityState={{ selected }}
              onPress={() => onPick({ ...config, hairColor: c })}
              style={[styles.swatch, { backgroundColor: c }, selected && styles.swatchSelected]}
            />
          );
        })}
      </ScrollView>
    );
  }

  const options: readonly (string | null)[] = AVATAR_OPTIONS[part];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.row}
    >
      {options.map((value) => {
        const label = value === null ? t.avatar.none : (t.avatar.items[value] ?? value);
        return (
          <Pressable
            key={value ?? 'none'}
            accessibilityRole="button"
            accessibilityLabel={`${t.avatar.parts[part]}：${label}`}
            accessibilityState={{ selected: config[part] === value }}
            onPress={() => onPick(withPart(config, part, value))}
            style={[styles.cell, config[part] === value && styles.selected]}
          >
            {value === null ? (
              <View style={styles.none}>
                <Icon name="close-circle-outline" size={28} color={colors.textMuted} />
              </View>
            ) : (
              <LayerCrop {...thumb(part, value, config, base)} size={THUMB} />
            )}
            <Text variant="caption" align="center" numberOfLines={1} style={styles.cellName}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: layout.pagePadding,
    gap: space.sm,
  },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // 舞台背景：淡藍圓角（像房間的窗）
  backdrop: {
    position: 'absolute',
    top: '4%',
    bottom: '4%',
    left: 0,
    right: 0,
    borderRadius: radius.xl,
    backgroundColor: colors.skySoft,
    borderWidth: stroke,
    borderColor: colors.skySoftLine,
  },
  // 橫向捲動列：不吃直向空間（web 上 ScrollView 預設會被撐高）
  strip: { flexGrow: 0, flexShrink: 0 },
  tabs: { gap: space.xs, paddingVertical: space.xs, alignItems: 'center' },
  tab: {
    minHeight: minTouch,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip - 1,
    borderColor: colors.line,
    borderBottomColor: colors.surfaceLip,
  },
  options: { minHeight: THUMB + space.xl * 2 },
  row: { gap: space.sm, paddingBottom: space.xs, alignItems: 'center' },
  cell: {
    padding: space.xs,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip - 1,
    borderColor: colors.line,
    borderBottomColor: colors.surfaceLip,
    backgroundColor: colors.surface,
  },
  cellName: { width: THUMB },
  none: { width: THUMB, height: THUMB, alignItems: 'center', justifyContent: 'center' },
  selected: {
    borderColor: colors.ink,
    borderBottomColor: colors.ink,
    backgroundColor: colors.peachSoft,
  },
  swatch: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  swatchSelected: { borderColor: colors.ink },
  bottom: { flexDirection: 'row', gap: space.md, paddingBottom: space.lg },
  flex: { flex: 1 },
});
