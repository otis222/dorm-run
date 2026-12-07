import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Chip, Text, TextField } from '@/components/ui';
import { FOOD_CATEGORIES, searchFoods, type FoodCategory, type FoodPreset } from '@/domain/foods';
import { t } from '@/i18n/zh-TW';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

type FoodPickerProps = {
  onPick: (food: FoodPreset) => void;
  disabled?: boolean;
};

/** 常見食物清單（手動輸入、＋新增品項）：搜尋或選分類 → 點一下就加入 */
export function FoodPicker({ onPick, disabled }: FoodPickerProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FoodCategory | undefined>(undefined);
  // 有打字就搜全部分類
  const foods = searchFoods(query, query.trim() ? undefined : category);

  return (
    <View style={styles.wrap}>
      <TextField
        label={t.meal.pickFood}
        hint={t.meal.itemsEstimate}
        placeholder={t.meal.searchFood}
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        keyboardShouldPersistTaps="handled"
      >
        {FOOD_CATEGORIES.map((c) => (
          <Chip
            key={c}
            label={t.foodCategories[c]}
            selected={c === category && !query.trim()}
            onPress={() => setCategory(c === category ? undefined : c)}
          />
        ))}
      </ScrollView>
      {foods.length === 0 ? (
        <Text color="textMuted">{t.meal.noFood}</Text>
      ) : (
        foods.map((food) => (
          <Pressable
            key={food.name}
            disabled={disabled}
            onPress={() => onPick(food)}
            accessibilityRole="button"
            accessibilityLabel={`${food.name}，${food.portion}，${t.meal.totalKcal(food.kcal)}（${t.meal.estimate}）`}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            {/* 名稱與份量疊兩行（F04：放大字級時換行，不擠在同一列） */}
            <View style={styles.name}>
              <Text>{food.name}</Text>
              <Text variant="footnote" color="textMuted">
                {food.portion}
              </Text>
            </View>
            <Text variant="subhead">{t.meal.kcal(food.kcal)}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  chips: { gap: space.sm, paddingVertical: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTouch,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.peachSoft },
  name: { flex: 1 },
});
