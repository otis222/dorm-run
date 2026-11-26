import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import { Card, PrimaryButton, Screen, Text } from '@/components/ui';
import { useSaveBody } from '@/features/body/hooks';
import { authErrorMessage } from '@/features/session/errors';
import {
  ADULT_AGE,
  age,
  bmi,
  bmiCategory,
  bmiDisplay,
  clampTargetWeight,
  goalModeEligibility,
  healthyRange,
  idealWeight,
  minTargetWeight,
  roundTo,
  suggestedTarget,
  WEIGHT_RANGE,
  type GoalMode,
} from '@/domain/rules';
import { t } from '@/i18n/zh-TW';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, minTouch, radius, space } from '@/theme/tokens';

/** 「計算中…」純演出（計算在本機，0.8–1.2 秒） */
const CALCULATING_MS = 1000;

/**
 * S04 BMI 結果（補充稿「計算中…」）：BMI＋國健署分級（中性色）、健康範圍、理想體重、建議模式。
 * 目標永遠 ≥ 18.5 × 身高²；BMI < 18.5 或未滿 18 歲只能用能量模式。只有本人看得到。
 */
export default function ResultScreen() {
  const [calculating, setCalculating] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setCalculating(false), CALCULATING_MS);
    return () => clearTimeout(id);
  }, []);

  if (calculating) {
    return (
      <Screen scroll={false} edges={['top', 'bottom']} contentStyle={styles.center}>
        <Sprite size={120} />
        <ActivityIndicator color={colors.text} />
        <Text variant="title3" accessibilityLiveRegion="polite">
          {t.result.calculating}
        </Text>
      </Screen>
    );
  }
  return <ResultCard />;
}

function ResultCard() {
  const draft = useOnboardingStore((s) => s.body);
  const save = useSaveBody();

  const { heightCm, weightKg } = draft;
  const summary = useMemo(() => {
    const b = bmi(heightCm, weightKg);
    const years = age(draft.birthYear, new Date().getFullYear());
    return {
      bmi: bmiDisplay(heightCm, weightKg),
      category: bmiCategory(b),
      range: healthyRange(heightCm),
      ideal: roundTo(idealWeight(heightCm), 1),
      eligibility: goalModeEligibility(b, years),
      minor: years < ADULT_AGE,
      minTarget: minTargetWeight(heightCm),
    };
  }, [heightCm, weightKg, draft.birthYear]);

  const [mode, setMode] = useState<GoalMode>(summary.eligibility.suggested);
  const [target, setTarget] = useState(() =>
    // 健康體位改選減重時，理想體重可能比目前還重 → 一律夾在 [下限, 目前體重]
    clampTargetWeight(heightCm, weightKg, suggestedTarget(heightCm, weightKg)),
  );
  const effectiveMode = summary.eligibility.allowed.includes(mode)
    ? mode
    : summary.eligibility.suggested;

  function stepTarget(dir: 1 | -1) {
    setTarget((v) => clampTargetWeight(heightCm, weightKg, v + dir * WEIGHT_RANGE.step));
  }

  function next() {
    save.mutate(
      {
        weightKg,
        body: {
          heightCm,
          sex: draft.sex,
          birthYear: draft.birthYear,
          activityLevel: draft.activityLevel,
          goalMode: effectiveMode,
          targetWeightKg:
            effectiveMode === 'lose' ? clampTargetWeight(heightCm, weightKg, target) : null,
        },
      },
      { onSuccess: () => router.push('/avatar') },
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <Text variant="largeTitle" accessibilityRole="header">
        {t.result.title}
      </Text>
      <Text variant="footnote" color="textMuted">
        {`🔒 ${t.result.privateNote}`}
      </Text>

      <Card>
        <View style={styles.bmiRow}>
          <View>
            <Text variant="footnote" color="textMuted">
              {t.result.bmi}
            </Text>
            <Text variant="largeTitle">{summary.bmi.toFixed(1)}</Text>
          </View>
          {/* 分級用中性色，不用紅色 */}
          <View style={styles.categoryPill}>
            <Text variant="headline">{t.result.category[summary.category]}</Text>
          </View>
        </View>
        <Text variant="caption" color="textMuted">
          {t.result.categorySource}
        </Text>
        <View style={styles.divider} />
        <Row
          label={t.result.healthyRange}
          value={t.result.rangeValue(summary.range.min, summary.range.max)}
        />
        <Row label={t.result.ideal} value={t.result.kg(summary.ideal)} />
      </Card>

      <Text variant="title3" accessibilityRole="header">
        {t.result.modeTitle}
      </Text>
      {summary.eligibility.allowed.map((m) => (
        <ModeOption
          key={m}
          mode={m}
          selected={effectiveMode === m}
          suggested={summary.eligibility.suggested === m && summary.eligibility.allowed.length > 1}
          onPress={() => setMode(m)}
        />
      ))}
      {effectiveMode === 'energy' ? (
        <Card tone="mint">
          <Text>{summary.minor ? t.result.energyReasonAge : t.result.energyReasonBmi}</Text>
        </Card>
      ) : null}

      {effectiveMode === 'lose' ? (
        <Card>
          <Text variant="subhead" color="textMuted">
            {t.result.target}
          </Text>
          <View style={styles.stepper}>
            <StepButton label="−" a11y={t.result.targetMinus} onPress={() => stepTarget(-1)} />
            <Text variant="title1" style={styles.targetValue} accessibilityLiveRegion="polite">
              {t.result.kg(target)}
            </Text>
            <StepButton label="＋" a11y={t.result.targetPlus} onPress={() => stepTarget(1)} />
          </View>
          <Text variant="footnote" color="textMuted">
            {t.result.targetFloor(summary.minTarget)}
          </Text>
        </Card>
      ) : null}

      {save.error ? (
        <Card tone="butter">
          <Text>{authErrorMessage(save.error)}</Text>
        </Card>
      ) : null}
      <PrimaryButton label={t.result.next} disabled={save.isPending} onPress={next} />
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text color="textMuted">{label}</Text>
      <Text variant="headline">{value}</Text>
    </View>
  );
}

function ModeOption({
  mode,
  selected,
  suggested,
  onPress,
}: {
  mode: GoalMode;
  selected: boolean;
  suggested: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${t.result.mode[mode]}${suggested ? `，${t.result.suggested}` : ''}`}
      accessibilityHint={t.result.modeDesc[mode]}
      onPress={onPress}
      style={[styles.mode, selected && styles.modeSelected]}
    >
      <View style={styles.modeHeader}>
        <Text variant="headline">{`${selected ? '◉' : '○'} ${t.result.mode[mode]}`}</Text>
        {suggested ? (
          <View style={styles.badge}>
            <Text variant="caption">{t.result.suggested}</Text>
          </View>
        ) : null}
      </View>
      <Text variant="subhead" color="textMuted">
        {t.result.modeDesc[mode]}
      </Text>
    </Pressable>
  );
}

function StepButton({
  label,
  a11y,
  onPress,
}: {
  label: string;
  a11y: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={styles.stepBtn}
      hitSlop={4}
    >
      <Text variant="title2">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  bmiRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  categoryPill: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mode: {
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    gap: space.xs,
  },
  modeSelected: { borderColor: colors.text, backgroundColor: colors.surfaceAlt },
  modeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: {
    backgroundColor: colors.butter,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepBtn: {
    width: minTouch + 4,
    height: minTouch + 4,
    borderRadius: (minTouch + 4) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  targetValue: { flex: 1, textAlign: 'center' },
});
