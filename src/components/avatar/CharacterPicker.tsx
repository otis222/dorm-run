import * as Haptics from 'expo-haptics';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Text } from '@/components/ui';
import { CHARACTERS } from '@/domain/avatar';
import type { AvatarConfig } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { colors, lip, radius, space, stroke } from '@/theme/tokens';

import { AvatarHead } from './AvatarHead';

const HEAD = 64;

type CharacterPickerProps = {
  config: AvatarConfig;
  onPick: (next: AvatarConfig) => void;
};

/** 12 隻橫向一排（頭像＋名字）：S05 角色誕生、「我的 → 換角色」共用 */
export function CharacterPicker({ config, onPick }: CharacterPickerProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel={t.avatar.pickLabel}
    >
      {CHARACTERS.map((id) => {
        const selected = config.character === id;
        const name = t.avatar.names[id] ?? id;
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ selected }}
            onPress={() => {
              void Haptics.selectionAsync();
              onPick({ ...config, character: id });
            }}
            style={[styles.cell, selected && styles.selected]}
          >
            <AvatarHead config={{ ...config, character: id }} size={HEAD} />
            <Text variant="caption" align="center" numberOfLines={1} style={styles.name}>
              {name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // 橫向捲動列：不吃直向空間（web 上 ScrollView 預設會被撐高）
  strip: { flexGrow: 0, flexShrink: 0 },
  row: { gap: space.sm, paddingVertical: space.xs, alignItems: 'center' },
  cell: {
    padding: space.xs,
    gap: space.xs,
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderBottomWidth: stroke + lip - 1,
    borderColor: colors.line,
    borderBottomColor: colors.surfaceLip,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.ink,
    borderBottomColor: colors.ink,
    backgroundColor: colors.peachSoft,
  },
  name: { width: HEAD },
});
