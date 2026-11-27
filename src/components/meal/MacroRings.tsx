import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components/ui';
import { t } from '@/i18n/zh-TW';
import { colors, space } from '@/theme/tokens';

const SIZE = 84;
const STROKE = 10;
const R = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

type MacroRingsProps = { protein: number; fat: number; carbs: number };

/** 三大營養素圓環（克）：圈的長度＝佔這餐熱量的比例（蛋白質／碳水 4、脂肪 9 大卡每克） */
export function MacroRings({ protein, fat, carbs }: MacroRingsProps) {
  const kcal = protein * 4 + fat * 9 + carbs * 4 || 1;
  const rings = [
    {
      label: t.meal.macros.protein,
      grams: protein,
      share: (protein * 4) / kcal,
      color: colors.mint,
    },
    { label: t.meal.macros.fat, grams: fat, share: (fat * 9) / kcal, color: colors.warm },
    { label: t.meal.macros.carbs, grams: carbs, share: (carbs * 4) / kcal, color: colors.sky },
  ];
  return (
    <View style={styles.row}>
      {rings.map((r) => (
        <View
          key={r.label}
          style={styles.item}
          accessible
          accessibilityLabel={`${r.label} ${t.meal.grams(r.grams)}（${t.meal.estimate}）`}
        >
          <View style={styles.ring}>
            <Svg width={SIZE} height={SIZE}>
              <Circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                stroke={colors.track}
                strokeWidth={STROKE}
                fill="none"
              />
              <Circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                stroke={r.color}
                strokeWidth={STROKE}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${Math.max(0.01, r.share) * CIRC} ${CIRC}`}
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              />
            </Svg>
            <View style={styles.center}>
              <Text variant="headline" tight>
                {Math.round(r.grams)}
              </Text>
              <Text variant="caption" color="textMuted" tight>
                {t.meal.gramUnit}
              </Text>
            </View>
          </View>
          <Text variant="footnote" color="textMuted">
            {r.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-around' },
  item: { alignItems: 'center', gap: space.xs },
  ring: { width: SIZE, height: SIZE },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
